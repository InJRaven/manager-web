from typing import Any
from fastapi import APIRouter, Depends, Form, HTTPException, Query, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from admin.dependencies import (
    get_client_ip,
    require_operator,
    require_owner,
    require_viewer,
    verify_csrf,
)
from core.audit import record_audit_log
from core.canva_client import CanvaClientError, canva_client
from core.database import get_db_session
from core.models import User, UserRole

router = APIRouter(prefix="/api/canva", tags=["canva"])


def handle_client_error(e: CanvaClientError):
    raise HTTPException(status_code=e.status_code, detail=e.detail or e.message)


# ==================== Health & Stock ====================
@router.get("/health")
async def get_health(
    pool: str = "canva_default",
    check_itoken: bool = True,
    _user: User = Depends(require_viewer),
) -> Any:
    try:
        return await canva_client.get_health(pool=pool, check_itoken=check_itoken)
    except CanvaClientError as e:
        handle_client_error(e)


@router.get("/stock")
async def get_stock(
    pool: str = "canva_default",
    _user: User = Depends(require_viewer),
) -> Any:
    try:
        return await canva_client.get_stock(pool=pool)
    except CanvaClientError as e:
        handle_client_error(e)


# ==================== Sessions ====================
@router.get("/sessions")
async def get_sessions(
    _user: User = Depends(require_viewer),
) -> Any:
    try:
        return await canva_client.get_sessions()
    except CanvaClientError as e:
        handle_client_error(e)


@router.post("/sessions/import-form")
async def import_session_form(
    request: Request,
    raw_cookie: str = Form(...),
    external_team_id: str | None = Form(None),
    label: str | None = Form(None),
    owner_email: str | None = Form(None),
    owner_name: str | None = Form(None),
    pool: str = Form("canva_default"),
    db: AsyncSession = Depends(get_db_session),
    current_owner: User = Depends(require_owner),
    _csrf: None = Depends(verify_csrf),
) -> Any:
    ip = get_client_ip(request)
    try:
        res = await canva_client.import_session_form(
            raw_cookie=raw_cookie,
            external_team_id=external_team_id,
            label=label,
            owner_email=owner_email,
            owner_name=owner_name,
            pool=pool,
        )
        await record_audit_log(
            db,
            action="import_canva_cookie",
            channel="web",
            user_id=current_owner.id,
            username=current_owner.username,
            target=label or owner_email or "unknown",
            payload={"pool": pool, "external_team_id": external_team_id, "label": label},
            result="success",
            ip_address=ip,
        )
        return res
    except CanvaClientError as e:
        await record_audit_log(
            db,
            action="import_canva_cookie",
            channel="web",
            user_id=current_owner.id,
            username=current_owner.username,
            target=label or owner_email or "unknown",
            payload={"pool": pool},
            result="failure",
            error_detail=str(e.detail or e.message),
            ip_address=ip,
        )
        handle_client_error(e)


@router.post("/sessions/{account_id}/pause-all-teams")
async def pause_all_teams_for_account(
    account_id: str,
    request: Request,
    db: AsyncSession = Depends(get_db_session),
    current_user: User = Depends(require_operator),
    _csrf: None = Depends(verify_csrf),
) -> Any:
    ip = get_client_ip(request)
    try:
        res = await canva_client.pause_all_teams_for_account(account_id)
        await record_audit_log(
            db,
            action="pause_all_teams_for_account",
            channel="web",
            user_id=current_user.id,
            username=current_user.username,
            target=f"account:{account_id}",
            result="success",
            ip_address=ip,
        )
        return res
    except CanvaClientError as e:
        handle_client_error(e)


# ==================== Teams & Members ====================
@router.get("/teams")
async def get_teams(
    pool: str | None = None,
    include_inactive: bool = True,
    include_roster: bool = False,
    _user: User = Depends(require_viewer),
) -> Any:
    try:
        return await canva_client.get_teams(
            pool=pool,
            include_inactive=include_inactive,
            include_roster=include_roster,
        )
    except CanvaClientError as e:
        handle_client_error(e)


@router.post("/teams")
async def create_team(
    request: Request,
    payload: dict[str, Any],
    db: AsyncSession = Depends(get_db_session),
    current_owner: User = Depends(require_owner),
    _csrf: None = Depends(verify_csrf),
) -> Any:
    ip = get_client_ip(request)
    try:
        res = await canva_client.create_team(
            account_id=payload["account_id"],
            external_team_id=payload["external_team_id"],
            team_name=payload["team_name"],
            pool=payload.get("pool", "canva_default"),
            capacity_detected=payload.get("capacity_detected", 50),
            sheet_enabled=payload.get("sheet_enabled", True),
        )
        await record_audit_log(
            db,
            action="create_team",
            channel="web",
            user_id=current_owner.id,
            username=current_owner.username,
            target=payload.get("team_name"),
            payload=payload,
            result="success",
            ip_address=ip,
        )
        return res
    except CanvaClientError as e:
        handle_client_error(e)


@router.post("/teams/scan-all")
async def scan_all_teams(
    request: Request,
    db: AsyncSession = Depends(get_db_session),
    current_user: User = Depends(require_operator),
    _csrf: None = Depends(verify_csrf),
) -> Any:
    ip = get_client_ip(request)
    try:
        res = await canva_client.scan_all_teams()
        await record_audit_log(
            db,
            action="scan_all_teams",
            channel="web",
            user_id=current_user.id,
            username=current_user.username,
            result="success",
            ip_address=ip,
        )
        return res
    except CanvaClientError as e:
        handle_client_error(e)


@router.post("/teams/{team_id}/scan")
async def scan_team(
    team_id: str,
    request: Request,
    db: AsyncSession = Depends(get_db_session),
    current_user: User = Depends(require_operator),
    _csrf: None = Depends(verify_csrf),
) -> Any:
    ip = get_client_ip(request)
    try:
        res = await canva_client.scan_team(team_id)
        await record_audit_log(
            db,
            action="scan_team",
            channel="web",
            user_id=current_user.id,
            username=current_user.username,
            target=f"team:{team_id}",
            result="success",
            ip_address=ip,
        )
        return res
    except CanvaClientError as e:
        handle_client_error(e)


@router.get("/teams/{team_id}/roster")
async def get_team_roster(
    team_id: str,
    _user: User = Depends(require_viewer),
) -> Any:
    try:
        return await canva_client.get_team_roster(team_id)
    except CanvaClientError as e:
        handle_client_error(e)


@router.post("/teams/{team_id}/ops-pause")
async def set_team_ops_pause(
    team_id: str,
    payload: dict[str, Any],
    request: Request,
    db: AsyncSession = Depends(get_db_session),
    current_user: User = Depends(require_operator),
    _csrf: None = Depends(verify_csrf),
) -> Any:
    ip = get_client_ip(request)
    ops_paused = payload.get("ops_paused", False)
    reason = payload.get("reason")
    try:
        res = await canva_client.set_team_ops_pause(team_id, ops_paused, reason)
        await record_audit_log(
            db,
            action="pause_team" if ops_paused else "resume_team",
            channel="web",
            user_id=current_user.id,
            username=current_user.username,
            target=f"team:{team_id}",
            payload={"reason": reason},
            result="success",
            ip_address=ip,
        )
        return res
    except CanvaClientError as e:
        handle_client_error(e)


@router.post("/teams/{team_id}/invite")
async def invite_team_member(
    team_id: str,
    payload: dict[str, Any],
    request: Request,
    db: AsyncSession = Depends(get_db_session),
    current_user: User = Depends(require_operator),
    _csrf: None = Depends(verify_csrf),
) -> Any:
    ip = get_client_ip(request)
    email = payload.get("email")
    role = payload.get("role", "B")
    days = payload.get("subscription_days")
    order_code = payload.get("order_code")

    try:
        res = await canva_client.invite_team_member(
            team_id=team_id,
            email=email,
            order_code=order_code,
            role=role,
            subscription_days=days,
        )
        await record_audit_log(
            db,
            action="team_direct_invite",
            channel="web",
            user_id=current_user.id,
            username=current_user.username,
            target=f"team:{team_id}:{email}",
            payload=payload,
            result="success",
            ip_address=ip,
        )
        return res
    except CanvaClientError as e:
        handle_client_error(e)


@router.post("/teams/{team_id}/pending/delete")
async def delete_pending_invite(
    team_id: str,
    payload: dict[str, Any],
    request: Request,
    db: AsyncSession = Depends(get_db_session),
    current_user: User = Depends(require_operator),
    _csrf: None = Depends(verify_csrf),
) -> Any:
    ip = get_client_ip(request)
    email = payload.get("email")
    try:
        res = await canva_client.delete_pending_invite(team_id, email)
        await record_audit_log(
            db,
            action="delete_pending_invite",
            channel="web",
            user_id=current_user.id,
            username=current_user.username,
            target=f"team:{team_id}:{email}",
            result="success",
            ip_address=ip,
        )
        return res
    except CanvaClientError as e:
        handle_client_error(e)


@router.post("/teams/{team_id}/members/remove")
async def remove_team_member(
    team_id: str,
    payload: dict[str, Any],
    request: Request,
    db: AsyncSession = Depends(get_db_session),
    current_user: User = Depends(require_operator),
    _csrf: None = Depends(verify_csrf),
) -> Any:
    ip = get_client_ip(request)
    email = payload.get("email")
    user_id = payload.get("user_id")
    try:
        res = await canva_client.remove_team_member(team_id, email=email, user_id=user_id)
        await record_audit_log(
            db,
            action="kick_team_member",
            channel="web",
            user_id=current_user.id,
            username=current_user.username,
            target=f"team:{team_id}:{email or user_id}",
            payload=payload,
            result="success",
            ip_address=ip,
        )
        return res
    except CanvaClientError as e:
        handle_client_error(e)


@router.post("/teams/{team_id}/members/expiration")
async def update_member_expiration(
    team_id: str,
    payload: dict[str, Any],
    request: Request,
    db: AsyncSession = Depends(get_db_session),
    current_user: User = Depends(require_operator),
    _csrf: None = Depends(verify_csrf),
) -> Any:
    ip = get_client_ip(request)
    email = payload.get("email")
    try:
        res = await canva_client.update_member_expiration(
            team_id=team_id,
            email=email,
            subscription_days=payload.get("subscription_days"),
            extend_days=payload.get("extend_days"),
            expires_at=payload.get("expires_at"),
            unlimited=payload.get("unlimited", False),
            from_joined_at=payload.get("from_joined_at", True),
        )
        await record_audit_log(
            db,
            action="update_member_expiration",
            channel="web",
            user_id=current_user.id,
            username=current_user.username,
            target=f"team:{team_id}:{email}",
            payload=payload,
            result="success",
            ip_address=ip,
        )
        return res
    except CanvaClientError as e:
        handle_client_error(e)


@router.get("/members/expiring")
async def get_expiring_members(
    within_days: int | None = Query(None),
    expired_only: bool = Query(False),
    team_id: str | None = Query(None),
    _user: User = Depends(require_viewer),
) -> Any:
    try:
        return await canva_client.get_expiring_members(
            within_days=within_days,
            expired_only=expired_only,
            team_id=team_id,
        )
    except CanvaClientError as e:
        handle_client_error(e)


@router.post("/members/expire-sweep")
async def trigger_expire_sweep(
    request: Request,
    db: AsyncSession = Depends(get_db_session),
    current_user: User = Depends(require_operator),
    _csrf: None = Depends(verify_csrf),
) -> Any:
    ip = get_client_ip(request)
    try:
        res = await canva_client.trigger_expire_sweep()
        await record_audit_log(
            db,
            action="expire_sweep",
            channel="web",
            user_id=current_user.id,
            username=current_user.username,
            result="success",
            ip_address=ip,
        )
        return res
    except CanvaClientError as e:
        handle_client_error(e)


# ==================== Invites (Đơn hàng) ====================
@router.get("/invites")
async def get_invites(
    status: str | None = Query(None),
    pool: str | None = Query(None),
    q: str | None = Query(None),
    limit: int = Query(200, ge=1, le=200),
    user: User = Depends(require_viewer),
) -> Any:
    # Reveal email only if user is operator or owner
    reveal = user.role in (UserRole.OPERATOR.value, UserRole.OWNER.value)
    try:
        return await canva_client.get_invites(
            status=status,
            pool=pool,
            q=q,
            limit=limit,
            reveal=reveal,
        )
    except CanvaClientError as e:
        handle_client_error(e)


@router.post("/invites")
async def create_invite(
    payload: dict[str, Any],
    request: Request,
    db: AsyncSession = Depends(get_db_session),
    current_user: User = Depends(require_operator),
    _csrf: None = Depends(verify_csrf),
) -> Any:
    ip = get_client_ip(request)
    order_code = payload["order_code"]
    email = payload["email"]
    attempt = payload.get("attempt", 1)
    pool = payload.get("pool", "canva_default")
    user_ref = payload.get("user_ref")
    days = payload.get("subscription_days")
    run_now = payload.get("run_immediately", False)

    try:
        res = await canva_client.create_invite(
            order_code=order_code,
            email=email,
            attempt=attempt,
            pool=pool,
            user_ref=user_ref,
            subscription_days=days,
            run_immediately=run_now,
        )
        await record_audit_log(
            db,
            action="create_invite",
            channel="web",
            user_id=current_user.id,
            username=current_user.username,
            target=order_code,
            payload=payload,
            result="success",
            ip_address=ip,
        )
        return res
    except CanvaClientError as e:
        handle_client_error(e)


@router.get("/invites/{order_code}")
async def get_invite_detail(
    order_code: str,
    _user: User = Depends(require_viewer),
) -> Any:
    try:
        return await canva_client.get_invite_detail(order_code)
    except CanvaClientError as e:
        handle_client_error(e)


@router.post("/invites/{order_code}/reinvite")
async def reinvite(
    order_code: str,
    payload: dict[str, Any],
    request: Request,
    db: AsyncSession = Depends(get_db_session),
    current_user: User = Depends(require_operator),
    _csrf: None = Depends(verify_csrf),
) -> Any:
    ip = get_client_ip(request)
    email = payload["email"]
    attempt = payload["attempt"]
    days = payload.get("subscription_days")

    try:
        res = await canva_client.reinvite(
            order_code=order_code,
            email=email,
            attempt=attempt,
            subscription_days=days,
        )
        await record_audit_log(
            db,
            action="reinvite",
            channel="web",
            user_id=current_user.id,
            username=current_user.username,
            target=order_code,
            payload=payload,
            result="success",
            ip_address=ip,
        )
        return res
    except CanvaClientError as e:
        handle_client_error(e)


@router.post("/invites/{order_code}/extend")
async def extend_invite(
    order_code: str,
    payload: dict[str, Any],
    request: Request,
    db: AsyncSession = Depends(get_db_session),
    current_user: User = Depends(require_operator),
    _csrf: None = Depends(verify_csrf),
) -> Any:
    ip = get_client_ip(request)
    try:
        res = await canva_client.extend_invite(
            order_code=order_code,
            extend_days=payload.get("extend_days"),
            subscription_days=payload.get("subscription_days"),
            expires_at=payload.get("expires_at"),
            unlimited=payload.get("unlimited", False),
            from_joined_at=payload.get("from_joined_at", True),
        )
        await record_audit_log(
            db,
            action="extend_invite",
            channel="web",
            user_id=current_user.id,
            username=current_user.username,
            target=order_code,
            payload=payload,
            result="success",
            ip_address=ip,
        )
        return res
    except CanvaClientError as e:
        handle_client_error(e)


@router.post("/invites/{order_code}/cancel")
async def cancel_invite(
    order_code: str,
    payload: dict[str, Any],
    request: Request,
    db: AsyncSession = Depends(get_db_session),
    current_user: User = Depends(require_operator),
    _csrf: None = Depends(verify_csrf),
) -> Any:
    ip = get_client_ip(request)
    pool = payload.get("pool", "canva_default")
    try:
        res = await canva_client.cancel_invite(order_code=order_code, pool=pool)
        await record_audit_log(
            db,
            action="cancel_invite",
            channel="web",
            user_id=current_user.id,
            username=current_user.username,
            target=order_code,
            payload=payload,
            result="success",
            ip_address=ip,
        )
        return res
    except CanvaClientError as e:
        handle_client_error(e)


@router.post("/invites/{order_code}/resolve")
async def resolve_invite(
    order_code: str,
    payload: dict[str, Any],
    request: Request,
    db: AsyncSession = Depends(get_db_session),
    current_user: User = Depends(require_operator),
    _csrf: None = Depends(verify_csrf),
) -> Any:
    ip = get_client_ip(request)
    resolution = payload["resolution"]
    note = payload.get("note")
    try:
        res = await canva_client.resolve_invite(
            order_code=order_code,
            resolution=resolution,
            note=note,
        )
        await record_audit_log(
            db,
            action="resolve_invite",
            channel="web",
            user_id=current_user.id,
            username=current_user.username,
            target=order_code,
            payload=payload,
            result="success",
            ip_address=ip,
        )
        return res
    except CanvaClientError as e:
        handle_client_error(e)
