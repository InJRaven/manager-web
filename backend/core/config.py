from functools import lru_cache
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Canva Service
    CANVA_API_URL: str = "http://vhps-canva-api:8080/v1"
    CANVA_API_SECRET: str = ""
    CANVA_EVENT_SECRET: str = ""
    CANVA_DEFAULT_POOL: str = "canva_default"

    # Admin BFF & DB
    ADMIN_SESSION_SECRET: str = "super-secret-session-key-change-in-production"
    ADMIN_DB_PATH: str = "data/admin.db"
    ADMIN_TIMEZONE: str = "Asia/Ho_Chi_Minh"

    # Telegram
    TELEGRAM_BOT_TOKEN: str = ""
    TELEGRAM_OWNER_IDS: str = ""  # e.g. "12345678,87654321"

    # Operations & Events
    LOW_STOCK_THRESHOLD: int = 3
    EVENT_POLL_SECONDS: int = 60

    # Cookie & Security
    SESSION_COOKIE_NAME: str = "vhps_admin_session"
    CSRF_COOKIE_NAME: str = "vhps_admin_csrf"
    SESSION_SLIDING_HOURS: int = 12

    # Rate Limiting
    MAX_FAILED_LOGINS: int = 5
    FAILED_LOGIN_WINDOW_MINUTES: int = 15

    @property
    def telegram_owner_id_list(self) -> list[int]:
        ids: list[int] = []
        for raw in self.TELEGRAM_OWNER_IDS.split(","):
            raw_s = raw.strip()
            if raw_s.isdigit():
                ids.append(int(raw_s))
        return ids

    @property
    def sqlite_url(self) -> str:
        db_path = Path(self.ADMIN_DB_PATH)
        db_path.parent.mkdir(parents=True, exist_ok=True)
        return f"sqlite+aiosqlite:///{db_path.as_posix()}"


@lru_cache
def get_settings() -> Settings:
    return Settings()
