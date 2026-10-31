import asyncio
import hashlib
import hmac
import json
import time
from typing import Any
from urllib.parse import parse_qsl, quote
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from core.canva_client import canva_client
from core.config import get_settings
from core.database import async_session_factory
from core.models import CanvaEvent, SystemSetting, utc_now

settings = get_settings()

_SAFE = "-._~"
SEEN_NONCES: dict[str, float] = {}  # nonce -> timestamp
SSE_SUBSCRIBERS: set[asyncio.Queue] = set()


def canonical_target(raw_target: str) -> str:
    path, sep, query = raw_target.partition("?")
    if not sep:
        return path
    pairs = sorted(parse_qsl(query, keep_blank_values=True), key=lambda kv: (kv[0], kv[1]))
    return path + "?" + "&".join(f"{quote(k, safe=_SAFE)}={quote(v, safe=_SAFE)}" for k, v in pairs)


def sign(secret: str, ts: int, nonce: str, method: str, raw_target: str, body: bytes) -> str:
    msg = f"{ts}.{nonce}.{method.upper()}.{canonical_target(raw_target)}.{hashlib.sha256(body).hexdigest()}"
    return hmac.new(secret.encode(), msg.encode(), hashlib.sha256).hexdigest()


def verify_webhook_signature(
    secret: str,
    ts_str: str | None,
    nonce: str | None,
    signature: str | None,
    method: str,
    raw_target: str,
    raw_body: bytes,
) -> tuple[bool, str]:
    if not secret:
        return False, "CANVA_EVENT_SECRET chưa được cấu hình"
    if not ts_str or not nonce or not signature:
        return False, "Thiếu header X-Timestamp, X-Nonce hoặc X-Signature"

    try:
        ts = int(ts_str)
    except ValueError:
        return False, "X-Timestamp không hợp lệ"

    now = time.time()
    # 1. Check time window: within 300s
    if abs(now - ts) > 300:
        return False, "Timestamp vượt quá giới hạn cho phép (300s)"

    # 2. Check nonce replay
    # Clean up old nonces older than 300s
    cutoff = now - 300
    expired_nonces = [n for n, t in SEEN_NONCES.items() if t < cutoff]
    for n in expired_nonces:
        SEEN_NONCES.pop(n, None)

    if nonce in SEEN_NONCES:
        return False, "Nonce đã được sử dụng (replay attack)"
    SEEN_NONCES[nonce] = now

    # 3. Check HMAC
    expected = sign(secret, ts, nonce, method, raw_target, raw_body)
    if not hmac.compare_digest(expected, signature):
        return False, "Chữ ký HMAC không khớp"

    return True, "OK"


async def broadcast_event(event_dict: dict[str, Any]) -> None:
    data_str = json.dumps(event_dict, ensure_ascii=False)
    for q in list(SSE_SUBSCRIBERS):
        try:
            q.put_nowait(data_str)
        except Exception:
            pass


async def process_and_save_event(
    db: AsyncSession,
    envelope: dict[str, Any],
) -> tuple[CanvaEvent, bool]:
    """
    Saves event with idempotency (dedupe by event_id).
    Returns (event_record, is_new).
    """
    event_id = envelope.get("event_id")
    if not event_id:
        raise ValueError("Event thiếu event_id")

    # Check if already processed
    stmt = select(CanvaEvent).where(CanvaEvent.event_id == event_id)
    res = await db.execute(stmt)
    existing = res.scalar_one_or_none()
    if existing:
        return existing, False

    detail = envelope.get("detail")
    detail_str = json.dumps(detail, ensure_ascii=False) if detail else None
    raw_str = json.dumps(envelope, ensure_ascii=False)

    event_record = CanvaEvent(
        event_id=event_id,
        seq=envelope.get("seq"),
        type=envelope.get("type", "unknown"),
        order_code=envelope.get("order_code"),
        attempt=envelope.get("attempt"),
        email=envelope.get("email"),
        pool=envelope.get("pool"),
        team_ref=envelope.get("team_ref"),
        expires_at=envelope.get("expires_at"),
        hold_deadline_at=envelope.get("hold_deadline_at"),
        detail=detail_str,
        raw_envelope=raw_str,
        received_at=utc_now(),
    )
    db.add(event_record)
    await db.commit()
    await db.refresh(event_record)

    # Broadcast to SSE clients
    await broadcast_event(envelope)
    return event_record, True


async def get_event_cursor(db: AsyncSession) -> int:
    stmt = select(SystemSetting).where(SystemSetting.key == "event_cursor")
    res = await db.execute(stmt)
    setting = res.scalar_one_or_none()
    if setting and setting.value.isdigit():
        return int(setting.value)
    return 0


async def update_event_cursor(db: AsyncSession, last_seq: int) -> None:
    stmt = select(SystemSetting).where(SystemSetting.key == "event_cursor")
    res = await db.execute(stmt)
    setting = res.scalar_one_or_none()
    if setting:
        setting.value = str(last_seq)
        setting.updated_at = utc_now()
    else:
        setting = SystemSetting(key="event_cursor", value=str(last_seq), updated_at=utc_now())
        db.add(setting)
    await db.commit()


async def poll_events_cycle():
    """Single polling cycle for fallback event sync."""
    async with async_session_factory() as db:
        try:
            cursor = await get_event_cursor(db)
            data = await canva_client.get_events(after=cursor, limit=100, ack_seq=cursor)
            events = data.get("events", []) if isinstance(data, dict) else []

            max_seq = cursor
            for item in events:
                seq = item.get("seq")
                if seq and seq > max_seq:
                    max_seq = seq
                await process_and_save_event(db, item)

            if max_seq > cursor:
                await update_event_cursor(db, max_seq)
        except Exception:
            pass  # Service might be restarting or idle
