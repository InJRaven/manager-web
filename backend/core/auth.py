from datetime import timedelta
from typing import Any
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from core.config import get_settings
from core.models import Session, User, UserRole, utc_now
from core.security import (
    check_rate_limit_exceeded,
    generate_session_token,
    hash_password,
    record_login_attempt,
    verify_password,
)

settings = get_settings()


class AuthError(Exception):
    def __init__(self, message: str, status_code: int = 400, details: Any = None):
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.details = details


async def create_user(
    db: AsyncSession,
    username: str,
    password: str,
    role: str = UserRole.VIEWER.value,
    is_active: bool = True,
) -> User:
    cleaned_username = username.strip().lower()
    if not cleaned_username:
        raise AuthError("Tên đăng nhập không được để trống", 400)
    if len(password) < 8:
        raise AuthError("Mật khẩu phải có ít nhất 8 ký tự", 400)

    existing = await get_user_by_username(db, cleaned_username)
    if existing:
        raise AuthError(f"Tài khoản '{cleaned_username}' đã tồn tại", 409)

    user = User(
        username=cleaned_username,
        password_hash=hash_password(password),
        role=role,
        is_active=is_active,
        created_at=utc_now(),
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)
    return user


async def get_user_by_username(db: AsyncSession, username: str) -> User | None:
    stmt = select(User).where(User.username == username.strip().lower())
    res = await db.execute(stmt)
    return res.scalar_one_or_none()


async def get_user_by_id(db: AsyncSession, user_id: int) -> User | None:
    stmt = select(User).where(User.id == user_id)
    res = await db.execute(stmt)
    return res.scalar_one_or_none()


async def authenticate_user(
    db: AsyncSession,
    username: str,
    password: str,
    ip_address: str,
) -> User:
    cleaned_username = username.strip().lower()

    is_exceeded, remaining_seconds = await check_rate_limit_exceeded(db, cleaned_username, ip_address)
    if is_exceeded:
        mins = max(1, (remaining_seconds + 59) // 60)
        raise AuthError(
            f"Bạn đã nhập sai quá 5 lần. Vui lòng thử lại sau {mins} phút.",
            status_code=429,
            details={"remaining_seconds": remaining_seconds},
        )

    user = await get_user_by_username(db, cleaned_username)
    if not user:
        await record_login_attempt(db, cleaned_username, ip_address, success=False)
        raise AuthError("Tên đăng nhập hoặc mật khẩu không chính xác", 401)

    if not user.is_active:
        raise AuthError("Tài khoản đã bị vô hiệu hóa. Vui lòng liên hệ quản trị viên.", 403)

    if not verify_password(user.password_hash, password):
        await record_login_attempt(db, cleaned_username, ip_address, success=False)
        raise AuthError("Tên đăng nhập hoặc mật khẩu không chính xác", 401)

    await record_login_attempt(db, cleaned_username, ip_address, success=True)
    user.last_login_at = utc_now()
    await db.commit()
    return user


async def create_user_session(
    db: AsyncSession,
    user: User,
    ip_address: str | None = None,
    user_agent: str | None = None,
) -> Session:
    token = generate_session_token()
    now = utc_now()
    expires_at = now + timedelta(hours=settings.SESSION_SLIDING_HOURS)

    session = Session(
        id=token,
        user_id=user.id,
        ip_address=ip_address,
        user_agent=user_agent,
        created_at=now,
        last_activity_at=now,
        expires_at=expires_at,
    )
    db.add(session)
    await db.commit()
    await db.refresh(session)
    return session


async def validate_session(
    db: AsyncSession,
    session_id: str,
) -> User | None:
    now = utc_now()
    stmt = (
        select(Session)
        .options(selectinload(Session.user))
        .where(Session.id == session_id)
    )
    res = await db.execute(stmt)
    session = res.scalar_one_or_none()

    if not session:
        return None

    if session.expires_at < now or not session.user or not session.user.is_active:
        await db.delete(session)
        await db.commit()
        return None

    session.last_activity_at = now
    session.expires_at = now + timedelta(hours=settings.SESSION_SLIDING_HOURS)
    await db.commit()
    return session.user


async def invalidate_session(db: AsyncSession, session_id: str) -> None:
    stmt = delete(Session).where(Session.id == session_id)
    await db.execute(stmt)
    await db.commit()


async def invalidate_all_user_sessions(
    db: AsyncSession,
    user_id: int,
    except_session_id: str | None = None,
) -> None:
    stmt = delete(Session).where(Session.user_id == user_id)
    if except_session_id:
        stmt = stmt.where(Session.id != except_session_id)
    await db.execute(stmt)
    await db.commit()
