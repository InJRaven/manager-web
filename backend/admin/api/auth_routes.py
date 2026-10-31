from datetime import timedelta
import secrets
from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy import delete
from sqlalchemy.ext.asyncio import AsyncSession

from admin.api.schemas import (
    ChangePasswordRequest,
    CreateTelegramLinkResponse,
    LoginRequest,
    LoginResponse,
    SetupTotpResponse,
    UserResponse,
    VerifyTotpRequest,
)
from admin.dependencies import (
    get_client_ip,
    get_current_user,
    verify_csrf,
)
from core.audit import record_audit_log
from core.auth import (
    AuthError,
    authenticate_user,
    create_user_session,
    invalidate_all_user_sessions,
    invalidate_session,
)
from core.config import get_settings
from core.database import get_db_session
from core.models import TelegramLink, User, UserRole, utc_now
from core.security import (
    generate_csrf_token,
    generate_totp_secret,
    get_totp_uri,
    hash_password,
    verify_password,
    verify_totp_code,
)

settings = get_settings()
router = APIRouter(prefix="/api/auth", tags=["auth"])


def user_to_response(user: User) -> UserResponse:
    return UserResponse(
        id=user.id,
        username=user.username,
        role=user.role,
        is_active=user.is_active,
        telegram_user_id=user.telegram_user_id,
        has_totp=bool(user.totp_secret),
        created_at=user.created_at,
        last_login_at=user.last_login_at,
    )


@router.post("/login", response_model=LoginResponse)
async def login(
    req: LoginRequest,
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db_session),
) -> LoginResponse:
    ip = get_client_ip(request)

    try:
        user = await authenticate_user(db, req.username, req.password, ip)
    except AuthError as e:
        await record_audit_log(
            db,
            action="login",
            channel="web",
            username=req.username,
            target=req.username,
            result="failure",
            error_detail=e.message,
            ip_address=ip,
        )
        raise HTTPException(status_code=e.status_code, detail=e.message)

    requires_totp = bool(user.totp_secret) or user.role == UserRole.OWNER.value

    if requires_totp and user.totp_secret:
        if not req.totp_code:
            return LoginResponse(
                success=False,
                totp_required=True,
                message="Vui lòng nhập mã xác thực 2FA (TOTP)",
            )

        if not verify_totp_code(user.totp_secret, req.totp_code):
            await record_audit_log(
                db,
                action="login_2fa",
                channel="web",
                user_id=user.id,
                username=user.username,
                result="failure",
                error_detail="Mã 2FA không chính xác",
                ip_address=ip,
            )
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Mã xác thực 2FA không chính xác",
            )

    user_agent = request.headers.get("user-agent", "")[:255]
    session = await create_user_session(db, user, ip_address=ip, user_agent=user_agent)
    csrf_token = generate_csrf_token()

    is_secure = request.url.scheme == "https" or request.headers.get("x-forwarded-proto") == "https"

    response.set_cookie(
        key=settings.SESSION_COOKIE_NAME,
        value=session.id,
        httponly=True,
        secure=is_secure,
        samesite="lax",
        max_age=settings.SESSION_SLIDING_HOURS * 3600,
        path="/",
    )
    response.set_cookie(
        key=settings.CSRF_COOKIE_NAME,
        value=csrf_token,
        httponly=False,
        secure=is_secure,
        samesite="lax",
        max_age=settings.SESSION_SLIDING_HOURS * 3600,
        path="/",
    )

    await record_audit_log(
        db,
        action="login",
        channel="web",
        user_id=user.id,
        username=user.username,
        result="success",
        ip_address=ip,
    )

    return LoginResponse(
        success=True,
        user=user_to_response(user),
        totp_required=False,
        message="Đăng nhập thành công",
    )


@router.post("/logout")
async def logout(
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db_session),
    current_user: User = Depends(get_current_user),
    _csrf: None = Depends(verify_csrf),
) -> dict[str, str]:
    session_id = request.cookies.get(settings.SESSION_COOKIE_NAME)
    if session_id:
        await invalidate_session(db, session_id)

    response.delete_cookie(key=settings.SESSION_COOKIE_NAME, path="/")
    response.delete_cookie(key=settings.CSRF_COOKIE_NAME, path="/")

    await record_audit_log(
        db,
        action="logout",
        channel="web",
        user_id=current_user.id,
        username=current_user.username,
        result="success",
        ip_address=get_client_ip(request),
    )
    return {"message": "Đăng xuất thành công"}


@router.get("/me", response_model=UserResponse)
async def get_me(
    current_user: User = Depends(get_current_user),
) -> UserResponse:
    return user_to_response(current_user)


@router.post("/change-password")
async def change_password(
    req: ChangePasswordRequest,
    request: Request,
    db: AsyncSession = Depends(get_db_session),
    current_user: User = Depends(get_current_user),
    _csrf: None = Depends(verify_csrf),
) -> dict[str, str]:
    ip = get_client_ip(request)

    if not verify_password(current_user.password_hash, req.current_password):
        await record_audit_log(
            db,
            action="change_password",
            channel="web",
            user_id=current_user.id,
            username=current_user.username,
            result="failure",
            error_detail="Mật khẩu hiện tại không chính xác",
            ip_address=ip,
        )
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Mật khẩu hiện tại không chính xác",
        )

    current_user.password_hash = hash_password(req.new_password)
    await db.commit()

    current_session_id = request.cookies.get(settings.SESSION_COOKIE_NAME)
    await invalidate_all_user_sessions(db, current_user.id, except_session_id=current_session_id)

    await record_audit_log(
        db,
        action="change_password",
        channel="web",
        user_id=current_user.id,
        username=current_user.username,
        result="success",
        ip_address=ip,
    )
    return {"message": "Đổi mật khẩu thành công. Các phiên đăng nhập khác đã được đăng xuất."}


@router.post("/2fa/setup", response_model=SetupTotpResponse)
async def setup_totp(
    current_user: User = Depends(get_current_user),
    _csrf: None = Depends(verify_csrf),
) -> SetupTotpResponse:
    secret = generate_totp_secret()
    uri = get_totp_uri(secret, current_user.username)
    return SetupTotpResponse(secret=secret, otpauth_uri=uri)


@router.post("/2fa/verify")
async def verify_totp(
    req: VerifyTotpRequest,
    secret: str,
    request: Request,
    db: AsyncSession = Depends(get_db_session),
    current_user: User = Depends(get_current_user),
    _csrf: None = Depends(verify_csrf),
) -> dict[str, str]:
    if not verify_totp_code(secret, req.code):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Mã 2FA không chính xác. Vui lòng thử lại.",
        )

    current_user.totp_secret = secret
    await db.commit()

    await record_audit_log(
        db,
        action="2fa_enable",
        channel="web",
        user_id=current_user.id,
        username=current_user.username,
        result="success",
        ip_address=get_client_ip(request),
    )
    return {"message": "Bật xác thực 2FA thành công"}


@router.post("/2fa/disable")
async def disable_totp(
    request: Request,
    db: AsyncSession = Depends(get_db_session),
    current_user: User = Depends(get_current_user),
    _csrf: None = Depends(verify_csrf),
) -> dict[str, str]:
    if current_user.role == UserRole.OWNER.value:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Tài khoản Owner bắt buộc phải duy trì 2FA để bảo đảm an toàn",
        )

    current_user.totp_secret = None
    await db.commit()

    await record_audit_log(
        db,
        action="2fa_disable",
        channel="web",
        user_id=current_user.id,
        username=current_user.username,
        result="success",
        ip_address=get_client_ip(request),
    )
    return {"message": "Đã tắt 2FA"}


@router.post("/telegram-link", response_model=CreateTelegramLinkResponse)
async def create_telegram_link(
    request: Request,
    db: AsyncSession = Depends(get_db_session),
    current_user: User = Depends(get_current_user),
    _csrf: None = Depends(verify_csrf),
) -> CreateTelegramLinkResponse:
    await db.execute(delete(TelegramLink).where(TelegramLink.user_id == current_user.id))

    code = f"{secrets.randbelow(900000) + 100000}"
    expires_at = utc_now() + timedelta(minutes=10)

    link = TelegramLink(
        code=code,
        user_id=current_user.id,
        expires_at=expires_at,
        used=False,
    )
    db.add(link)
    await db.commit()

    await record_audit_log(
        db,
        action="generate_telegram_link_code",
        channel="web",
        user_id=current_user.id,
        username=current_user.username,
        result="success",
        ip_address=get_client_ip(request),
    )

    return CreateTelegramLinkResponse(
        code=code,
        expires_in_seconds=600,
        instructions=f"Hãy mở Telegram Bot của quản trị viên và gửi lệnh: /link {code}",
    )
