# S88 — Hệ Thống Dịch Vụ Tăng Tương Tác Mạng Xã Hội (SMM Panel Fullstack)

**S88** là nền tảng Web **SMM Panel Fullstack** được xây dựng trên giao diện hiện đại **Facit (React 18 + TypeScript + Bootstrap 5 + ApexCharts)** kết hợp **Backend Node.js + Express + SQLite**, tích hợp sẵn chuẩn **SMM API V2 (`https://smm.baostar.net/api/v2`)** và **Nạp tiền tự động VietQR**.

> Xem hướng dẫn vận hành chi tiết chỉ bằng Terminal tại: [HUONG_DAN_CHAY.md](./HUONG_DAN_CHAY.md)

---

## Tính năng nổi bật

- **Trang giới thiệu (Landing Page) & Bảng giá công khai:** Hiển thị đầy đủ nền tảng (Facebook, TikTok, Instagram, YouTube, Telegram, Shopee, Threads, X/Twitter), công cụ ước tính chi phí nhanh và bảng giá tìm kiếm/lọc theo bảo hành.
- **Khu vực Khách hàng:**
  - Tổng quan KPI (Số dư, Tổng nạp, Chi tiêu, Biểu đồ 7 ngày, Tiến độ nâng cấp bậc, Thông báo hệ thống).
  - Tạo đơn mới trực quan & Đặt nhiều đơn hàng loạt (`Mass Order`: `service_id | link | quantity`).
  - Lịch sử đơn hàng chi tiết (`Start count`, `Remains`, thanh tiến độ, nút **Đồng bộ tiến độ** & **Bảo hành Refill** 1 chạm).
  - Nạp tiền Ngân hàng qua **VietQR tự sinh mã QR động** theo số tiền & nội dung chuyển khoản riêng + Sổ cái biến động số dư.
  - Hệ thống **Phiếu hỗ trợ / Bảo hành (Tickets)** dạng hội thoại trực tiếp.
  - **Tài liệu API V2 (`/api/v2`)** chuẩn Baostar dành cho đại lý/web con kèm công cụ test JSON trực tiếp.
- **Khu vực Quản trị (Admin):**
  - Thống kê doanh thu, giá vốn, lợi nhuận ước tính, duyệt nhanh phiếu nạp VietQR.
  - Cấu hình **API Nguồn `smm.baostar.net/api/v2`** (chế độ Demo/Live, kiểm tra số dư nguồn, đồng bộ danh sách dịch vụ tự động & áp % lợi nhuận cộng thêm).
  - Quản lý Dịch vụ/Bảng giá, Đơn hàng toàn hệ thống, Thành viên (cộng/trừ tiền, đổi cấp bậc) và Thông báo hệ thống.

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
