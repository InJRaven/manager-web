import argparse
import asyncio
import getpass
import sys
from pathlib import Path

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

# Add backend directory to sys.path
backend_dir = Path(__file__).resolve().parent.parent
if str(backend_dir) not in sys.path:
    sys.path.insert(0, str(backend_dir))

from core.auth import create_user, get_user_by_username
from core.database import Base, async_session_factory, engine


async def init_db():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    print("✅ Đã khởi tạo cơ sở dữ liệu SQLite thành công.")


async def cli_create_user(username: str, role: str, password: str | None = None):
    await init_db()

    if not username:
        username = input("Nhập tên đăng nhập: ").strip()

    if not password:
        password = getpass.getpass("Nhập mật khẩu (tối thiểu 8 ký tự): ")
        password_confirm = getpass.getpass("Nhập lại mật khẩu để xác nhận: ")
        if password != password_confirm:
            print("❌ Mật khẩu xác nhận không khớp!")
            sys.exit(1)

    async with async_session_factory() as db:
        existing = await get_user_by_username(db, username)
        if existing:
            print(f"❌ Người dùng '{username}' đã tồn tại trong hệ thống!")
            sys.exit(1)

        user = await create_user(
            db,
            username=username,
            password=password,
            role=role,
            is_active=True,
        )
        print(f"✅ Đã tạo tài khoản thành công: username='{user.username}', role='{user.role}' (id={user.id})")


def main():
    parser = argparse.ArgumentParser(description="VHPS Canva Admin CLI")
    subparsers = parser.add_subparsers(dest="command", required=True)

    subparsers.add_parser("init-db", help="Khởi tạo cơ sở dữ liệu SQLite")

    create_user_parser = subparsers.add_parser("create-user", help="Tạo tài khoản quản trị mới")
    create_user_parser.add_argument("--username", "-u", type=str, help="Tên đăng nhập")
    create_user_parser.add_argument("--password", "-p", type=str, help="Mật khẩu (bỏ trống để nhập ẩn)")
    create_user_parser.add_argument(
        "--role",
        "-r",
        type=str,
        default="owner",
        choices=["owner", "operator", "viewer"],
        help="Vai trò của tài khoản (mặc định: owner)",
    )

    args = parser.parse_args()

    if args.command == "init-db":
        asyncio.run(init_db())
    elif args.command == "create-user":
        asyncio.run(cli_create_user(args.username, args.role, args.password))


if __name__ == "__main__":
    main()
