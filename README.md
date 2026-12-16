# S88 — Hệ Thống Dịch Vụ Tăng Tương Tác Mạng Xã Hội (SMM Panel Fullstack)

**S88** là nền tảng Web **SMM Panel Fullstack** được xây dựng trên giao diện hiện đại **Facit (React 18 + TypeScript + Bootstrap 5 + ApexCharts)** kết hợp **Backend Node.js + Express + SQLite**, tích hợp sẵn chuẩn **SMM API V2 (`https://smm.baostar.net/api/v2`)** và **Nạp tiền tự động VietQR**.

> Xem hướng dẫn vận hành chi tiết chỉ bằng Terminal tại: [HUONG_DAN_CHAY.md](./HUONG_DAN_CHAY.md)

---

## Tính năng nổi bật

- **Trang giới thiệu (Landing Page) & Bảng giá công khai:** Hiển thị đầy đủ nền tảng (Facebook, TikTok, Instagram, YouTube, Telegram, Shopee, Threads, X/Twitter), công cụ ước tính chi phí nhanh và bảng giá tìm kiếm/lọc theo bảo hành.
- **Khu vực Khách hàng:**
  - Tổng quan KPI (Số dư, Tổng nạp, Chi tiêu, Biểu đồ 7 ngày, Tiến độ nâng cấp bậc, Thông báo hệ thống).
  - **Dịch vụ Tăng Tương Tác MXH (SMM):** Tạo đơn mới trực quan, Đặt nhiều đơn hàng loạt (`Mass Order`), Lịch sử đơn hàng (`Start count`, `Remains`, nút **Đồng bộ** & **Bảo hành Refill** 1 chạm), Bảng giá dịch vụ.
  - **Kho Tài Nguyên Số Giao Tự Động (`/resources` & `/my-resources`):** Mua tài khoản MXH, Fanpage, Kênh TikTok, Proxy IPv4/IPv6, Công cụ AI, Gmail cổ… thanh toán xong nhận dữ liệu ngay (Copy 1 chạm & tải file `.txt`).
  - Nạp tiền Ngân hàng qua **VietQR tự sinh mã QR động** theo số tiền & nội dung chuyển khoản riêng + Sổ cái biến động số dư.
  - Hệ thống **Phiếu hỗ trợ / Bảo hành (Tickets)** & **Tài liệu API V2 (`/api/v2`)** chuẩn Baostar.
- **Trang Quản trị riêng biệt (Admin Portal `/admin` & `/admin/login`):**
  - Giao diện Sidebar & Header quản trị tách biệt hoàn toàn với trang khách hàng.
  - **CMS Giao diện & Nội dung Web (`/admin/cms`):** Tự cập nhật tiêu đề/mô tả Landing Page, chữ Footer, kênh liên hệ (Zalo/Telegram/Facebook/Hotline/Giờ làm việc), lưu ý đặt đơn, lưu ý nạp tiền và **Cấp bậc thành viên + % chiết khấu** (áp dụng trực tiếp vào giá đặt đơn).
  - **API Nguồn Baostar & VietQR (`/admin/provider`):** Cắm API Key `smm.baostar.net/api/v2`, chuyển Demo/Live, kiểm tra số dư nguồn, đồng bộ danh sách dịch vụ & cấu hình ngân hàng VietQR.
  - **Quản lý Kho Tài Nguyên Số (`/admin/resources`):** Thêm/Sửa/Xóa sản phẩm, **Nhập kho hàng loạt** (tự động lọc trùng), quản lý tồn kho & xem toàn bộ đơn mua tài nguyên.
  - **Quản lý Dịch vụ SMM CRUD (`/admin/services`):** Thêm mới, sửa chi tiết, xóa/ẩn dịch vụ, áp % lợi nhuận đồng loạt.
  - **Quản lý Đơn hàng (`/admin/orders`), Thành viên & Duyệt nạp VietQR (`/admin/users`), và Xử lý Phiếu hỗ trợ (`/admin/tickets`).**

---

## Chạy nhanh chỉ bằng Terminal

### 1. Clone & cài đặt (yêu cầu Node.js >= 18)
```bash
git clone https://github.com/huuuy305/S88.git
cd S88
npm install --legacy-peer-deps
```

### 2. Chạy chế độ Development (1 lệnh duy nhất cho cả Backend & Frontend)
```bash
npm start
```
- Giao diện Web: **http://localhost:3000**
- API Backend: **http://localhost:4000**

### 3. Build & chạy bản Production (1 cổng duy nhất)
```bash
npm run build
npm run serve
```
Truy cập ứng dụng tại: **http://localhost:4000**

---

## Tài khoản Demo mặc định
- **Admin:** `admin` / `admin123`
- **Khách hàng:** `demo` / `demo123`
