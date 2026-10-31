from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from admin.api.schemas import (
    AuditLogResponse,
    CreateUserRequest,
    UpdateUserRequest,
    UserResponse,
)
from admin.dependencies import get_client_ip, require_owner, verify_csrf
from core.audit import record_audit_log
from core.auth import create_user, get_user_by_id
from core.database import get_db_session
from core.models import AuditLog, User
from core.security import hash_password

router = APIRouter(prefix="/api", tags=["users-and-settings"])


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


@router.get("/users", response_model=list[UserResponse])
async def list_users(
    db: AsyncSession = Depends(get_db_session),
    _owner: User = Depends(require_owner),
) -> list[UserResponse]:
    stmt = select(User).order_by(User.id.asc())
    res = await db.execute(stmt)
    users = res.scalars().all()
    return [user_to_response(u) for u in users]


@router.post("/users", response_model=UserResponse)
async def create_new_user(
    req: CreateUserRequest,
    request: Request,
    db: AsyncSession = Depends(get_db_session),
    current_owner: User = Depends(require_owner),
    _csrf: None = Depends(verify_csrf),
) -> UserResponse:
    ip = get_client_ip(request)
    try:
        new_user = await create_user(
            db,
            username=req.username,
            password=req.password,
            role=req.role.value,
            is_active=True,
        )
    except Exception as e:
        await record_audit_log(
            db,
            action="create_user",
            channel="web",
            user_id=current_owner.id,
            username=current_owner.username,
            target=req.username,
            payload={"role": req.role.value},
            result="failure",
            error_detail=str(e),
            ip_address=ip,
        )
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))

    await record_audit_log(
        db,
        action="create_user",
        channel="web",
        user_id=current_owner.id,
        username=current_owner.username,
        target=new_user.username,
        payload={"role": new_user.role},
        result="success",
        ip_address=ip,
    )
    return user_to_response(new_user)


@router.patch("/users/{user_id}", response_model=UserResponse)
async def update_user(
    user_id: int,
    req: UpdateUserRequest,
    request: Request,
    db: AsyncSession = Depends(get_db_session),
    current_owner: User = Depends(require_owner),
    _csrf: None = Depends(verify_csrf),
) -> UserResponse:
    ip = get_client_ip(request)
    user = await get_user_by_id(db, user_id)
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Người dùng không tồn tại")

    if user.id == current_owner.id:
        if req.is_active is False:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Không thể tự vô hiệu hoá chính mình")
        if req.role and req.role.value != "owner":
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Không thể tự hạ quyền chính mình")

    changes: dict[str, str | bool] = {}
    if req.role is not None:
        user.role = req.role.value
        changes["role"] = req.role.value
    if req.is_active is not None:
        user.is_active = req.is_active
        changes["is_active"] = req.is_active
    if req.password is not None:
        user.password_hash = hash_password(req.password)
        changes["password"] = "[CHANGED]"

    await db.commit()
    await db.refresh(user)

    await record_audit_log(
        db,
        action="update_user",
        channel="web",
        user_id=current_owner.id,
        username=current_owner.username,
        target=user.username,
        payload=changes,
        result="success",
        ip_address=ip,
    )
    return user_to_response(user)


@router.delete("/users/{user_id}")
async def delete_user(
    user_id: int,
    request: Request,
    db: AsyncSession = Depends(get_db_session),
    current_owner: User = Depends(require_owner),
    _csrf: None = Depends(verify_csrf),
) -> dict[str, str]:
    ip = get_client_ip(request)
    if user_id == current_owner.id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Không thể tự xoá tài khoản của mình")

    user = await get_user_by_id(db, user_id)
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Người dùng không tồn tại")

    target_name = user.username
    await db.delete(user)
    await db.commit()

    await record_audit_log(
        db,
        action="delete_user",
        channel="web",
        user_id=current_owner.id,
        username=current_owner.username,
        target=target_name,
        result="success",
        ip_address=ip,
    )
    return {"message": f"Đã xoá người dùng {target_name}"}


@router.get("/audit-logs", response_model=dict)
async def list_audit_logs(
    action: str | None = Query(None),
    channel: str | None = Query(None),
    username: str | None = Query(None),
    page: int = Query(1, ge=1),
    limit: int = Query(50, ge=1, le=200),
    db: AsyncSession = Depends(get_db_session),
    _owner: User = Depends(require_owner),
) -> dict:
    stmt = select(AuditLog)
    count_stmt = select(func.count(AuditLog.id))

    if action:
        stmt = stmt.where(AuditLog.action == action)
        count_stmt = count_stmt.where(AuditLog.action == action)
    if channel:
        stmt = stmt.where(AuditLog.channel == channel)
        count_stmt = count_stmt.where(AuditLog.channel == channel)
    if username:
        stmt = stmt.where(AuditLog.username == username)
        count_stmt = count_stmt.where(AuditLog.username == username)

    total = (await db.execute(count_stmt)).scalar() or 0
    stmt = stmt.order_by(desc(AuditLog.id)).offset((page - 1) * limit).limit(limit)
    res = await db.execute(stmt)
    logs = res.scalars().all()

    items = [
        AuditLogResponse(
            id=log.id,
            user_id=log.user_id,
            username=log.username,
            channel=log.channel,
            action=log.action,
            target=log.target,
            payload=log.payload,
            result=log.result,
            error_detail=log.error_detail,
            ip_address=log.ip_address,
            created_at=log.created_at,
        )
        for log in logs
    ]

    return {
        "items": items,
        "total": total,
        "page": page,
        "limit": limit,
    }
