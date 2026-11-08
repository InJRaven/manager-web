# VHPS Canva Admin WebUI (`vhps-canva-admin-web`)

Frontend Web quản trị hệ thống cấp ghế Canva Pro cho khách hàng thuộc hệ sinh thái `vhps-canva`. Xây dựng trên nền tảng **React 19 + TypeScript + Vite + Metronic 9 + TanStack Query v5 + Tailwind CSS v4**.

---

## 1. Kiến trúc hệ thống

```
Trình duyệt ──(Cookie HttpOnly)──► Cloudflare / Caddy (:80)
                                       ├── /api/family/* ──► family-hub-api (:8100)
                                       ├── /api/*        ──► vhps-canva-admin-api (:8000)
                                       └── còn lại       ──► vhps-canva-admin-web (:80, Nginx)
```

- **Family Hub** (menu `FAMILY HUB`, trang `/family/*`): quản lý family YouTube/Gemini Premium, gọi `family-hub-api` (repo `VietHaShop/family-hub-api`). Service đó dùng chung phiên đăng nhập của admin API; Caddy phải định tuyến `/api/family/*` trước `/api/*`. Khi dev, Vite proxy `/api/family` → `localhost:8100`.

- **Strict Frontend Only**: Không có DB, không có backend Python/Node trong repo này.
- **Bảo mật tuyệt đối**: Không chứa hoặc xử lý `CANVA_API_SECRET`. Mọi giao tiếp thông qua same-origin `/api/*` với cookie session HttpOnly `vhps_admin_session` và CSRF token `vhps_admin_csrf`.
- **Cập nhật thời gian thực**: Lắng nghe kênh SSE (`/api/stream`) để tự động làm mới bảng dữ liệu khi có sự kiện Canva (`invite.sent`, `invite.joined`, `admin.alert`, v.v.).

---

## 2. Danh sách Chức năng & Trang Quản trị

| Đường dẫn | Tên trang | Chức năng chính | Phân quyền |
|---|---|---|---|
| `/` hoặc `/dashboard` | **Bảng điều khiển** | KPI ghế trống theo Pool (PRO/EDU), số team hoạt động, sức khoẻ itoken, outbox lag, 6 thành viên sắp hết hạn trong 3 ngày, feed 20 sự kiện realtime SSE. | Tất cả |
| `/teams` | **Quản lý Teams** | Danh sách team Canva, thanh đo dung lượng (member/max_seats), trạng thái sức khoẻ, mở/tạm dừng bán (`ops-pause`), quét đồng bộ tất cả. | Tất cả (Thao tác: Operator/Owner) |
| `/teams/:id` | **Chi tiết Team** | Xem Roster thành viên, lời mời chờ (Pending), mời trực tiếp vào team, gia hạn thời gian, kick thành viên (yêu cầu gõ lại email xác nhận). | Tất cả (Thao tác: Operator/Owner) |
| `/invites` | **Đơn hàng / Lời mời** | Quản lý danh sách đơn cấp ghế, tạo đơn mới (tự sinh mã ORD-..., chọn Pool, gán team, gửi ngay), xem Drawer chi tiết lịch sử đơn, gửi lại mời, gia hạn, huỷ đơn. | Tất cả (Thao tác: Operator/Owner) |
| `/expiring` | **Sắp hết hạn** | Bộ lọc thành viên theo khoảng ngày (1, 3, 7, 14, 30 ngày), nút chạy dọn dẹp hết hạn ngay (`expire-sweep`), gia hạn nhanh +7, +30 ngày, kick thành viên. | Tất cả (Thao tác: Operator/Owner) |
| `/accounts` | **Tài khoản Canva** | Quản lý danh sách tài khoản Canva mẹ (Sessions), nạp Cookie mới (Owner only), tạm dừng tất cả team thuộc tài khoản. | Tất cả (Thao tác: Owner) |
| `/events` | **Nhật ký Sự kiện** | Theo dõi toàn bộ dòng sự kiện webhook và cảnh báo hệ thống thời gian thực qua SSE, xem chi tiết payload JSON. | Tất cả |
| `/settings` | **Cài đặt & Quản trị** | Quản lý danh sách admin (Owner only), nhật ký thao tác Audit (Owner only), sinh mã liên kết Bot Telegram (`/link <code>`), đổi mật khẩu, kích hoạt 2FA TOTP. | Phân quyền theo Tab |

---

## 3. Phân quyền Người dùng (RBAC)

1. **Owner (Chủ sở hữu)**:
   - Toàn quyền mọi chức năng trong hệ thống.
   - Thêm tài khoản Canva (Cookie), tạo team thủ công.
   - Quản lý người dùng admin (tạo user, đổi quyền, vô hiệu hoá).
   - Xem toàn bộ Email khách hàng và Nhật ký Audit Log.
2. **Operator (Vận hành)**:
   - Tạo đơn mời, gửi lại lời mời, gia hạn đơn, huỷ đơn.
   - Xem email khách hàng đầy đủ.
   - Quét team, kích hoạt dọn dẹp hết hạn (`expire-sweep`), kick thành viên quá hạn.
3. **Viewer (Chỉ xem)**:
   - Chỉ được xem báo cáo và dữ liệu.
   - **Tự động che (mask) email khách hàng** (ví dụ: `ng***@gmail.com`) để bảo mật quyền riêng tư.
   - Ẩn toàn bộ nút bấm thực thi tác vụ ghi hoặc phá huỷ.

---

## 4. Hướng dẫn Phát triển (Local Development)

### Cài đặt thư viện:
```bash
npm install
```

### Khởi chạy Backend API admin giả lập / local:
Chạy `vhps-canva-admin-api` tại cổng `http://localhost:8000`.

### Khởi chạy máy chủ phát triển Vite:
```bash
npm run dev
```
Truy cập tại `http://localhost:5173`. Vite đã cấu hình proxy tự động chuyển tiếp tất cả request `/api/*` tới `http://localhost:8000`.

### Kiểm tra kiểu dữ liệu (TypeScript):
```bash
npx tsc --noEmit
```

### Build gói sản phẩm:
```bash
npm run build
```

---

## 5. Triển khai Production với Docker

Hệ thống được đóng gói thông qua Multi-stage Dockerfile (Node 22 Alpine build tĩnh -> Nginx Alpine phục vụ file).

```bash
docker compose up -d --build
```

Container chạy tại mạng ngoài `web` (`external: true`), được Caddy phân giải tên miền cùng origin với backend admin API.
