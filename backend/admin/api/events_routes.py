import asyncio
import json
from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request, status
from fastapi.responses import StreamingResponse
from sqlalchemy import desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from admin.dependencies import require_viewer
from core.config import get_settings
from core.database import get_db_session
from core.events import (
    SSE_SUBSCRIBERS,
    process_and_save_event,
    verify_webhook_signature,
)
from core.models import CanvaEvent, User

settings = get_settings()
router = APIRouter(tags=["events"])


# ==================== Internal Webhook (from vhps-canva-worker) ====================
@router.post("/internal/canva/events")
async def receive_canva_event_webhook(
    request: Request,
    x_timestamp: str | None = Header(None, alias="X-Timestamp"),
    x_nonce: str | None = Header(None, alias="X-Nonce"),
    x_signature: str | None = Header(None, alias="X-Signature"),
    db: AsyncSession = Depends(get_db_session),
) -> dict[str, str]:
    # Read raw body bytes before parsing JSON
    raw_body = await request.body()
    raw_target = request.url.path
    if request.url.query:
        raw_target += f"?{request.url.query}"

    # Verify HMAC signature
    is_valid, reason = verify_webhook_signature(
        secret=settings.CANVA_EVENT_SECRET,
        ts_str=x_timestamp,
        nonce=x_nonce,
        signature=x_signature,
        method=request.method,
        raw_target=raw_target,
        raw_body=raw_body,
    )
    if not is_valid:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Xác thực Webhook thất bại: {reason}",
        )

    try:
        envelope = json.loads(raw_body)
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Payload không phải là JSON hợp lệ",
        )

    event_record, is_new = await process_and_save_event(db, envelope)
    return {
        "status": "ok",
        "event_id": event_record.event_id,
        "is_new": str(is_new).lower(),
    }


# ==================== SSE Stream for WebUI ====================
@router.get("/api/stream")
async def event_stream(
    request: Request,
    _user: User = Depends(require_viewer),
):
    queue: asyncio.Queue = asyncio.Queue()
    SSE_SUBSCRIBERS.add(queue)

    async def event_generator():
        try:
            # Initial connect message
            yield "event: connected\ndata: {\"status\": \"connected\"}\n\n"
            while True:
                # Check client disconnected
                if await request.is_disconnected():
                    break
                try:
                    # Wait for next event with 15s timeout for heartbeat
                    data = await asyncio.wait_for(queue.get(), timeout=15.0)
                    yield f"event: canva_event\ndata: {data}\n\n"
                except asyncio.TimeoutError:
                    # Heartbeat comment to keep connection alive
                    yield ": ping\n\n"
        finally:
            SSE_SUBSCRIBERS.discard(queue)

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


# ==================== Events Log Query ====================
@router.get("/api/events")
async def get_events_log(
    type: str | None = Query(None),
    order_code: str | None = Query(None),
    page: int = Query(1, ge=1),
    limit: int = Query(50, ge=1, le=200),
    db: AsyncSession = Depends(get_db_session),
    _user: User = Depends(require_viewer),
) -> dict:
    stmt = select(CanvaEvent)
    count_stmt = select(func.count(CanvaEvent.id))

    if type:
        stmt = stmt.where(CanvaEvent.type == type)
        count_stmt = count_stmt.where(CanvaEvent.type == type)
    if order_code:
        stmt = stmt.where(CanvaEvent.order_code == order_code)
        count_stmt = count_stmt.where(CanvaEvent.order_code == order_code)

    total = (await db.execute(count_stmt)).scalar() or 0
    stmt = stmt.order_by(desc(CanvaEvent.id)).offset((page - 1) * limit).limit(limit)
    res = await db.execute(stmt)
    records = res.scalars().all()

    items = []
    for r in records:
        try:
            parsed = json.loads(r.raw_envelope)
        except Exception:
            parsed = {
                "event_id": r.event_id,
                "type": r.type,
                "order_code": r.order_code,
                "email": r.email,
                "received_at": r.received_at.isoformat(),
            }
        items.append(parsed)

    return {
        "items": items,
        "total": total,
        "page": page,
        "limit": limit,
    }
