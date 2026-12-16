# S88 — Hệ Thống Dịch Vụ Tăng Tương Tác MXH & Kho Tài Nguyên Số (Fullstack)

**S88** là nền tảng Web **Fullstack** xây dựng trên giao diện hiện đại **Facit (React 18 + TypeScript + Bootstrap 5 + ApexCharts)** kết hợp **Backend Node.js + Express + SQLite**, tích hợp sẵn **SMM API V2 (`https://smm.baostar.net/api/v2`)**, **Kho Tài Nguyên Số giao tự động** và **Nạp tiền VietQR**.

> Xem hướng dẫn vận hành chi tiết chỉ bằng Terminal (Yarn) tại: [HUONG_DAN_CHAY.md](./HUONG_DAN_CHAY.md)

---

## Tính năng nổi bật

- **Trang giới thiệu (Landing Page) & Bảng giá công khai:** Hiển thị đầy đủ nền tảng MXH, bảng giá SMM công khai, Kho Tài Nguyên Số sẵn hàng, công cụ ước tính chi phí nhanh.
- **Khu vực Khách hàng:**
  - Tổng quan KPI (Số dư, Tổng nạp, Chi tiêu, Biểu đồ 7 ngày, Tiến độ nâng cấp bậc, Thông báo hệ thống).
  - **Dịch vụ Tăng Tương Tác MXH (SMM):** Tạo đơn mới, Đặt nhiều đơn (`Mass Order`), Lịch sử đơn hàng (`Start count`, `Remains`, **Đồng bộ** & **Bảo hành Refill** 1 chạm), Bảng giá.
  - **Kho Tài Nguyên Số Giao Tự Động (`/resources` & `/my-resources`):** Mua tài khoản MXH, Fanpage, Kênh TikTok, Proxy IPv4/IPv6, Công cụ AI, Gmail cổ… thanh toán xong nhận dữ liệu ngay (Copy 1 chạm & tải `.txt`).
  - Nạp tiền Ngân hàng qua **VietQR tự sinh mã QR động** + Sổ cái biến động số dư.
  - Hệ thống **Phiếu hỗ trợ / Bảo hành (Tickets)** & **Tài liệu API V2 (`/api/v2`)** chuẩn Baostar.
- **Trang Quản trị riêng biệt (Admin Portal `/admin` & `/admin/login`):**
  - Giao diện Sidebar & Header quản trị tách biệt hoàn toàn với trang khách hàng.
  - **CMS Giao diện & Nội dung Web (`/admin/cms`):** Tự cập nhật tiêu đề/mô tả Landing Page, Footer, liên hệ (Zalo/Telegram/Facebook/Hotline/Giờ làm việc), lưu ý đặt đơn/nạp tiền và **Cấp bậc thành viên + % chiết khấu**.
  - **API Nguồn Baostar & VietQR (`/admin/provider`):** Cắm API Key `smm.baostar.net/api/v2`, chuyển Demo/Live, kiểm tra số dư nguồn, đồng bộ danh sách dịch vụ & cấu hình ngân hàng VietQR.
  - **Quản lý Kho Tài Nguyên Số (`/admin/resources`):** Thêm/Sửa/Xóa sản phẩm, **Nhập kho hàng loạt** (tự động lọc trùng), quản lý tồn kho & xem đơn mua tài nguyên.
  - **Quản lý Dịch vụ SMM CRUD (`/admin/services`), Đơn hàng (`/admin/orders`), Thành viên & Duyệt nạp VietQR (`/admin/users`), Phiếu hỗ trợ (`/admin/tickets`).**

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
