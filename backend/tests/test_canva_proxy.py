import json
import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient, Response

import sys
from pathlib import Path
backend_dir = Path(__file__).resolve().parent.parent
if str(backend_dir) not in sys.path:
    sys.path.insert(0, str(backend_dir))

from admin.main import app
from core.database import Base, engine, async_session_factory
from core.auth import create_user
from core.models import UserRole
from core.canva_client import canva_client


@pytest_asyncio.fixture(autouse=True)
async def setup_test_db():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
        await conn.run_sync(Base.metadata.create_all)

    async with async_session_factory() as db:
        await create_user(db, "owner1", "Password@123", role=UserRole.OWNER.value)
        await create_user(db, "operator1", "Password@123", role=UserRole.OPERATOR.value)
        await create_user(db, "viewer1", "Password@123", role=UserRole.VIEWER.value)

    yield


@pytest.mark.asyncio
async def test_canva_proxy_endpoints(monkeypatch):
    # Mock canva_client._request method
    async def mock_request(self, method, path, **kwargs):
        if method == "GET" and path == "/health":
            return {"status": "ok", "stock": {"available_seats": 42}}
        elif method == "GET" and path == "/invites":
            params = kwargs.get("params", {})
            reveal = params.get("reveal") == "true"
            return [
                {
                    "order_code": "ORD-1",
                    "email": "real@example.com" if reveal else "r***@example.com",
                    "status": "queued",
                }
            ]
        elif method == "POST" and path == "/invites":
            json_body = kwargs.get("json", {})
            return {
                "status": "queued",
                "service_accepted_at": "2026-11-01T04:00:00Z",
                "accepted_revision": 1,
                "wait_reason": None,
                "subscription_days": json_body.get("subscription_days"),
            }
        elif method == "POST" and path == "/sessions/import-form":
            return {"account_id": "acc_123", "status": "ok"}
        return {}

    monkeypatch.setattr(canva_client, "_request", mock_request.__get__(canva_client))

    transport = ASGITransport(app=app)

    # 1. Viewer views invites -> reveal=false
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        await ac.post("/api/auth/login", json={"username": "viewer1", "password": "Password@123"})
        res = await ac.get("/api/canva/invites")
        assert res.status_code == 200
        invites = res.json()
        assert invites[0]["email"] == "r***@example.com"

        # Viewer tries to create invite -> 403 Forbidden
        csrf = ac.cookies["vhps_admin_csrf"]
        res_post = await ac.post(
            "/api/canva/invites",
            json={"order_code": "ORD-1", "email": "test@gmail.com", "attempt": 1},
            headers={"X-CSRF-Token": csrf},
        )
        assert res_post.status_code == 403

    # 2. Operator views invites -> reveal=true
    async with AsyncClient(transport=transport, base_url="http://test") as ac_op:
        await ac_op.post("/api/auth/login", json={"username": "operator1", "password": "Password@123"})
        res = await ac_op.get("/api/canva/invites")
        assert res.status_code == 200
        invites = res.json()
        assert invites[0]["email"] == "real@example.com"

        # Operator can create invite
        csrf = ac_op.cookies["vhps_admin_csrf"]
        res_post = await ac_op.post(
            "/api/canva/invites",
            json={"order_code": "ORD-2", "email": "cust@gmail.com", "attempt": 1},
            headers={"X-CSRF-Token": csrf},
        )
        assert res_post.status_code == 200
        assert res_post.json()["status"] == "queued"

        # Operator tries to import cookie -> 403 Forbidden (owner only)
        res_import = await ac_op.post(
            "/api/canva/sessions/import-form",
            data={"raw_cookie": "dummy_cookie", "pool": "canva_default"},
            headers={"X-CSRF-Token": csrf},
        )
        assert res_import.status_code == 403

    # 3. Owner imports cookie -> 200 OK
    async with AsyncClient(transport=transport, base_url="http://test") as ac_owner:
        await ac_owner.post("/api/auth/login", json={"username": "owner1", "password": "Password@123"})
        csrf = ac_owner.cookies["vhps_admin_csrf"]
        res_import = await ac_owner.post(
            "/api/canva/sessions/import-form",
            data={"raw_cookie": "dummy_cookie", "pool": "canva_default", "label": "Owner Team"},
            headers={"X-CSRF-Token": csrf},
        )
        assert res_import.status_code == 200
        assert res_import.json()["account_id"] == "acc_123"
