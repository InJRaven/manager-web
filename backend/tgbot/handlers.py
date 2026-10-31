from datetime import datetime, timezone
import json
from aiogram import F, Router
from aiogram.filters import Command
from aiogram.types import CallbackQuery, InlineKeyboardButton, InlineKeyboardMarkup, Message
from sqlalchemy import select

from core.audit import record_audit_log
from core.canva_client import CanvaClientError, canva_client
from core.config import get_settings
from core.database import async_session_factory
from core.models import TelegramLink, User, UserRole, utc_now

settings = get_settings()
router = Router()

ROLE_HIERARCHY = {
    UserRole.OWNER.value: 3,
    UserRole.OPERATOR.value: 2,
    UserRole.VIEWER.value: 1,
}

PENDING_ACTIONS: dict[str, dict] = {}


async def get_tg_user(telegram_id: int) -> User | None:
    # Check if configured as static bootstrap owner
    if telegram_id in settings.telegram_owner_id_list:
        # Check if DB user exists or return virtual/existing
        async with async_session_factory() as db:
            stmt = select(User).where(User.telegram_user_id == telegram_id)
            res = await db.execute(stmt)
            u = res.scalar_one_or_none()
            if u:
                return u
            # Bootstrap user object with owner role
            dummy_owner = User(
                id=0,
                username=f"tg_owner_{telegram_id}",
                password_hash="",
                role=UserRole.OWNER.value,
                telegram_user_id=telegram_id,
                is_active=True,
            )
            return dummy_owner

    async with async_session_factory() as db:
        stmt = select(User).where(User.telegram_user_id == telegram_id, User.is_active == True)  # noqa: E712
        res = await db.execute(stmt)
        return res.scalar_one_or_none()


def check_tg_permission(user: User | None, min_role: UserRole) -> bool:
    if not user:
        return False
    user_weight = ROLE_HIERARCHY.get(user.role, 0)
    req_weight = ROLE_HIERARCHY.get(min_role.value, 999)
    return user_weight >= req_weight


# ==================== Start & Help ====================
@router.message(Command("start"))
@router.message(Command("help"))
async def cmd_help(message: Message):
    user = await get_tg_user(message.from_user.id)
    if not user:
        await message.reply(
            "⚠️ Bạn chưa liên kết tài khoản quản trị.\n"
            "Hãy đăng nhập vào WebUI, vào mục Cài đặt -> Tạo mã liên kết Telegram, sau đó gửi:\n"
            "<code>/link &lt;MÃ_6_SỐ&gt;</code>",
            parse_mode="HTML",
        )
        return

    text = (
        f"👋 Xin chào <b>{user.username}</b> (Quyền: <code>{user.role}</code>)!\n\n"
        "<b>Các lệnh tra cứu (Viewer+):</b>\n"
        "• <code>/status</code>: Tổng quan hệ thống & ghế trống\n"
        "• <code>/stock [pool]</code>: Kiểm tra số ghế trống\n"
        "• <code>/teams</code>: Danh sách team & trạng thái\n"
        "• <code>/team &lt;id&gt;</code>: Xem roster & thao tác team\n"
        "• <code>/order &lt;mã_đơn&gt;</code>: Chi tiết đơn hàng\n"
        "• <code>/expiring [ngày]</code>: Danh sách thành viên sắp hết hạn\n\n"
    )
    if check_tg_permission(user, UserRole.OPERATOR):
        text += (
            "<b>Các lệnh thao tác (Operator+):</b>\n"
            "• <code>/find &lt;email&gt;</code>: Tìm đơn/thành viên theo email\n"
            "• <code>/invite &lt;email&gt; [ngày] [mã_đơn]</code>: Cấp ghế ngay\n"
            "• <code>/extend &lt;mã_đơn&gt; &lt;ngày&gt;</code>: Gia hạn đơn\n"
            "• <code>/cancel &lt;mã_đơn&gt;</code>: Huỷ đơn\n"
            "• <code>/kick &lt;team_id&gt; &lt;email&gt;</code>: Kick thành viên\n"
            "• <code>/sweep</code>: Quét và kick thành viên đã hết hạn\n"
            "• <code>/scan [team_id|all]</code>: Quét cập nhật danh sách team\n"
            "• <code>/pause &lt;team_id&gt; [lý do]</code>: Tạm dừng bán team\n"
            "• <code>/resume &lt;team_id&gt;</code>: Mở bán lại team\n"
        )
    await message.reply(text, parse_mode="HTML")


# ==================== Link Account ====================
@router.message(Command("link"))
async def cmd_link(message: Message):
    args = message.text.split(maxsplit=1)
    if len(args) < 2:
        await message.reply("Cú pháp: <code>/link &lt;MÃ_6_SỐ&gt;</code>", parse_mode="HTML")
        return

    code = args[1].strip()
    async with async_session_factory() as db:
        stmt = select(TelegramLink).where(
            TelegramLink.code == code,
            TelegramLink.used == False,  # noqa: E712
            TelegramLink.expires_at >= utc_now(),
        )
        res = await db.execute(stmt)
        link = res.scalar_one_or_none()

        if not link:
            await message.reply("❌ Mã liên kết không hợp lệ hoặc đã hết hạn!")
            return

        stmt_user = select(User).where(User.id == link.user_id)
        user = (await db.execute(stmt_user)).scalar_one_or_none()
        if not user:
            await message.reply("❌ Không tìm thấy người dùng tương ứng.")
            return

        user.telegram_user_id = message.from_user.id
        link.used = True
        await db.commit()

        await record_audit_log(
            db,
            action="link_telegram_account",
            channel="telegram",
            user_id=user.id,
            username=user.username,
            target=str(message.from_user.id),
            result="success",
        )

        await message.reply(
            f"✅ Liên kết thành công với tài khoản <b>{user.username}</b> (Quyền: <code>{user.role}</code>)!",
            parse_mode="HTML",
        )


# ==================== Status & Stock ====================
@router.message(Command("status"))
async def cmd_status(message: Message):
    user = await get_tg_user(message.from_user.id)
    if not check_tg_permission(user, UserRole.VIEWER):
        return

    try:
        health = await canva_client.get_health()
        stock = await canva_client.get_stock()
        avail = stock.get("available", 0) if isinstance(stock, dict) else 0

        db_info = health.get("database", {}) if isinstance(health, dict) else {}
        itoken_info = health.get("itoken_service", {}) if isinstance(health, dict) else {}

        text = (
            f"📊 <b>TRẠNG THÁI HỆ THỐNG CANVA</b>\n\n"
            f"• Sức khoẻ API: <b>{health.get('status', 'N/A').upper()}</b>\n"
            f"• Ghế khả dụng: <b>{avail}</b> ghế\n"
            f"• Tài khoản: {db_info.get('accounts_healthy', 0)}/{db_info.get('accounts_total', 0)} healthy\n"
            f"• Teams: {db_info.get('teams_sellable', 0)}/{db_info.get('teams_total', 0)} đang bán\n"
            f"• Đơn đang đợi (Queued): {db_info.get('active_invites_queued', 0)}\n"
            f"• Đơn đã mời (Invited): {db_info.get('active_invites_invited', 0)}\n"
            f"• Dịch vụ iToken: {itoken_info.get('status', 'N/A')}\n"
        )
        await message.reply(text, parse_mode="HTML")
    except CanvaClientError as e:
        await message.reply(f"❌ Lỗi gọi Canva API: {e.message}")


@router.message(Command("stock"))
async def cmd_stock(message: Message):
    user = await get_tg_user(message.from_user.id)
    if not check_tg_permission(user, UserRole.VIEWER):
        return

    args = message.text.split(maxsplit=1)
    pool = args[1].strip() if len(args) > 1 else "canva_default"
    try:
        stock = await canva_client.get_stock(pool=pool)
        avail = stock.get("available", 0) if isinstance(stock, dict) else 0
        await message.reply(
            f"📦 <b>Tồn kho (Pool: <code>{pool}</code>):</b>\n• Số ghế trống: <b>{avail}</b>",
            parse_mode="HTML",
        )
    except CanvaClientError as e:
        await message.reply(f"❌ Lỗi: {e.message}")


# ==================== Teams ====================
@router.message(Command("teams"))
async def cmd_teams(message: Message):
    user = await get_tg_user(message.from_user.id)
    if not check_tg_permission(user, UserRole.VIEWER):
        return

    try:
        teams = await canva_client.get_teams(include_inactive=True)
        if not teams or not isinstance(teams, list):
            await message.reply("Không có team nào trong hệ thống.")
            return

        lines = ["👥 <b>DANH SÁCH TEAMS CANVA:</b>\n"]
        for t in teams[:15]:
            status_icon = "🟢" if (t.get("health") == "ok" and not t.get("ops_paused")) else "🔴"
            used = t.get("active_members_count", 0)
            cap = t.get("capacity_detected", 50)
            t_id = t.get("id") or t.get("team_id")
            lines.append(f"{status_icon} <code>{t_id}</code> | <b>{t.get('team_name')}</b>: {used}/{cap} ghế")

        await message.reply("\n".join(lines), parse_mode="HTML")
    except CanvaClientError as e:
        await message.reply(f"❌ Lỗi: {e.message}")


# ==================== Expire Sweep ====================
@router.message(Command("sweep"))
async def cmd_sweep(message: Message):
    user = await get_tg_user(message.from_user.id)
    if not check_tg_permission(user, UserRole.OPERATOR):
        return

    action_id = f"sweep_{message.message_id}"
    PENDING_ACTIONS[action_id] = {
        "action": "sweep",
        "user_id": user.id,
        "username": user.username,
    }

    keyboard = InlineKeyboardMarkup(
        inline_keyboard=[
            [
                InlineKeyboardButton(text="✅ Xác nhận chạy Sweep", callback_data=f"confirm:{action_id}"),
                InlineKeyboardButton(text="❌ Huỷ", callback_data=f"cancel:{action_id}"),
            ]
        ]
    )
    await message.reply(
        "⚠️ <b>Xác nhận Expire Sweep</b>:\n"
        "Hệ thống sẽ quét và tự động kick toàn bộ thành viên Canva đã quá hạn. Bạn có chắc chắn muốn chạy ngay?",
        reply_markup=keyboard,
        parse_mode="HTML",
    )


# ==================== Callback Handlers ====================
@router.callback_query(F.data.startswith("confirm:"))
async def handle_confirm_callback(callback: CallbackQuery):
    action_id = callback.data.split("confirm:", 1)[1]
    pending = PENDING_ACTIONS.pop(action_id, None)

    if not pending:
        await callback.answer("Yêu cầu đã hết hạn hoặc không tồn tại.", show_alert=True)
        return

    user = await get_tg_user(callback.from_user.id)
    if not check_tg_permission(user, UserRole.OPERATOR):
        await callback.answer("Bạn không có quyền thực hiện hành động này.", show_alert=True)
        return

    action_type = pending["action"]
    if action_type == "sweep":
        try:
            await canva_client.trigger_expire_sweep()
            async with async_session_factory() as db:
                await record_audit_log(
                    db,
                    action="expire_sweep",
                    channel="telegram",
                    user_id=user.id,
                    username=user.username,
                    result="success",
                )
            await callback.message.edit_text("✅ Đã kích hoạt quét và xử lý thành viên hết hạn (Expire Sweep) thành công!")
        except Exception as e:
            await callback.message.edit_text(f"❌ Quá trình chạy thất bại: {e}")

    await callback.answer()


@router.callback_query(F.data.startswith("cancel:"))
async def handle_cancel_callback(callback: CallbackQuery):
    action_id = callback.data.split("cancel:", 1)[1]
    PENDING_ACTIONS.pop(action_id, None)
    await callback.message.edit_text("❌ Đã huỷ thao tác.")
    await callback.answer()
