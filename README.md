# S88 Social Media — Hệ Sinh Thái Tăng Tương Tác MXH & Kho Tài Nguyên Số (Fullstack)

**S88 Social Media** là nền tảng Web **Fullstack** tối ưu cho cả **Máy tính & Điện thoại (Responsive + Mobile Bottom Nav + Dark/Light Mode)**, xây dựng trên giao diện hiện đại **Facit (React 18 + TypeScript + Bootstrap 5 + ApexCharts)** kết hợp **Backend Node.js + Express + SQLite**, tích hợp **Đa Nguồn SMM API V2** (mặc định sẵn `https://smm.baostar.net/api/v2` và gắn thêm không giới hạn nguồn API giá rẻ khác), **Kho Tài Nguyên Số giao tự động** và **Nạp tiền VietQR**.

> Xem hướng dẫn vận hành chi tiết chỉ bằng Terminal (Yarn) tại: [HUONG_DAN_CHAY.md](./HUONG_DAN_CHAY.md)

---

## Tính năng nổi bật

- **Trang giới thiệu thương hiệu (Landing Page) & Bảng giá công khai:** Thanh khuyến mãi, Hero gradient kèm công cụ ước tính chi phí tức thì (hiển thị giá `/1.000` và `≈ X đ / lượt`), Quy trình 4 bước 30 giây, Kho Tài Nguyên Số lọc theo danh mục, Bảng giá MXH công khai (tự đổi sang thẻ Card gọn gàng trên điện thoại), Đánh giá khách hàng, Hỏi đáp FAQ & Widget Hỗ trợ nhanh (Zalo/Telegram/Hotline).
- **Khu vực Khách hàng (Desktop & Mobile App UX):**
  - Thanh điều hướng đáy cố định cho di động (`MobileBottomNav`), hiển thị số dư ví ngay trên Header, 4 phím tắt 1 chạm trên Tổng quan.
  - **Dịch vụ Tăng Tương Tác MXH (SMM):** Ghim **Server yêu thích (★)**, tìm nhanh gói theo từ khóa/ID, **Chạy nhỏ giọt tự nhiên (Drip-Feed)**, áp **Mã giảm giá Voucher** (vd `S88WELCOME`), tự động trừ chiết khấu cấp bậc, Lịch sử đơn hàng (bảng Desktop + thẻ Mobile Card, **Đặt lại 1 chạm**, **Đồng bộ**, **Bảo hành Refill** & nút **Hỗ trợ**).
  - **Kho Tài Nguyên Số Giao Tự Động (`/resources` & `/my-resources`):** Mua tài khoản MXH, Fanpage, Kênh TikTok, Proxy IPv4/IPv6, Công cụ AI, Gmail cổ… thanh toán xong nhận dữ liệu ngay (Copy 1 chạm & tải `.txt`).
  - **Nạp tiền VietQR Tự động 24/7 & Giftcode (`/deposit`):** Quét mã QR động, tự động cộng tiền qua **Webhook SePay / Casso**, đổi **Giftcode cộng ví** (vd `S88GIFT20K`) + Sổ cái biến động số dư.
  - **Tiện ích MMO & Hoa hồng giới thiệu (`/tools`):** Link giới thiệu (`?ref=username`) tự động cộng `%` hoa hồng khi bạn bè nạp tiền + **3 công cụ MMO miễn phí chạy trực tiếp trên trình duyệt** (Lấy mã **2FA TOTP 6 số** thời gian thực, **Tách/Lọc định dạng `UID|PASS|2FA|MAIL`** & **Trích xuất UID/Handle từ Link MXH**).
  - **Hướng dẫn thao tác 7 bước tương tác (Spotlight Tour)** ngay trên Header, hệ thống **Phiếu hỗ trợ / Bảo hành (Tickets)** & **API Reseller V2 (`/api/v2`)** chuẩn Baostar.
- **Trang Quản trị riêng biệt (Admin Portal `/admin` & `/admin/login`):**
  - Giao diện Sidebar & Header quản trị tách biệt hoàn toàn với trang khách hàng.
  - **Đa Nguồn API, Auto-Failover, Webhook SePay/Casso & Bot Telegram (`/admin/provider` & `/admin/services`):** Thêm không giới hạn nhà cung cấp SMM Panel V2, **So sánh giá chéo tìm gói rẻ nhất**, gắn **Nguồn dự phòng (Auto-Failover)** tự chuyển nguồn khi nguồn chính bảo trì/hết tiền, cấu hình **Webhook Auto-Bank SePay/Casso** kèm trình giả lập test ngay, **Bot Telegram cảnh báo 24/7** và `% Hoa hồng Affiliate`.
  - **Quản lý Voucher, Giftcode, Thành viên & Duyệt nạp (`/admin/users`), CMS (`/admin/cms`), Kho Tài Nguyên (`/admin/resources`), Đơn hàng (`/admin/orders`) & Hỗ trợ (`/admin/tickets`).**

---

## Chạy nhanh chỉ bằng Terminal (Yarn)

### 1. Clone & cài đặt (yêu cầu Node.js >= 18 & Yarn)
```bash
git clone https://github.com/huuuy305/S88.git
cd S88
yarn install
```

### 2. Chạy chế độ Development (1 lệnh duy nhất cho cả Backend & Frontend)
```bash
yarn start
```
- Giao diện Web & Landing Page: **http://localhost:3000**
- Cổng quản trị Admin riêng: **http://localhost:3000/admin/login**
- API Backend: **http://localhost:4000**

### 3. Build & chạy bản Production (1 cổng duy nhất)
```bash
yarn build
yarn serve
```
Truy cập ứng dụng tại: **http://localhost:4000**

---

## Tài khoản Demo mặc định
- **Admin (`/admin/login`):** `admin` / `admin123`
- **Khách hàng (`/auth-pages/login`):** `demo` / `demo123`
