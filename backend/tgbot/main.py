import asyncio
import logging
import sys
from pathlib import Path

# Add backend directory to sys.path
backend_dir = Path(__file__).resolve().parent.parent
if str(backend_dir) not in sys.path:
    sys.path.insert(0, str(backend_dir))

from aiogram import Bot, Dispatcher
from core.config import get_settings
from tgbot.handlers import router as tg_router

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")
logger = logging.getLogger("vhps-canva-tgbot")

settings = get_settings()


async def main():
    token = settings.TELEGRAM_BOT_TOKEN.strip()
    if not token:
        logger.error("TELEGRAM_BOT_TOKEN chưa được cấu hình. Bot không thể khởi động.")
        return

    bot = Bot(token=token)
    dp = Dispatcher()
    dp.include_router(tg_router)

    logger.info("Khởi động Telegram Bot long-polling...")
    try:
        await dp.start_polling(bot)
    finally:
        await bot.session.close()


if __name__ == "__main__":
    asyncio.run(main())
