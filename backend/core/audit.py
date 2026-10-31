import json
from typing import Any
from sqlalchemy.ext.asyncio import AsyncSession

from core.models import AuditLog, utc_now

SENSITIVE_KEYS = {
    "password",
    "password_hash",
    "raw_cookie",
    "cookie",
    "totp_secret",
    "code",
    "secret",
    "api_secret",
    "event_secret",
}


def mask_sensitive_dict(data: Any) -> Any:
    if isinstance(data, dict):
        masked: dict[str, Any] = {}
        for k, v in data.items():
            if any(sensitive in k.lower() for sensitive in SENSITIVE_KEYS):
                masked[k] = "[REDACTED]"
            elif isinstance(v, (dict, list)):
                masked[k] = mask_sensitive_dict(v)
            else:
                masked[k] = v
        return masked
    elif isinstance(data, list):
        return [mask_sensitive_dict(item) for item in data]
    return data


async def record_audit_log(
    db: AsyncSession,
    action: str,
    channel: str = "web",
    user_id: int | None = None,
    username: str | None = None,
    target: str | None = None,
    payload: Any = None,
    result: str = "success",
    error_detail: str | None = None,
    ip_address: str | None = None,
) -> AuditLog:
    if payload is not None:
        try:
            if isinstance(payload, str):
                try:
                    parsed = json.loads(payload)
                    cleaned = mask_sensitive_dict(parsed)
                    payload_str = json.dumps(cleaned, ensure_ascii=False)
                except Exception:
                    payload_str = "[TEXT_PAYLOAD_MASKED]"
            else:
                cleaned = mask_sensitive_dict(payload)
                payload_str = json.dumps(cleaned, ensure_ascii=False)
        except Exception:
            payload_str = "{}"
    else:
        payload_str = "{}"

    log = AuditLog(
        user_id=user_id,
        username=username,
        channel=channel,
        action=action,
        target=target,
        payload=payload_str,
        result=result,
        error_detail=error_detail,
        ip_address=ip_address,
        created_at=utc_now(),
    )
    db.add(log)
    await db.commit()
    return log
