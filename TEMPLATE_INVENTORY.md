# TEMPLATE INVENTORY: Metronic 9 (Vite)

> Tài liệu kiểm kê các thành phần giao diện, layout, providers và thư viện có sẵn trong template Metronic 9 để xây dựng **`vhps-canva-admin-web`** theo yêu cầu Mục 4.0.

---

## 1. Thành phần UI (`src/components/ui/`)

| Tên Component | File nguồn | Props / Biến thể chính | Ứng dụng trong Canva Admin |
|---|---|---|---|
| **DataGrid** | `data-grid.tsx`, `data-grid-table.tsx`, `data-grid-pagination.tsx`, `data-grid-column-header.tsx`, `data-grid-column-visibility.tsx`, `data-grid-column-filter.tsx` | DataGridProps, sorting, manualPagination, columnFilters, rowSelection, manualSorting | Bảng Teams, Roster, Đơn hàng, Sắp hết hạn, Sự kiện, Users, Audit Logs |
| **AlertDialog** | `alert-dialog.tsx` | `AlertDialogAction`, `AlertDialogCancel`, `AlertDialogContent`, `AlertDialogDescription`, `AlertDialogTitle`, `AlertDialogTrigger` | Hộp thoại xác nhận phá huỷ: Kick thành viên, Huỷ đơn, Xoá pending, Tạm dừng team |
| **Dialog** | `dialog.tsx` | `DialogContent`, `DialogHeader`, `DialogTitle`, `DialogFooter`, `DialogTrigger` | Form Tạo đơn, Mời trực tiếp, Gia hạn, Import Cookie, Tạo User |
| **Sheet** | `sheet.tsx` | `SheetContent`, `SheetHeader`, `SheetTitle`, side="right" | Xem nhanh chi tiết đơn hàng / Team roster trên Desktop |
| **Drawer** | `drawer.tsx` (vaul) | `DrawerContent`, `DrawerHeader`, `DrawerTitle` | Xem chi tiết đơn / team trên Mobile |
| **Button** | `button.tsx` | variants: `primary`, `destructive`, `outline`, `secondary`, `ghost`, `link`; size: `sm`, `default`, `lg`, `icon` | Nút hành động, xác nhận, lọc |
| **Card** | `card.tsx` | `CardHeader`, `CardTitle`, `CardDescription`, `CardContent`, `CardFooter` | Khối thống kê KPI, biểu đồ, container giao diện |
| **Badge** | `badge.tsx` | variants: `primary`, `success`, `destructive`, `warning`, `outline`; appearance: `solid`, `light`, `outline` | Trạng thái đơn, Health team, vai trò (role) Canva / Admin |
| **Form** | `form.tsx` (react-hook-form) | `FormField`, `FormItem`, `FormLabel`, `FormControl`, `FormMessage`, `FormDescription` | Mọi biểu mẫu form quản trị kết hợp Zod |
| **Input** | `input.tsx` | text, email, number, password | Nhập liệu |
| **Textarea** | `textarea.tsx` | rows, placeholder, className | Nhập Cookie Canva thô (không lưu nháp) |
| **Select** | `select.tsx` | `SelectTrigger`, `SelectContent`, `SelectItem`, `SelectValue` | Chọn Pool, vai trò Role, thời hạn subscription |
| **Switch** | `switch.tsx` | `checked`, `onCheckedChange` | Bật/tắt Dark Mode, sheet_enabled, ops_paused |
| **Tabs** | `tabs.tsx` | `TabsList`, `TabsTrigger`, `TabsContent` | Phân tab Chi tiết Team (Roster vs Pending), Settings |
| **Tooltip** | `tooltip.tsx` | `TooltipTrigger`, `TooltipContent` | Chú thích nút hành động nhanh |
| **DropdownMenu**| `dropdown-menu.tsx` | `DropdownMenuTrigger`, `DropdownMenuContent`, `DropdownMenuItem`, `DropdownMenuSeparator` | Menu thao tác 3 chấm mỗi hàng bảng |
| **Command** | `command.tsx` (cmdk) | `CommandDialog`, `CommandInput`, `CommandList`, `CommandItem` | Tìm nhanh Ctrl+K |
| **Calendar** | `calendar.tsx` (react-day-picker) | `mode="single"`, `selected`, `onSelect` | Chọn ngày hết hạn |
| **Popover** | `popover.tsx` | `PopoverTrigger`, `PopoverContent` | Chứa Calendar chọn ngày |
| **Skeleton** | `skeleton.tsx` | `className` | Hiệu ứng tải trang khung xương |
| **Progress** | `progress.tsx` | `value`, `max` | Thanh đo tỷ lệ sử dụng ghế team (Seat Meter) |
| **InputOTP** | `input-otp.tsx` | `InputOTPGroup`, `InputOTPSlot` | Nhập mã 6 số xác thực 2FA |
| **Sonner** | `sonner.tsx` | `Toaster`, `toast` | Thông báo toast góc màn hình |

---

## 2. Layouts & Khung Admin

- **Layout được chọn:** **`Demo1Layout`** (`src/layouts/demo1/layout.tsx`):
  - Sidebar cố định với menu điều hướng, logo và trạng thái co giãn (collapsible).
  - Header với breadcrumb, thanh tìm kiếm nhanh (Ctrl+K), toggle Dark/Light mode, user dropdown (avatar, tên, role, đăng xuất).
  - Footer bản quyền và thông tin phiên bản.
  - Vùng nội dung trung tâm `Outlet` bọc bởi `OnboardingGuard` và `RequireAuth`.

---

## 3. Lớp Authentication (`src/auth/`)

- Provider: `AuthProvider` (`src/auth/providers/auth-provider.tsx`)
- Guard: `RequireAuth` (`src/auth/require-auth.tsx`)
- Layouts: `BrandedLayout` (`src/auth/layouts/branded.tsx`)
- Trang có sẵn:
  - `SignInPage` (`src/auth/pages/signin-page.tsx`)
  - `ChangePasswordPage` (`src/auth/pages/change-password-page.tsx`)
  - Hỗ trợ 2FA TOTP
- **Adapter mới**: `adminApiAdapter` kết nối trực tiếp với backend admin (`/api/auth/*` qua cookie HttpOnly, không lưu token vào localStorage).

---

## 4. Providers toàn cục

- **`QueryClientProvider`** (`@tanstack/react-query` v5): Quản lý toàn bộ server state, cache, polling có điều kiện và tự động refresh khi nhận sự kiện realtime từ SSE.
- **`IntlProvider`** (`react-intl`): Thiết lập locale `vi` và múi giờ `Asia/Ho_Chi_Minh` để mọi ngày giờ và số liệu hiển thị chuẩn định dạng Việt Nam.
- **`ThemeProvider`** (`next-themes`): Hỗ trợ chế độ Dark Mode và Light Mode mượt mà.
- **`HelmetProvider`** (`react-helmet-async`): Quản lý tiêu đề động cho từng trang quản trị.
- **`Toaster`** (`sonner`): Hiển thị thông báo phản hồi thao tác và cảnh báo sự kiện realtime.
- **`TopLoadingBar`** (`react-top-loading-bar`): Gắn liền với trạng thái `useIsFetching()` và `useIsMutating()`.

---

## 5. Cấu hình HTTP & Quy ước Tầng Dữ liệu

- **Axios instance duy nhất** (`src/api/client.ts`):
  - `baseURL: '/api'` (proxy trong môi trường dev; same-origin trên production qua Caddy).
  - `withCredentials: true` (tự động gửi cookie session và cookie CSRF).
  - Request Interceptor: Tự động trích xuất cookie `vhps_admin_csrf` và đính kèm header `X-CSRF-Token` cho các phương thức ghi (`POST`, `PUT`, `PATCH`, `DELETE`).
  - Response Interceptor: Chuẩn hoá lỗi về schema `{ code, message, detail? }`. Khi gặp lỗi `401 Unauthorized`, tự động dọn sạch cache query và chuyển hướng về trang đăng nhập.

