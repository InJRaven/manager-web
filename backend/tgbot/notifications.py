import asyncio
from datetime import datetime, timezone
from typing import Any
from aiogram import Bot
from sqlalchemy import select

from core.canva_client import canva_client
from core.config import get_settings
from core.database import async_session_factory
from core.models import User, UserRole

settings = get_settings()

FAILURE_REASON_VI = {
    "already_member": "Tài khoản đã là thành viên trong team này",
    "email_active": "Email này đang có lời mời hoạt động khác",
    "max_attempts": "Đã vượt quá số lần thử tối đa",
    "worker_error": "Lỗi tiến trình xử lý lời mời",
    "session_error": "Lỗi phiên đăng nhập Canva",
    "manual_intervention": "Cần can thiệp thủ công từ quản trị viên",
    "order_busy": "Đơn hàng đang trong một tiến trình xử lý khác",
}


def mask_email(email: str | None) -> str:
    if not email or "@" not in email:
        return email or "N/A"
    local, domain = email.split("@", 1)
    if len(local) <= 2:
        masked_local = local[0] + "*"
    else:
        masked_local = local[0] + "*" * (len(local) - 2) + local[-1]
    return f"{masked_local}@{domain}"


async def get_authorized_telegram_chat_ids(min_role: UserRole = UserRole.VIEWER) -> list[int]:
    role_weights = {
        UserRole.OWNER.value: 3,
        UserRole.OPERATOR.value: 2,
        UserRole.VIEWER.value: 1,
    }
    min_weight = role_weights.get(min_role.value, 1)

    async with async_session_factory() as db:
        stmt = (
            select(User.telegram_user_id, User.role)
            .where(User.telegram_user_id.is_not(None), User.is_active == True)  # noqa: E712
        )
        res = await db.execute(stmt)
        rows = res.all()

        chat_ids = []
        for tg_id, role in rows:
            if tg_id and role_weights.get(role, 0) >= min_weight:
                chat_ids.append(tg_id)

        # Include static bootstrap owner IDs if configured
        for oid in settings.telegram_owner_id_list:
            if oid not in chat_ids:
                chat_ids.append(oid)

        return chat_ids


async def format_event_notification(envelope: dict[str, Any]) -> str | None:
    event_type = envelope.get("type")
    email = envelope.get("email")
    masked = mask_email(email)
    order_code = envelope.get("order_code") or "N/A"
    team_ref = envelope.get("team_ref") or "N/A"
    expires_at = envelope.get("expires_at") or "Vĩnh viễn"
    detail = envelope.get("detail") or {}

    if event_type == "invite.joined":
        return (
            f"✅ <b>Khách đã tham gia Team Canva</b>\n"
            f"• Email: <code>{masked}</code>\n"
            f"• Team: <b>{team_ref}</b>\n"
            f"• Mã đơn: <code>{order_code}</code>\n"
            f"• Hạn dùng: <code>{expires_at}</code>"
        )
    elif event_type == "invite.failed":
        raw_reason = detail.get("reason", "worker_error")
        vi_reason = FAILURE_REASON_VI.get(raw_reason, raw_reason)
        return (
            f"❌ <b>Gửi lời mời thất bại</b>\n"
            f"• Mã đơn: <code>{order_code}</code>\n"
            f"• Email: <code>{masked}</code>\n"
            f"• Lý do: <b>{vi_reason}</b>\n"
            f"• Chi tiết: {detail.get('message', 'Không có')}"
        )
    elif event_type in ("invite.expired", "invite.vanished"):
        action_name = "hết hạn lời mời" if event_type == "invite.expired" else "lời mời bị biến mất/thu hồi"
        return (
            f"⚠️ <b>Đơn {action_name}</b>\n"
            f"• Mã đơn: <code>{order_code}</code>\n"
            f"• Email: <code>{masked}</code>\n"
            f"• Team: {team_ref}"
        )
    elif event_type == "invite.waiting_capacity":
        return (
            f"⚠️ <b>Hết ghế khả dụng (Waiting Capacity)</b>\n"
            f"• Mã đơn: <code>{order_code}</code>\n"
            f"• Email: <code>{masked}</code>\n"
            f"• Hệ thống đang chờ bổ sung ghế trống để xử lý tiếp."
        )
    elif event_type == "membership.closed":
        return (
            f"ℹ️ <b>Thành viên đã bị kick do hết hạn</b>\n"
            f"• Email: <code>{masked}</code>\n"
            f"• Team: {team_ref}"
        )
    elif event_type == "inventory.changed":
        available = detail.get("available", 0)
        if available <= settings.LOW_STOCK_THRESHOLD:
            return (
                f"🚨 <b>CẢNH BÁO SẮP HẾT GHẾ CANVA!</b>\n"
                f"• Số ghế trống hiện tại: <b>{available}</b> (ngưỡng: {settings.LOW_STOCK_THRESHOLD})\n"
                f"• Vui lòng import thêm cookie tài khoản Canva để tiếp tục cấp đơn."
            )
        return None
    elif event_type == "admin.alert":
        return (
            f"🚨 <b>THÔNG BÁO KHẨN TỪ HỆ THỐNG</b>\n"
            f"• Nội dung: {detail.get('message', 'Cảnh báo quản trị')}\n"
            f"• Dữ liệu: <code>{detail}</code>"
        )
    return None


async def send_event_telegram_alert(bot: Bot, envelope: dict[str, Any]):
    text = await format_event_notification(envelope)
    if not text:
        return

    chat_ids = await get_authorized_telegram_chat_ids(UserRole.VIEWER)
    for cid in chat_ids:
        try:
            await bot.send_message(chat_id=cid, text=text, parse_mode="HTML")
        except Exception:
            pass
