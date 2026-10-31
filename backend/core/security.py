import hmac
import secrets
from datetime import timedelta
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
import pyotp
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from core.config import get_settings
from core.models import LoginAttempt, utc_now

settings = get_settings()

ph = PasswordHasher(
    time_cost=2,
    memory_cost=65536,
    parallelism=1,
    hash_len=32,
)


def hash_password(password: str) -> str:
    return ph.hash(password)


def verify_password(password_hash: str, password: str) -> bool:
    try:
        return ph.verify(password_hash, password)
    except (VerifyMismatchError, Exception):
        return False


def generate_session_token() -> str:
    return secrets.token_hex(32)


def generate_csrf_token() -> str:
    return secrets.token_urlsafe(32)


def verify_csrf_token(cookie_token: str | None, header_token: str | None) -> bool:
    if not cookie_token or not header_token:
        return False
    return hmac.compare_digest(cookie_token, header_token)


def generate_totp_secret() -> str:
    return pyotp.random_base32()


def get_totp_uri(secret: str, username: str) -> str:
    totp = pyotp.TOTP(secret)
    return totp.provisioning_uri(name=username, issuer_name="VHPS Canva Admin")


def verify_totp_code(secret: str, code: str) -> bool:
    if not secret or not code:
        return False
    totp = pyotp.TOTP(secret)
    return totp.verify(code.strip(), valid_window=1)


async def check_rate_limit_exceeded(
    db: AsyncSession,
    username: str,
    ip_address: str,
) -> tuple[bool, int]:
    now = utc_now()
    window_start = now - timedelta(minutes=settings.FAILED_LOGIN_WINDOW_MINUTES)

    stmt = (
        select(func.count(LoginAttempt.id), func.max(LoginAttempt.attempted_at))
        .where(
            (LoginAttempt.username == username) | (LoginAttempt.ip_address == ip_address),
            LoginAttempt.attempted_at >= window_start,
            LoginAttempt.success == False,  # noqa: E712
        )
    )
    res = await db.execute(stmt)
    count, last_attempt = res.one_or_none() or (0, None)

    if count and count >= settings.MAX_FAILED_LOGINS and last_attempt:
        elapsed = (now - last_attempt).total_seconds()
        lockout = settings.FAILED_LOGIN_WINDOW_MINUTES * 60
        remaining = int(max(0, lockout - elapsed))
        if remaining > 0:
            return True, remaining

    return False, 0


async def record_login_attempt(
    db: AsyncSession,
    username: str,
    ip_address: str,
    success: bool,
) -> None:
    attempt = LoginAttempt(
        username=username,
        ip_address=ip_address,
        success=success,
        attempted_at=utc_now(),
    )
    db.add(attempt)
    await db.commit()
