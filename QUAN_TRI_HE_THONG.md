# Kiến Trúc Logic, Thuật Toán & Sổ Tay Quản Trị Lâu Dài — S88 Social Media

Tài liệu này tóm tắt cấu trúc lõi gọn nhẹ nhất của hệ thống **S88 Social Media** giúp bạn vận hành, gắn thêm nguồn API mới, mở rộng tính năng và bảo trì dễ dàng trong nhiều năm.

---

## 1. Kiến trúc 4 Module Lõi (Tách biệt hoàn toàn khỏi Route)

Thay vì viết lẫn logic tính tiền, hoàn tiền, gọi API ngoài vào từng route, toàn bộ nghiệp vụ cốt lõi nằm gọn trong `server/services/`:

| Module | File | Vai trò duy nhất (Single Responsibility) |
| :--- | :--- | :--- |
| **1. Bộ máy Tính giá & Chiết khấu** | `server/services/pricingEngine.js` | Quy đổi ngoại tệ (`USD → VNĐ`), làm tròn giá bán đẹp (`10đ / 50đ / 100đ`), tính `% lãi`, áp chiết khấu theo cấp bậc, tính tiền đơn hàng & tỷ lệ hoàn tiền 1 phần (`Partial`). |
| **2. Sổ cái Ví nguyên tử** | `server/services/walletService.js` | **1 hàm duy nhất** `applyWalletDelta()` xử lý toàn bộ cộng/trừ tiền (đặt đơn SMM, mua Kho tài nguyên, nạp VietQR, hoàn tiền tự động, hoàn 1 phần, Admin điều chỉnh) trong SQLite transaction → **không bao giờ lệch số dư hay mất lịch sử biến động**. |
| **3. Bộ định tuyến & So sánh giá Đa nguồn** | `server/services/providerRouter.js` | Quét song song tất cả nguồn API bằng `Promise.allSettled`, chuẩn hóa toàn bộ bảng giá về `VNĐ/1.000`, xếp hạng `O(N log N)` tìm gói **Rẻ nhất theo từng nền tảng**, và hỗ trợ chuyển nguồn 1 chạm mà không đổi mã dịch vụ khách đang dùng. |
| **4. Worker Tự động hóa ngầm** | `server/services/automationWorker.js` | Bộ lập lịch không cần thư viện ngoài (single-flight lock chống chạy chồng), định kỳ đồng bộ tiến độ các đơn Live theo lô 100 đơn/nguồn và tự động hoàn tiền nếu nguồn ngoài báo `Canceled` hoặc `Partial`. |
| **5. Cảnh báo Telegram & Webhook Ngân hàng** | `server/services/telegramService.js` + `server/routes/webhooks.js` | Nhận Webhook nạp tự động 24/7 từ **SePay / Casso** (chống cộng trùng theo mã giao dịch ngân hàng) và bắn cảnh báo Telegram tức thì khi có nạp tiền, đơn mới, ticket hoặc lỗi nguồn/Failover. |
| **6. Khuyến mãi, Giftcode & Affiliate** | `server/services/voucherService.js` + `server/services/affiliateService.js` | Hỗ trợ Voucher giảm `%` / giảm thẳng tiền đơn hàng, Giftcode cộng ví 1 lần/tài khoản, và tự động trích `%` hoa hồng trọn đời cho người giới thiệu (`?ref=username`) mỗi khi bạn bè nạp tiền. |
| **7. Điểm Sức Khỏe Server & Phân Tích Lãi Ròng** | `server/services/healthMetricsService.js` | Tự động đo tỉ lệ ổn định (`🟢/🟡/🔴`) & tốc độ hoàn thành thật cho từng server, tự ghi nhật ký cập nhật giá/bảo trì (`/updates`) và thống kê Lãi ròng + Cảnh báo nguồn API có tỉ lệ hủy cao ngay trên Dashboard Admin. |
| **8. Tăng trưởng & Đa kênh (VIP, Check-in, Web Con, USDT)** | `server/routes/growth.js` + `server/routes/smmApiV2.js` | Hỗ trợ Gói VIP tự động theo tháng (`/vip`), Sổ Link khách quen, Điểm danh chuỗi 7 ngày, Thuê Web Con (Child Panel), Bảo hành đổi lỗi Tài nguyên 1 chạm, Nạp USDT (TRC20/BEP20) và API V2 mua Kho Tài Nguyên (`resource_products` / `buy_resource`). |

---

## 2. Quy trình quản trị hằng ngày siêu gọn (5 phút/ngày)

1. **Săn nguồn API giá rẻ mới (`/admin/provider`):**
   - Bấm **Thêm Nguồn API mới** → nhập URL `/api/v2`, API Key, tiền tệ (`VND` hoặc `USD`), tỉ giá.
   - Chuyển sang **Tab 2** → chọn `⚡ TẤT CẢ NGUỒN — So sánh chéo tìm gói rẻ nhất` → bấm **So sánh giá mọi nguồn**.
   - Tích chọn các gói có nhãn xanh **`🏆 Rẻ nhất`** rồi bấm **Nhập gói đã chọn** (hệ thống tự nhóm và nhập từ nhiều nguồn cùng lúc).
2. **Tự động chạy ngầm không cần canh đơn:**
   - Giữ **Worker Tự động đồng bộ** ở trạng thái **Đang chạy** (mặc định mỗi 120 giây) tại Tab 1 của `/admin/provider`.
   - Khi nguồn ngoài đổi trạng thái đơn sang `Completed`, `Partial` hoặc `Canceled`, hệ thống tự cập nhật và tự hoàn tiền vào ví khách.
3. **Chỉnh giá bán hàng loạt khi biến động giá vốn (`/admin/services`):**
   - Lọc theo Nguồn API hoặc Nền tảng → nhập `% Lãi` → bấm **Áp +% theo lọc** (giá bán tự làm tròn đẹp).
4. **Cập nhật nội dung web & khuyến mãi (`/admin/cms` & `/admin/users`):**
   - Đổi tiêu đề Landing Page, Footer, link Zalo/Telegram/Hotline, lưu ý đặt đơn/nạp tiền và **Cấp bậc thành viên + % chiết khấu**.
   - Tạo **Voucher giảm giá đơn hàng** (mẫu có sẵn: `S88WELCOME`) và **Giftcode cộng tiền ví** (mẫu có sẵn: `S88GIFT20K`) tại Tab 4 của `/admin/users`.
5. **Bật nạp tiền tự động 24/7 (SePay / Casso), Bot Telegram & Nguồn dự phòng (Auto-Failover):**
   - Vào **Tab 4 tại `/admin/provider`** → Copy `Webhook URL` (`/api/webhooks/bank`) & `Webhook Secret` dán vào SePay/Casso, cấu hình **Bot Token + Chat ID Telegram** và `% Hoa hồng Affiliate`, sau đó bấm **Giả lập cộng tiền** để kiểm tra toàn luồng ngay không cần chuyển khoản thật.
   - Tại `/admin/services` → bấm **Sửa** dịch vụ để gắn **Nguồn dự phòng (Auto-Failover)** và bật **Chạy nhỏ giọt (Drip-Feed)** cho các gói chủ lực.

---

## 3. Hệ thống Font chữ chuẩn tiếng Việt & Hướng dẫn tương tác (Spotlight Tour)

- Toàn bộ giao diện dùng bộ font **`Plus Jakarta Sans`** (tiêu đề), **`Inter`** (14px nội dung sắc nét) kết hợp **`JetBrains Mono`** (mã đơn/tài nguyên) và `font-variant-numeric: tabular-nums` để cột giá tiền thẳng hàng tuyệt đối.
- Tích hợp **Hướng dẫn thao tác 7 bước bằng tiếng Việt (`@reactour/tour`)** ngay trên thanh Header để khách mới dễ làm quen trong 30 giây.
- Cấu hình tập trung tại `public/index.html`, `src/styles/settings/_index.scss` và `src/steps.tsx`.

---

## 4. Sao lưu (Backup) & Phục hồi dữ liệu an toàn

Toàn bộ dữ liệu (thành viên, số dư, đơn hàng, nguồn API, kho tài nguyên, cấu hình CMS) được lưu gọn trong duy nhất 1 thư mục `server/data/`:
- `server/data/s88.sqlite` — Cơ sở dữ liệu SQLite chính.
- `server/data/.jwt_secret` — Khóa bí mật phiên đăng nhập.

**Sao lưu nhanh bằng 1 lệnh PowerShell:**
```powershell
Copy-Item -Recurse -Force server\data ("backup_s88_" + (Get-Date -Format "yyyyMMdd_HHmm"))
```
Khi chuyển sang VPS/máy chủ mới, chỉ cần `git clone`, `yarn install`, `yarn build`, copy thư mục `server/data/` sang rồi chạy `yarn serve`!
