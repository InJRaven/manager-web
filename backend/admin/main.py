import asyncio
from contextlib import asynccontextmanager
import sys
from pathlib import Path

# Add backend directory to sys.path
backend_dir = Path(__file__).resolve().parent.parent
if str(backend_dir) not in sys.path:
    sys.path.insert(0, str(backend_dir))

from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from admin.api.auth_routes import router as auth_router
from admin.api.canva_routes import router as canva_router
from admin.api.events_routes import router as events_router
from admin.api.user_routes import router as user_router
from core.config import get_settings
from core.database import Base, engine
from core.events import poll_events_cycle

settings = get_settings()


async def background_polling_worker():
    """Fallback polling worker for Canva events."""
    while True:
        try:
            await poll_events_cycle()
        except asyncio.CancelledError:
            break
        except Exception:
            pass
        await asyncio.sleep(settings.EVENT_POLL_SECONDS)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Ensure database schema is created on startup
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    # Start background polling task
    poll_task = asyncio.create_task(background_polling_worker())
    yield
    poll_task.cancel()
    try:
        await poll_task
    except asyncio.CancelledError:
        pass


app = FastAPI(
    title="vhps-canva-admin BFF",
    description="Admin Backend-For-Frontend cho dịch vụ cấp ghế Canva Pro",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:8000",
        "http://127.0.0.1:8000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/healthz", tags=["health"])
async def healthz():
    return {"status": "ok", "service": "vhps-canva-admin"}


# Register all API routers
app.include_router(auth_router)
app.include_router(user_router)
app.include_router(canva_router)
app.include_router(events_router)

# Mount frontend static files if built
static_dirs = [
    Path(__file__).resolve().parent.parent / "static",
    Path(__file__).resolve().parent.parent.parent / "dist",
]
for s_dir in static_dirs:
    if s_dir.exists() and s_dir.is_dir():
        from fastapi.staticfiles import StaticFiles
        app.mount("/", StaticFiles(directory=str(s_dir), html=True), name="static")
        break


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={
            "code": "INTERNAL_SERVER_ERROR",
            "message": "Đã xảy ra lỗi nội bộ hệ thống. Vui lòng kiểm tra nhật ký máy chủ.",
            "detail": str(exc),
        },
    )
