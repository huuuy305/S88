# Hướng Dẫn Chạy Dự Án S88 Social Media Bằng Yarn (Chỉ Dùng Terminal)

Tài liệu này hướng dẫn toàn bộ quy trình tải, cài đặt, build, khởi chạy và kết nối **Đa Nguồn API SMM V2** (`smm.baostar.net` & các nguồn giá rẻ khác) cho dự án **S88 Social Media Fullstack** (React Facit + Node.js/Express + SQLite) **chỉ dùng dòng lệnh Terminal với Yarn**.

---

## 1. Kiểm tra & cài đặt môi trường (chỉ làm 1 lần đầu)

Dự án yêu cầu **Node.js >= 18** (khuyến nghị **Node.js 20 LTS**), **Yarn** và **Git**.
*(Không cần cài MySQL, PostgreSQL hay Visual Studio Build Tools — dự án dùng SQLite WASM chạy trực tiếp trên mọi máy Windows/macOS/Linux).*

Mở Terminal (Windows Terminal / PowerShell / CMD) và kiểm tra:

```bash
node -v
yarn -v
git --version
```

- Nếu máy Windows chưa có Node.js hoặc Git, cài bằng `winget`:

```powershell
winget install -e --id OpenJS.NodeJS.20 --accept-package-agreements --accept-source-agreements
winget install -e --id Git.Git --accept-package-agreements --accept-source-agreements
```

- Nếu đã có Node.js nhưng chưa có **Yarn**, cài nhanh bằng 1 lệnh:

```bash
npm install -g yarn
```

> Sau khi cài xong, **đóng terminal hiện tại và mở lại cửa sổ terminal mới** để nhận lệnh `node`, `yarn`, `git`.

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

## 3. Cài đặt thư viện bằng Yarn

Chạy lệnh sau tại thư mục gốc dự án (chỉ cần chạy lần đầu hoặc khi `package.json` / `yarn.lock` thay đổi):

```bash
yarn install
```

*(Hoặc gõ ngắn gọn `yarn` — Yarn tự động xử lý đầy đủ gói phụ thuộc theo file `yarn.lock` mà không cần thêm cờ `--legacy-peer-deps`).*

---

## 4. Khởi chạy dự án Fullstack bằng 1 lệnh Yarn

### Cách 1: Chạy chế độ Development (tự khởi chạy cả Backend + Frontend)

```bash
yarn start
```

Lệnh duy nhất này tự động chạy song song:
- **Frontend (React Facit UI):** `http://localhost:3000`
- **Backend API + SQLite + API V2:** `http://localhost:4000`

> Mở trình duyệt truy cập **`http://localhost:3000`** (và cổng quản trị Admin riêng tại **`http://localhost:3000/admin/login`**). Để dừng toàn bộ, nhấn **`Ctrl + C`** trong terminal.

*(Nếu muốn chạy tách riêng từng phần trong 2 cửa sổ terminal: `yarn start:server` cho Backend cổng 4000 và `yarn start:client` cho Frontend cổng 3000).*

---

### Cách 2: Build và chạy bản Production (1 cổng duy nhất)

```bash
yarn build
yarn serve
```

- `yarn build` biên dịch giao diện React tối ưu vào thư mục `build/`.
- `yarn serve` chạy máy chủ Node.js phục vụ **cả giao diện web lẫn API Backend** trên cùng một cổng **`http://localhost:4000`** (có thể đổi cổng bằng biến môi trường `PORT`, ví dụ PowerShell: `$env:PORT=8080; yarn serve`).

---

## 5. Tài khoản trải nghiệm có sẵn (tự khởi tạo lần đầu)

Khi chạy lần đầu, hệ thống tự động tạo database SQLite tại `server/data/s88.sqlite` kèm dữ liệu mẫu (25 dịch vụ SMM + 8 sản phẩm Kho Tài Nguyên Số kèm tồn kho):

| Vai trò | Link đăng nhập | Tài khoản | Mật khẩu |
| :--- | :--- | :--- | :--- |
| **Quản trị viên (Admin Portal)** | `/admin/login` | `admin` | `admin123` |
| **Khách hàng Demo** | `/auth-pages/login` | `demo` | `demo123` |

> **Bảo mật:** Hãy đổi mật khẩu tài khoản `admin` trước khi đưa lên server chạy thật. Thư mục `server/data/` đã nằm trong `.gitignore` nên database SQLite và API Key của bạn sẽ không bao giờ bị đẩy lên GitHub.

---

## 6. Cách gắn Đa Nguồn API ngoài (`smm.baostar.net` & các nguồn rẻ khác) + VietQR

1. Đăng nhập cổng quản trị **`/admin/login`** bằng tài khoản `admin`.
2. Vào **Đa Nguồn API & VietQR** (`/admin/provider`):
   - **Tab 1 — Danh sách Nguồn API:** Bấm **Sửa** nguồn #1 (`Baostar SMM`) để dán API Key, hoặc bấm **+ Thêm Nguồn API mới** để gắn thêm bao nhiêu nhà cung cấp chuẩn `/api/v2` tùy thích (hỗ trợ cả tiền tệ `VND` và `USD` tự nhân tỉ giá).
   - **Tab 2 — Duyệt & Nhập dịch vụ giá rẻ:** Chọn nguồn API → bấm **Tải bảng giá từ nguồn** → hệ thống tự sắp xếp từ **Rẻ → Đắt** → tích chọn đúng những gói ngon/rẻ nhất và bấm **Nhập gói đã chọn** với mức `% Lãi` mong muốn.
   - **Tab 3 — Ngân hàng VietQR:** Chọn ngân hàng nhận tiền, nhập Số tài khoản, Chủ tài khoản và cú pháp nội dung nạp, xem trước QR rồi bấm **Lưu**.
3. Khi sẵn sàng chạy đơn thật, chuyển chế độ nguồn sang **Live** — mọi đơn hàng đặt trên dịch vụ thuộc nguồn nào sẽ tự động đẩy lên đúng API của nguồn đó!
4. Vào **Giao diện & Nội dung (CMS)** (`/admin/cms`) để chỉnh tiêu đề Landing Page, Footer, liên hệ Zalo/Telegram/Hotline và Cấp bậc chiết khấu.
5. Vào **Kho Tài Nguyên Số** (`/admin/resources`) để thêm/sửa sản phẩm tài nguyên và **Nhập kho hàng loạt**.

---

## 7. Chạy nhanh ở những lần sau

```powershell
cd E:\facit-free-main\facit-free-main
yarn start
```

Kéo phiên bản mới nhất từ GitHub rồi chạy:

```bash
git pull origin main
yarn install
yarn start
```

---

## 8. Bảng tóm tắt các lệnh Yarn

| Lệnh Yarn | Tác dụng |
| :--- | :--- |
| `yarn install` | Cài đặt toàn bộ thư viện theo `yarn.lock` |
| `yarn start` | Chạy đồng thời Backend (4000) + Frontend (3000) ở chế độ Development |
| `yarn start:server` | Chỉ chạy Backend Node.js + SQLite tại cổng `4000` |
| `yarn start:client` | Chỉ chạy Frontend React tại cổng `3000` |
| `yarn build` | Build bản Frontend Production tối ưu vào thư mục `build/` |
| `yarn serve` | Chạy bản Fullstack Production (API + Web) tại `http://localhost:4000` |
| `yarn lint` | Kiểm tra quy chuẩn mã nguồn (ESLint) |
| `yarn lint:fix` | Tự động sửa lỗi format/ESLint trong `src/` |

---

## 9. Xử lý nhanh lỗi thường gặp trên Windows Terminal

- **PowerShell báo lỗi `running scripts is disabled` khi gõ `yarn`:**
  ```powershell
  Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
  ```
- **Terminal báo `'yarn' is not recognized` sau khi vừa cài:** Đóng và mở lại cửa sổ terminal mới, hoặc nạp lại PATH tạm thời:
  ```powershell
  $env:PATH = [Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [Environment]::GetEnvironmentVariable("Path","User")
  ```
- **Trùng cổng `3000` hoặc `4000`:**
  ```powershell
  netstat -ano | findstr :3000
  taskkill /PID <PID> /F
  ```
- **Reset toàn bộ database về dữ liệu mẫu ban đầu:** Dừng server (`Ctrl + C`) rồi xóa `server\data`:
  ```powershell
  Remove-Item -Recurse -Force server\data
  yarn start
  ```
