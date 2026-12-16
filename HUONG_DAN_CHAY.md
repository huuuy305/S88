# Hướng Dẫn Chạy Dự Án S88 Chỉ Bằng Terminal

Tài liệu này hướng dẫn toàn bộ quy trình tải, cài đặt, build và khởi chạy dự án **S88** (React + TypeScript Admin Dashboard) **chỉ sử dụng dòng lệnh (Terminal / PowerShell / CMD / Bash)**, không cần thao tác giao diện đồ họa.

---

## 1. Kiểm tra & cài đặt môi trường (chỉ làm 1 lần đầu)

Dự án yêu cầu **Node.js >= 16** (khuyến nghị **Node.js 20 LTS**) và **Git**.

Mở Terminal (Windows Terminal / PowerShell / CMD) và chạy lệnh kiểm tra:

```bash
node -v
npm -v
git --version
```

- Nếu cả 3 lệnh đều in ra phiên bản (ví dụ `v20.20.2`, `10.8.2`, `git version ...`), bạn chuyển ngay sang **Bước 2**.
- Nếu máy Windows chưa có Node.js hoặc Git, cài trực tiếp bằng lệnh terminal với `winget`:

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

Di chuyển thẳng vào thư mục chứa file `package.json`:

```powershell
cd E:\facit-free-main\facit-free-main
```

---

## 3. Cài đặt thư viện (Dependencies)

Chạy lệnh sau tại thư mục gốc dự án (chỉ cần chạy lần đầu hoặc khi `package.json` có thay đổi):

```bash
npm install --legacy-peer-deps
```

> **Lưu ý:** Tham số `--legacy-peer-deps` giúp npm bỏ qua xung đột phiên bản `peerDependencies` giữa một số thư viện UI cũ và React 18, đảm bảo cài đặt mượt mà không bị lỗi `ERESOLVE`.

---

## 4. Chạy dự án bằng Terminal

Bạn có **2 chế độ chạy**:

### Cách 1: Chạy chế độ Development (khuyên dùng khi phát triển / sửa code)

```bash
npm start
```

- Server sẽ tự biên dịch và khởi chạy tại: **`http://localhost:3000`**
- Tự động tải lại trang khi bạn chỉnh sửa mã nguồn.
- Để **dừng server**: nhấn tổ hợp phím **`Ctrl + C`** trong terminal (nhấn `Y` rồi `Enter` nếu terminal hỏi xác nhận).

#### Chạy ở cổng (Port) khác nếu cổng 3000 đã bị chiếm

- **PowerShell (Windows):**
  ```powershell
  $env:PORT=3001; npm start
  ```
- **Command Prompt (CMD - Windows):**
  ```cmd
  set PORT=3001 && npm start
  ```
- **Linux / macOS / Git Bash:**
  ```bash
  PORT=3001 npm start
  ```

---

### Cách 2: Build bản Production và chạy bản đã Build

Dùng khi bạn muốn chạy bản tối ưu tốc độ như trên môi trường triển khai thực tế:

```bash
npm run build
npx --yes serve -s build -l 3000
```

- Lệnh `npm run build` tạo ra thư mục `build/` đã được tối ưu và nén gọn.
- Lệnh `npx --yes serve -s build -l 3000` khởi chạy web server tĩnh phục vụ thư mục `build/` tại **`http://localhost:3000`** mà không cần cài đặt thêm công cụ nào khác.
- Nếu muốn dùng cổng khác (ví dụ 8080):
  ```bash
  npx --yes serve -s build -l 8080
  ```
- Để **dừng server**: nhấn **`Ctrl + C`**.

---

## 5. Chạy nhanh ở những lần sau

Sau khi đã cài `node_modules` một lần, những lần sau mở máy bạn chỉ cần mở terminal và chạy **2 lệnh**:

```powershell
cd E:\facit-free-main\facit-free-main
npm start
```

Hoặc nếu cần kéo code mới nhất từ GitHub rồi chạy:

```bash
git pull origin main
npm install --legacy-peer-deps
npm start
```

---

## 6. Các lệnh Terminal hữu ích khác

| Lệnh | Tác dụng |
| :--- | :--- |
| `npm start` | Chạy dự án ở chế độ Development (`http://localhost:3000`) |
| `npm run build` | Build dự án ra thư mục `build/` (Production) |
| `npx --yes serve -s build -l 3000` | Chạy thử bản build Production tại cổng 3000 |
| `npm test` | Chạy bộ unit test (Jest) |
| `npm run lint` | Kiểm tra lỗi quy chuẩn code (ESLint) |
| `npm run lint:fix` | Tự động sửa lỗi ESLint trong `src/` |
| `npm run lint:scss` | Kiểm tra quy chuẩn style SCSS (Stylelint) |
| `npm run lint:fix-scss` | Tự động sửa lỗi SCSS |

---

## 7. Xử lý nhanh các lỗi thường gặp trên Terminal

### Lỗi 1: PowerShell báo `running scripts is disabled on this system` khi gõ `npm`
Chạy lệnh sau trên PowerShell để cho phép chạy script của người dùng hiện tại:
```powershell
Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
```

### Lỗi 2: Terminal báo `'node' is not recognized` dù vừa cài Node.js
- Đóng hoàn toàn cửa sổ terminal cũ và mở lại cửa sổ mới.
- Nếu vẫn chưa nhận trên phiên PowerShell hiện tại, nạp lại PATH tạm thời:
  ```powershell
  $env:PATH = [Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [Environment]::GetEnvironmentVariable("Path","User")
  ```

### Lỗi 3: Cổng 3000 đang được tiến trình khác sử dụng (`Something is already running on port 3000`)
- Nhấn `Y` nếu CRA hỏi chuyển sang cổng khác, hoặc chạy trực tiếp trên cổng 3001:
  ```powershell
  $env:PORT=3001; npm start
  ```
- Hoặc kiểm tra tiến trình đang chiếm cổng 3000 trên Windows PowerShell:
  ```powershell
  netstat -ano | findstr :3000
  ```
  Sau đó tắt tiến trình theo PID (thay `<PID>` bằng số ở cột cuối):
  ```powershell
  taskkill /PID <PID> /F
  ```

### Lỗi 4: Lỗi `ERESOLVE unable to resolve dependency tree` khi chạy `npm install`
Luôn thêm cờ `--legacy-peer-deps`:
```bash
npm install --legacy-peer-deps
```
