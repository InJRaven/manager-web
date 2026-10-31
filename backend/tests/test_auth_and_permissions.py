import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient

import sys
from pathlib import Path
backend_dir = Path(__file__).resolve().parent.parent
if str(backend_dir) not in sys.path:
    sys.path.insert(0, str(backend_dir))

from admin.main import app
from core.database import Base, engine, async_session_factory
from core.auth import create_user
from core.models import UserRole


@pytest_asyncio.fixture(autouse=True)
async def setup_test_db():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
        await conn.run_sync(Base.metadata.create_all)

    # Seed test users
    async with async_session_factory() as db:
        await create_user(db, "owner1", "Password@123", role=UserRole.OWNER.value)
        await create_user(db, "operator1", "Password@123", role=UserRole.OPERATOR.value)
        await create_user(db, "viewer1", "Password@123", role=UserRole.VIEWER.value)

    yield


@pytest.mark.asyncio
async def test_healthz():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        res = await ac.get("/healthz")
        assert res.status_code == 200
        assert res.json()["status"] == "ok"


@pytest.mark.asyncio
async def test_login_success_and_me():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        res = await ac.post("/api/auth/login", json={"username": "viewer1", "password": "Password@123"})
        assert res.status_code == 200
        data = res.json()
        assert data["success"] is True
        assert data["user"]["username"] == "viewer1"

        # Check cookies
        assert "vhps_admin_session" in ac.cookies
        assert "vhps_admin_csrf" in ac.cookies

        # Call /api/auth/me
        me_res = await ac.get("/api/auth/me")
        assert me_res.status_code == 200
        assert me_res.json()["username"] == "viewer1"


@pytest.mark.asyncio
async def test_brute_force_rate_limit():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        # 5 failed attempts
        for _ in range(5):
            res = await ac.post("/api/auth/login", json={"username": "viewer1", "password": "WrongPassword"})
            assert res.status_code == 401

        # 6th attempt should be blocked with 429 Too Many Requests
        res6 = await ac.post("/api/auth/login", json={"username": "viewer1", "password": "Password@123"})
        assert res6.status_code == 429
        assert "quá 5 lần" in res6.json()["detail"]


@pytest.mark.asyncio
async def test_permissions_viewer_operator_owner():
    transport = ASGITransport(app=app)
    
    # 1. Viewer cannot access user management (owner only)
    async with AsyncClient(transport=transport, base_url="http://test") as ac_viewer:
        await ac_viewer.post("/api/auth/login", json={"username": "viewer1", "password": "Password@123"})
        res = await ac_viewer.get("/api/users")
        assert res.status_code == 403

    # 2. Operator cannot access user management (owner only)
    async with AsyncClient(transport=transport, base_url="http://test") as ac_op:
        await ac_op.post("/api/auth/login", json={"username": "operator1", "password": "Password@123"})
        res = await ac_op.get("/api/users")
        assert res.status_code == 403

    # 3. Owner can access user management
    async with AsyncClient(transport=transport, base_url="http://test") as ac_owner:
        await ac_owner.post("/api/auth/login", json={"username": "owner1", "password": "Password@123"})
        res = await ac_owner.get("/api/users")
        assert res.status_code == 200
        users = res.json()
        assert len(users) == 3
