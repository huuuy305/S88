# Hướng Dẫn Chạy Dự Án S88 SMM Panel Chỉ Bằng Terminal

Tài liệu này hướng dẫn toàn bộ quy trình tải, cài đặt, build, khởi chạy và kết nối API nguồn `smm.baostar.net` cho dự án **S88 Fullstack** (React Facit + Node.js/Express + SQLite) **chỉ sử dụng dòng lệnh Terminal**, không cần thao tác giao diện đồ họa.

---

## 1. Kiểm tra & cài đặt môi trường (chỉ làm 1 lần đầu)

Dự án yêu cầu **Node.js >= 18** (khuyến nghị **Node.js 20 LTS**) và **Git**.
*(Không cần cài MySQL, PostgreSQL hay Visual Studio Build Tools — dự án dùng SQLite WASM chạy trực tiếp trên mọi máy Windows/macOS/Linux).*

Mở Terminal (Windows Terminal / PowerShell / CMD) và kiểm tra:

```bash
node -v
npm -v
git --version
```

Nếu máy Windows chưa có Node.js hoặc Git, cài nhanh bằng lệnh `winget`:

```powershell
winget install -e --id OpenJS.NodeJS.20 --accept-package-agreements --accept-source-agreements
winget install -e --id Git.Git --accept-package-agreements --accept-source-agreements
```

> Sau khi cài xong, **đóng terminal hiện tại và mở lại một cửa sổ terminal mới** để nhận lệnh `node`, `npm`, `git`.

---

## 2. Tải dự án từ GitHub hoặc di chuyển vào thư mục dự án

### Trường hợp A: Tải mới từ GitHub (máy mới)

```bash
git clone https://github.com/huuuy305/S88.git
cd S88
```

### Trường hợp B: Dự án đã có sẵn trên máy

```powershell
cd E:\facit-free-main\facit-free-main
```

---

## 3. Cài đặt thư viện (Dependencies)

Chạy lệnh sau tại thư mục gốc dự án (chỉ cần chạy lần đầu hoặc khi `package.json` có thay đổi):

```bash
npm install --legacy-peer-deps
```

---

## 4. Khởi chạy dự án Fullstack bằng 1 lệnh Terminal

### Cách 1: Chạy chế độ Development (tự khởi chạy cả Backend + Frontend)

```bash
npm start
```

Lệnh duy nhất này sẽ tự động chạy song song:
- **Frontend (React Facit UI):** `http://localhost:3000`
- **Backend API + SQLite + API V2:** `http://localhost:4000`

> Mở trình duyệt truy cập **`http://localhost:3000`**. Để dừng toàn bộ, nhấn **`Ctrl + C`** trong terminal.

*(Nếu muốn chạy tách riêng từng phần trong 2 cửa sổ terminal: `npm run start:server` cho Backend cổng 4000 và `npm run start:client` cho Frontend cổng 3000).*

---

### Cách 2: Build và chạy bản Production (1 cổng duy nhất)

```bash
npm run build
npm run serve
```

- `npm run build` biên dịch giao diện React tối ưu vào thư mục `build/`.
- `npm run serve` chạy máy chủ Node.js phục vụ **cả giao diện web lẫn API Backend** trên cùng một cổng **`http://localhost:4000`** (có thể đổi cổng bằng biến môi trường `PORT`, ví dụ trên PowerShell: `$env:PORT=8080; npm run serve`).

---

## 5. Tài khoản trải nghiệm có sẵn (tự khởi tạo lần đầu)

Khi chạy lần đầu, hệ thống tự động tạo database SQLite tại `server/data/s88.sqlite` kèm dữ liệu mẫu:

| Vai trò | Tên đăng nhập | Mật khẩu | Ghi chú |
| :--- | :--- | :--- | :--- |
| **Quản trị viên (Admin)** | `admin` | `admin123` | Đăng nhập riêng tại `/admin/login` → vào **Admin Portal (`/admin`)** để sửa Giao diện & Nội dung Web (CMS), cấu hình API Baostar, VietQR, Thêm/Sửa/Xóa dịch vụ, duyệt nạp & trả lời phiếu hỗ trợ |
| **Khách hàng Demo** | `demo` | `demo123` | Có sẵn số dư demo `585.000 đ` để trải nghiệm đặt đơn, đặt nhiều đơn, bảo hành, API V2 |

> **Bảo mật:** Hãy đổi mật khẩu tài khoản `admin` trong mục **Tài khoản & Cấp bậc** trước khi đưa lên server chạy thật. Thư mục `server/data/` đã được thêm vào `.gitignore` nên dữ liệu SQLite và API Key của bạn sẽ **không bao giờ** bị đẩy nhầm lên GitHub.

---

## 6. Cách cắm API nguồn `smm.baostar.net` & Ngân hàng VietQR thật

1. Đăng nhập tài khoản **`admin`** → vào mục **API Nguồn Baostar** (`/admin/provider`).
2. Dán **API Key** lấy từ tài khoản `smm.baostar.net` của bạn vào ô **API Key nguồn Baostar**.
3. Chọn **% Lợi nhuận cộng thêm** (ví dụ `25%`), cấu hình **Ngân hàng VietQR nhận tiền** (ngân hàng, số tài khoản, chủ tài khoản, cú pháp nạp `S88`).
4. Bấm **Lưu toàn bộ cấu hình**.
5. Bấm **Kiểm tra số dư nguồn** để xác nhận kết nối thành công → bấm **Đồng bộ dịch vụ Baostar** để kéo toàn bộ danh sách dịch vụ & tự động áp biên lợi nhuận.
6. Khi sẵn sàng chạy đơn thật, chuyển **Chế độ vận hành đặt đơn** sang **Chế độ Live (Đặt đơn thật qua smm.baostar.net)** rồi bấm Lưu.

---

## 7. Chạy nhanh ở những lần sau

```powershell
cd E:\facit-free-main\facit-free-main
npm start
```

Kéo phiên bản mới nhất từ GitHub rồi chạy:

```bash
git pull origin main
npm install --legacy-peer-deps
npm start
```

---

## 8. Các lệnh Terminal hữu ích

| Lệnh | Tác dụng |
| :--- | :--- |
| `npm start` | Chạy đồng thời Backend (4000) + Frontend (3000) ở chế độ Development |
| `npm run start:server` | Chỉ chạy Backend Node.js + SQLite tại cổng `4000` |
| `npm run start:client` | Chỉ chạy Frontend React tại cổng `3000` |
| `npm run build` | Build bản Frontend Production tối ưu vào thư mục `build/` |
| `npm run serve` | Chạy bản Fullstack Production (API + Web) tại `http://localhost:4000` |
| `npm run lint` | Kiểm tra quy chuẩn mã nguồn (ESLint) |

---

## 9. Xử lý nhanh lỗi thường gặp trên Windows Terminal

- **PowerShell báo lỗi `running scripts is disabled`:**
  ```powershell
  Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
  ```
- **Terminal báo `'node' is not recognized` sau khi vừa cài:** Đóng và mở lại cửa sổ terminal mới, hoặc chạy:
  ```powershell
  $env:PATH = [Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [Environment]::GetEnvironmentVariable("Path","User")
  ```
- **Trùng cổng `3000` hoặc `4000`:** Kiểm tra và tắt tiến trình đang chiếm cổng:
  ```powershell
  netstat -ano | findstr :3000
  taskkill /PID <PID> /F
  ```
- **Reset toàn bộ database về mặc định ban đầu:** Dừng server (`Ctrl + C`) rồi xóa thư mục `server/data`:
  ```powershell
  Remove-Item -Recurse -Force server\data
  npm start
  ```
