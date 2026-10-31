import json
import time
import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient

import sys
from pathlib import Path
backend_dir = Path(__file__).resolve().parent.parent
if str(backend_dir) not in sys.path:
    sys.path.insert(0, str(backend_dir))

from admin.main import app
from core.database import Base, engine
from core.events import sign
from core.config import get_settings

settings = get_settings()
TEST_SECRET = "test_event_secret_123456"
settings.CANVA_EVENT_SECRET = TEST_SECRET


@pytest_asyncio.fixture(autouse=True)
async def setup_test_db():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
        await conn.run_sync(Base.metadata.create_all)
    yield


@pytest.mark.asyncio
async def test_webhook_hmac_and_deduplication():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        event_payload = {
            "seq": 101,
            "event_id": "evt_unique_12345",
            "type": "invite.joined",
            "order_code": "ORD-CANVA-999",
            "attempt": 1,
            "email": "customer@example.com",
            "pool": "canva_default",
            "team_ref": "team_abc",
            "expires_at": "2026-12-01T00:00:00Z",
            "hold_deadline_at": None,
            "detail": {"seat": 1},
            "at": "2026-11-01T04:00:00Z",
        }
        body_bytes = json.dumps(event_payload).encode()
        ts = int(time.time())
        nonce = "nonce_random_abc_1"
        target = "/internal/canva/events"
        sig = sign(TEST_SECRET, ts, nonce, "POST", target, body_bytes)

        # 1. Valid signature -> 200 OK
        headers = {
            "X-Timestamp": str(ts),
            "X-Nonce": nonce,
            "X-Signature": sig,
            "Content-Type": "application/json",
        }
        res = await ac.post(target, content=body_bytes, headers=headers)
        assert res.status_code == 200
        data = res.json()
        assert data["status"] == "ok"
        assert data["is_new"] == "true"

        # 2. Duplicate event_id with new nonce -> 200 OK but is_new is false
        nonce2 = "nonce_random_abc_2"
        sig2 = sign(TEST_SECRET, ts, nonce2, "POST", target, body_bytes)
        headers2 = {
            "X-Timestamp": str(ts),
            "X-Nonce": nonce2,
            "X-Signature": sig2,
            "Content-Type": "application/json",
        }
        res2 = await ac.post(target, content=body_bytes, headers=headers2)
        assert res2.status_code == 200
        assert res2.json()["is_new"] == "false"

        # 3. Invalid signature -> 401 Unauthorized
        headers_bad = {
            "X-Timestamp": str(ts),
            "X-Nonce": "nonce_3",
            "X-Signature": "invalid_hex_signature",
            "Content-Type": "application/json",
        }
        res_bad = await ac.post(target, content=body_bytes, headers=headers_bad)
        assert res_bad.status_code == 401

        # 4. Expired timestamp (> 300s skew) -> 401 Unauthorized
        old_ts = ts - 400
        nonce_old = "nonce_4"
        sig_old = sign(TEST_SECRET, old_ts, nonce_old, "POST", target, body_bytes)
        headers_old = {
            "X-Timestamp": str(old_ts),
            "X-Nonce": nonce_old,
            "X-Signature": sig_old,
            "Content-Type": "application/json",
        }
        res_old = await ac.post(target, content=body_bytes, headers=headers_old)
        assert res_old.status_code == 401
