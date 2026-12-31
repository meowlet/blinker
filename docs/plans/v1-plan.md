# Blinker v1: kế hoạch kỹ thuật

Cập nhật: 2026-12-31. Luật chơi, điều khiển và mức phạt nằm ở [../game-design.md](../game-design.md); file này giữ **kỹ thuật và thứ tự làm**.
Nguồn: mục 2, 8 và 10 của bản bàn giao `PLAN.md`, đã đối soát với repo ngày 2026-12-31.

**Phạm vi v1: chương 1 với 5 màn, cộng thử thách ngày, chạy trên máy tính.**

## 1. Tiến trình

Đã xong:

- [x] Chốt ý tưởng, điều khiển, góc nhìn, cách tính điểm
- [x] Bản thử một tình huống: chuyển làn, dừng đèn đỏ, rẽ trái (`prototype/index.html`, chưa có trong repo)
- [x] Kiểm tra nguồn biển báo SVG và quy chuẩn đang áp dụng
- [x] Chọn tech stack, đối soát với repo
- [x] Repo: Next.js, TypeScript strict, PixiJS, Supabase local, Vitest, Playwright, CI, hook và skill cho agent
- [x] Khung `sim` theo bước nguyên, luật determinism ép bằng lint và test

Chưa làm:

- [ ] Chuyển logic bản thử vào `src/game/sim` (Bước 1)
- [ ] Vòng xuyến, vượt xe lấn làn ngược chiều, tấp lề, làn sắp hết
- [ ] Màn chơi đọc từ JSON, nhiều màn
- [ ] Server chấm điểm, leaderboard
- [ ] Dùng biển SVG thật (bản thử đang tự vẽ biển)

Chưa có phản hồi chơi thử về các câu hỏi ở mục 11 của thiết kế.

## 2. Quyết định kỹ thuật đã chốt

| Việc | Chốt | Lý do ngắn |
|---|---|---|
| Stack | Next.js 16 trên Vercel, PixiJS 8, Supabase, TypeScript, Bun | Một repo, gói miễn phí đủ để bắt đầu |
| Thư mục | `src/game/{sim,loop,render,input,levels}`, test nằm cạnh file, `e2e/` | Lint và hook của repo gắn theo đường dẫn này |
| Thời gian trong `sim` | Đếm bước bằng số nguyên, 60 bước mỗi giây; `step` không nhận thời gian | Cộng dồn mili giây bằng số thực làm client và server lệch nhau |
| Đầu vào của `sim` | Chỉ `press(lệnh)` và `release(lệnh)` gắn với số thứ tự bước | Một lượt chơi chạy lại được từ danh sách này |
| Toán trong `sim` | Cấm `sin`, `cos`, `atan2`, `hypot`, `pow`, `**` và các hàm xấp xỉ khác; dùng bảng tra, phép tính cơ bản, `Math.sqrt` | Đặc tả JavaScript cho phép các hàm này lệch giữa các engine |
| Người chơi | Đăng nhập ẩn danh của Supabase, cộng biệt danh | `player_id` ổn định không cần email; giới hạn số lần gửi theo id; nâng lên tài khoản thật sau |
| Làm mới phiên | Không có `proxy.ts`; trình duyệt tự làm mới, `/api/submit` tự xác minh token | Proxy chạy trên mọi request, tốn lượt gọi hàm của Vercel Hobby |
| Ghi điểm | Chỉ server ghi, bằng khóa bí mật (`SUPABASE_SECRET_KEY`, `src/lib/supabase/admin.ts`) | Client không được ghi thẳng vào database |
| Chữ trong game | Nhãn bám theo xe hay mặt đường vẽ trong canvas (`BitmapText`); menu, bảng điểm, tạm dừng là DOM | Tốc độ cạnh xe đổi mỗi khung hình |
| Trình duyệt kiểm thử | Node (Vitest), Chromium, Firefox; WebKit chỉ chạy trên CI | WebKit của Playwright không chạy được trên máy dev (CachyOS) |
| Giới hạn số lần gửi | Đếm trong Postgres | Không thêm dịch vụ |
| Leaderboard | Trang đọc công khai, có cache của Next | Tiết kiệm egress của Supabase |

## 3. Kiến trúc

```
Trình duyệt                               Vercel (Node)                Supabase
───────────                               ─────────────                ────────
phím ─► input ─► [bước, lệnh, nhấn/thả]
                    │
                    ▼
        sim.step (số nguyên, 60 Hz) ─► render PixiJS
                    │
        hết màn: gửi {màn, sim_version,
        seed, replay} + token ẩn danh ──► /api/submit
                                           ├ xác minh token
                                           ├ tự nạp màn theo mã
                                           ├ chạy lại replay bằng
                                           │  cùng src/game/sim
                                           └ ghi bằng khóa bí mật ──► runs (RLS:
                                                                      chỉ đọc)
        leaderboard ◄── trang có cache ◄──────────────────────────── đọc công khai
```

```
src/
  app/              trang Next, /play, /api/submit (runtime Node)
  features/         giao diện React của từng tính năng (play, leaderboard)
  game/
    sim/            xe, đèn, luật, phạt, giao thông. Không import DOM, Pixi, Next, Supabase
    loop/           đồng hồ bước cố định
    render/         PixiJS, camera, biển báo
    input/          phím → lệnh của sim
    levels/         *.json và phần đọc, kiểm tra màn
  lib/              env, client Supabase
e2e/                chạy thử trình duyệt (Playwright)
prototype/          index.html, chỉ để tham khảo
```

## 4. Quy tắc bắt buộc cho `sim`

- Bước cố định 1/60 giây, đếm bằng số nguyên, không phụ thuộc FPS. Thời gian chạy = số bước × 1000 / 60.
- Đầu vào chỉ là `press(lệnh)` và `release(lệnh)` theo số thứ tự bước.
- Không dùng `Math.random`, `Date`, `performance.now`. Ngẫu nhiên thì dùng seed nằm trong trạng thái.
- Không dùng `Math.sin`, `cos`, `atan2`, `hypot`, `pow` hay `**`. Bản thử **đang vi phạm** điều này. Phần `render` thì được dùng.
- Kết quả của server là chính thức.
- `SIM_VERSION` tăng mỗi khi hành vi của `sim` đổi. Vài replay mẫu được lưu kèm trạng thái cuối mong đợi; test đỏ nghĩa là hành vi đã đổi.

Máy ép các luật này: oxlint (`no-restricted-imports`, `no-restricted-properties`, `no-restricted-globals` cho `src/game/sim/`) và `src/game/sim/determinism.spec.ts` (toán tử `**`).

## 5. Leaderboard

Client gửi: mã màn, phiên bản `sim`, seed, danh sách `[bước, lệnh, nhấn/thả]`. Client không gửi điểm để server tin theo.

Bảng `runs` gợi ý: `id`, `player_id`, `level_id`, `sim_version`, `time_ms`, `penalty_ms`, `total_ms`, `replay` (jsonb), `created_at`. Chỉ giữ lượt tốt nhất cho mỗi người, mỗi màn, mỗi phiên bản `sim`.

- `player_id` là `auth.uid()` của phiên ẩn danh. Biệt danh nằm ở bảng riêng.
- Bật RLS. Client chỉ được đọc leaderboard, không được ghi.
- Khóa bí mật của Supabase chỉ nằm ở server, không đặt tên biến bắt đầu bằng `NEXT_PUBLIC_`.
- Giới hạn độ dài replay và số lần gửi.
- Thử thách ngày: seed do server sinh theo ngày, múi giờ `Asia/Ho_Chi_Minh`.
- Chưa cần Realtime.

Giới hạn đã biết: server chấm lại chỉ chứng minh replay hợp lệ, không chứng minh người thật chơi. Bot hoặc người chơi chậm từng khung hình vẫn nộp được điểm đẹp. Chấp nhận cho v1.

Khi có người lạm dụng tạo tài khoản ẩn danh: bật captcha (Turnstile) cho đăng nhập ẩn danh.

### Giới hạn gói miễn phí (xem ngày 2026-12-30)

| Dịch vụ | Giới hạn |
|---|---|
| Vercel Hobby | 4 giờ CPU, 100 GB băng thông, 1 triệu lượt gọi hàm mỗi tháng |
| Supabase Free | 500 MB database, 5 GB egress, tạm dừng sau 1 tuần không hoạt động |

Cần đọc lại điều khoản Vercel Hobby về dùng cho mục đích thương mại trước khi kiếm tiền từ game.

## 6. Các bước

### Bước 1. Chuyển bản thử vào `sim`
- Chép `prototype/index.html` vào repo để tham khảo.
- Chuyển logic sang `src/game/sim`, bỏ các hàm toán bị cấm. Thêm `src/game/input`.
- **Xong khi:** mỗi lỗi ở mục 5 của thiết kế có test phạm và test không phạm. Chuỗi phím mẫu về đích không lỗi. Chạy cùng một replay trên Node, Chromium và Firefox (thêm WebKit trên CI) ra trạng thái cuối giống hệt nhau.

### Bước 2. Vẽ bằng PixiJS và đọc màn từ JSON
- Đường là đồ thị gồm đoạn, làn, nút giao và lối ra.
- Thay biển tự vẽ bằng SVG.
- **Xong khi:** tình huống rẽ trái chạy từ JSON và chơi giống bản thử.

### Bước 3. Mở rộng tình huống
- Vòng xuyến, ngã ba, ngã năm, tấp lề, vượt xe, làn sắp hết.
- **Xong khi:** mỗi tình huống có một màn thử và một replay mẫu không lỗi.

### Bước 4. Chương 1
- 5 màn, hướng dẫn phím dần, tính sao, xem lại lỗi kèm giải thích luật.
- **Xong khi:** người chưa từng chơi qua được màn 1 mà không cần giải thích.

### Bước 5. Server và leaderboard
- Đăng nhập ẩn danh, biệt danh, `/api/submit`, bảng `runs`, RLS, giới hạn số lần gửi, thử thách ngày.
- Đo thời gian CPU cho mỗi lượt chấm.
- **Xong khi:** replay bị sửa hoặc điểm giả bị từ chối, và client không ghi thẳng vào database được.

### Để sau
Điện thoại, xe máy, đua với bóng ma, chương 2 trở đi.
