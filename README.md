# S88 Social Media — Hệ Sinh Thái Tăng Tương Tác MXH & Kho Tài Nguyên Số (Fullstack)

**S88 Social Media** là nền tảng Web **Fullstack** tối ưu cho cả **Máy tính & Điện thoại (Responsive + Mobile Bottom Nav + Dark/Light Mode)**, xây dựng trên giao diện hiện đại **Facit (React 18 + TypeScript + Bootstrap 5 + ApexCharts)** kết hợp **Backend Node.js + Express + SQLite**, tích hợp **Đa Nguồn SMM API V2** (mặc định sẵn `https://smm.baostar.net/api/v2` và gắn thêm không giới hạn nguồn API giá rẻ khác), **Kho Tài Nguyên Số giao tự động** và **Nạp tiền VietQR**.

> Xem hướng dẫn vận hành chi tiết chỉ bằng Terminal (Yarn) tại: [HUONG_DAN_CHAY.md](./HUONG_DAN_CHAY.md)

---

## Tính năng nổi bật

- **Trang giới thiệu thương hiệu (Landing Page) & Bảng giá công khai:** Thanh khuyến mãi, Hero gradient kèm công cụ ước tính chi phí tức thì (hiển thị giá `/1.000` và `≈ X đ / lượt`), Quy trình 4 bước 30 giây, Kho Tài Nguyên Số lọc theo danh mục, Bảng giá MXH công khai (tự đổi sang thẻ Card gọn gàng trên điện thoại), Đánh giá khách hàng, Hỏi đáp FAQ & Widget Hỗ trợ nhanh (Zalo/Telegram/Hotline).
- **Khu vực Khách hàng (Desktop & Mobile App UX):**
  - Thanh điều hướng đáy cố định cho di động (`MobileBottomNav`), hiển thị số dư ví ngay trên Header, 4 phím tắt 1 chạm trên Tổng quan.
  - **Dịch vụ Tăng Tương Tác MXH (SMM):** Tìm nhanh gói theo từ khóa/ID, tự động trừ chiết khấu cấp bậc, Lịch sử đơn hàng (bảng Desktop + thẻ Mobile Card, `Start count`, `Remains`, **Đồng bộ**, **Bảo hành Refill** & nút **Hỗ trợ 1 chạm** tự điền mã đơn).
  - **Kho Tài Nguyên Số Giao Tự Động (`/resources` & `/my-resources`):** Mua tài khoản MXH, Fanpage, Kênh TikTok, Proxy IPv4/IPv6, Công cụ AI, Gmail cổ… thanh toán xong nhận dữ liệu ngay (Copy 1 chạm & tải `.txt`).
  - Nạp tiền Ngân hàng qua **VietQR tự sinh mã QR động** + Sổ cái biến động số dư.
  - Hệ thống **Phiếu hỗ trợ / Bảo hành (Tickets)** & **API Reseller V2 (`/api/v2`)** chuẩn Baostar.
- **Trang Quản trị riêng biệt (Admin Portal `/admin` & `/admin/login`):**
  - Giao diện Sidebar & Header quản trị tách biệt hoàn toàn với trang khách hàng.
  - **Đa Nguồn API & So Sánh Giá Rẻ (`/admin/provider`):** Thêm không giới hạn nhà cung cấp SMM Panel V2 (hỗ trợ cả `VND` và `USD` tự nhân tỉ giá), **Duyệt & Sắp xếp bảng giá từ rẻ → đắt** để tích chọn nhập riêng từng gói ngon về bán, tự động định tuyến đơn hàng đúng nguồn API đã gắn và tự hoàn tiền khi nguồn hủy/thiếu.
  - **CMS Giao diện & Nội dung Web (`/admin/cms`):** Tự cập nhật tiêu đề/mô tả Landing Page, Footer, liên hệ (Zalo/Telegram/Facebook/Hotline/Giờ làm việc), lưu ý đặt đơn/nạp tiền và **Cấp bậc thành viên + % chiết khấu**.
  - **Quản lý Kho Tài Nguyên Số (`/admin/resources`):** Thêm/Sửa/Xóa sản phẩm, **Nhập kho hàng loạt** (tự động lọc trùng), cảnh báo sắp hết hàng & xem đơn mua tài nguyên.
  - **Quản lý Dịch vụ SMM (`/admin/services`), Đơn hàng + Hoàn 1 phần Partial (`/admin/orders`), Thành viên + Sổ cái + Khóa/Mở + Duyệt nạp VietQR (`/admin/users`), Phiếu hỗ trợ (`/admin/tickets`).**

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
