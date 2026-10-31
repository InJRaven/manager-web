# vhps-canva-admin

Giao diện quản trị (Admin WebUI) + Telegram Bot (Admin Bot) cho hệ thống cấp ghế Canva Pro tự động (`vhps-canva-service`).

---

## 1. Kiến trúc hệ thống

```
Trình duyệt ──(cookie session)──► vhps-canva-admin (BFF + SPA :8000) ──(X-API-Key)──► vhps-canva-api:8080/v1
Telegram   ◄──(Bot API)──────────► vhps-canva-tgbot ──(gọi service layer chung)──┘
vhps-canva-worker ──(webhook HMAC)──► vhps-canva-admin :8000/internal/canva/events
```

> **Nguyên tắc cốt lõi:**
> - `vhps-canva-service` là backend chính duy nhất chứa toàn bộ nghiệp vụ Canva (lưu tài khoản, cookie, team, ghế, đơn, thành viên, hạn dùng, worker gửi invite, auto-kick, quét...).
> - `vhps-canva-admin` là **lớp mỏng (BFF)**: quản lý đăng nhập admin, phân quyền (owner/operator/viewer), ghi audit log, bảo vệ `CANVA_API_SECRET`, nhận webhook HMAC và đẩy SSE realtime lên WebUI. DB của BFF **chỉ** chứa: `users`, `sessions`, `login_attempts`, `audit_logs`, `canva_events`, `system_settings`, `telegram_links`.

---

## 2. Yêu cầu & Cấu hình môi trường

Tạo file `.env` từ `.env.example`:

```bash
cp .env.example .env
```

Các biến môi trường:
```env
CANVA_API_URL=http://vhps-canva-api:8080/v1
CANVA_API_SECRET=your_canva_api_secret_here       # Giống secret của vhps-canva-service
CANVA_EVENT_SECRET=your_canva_event_secret_here   # Giống secret của vhps-canva-service
CANVA_DEFAULT_POOL=canva_default
ADMIN_SESSION_SECRET=your_super_secret_session_key
ADMIN_DB_PATH=/app/data/admin.db
ADMIN_TIMEZONE=Asia/Ho_Chi_Minh
TELEGRAM_BOT_TOKEN=your_telegram_bot_token_here
TELEGRAM_OWNER_IDS=12345678,87654321              # ID Telegram của Owner (bootstrap)
LOW_STOCK_THRESHOLD=3
EVENT_POLL_SECONDS=60
```

---

## 3. Khởi tạo tài khoản quản trị (CLI)

Chạy lệnh CLI để tạo tài khoản `owner` ban đầu (không có trang đăng ký công khai):

```bash
# Khởi tạo DB
python backend/admin/cli.py init-db

# Tạo tài khoản Owner
python backend/admin/cli.py create-user --username admin --role owner
```

Phân quyền người dùng:
- **`owner`**: Toàn quyền quản trị, import cookie Canva, quản lý user admin, xem audit log, bắt buộc 2FA.
- **`operator`**: Xem đơn (email đầy đủ `reveal=true`), mời, gia hạn, huỷ đơn, kick thành viên, quét team, pause/resume team.
- **`viewer`**: Chỉ xem dashboard, danh sách team, đơn hàng (email bị che), không thao tác ghi.

---

## 4. Cấu hình bên `vhps-canva-service` (Service chính)

Trong file `.env` của repo `vhps-canva-service`:
```env
BOT_INTERNAL_URL=http://vhps-canva-admin:8000/internal/canva/events
```
Đảm bảo `CANVA_EVENT_SECRET` giống nhau ở cả hai bên, sau đó restart lại service:
```bash
docker compose up -d
```
Worker sẽ gửi webhook các sự kiện mới nhất và đẩy bù các sự kiện trước đó.

---

## 5. Cấu hình Hạ tầng (Caddy & Cloudflare Tunnel)

### 5.1 Caddy (`E:\vhps\infra\Caddyfile`)
Thêm block cấu hình:
```caddy
http://canva-admin.viethapremium.site {
	encode gzip
	@internal path /internal/*
	respond @internal 404
	reverse_proxy vhps-canva-admin:8000 {
		header_up X-Forwarded-For {http.request.header.CF-Connecting-IP}
	}
}
```

### 5.2 Cloudflare Tunnel (`cloudflared/config.yml`)
Thêm hostname:
```yaml
  - hostname: canva-admin.viethapremium.site
    service: http://caddy:80
```
Tạo bản ghi CNAME `canva-admin` trỏ về `<tunnel-id>.cfargotunnel.com` (Proxied).

---

## 6. Chạy với Docker Compose

```bash
docker compose up -d --build
```

Kiểm tra healthcheck:
```bash
curl -fsS http://127.0.0.1:8000/healthz
```

---

## 7. Telegram Bot

Các lệnh quản trị trên Telegram:
- `/start`, `/help`: Hướng dẫn lệnh
- `/link <mã_6_số>`: Liên kết tài khoản admin với Telegram ID (mã tạo từ WebUI)
- `/status`: Sức khoẻ hệ thống + số ghế trống
- `/stock [pool]`: Xem ghế trống theo pool
- `/teams`: Danh sách team & trạng thái
- `/team <id>`: Xem roster của team
- `/order <order_code>`: Tra cứu chi tiết đơn hàng
- `/find <email>`: Tìm kiếm đơn/thành viên
- `/invite <email> [ngày] [order_code]`: Cấp ghế trực tiếp (yêu cầu xác nhận inline)
- `/extend <order_code> <ngày>`: Gia hạn đơn
- `/cancel <order_code>`: Huỷ đơn
- `/kick <team_id> <email>`: Kick thành viên
- `/expiring [ngày]`: Xem thành viên sắp hết hạn
- `/sweep`: Quét & kick thành viên hết hạn (yêu cầu xác nhận inline)
- `/scan [team_id|all]`: Quét cập nhật team
- `/pause <team_id>`, `/resume <team_id>`: Tạm dừng / Mở bán team

---

## 8. Chạy Test

Bộ test tự động sử dụng `pytest` và `httpx.MockTransport`:

```bash
python -m pytest backend/tests -v
```
Bao gồm:
- Xác thực & quản lý phiên session, rate limiting chống brute-force (5 lần / 15m), CSRF double-submit, phân quyền 3 cấp.
- Proxying an toàn tới Canva API `/v1/*` (email masking theo quyền, không rò rỉ cookie).
- Xác minh chữ ký HMAC Webhook theo chuẩn SHA256 canonical target và chống replay qua nonce/timestamp.
