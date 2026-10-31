from collections.abc import Callable
from fastapi import Cookie, Depends, Header, HTTPException, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from core.auth import validate_session
from core.config import get_settings
from core.database import get_db_session
from core.models import User, UserRole
from core.security import verify_csrf_token

settings = get_settings()

ROLE_HIERARCHY = {
    UserRole.OWNER.value: 3,
    UserRole.OPERATOR.value: 2,
    UserRole.VIEWER.value: 1,
}


def get_client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "127.0.0.1"


async def get_current_user(
    request: Request,
    db: AsyncSession = Depends(get_db_session),
) -> User:
    session_id = request.cookies.get(settings.SESSION_COOKIE_NAME)
    if not session_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Chưa đăng nhập hoặc phiên làm việc đã hết hạn",
        )

    user = await validate_session(db, session_id)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Phiên làm việc không hợp lệ hoặc đã hết hạn",
        )

    return user


async def verify_csrf(
    request: Request,
    x_csrf_token: str | None = Header(None, alias="X-CSRF-Token"),
) -> None:
    if request.method in ("POST", "PUT", "PATCH", "DELETE"):
        if request.url.path.startswith("/internal/"):
            return

        cookie_csrf = request.cookies.get(settings.CSRF_COOKIE_NAME)
        if not cookie_csrf or not x_csrf_token or not verify_csrf_token(cookie_csrf, x_csrf_token):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="CSRF token không hợp lệ hoặc bị thiếu",
            )


def require_role(min_role: UserRole) -> Callable:
    async def role_checker(user: User = Depends(get_current_user)) -> User:
        user_level = ROLE_HIERARCHY.get(user.role, 0)
        required_level = ROLE_HIERARCHY.get(min_role.value, 999)
        if user_level < required_level:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Bạn không có quyền thực hiện thao tác này. Yêu cầu quyền tối thiểu: {min_role.value}",
            )
        return user

    return role_checker


require_viewer = require_role(UserRole.VIEWER)
require_operator = require_role(UserRole.OPERATOR)
require_owner = require_role(UserRole.OWNER)
