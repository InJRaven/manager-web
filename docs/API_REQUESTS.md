# API Requests for vhps-canva-admin-api

> Tài liệu ghi nhận các đề xuất bổ sung endpoint / trường dữ liệu gửi backend `vhps-canva-admin-api` để tối ưu hoá trải nghiệm WebUI.

---

## 1. Phân trang phía Server (Server-side Pagination & Filtering)

- **Endpoint hiện tại:** `GET /api/canva/invites`, `GET /api/canva/events`, `GET /api/audit-logs`
- **Tình trạng:** Hiện tại trả về toàn bộ mảng dữ liệu (hoặc `limit` cứng).
- **Đề xuất:**
  - Bổ sung query params: `page`, `page_size`, `status`, `pool`, `search`.
  - Format response chuẩn:
    ```json
    {
      "items": [...],
      "total": 1250,
      "page": 1,
      "page_size": 20,
      "total_pages": 63
    }
    ```
  - **Lợi ích:** Frontend hiển thị DataGrid tải nhẹ và mượt mà hơn khi dữ liệu đạt hàng chục ngàn đơn.

---

## 2. Thống kê theo biểu đồ thời gian (Analytics & Chart Timeseries)

- **Endpoint đề xuất:** `GET /api/canva/analytics/overview`
- **Query params:** `range=7d | 30d`
- **Response đề xuất:**
  ```json
  {
    "dates": ["2026-10-25", "2026-10-26", "2026-10-27"],
    "new_orders": [12, 18, 25],
    "joined_orders": [10, 16, 24],
    "expired_kicked": [2, 3, 5]
  }
  ```
- **Mục đích:** Vẽ biểu đồ đường (ApexCharts / Area Chart) trên Dashboard.

---

## 3. Xuất file báo cáo Excel / CSV (Export Data)

- **Endpoint đề xuất:** `GET /api/canva/invites/export` & `GET /api/canva/members/expiring/export`
- **Mục đích:** Cho phép Quản trị viên tải về danh sách thành viên hoặc đơn hàng để đối soát doanh thu.

