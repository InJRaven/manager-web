from datetime import datetime
from typing import Any
from pydantic import BaseModel, Field

from core.models import UserRole


class ErrorResponse(BaseModel):
    code: str = "ERROR"
    message: str
    detail: Any = None


class UserResponse(BaseModel):
    id: int
    username: str
    role: str
    is_active: bool
    telegram_user_id: int | None = None
    has_totp: bool
    created_at: datetime
    last_login_at: datetime | None = None


class LoginRequest(BaseModel):
    username: str = Field(..., min_length=1, max_length=50)
    password: str = Field(..., min_length=1)
    totp_code: str | None = Field(None, min_length=6, max_length=6)


class LoginResponse(BaseModel):
    success: bool = True
    user: UserResponse | None = None
    totp_required: bool = False
    message: str = "Đăng nhập thành công"


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(..., min_length=1)
    new_password: str = Field(..., min_length=8, max_length=100)


class SetupTotpResponse(BaseModel):
    secret: str
    otpauth_uri: str


class VerifyTotpRequest(BaseModel):
    code: str = Field(..., min_length=6, max_length=6)


class CreateUserRequest(BaseModel):
    username: str = Field(..., min_length=3, max_length=50)
    password: str = Field(..., min_length=8, max_length=100)
    role: UserRole = UserRole.VIEWER


class UpdateUserRequest(BaseModel):
    role: UserRole | None = None
    is_active: bool | None = None
    password: str | None = Field(None, min_length=8, max_length=100)


class CreateTelegramLinkResponse(BaseModel):
    code: str
    expires_in_seconds: int = 600
    instructions: str


class AuditLogResponse(BaseModel):
    id: int
    user_id: int | None
    username: str | None
    channel: str
    action: str
    target: str | None
    payload: str
    result: str
    error_detail: str | None
    ip_address: str | None
    created_at: datetime
