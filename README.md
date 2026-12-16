# S88

Dự án **S88** — ứng dụng Web Admin Dashboard xây dựng bằng **React 18**, **TypeScript**, **Bootstrap 5** và **SCSS** (dựa trên nền tảng Facit v4.1.1).

> Xem bản hướng dẫn chi tiết đầy đủ tại: [HUONG_DAN_CHAY.md](./HUONG_DAN_CHAY.md)

---

## Chạy nhanh chỉ bằng Terminal

### 1. Yêu cầu
- **Node.js >= 16** (khuyến nghị **Node.js 20 LTS**)
- **Git**

Kiểm tra nhanh trong terminal:
```bash
node -v
npm -v
git --version
```

### 2. Clone & cài đặt thư viện
```bash
git clone https://github.com/huuuy305/S88.git
cd S88
npm install --legacy-peer-deps
```

### 3. Khởi chạy chế độ Development
```bash
npm start
```
Truy cập ứng dụng tại: **http://localhost:3000** (nhấn `Ctrl + C` để dừng).

### 4. Build & chạy bản Production bằng Terminal
```bash
npm run build
npx --yes serve -s build -l 3000
```

---

## Các lệnh Terminal thường dùng

- `npm start` — Chạy chế độ phát triển (hot-reload) tại cổng `3000`.
- `npm run build` — Build bản production tối ưu vào thư mục `build/`.
- `npx --yes serve -s build -l 3000` — Chạy web server tĩnh phục vụ thư mục `build/`.
- `npm test` — Chạy kiểm thử (Jest).
- `npm run lint` — Kiểm tra ESLint.
- `npm run lint:scss` — Kiểm tra Stylelint cho SCSS.

---

## Ghi chú cấu trúc dự án

Các thư mục và file quan trọng cần giữ để dự án chạy ổn định:
- `public/` — Tài nguyên tĩnh và `index.html`.
- `src/` — Toàn bộ mã nguồn React / TypeScript / SCSS.
- `.env`, `.env.development`, `.env.production` — Biến môi trường cấu hình giao diện và ứng dụng.
- `package.json`, `tsconfig.json`, `.svgrrc` — Cấu hình dự án và TypeScript.
