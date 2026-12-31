# Plan: HUD "Biển số"

> Bản ghi của thiết kế đã duyệt (chủ dự án xem prototype ngày 2027-01-01 và duyệt nguyên trạng). Làm trong một lượt, commit nhỏ theo từng bước.

**Mục tiêu:** HUD, tạm dừng và bảng kết quả thuộc về thế giới của game, và mỗi lần bị phạt người chơi biết lần sau làm gì.

**Hướng:** HUD làm bằng biển số xe Việt Nam, thứ trên đường sinh ra chỉ để mang con số. Màu biển nói ai đang lên tiếng. Mảng đặc, phẳng, viền 2 px; không trong suốt, không blur, không bóng đổ, không lớp phủ mờ.

| Biển | Ngoài đời | Trong HUD |
|---|---|---|
| Vàng, chữ đen | Xe kinh doanh vận tải | Tài xế: tốc độ, nút "Chơi lại", đầu bảng "Đã giao hàng" |
| Trắng, chữ đen | Xe cá nhân | Sổ ghi: thời gian, tổng phạt, tạm dừng, bảng kết quả |
| Xanh dương, chữ trắng | Xe cơ quan nhà nước | Người cầm luật: thông báo phạt, ô tổng phạt |
| Tối | (không có) | Thứ phụ: bảng phím, đầu bảng của lượt hỏng |
| Xanh lá | Màu điểm giao (`goal`) | Thưởng |

## Bố cục

```
┌──────────────────────────────────────────────────────────┐
│        [ TẠM DỪNG · Esc chạy tiếp · R chơi lại ]  ┌ trắng ───────┐
│            (cột phía trên xe: luôn trống)         │ Thời gian 0:47│
│                                                   │ Phạt     +8 s │
│                                                   └───────────────┘
│                         ▲ xe                       ┌ tối ───┐ │
│ ┌ xanh ─────────────┐                              │ Phím   │ │
│ │ hình  Tên lỗi  +3 │  ◁ ┌ vàng ──┐ ▶ (40)         │ W ga … │ │
│ │       Làm đúng là… │    │ 38 km/h│               └────────┘ │
│ └───────────────────┘     └────────┘                          │
└──────────────────────────────────────────────────────────┘
Kết thúc lượt: bảng trắng cập mép phải, chỗ xe dừng vẫn nhìn thấy.
```

## Token (`src/styles/base.css`)

| Token | Giá trị | Nguồn |
|---|---|---|
| `--plate-white` / `--plate-yellow` / `--plate-blue` / `--plate-dark` | `#f2f4f8` / `#f2c230` / `#2563c9` / `#1b2430` | `palette.ts`: `line`, `centreLine`, `signBlue`, `glass` |
| `--ink`, `--outline` | `#14171c`, `#1b2430` | `post`, `glass` |
| `--amber`, `--goal`, `--guide`, `--kerb` | `#ffa726`, `#3ddc84`, `#38bdf8`, `#9aa0a8` | `indicator`, `goal`, `guide`, `kerbstone` |
| Chữ phụ trên từng nền | `--on-white-2 #48515f`, `--on-yellow-2 #4f3d05`, `--on-blue-2 #dde8fc`, `--on-green-2 #0d3a22`, `--on-dark-2 #b4bdca` | tông của chính nền đó |
| Viền, gờ, bo góc | 2 px `--outline`; gờ trong 1,5 px cách mép 2 px; `0.38em` | |
| Thang cỡ | một `em`: `clamp(14px, 2.2vmin, 18px)` trên `.hud` | giữ công thức cũ |
| Nhịp nháy | `--blink: 0.667s` | 40 bước của sim (`BLINK_TICKS` × 2) |

Chữ: **Barlow Condensed** 600/700 cho con số, tiêu đề in hoa, phím; **Be Vietnam Pro** 400/500/600 cho chữ thường. Cả hai SIL OFL 1.1, nạp bằng `next/font/google` (`subsets: ["latin", "vietnamese"]`, `display: "swap"`), Next tải lúc build và tự host; biến CSS `--font-figures`, `--font-text` trên `<html>`. Build cần ra mạng một lần; nếu CI không ra mạng thì đổi sang `next/font/local`.

## File

| File | Việc |
|---|---|
| `src/app/layout.tsx` | nạp hai họ chữ |
| `src/styles/base.css`, `plate.css` (mới) | token, lớp `.plate`, `kbd`, số tabular |
| `src/styles/hud.css`, `hud-panels.css`, `notice.css`, `stage.css`, `result.css`, `result-lines.css` | cụm lái; biển ghi và bảng phím; thông báo; tạm dừng; bảng kết quả và các dòng của nó |
| `src/features/play/hud.tsx`, `drive-cluster.tsx`, `notices.tsx`, `picto.tsx` (mới) | bố cục mới, giữ `data-testid` và cách cập nhật theo sự kiện |
| `src/features/play/keys-legend.tsx`, `game-stage.tsx`, `result-panel.tsx`, `result-lines.tsx` (mới) | bảng phím, biển tạm dừng, bảng kết quả |
| `src/features/play/penalty-text.ts`, `pictograms.ts` (mới), `format.ts` | dòng hướng dẫn, lý do kết thúc, hình theo mã lỗi, sắp dòng theo số giây |
| `assets/ui/*.svg`, `assets/manifest.json`, `assets/art-direction.md` | bộ hình mới, lưới 32, tô đặc |
| `e2e/*.e2e.ts` | định vị theo vai trò và nhãn; thêm một test cho thông báo |

Thứ tự: plan → font → token và biển → hình → component và CSS → e2e → chụp ở 1280×800 và 800×500, soát, sửa một vòng.

## Đã chốt

| Việc | Quyết định |
|---|---|
| Câu trong thông báo phạt | Câu chung theo mã lỗi (tên lỗi, một dòng "làm đúng là thế nào", số giây). Không dùng biến thể "Biển 50: bạn đang chạy 57 km/h" |
| Dữ liệu | Không đổi sim. `Hud` có thêm `signalLit` (đèn đang sáng hay tắt, chỉ phát khi đổi) và `bonusSeconds` (tổng giây thưởng) |
| HUD khi lượt đã kết thúc | Ẩn cụm lái, thông báo và bảng phím; ở màn hẹp bảng kết quả đè lên chúng |
| Màu đỏ | Chỉ có trong hình biển báo chính thức (`#f00a0a`) và bóng đèn trong hình minh họa. Nhãn "QUÁ n" không tô đỏ: chữ trắng trên đỏ của biển chỉ đạt 4,0:1, và đỏ `#d9342b` cạnh đỏ biển thành hai màu đỏ |
| Quá tốc độ | Vẫn là giọng của tài xế, nên vẫn màu vàng: gờ trong của biển tốc độ dày lên, biển giới hạn phóng 1,16 lần, nhãn "QUÁ n" là một biển vàng nhỏ chữ mực |
| Xi nhan | Đèn trên HUD sáng và tắt cùng lúc với đèn trên xe: cả hai hỏi `lampLit` trong `src/game/signal-blink.ts` (20 bước sáng, 20 bước tắt theo `signalTicks`). Mũi tên đặc khi sáng, rỗng khi tắt; chỉ quầng sáng được mờ dần. Bật giảm chuyển động thì đèn HUD sáng đứng yên |
| Tốc độ | Chỉ còn trên biển vàng dưới xe; bỏ nhãn tốc độ vẽ cạnh xe trên canvas (dòng "Tốc độ hiện cạnh xe" ở mục 6 của thiết kế cần sửa theo) |
| Biển ngoài đường nằm sau cụm lái | Không đổi gì. Cụm lái nằm dưới xe, tức là phía sau xe: biển nào tới đó thì xe đã đi qua, và biển giới hạn trên HUD luôn là giới hạn đang áp dụng. Biển vàng đặc nên vẫn đọc rõ, không cần dải nền |
| Hàng sao | Một dải ba ô liền nhau, mỗi ô là sao đứng ngay trước điều kiện của nó, không xuống dòng: "Giao tới nơi", "Kịp hạn giao", "Và không bị phạt" |
| Bảng phím | Mở sẵn, không tự đóng. Đóng mở bằng chuột hoặc phím **K** ở bất cứ lúc nào (K không phải phím lái; H để dành cho còi theo mục 13.2 của thiết kế). Nút không nhận focus, nên Tab và Space vẫn là của xe |
| Danh sách dài ở 800×500 | Sắp theo số giây giảm dần; cuộn được bằng chuột hoặc phím ↑ ↓; có dòng nhắc "còn nữa" dính ở đáy cho tới khi cuộn hết |
| "Không nhường đường" | Sim chỉ có một mã cho cả giao lộ lẫn người đi bộ, nên chưa dùng W.208; dùng hình trung tính tự vẽ |
| "Quá tốc độ" | Lúc đang lái: biển P.127 đúng giới hạn tại lúc phạm lỗi. Bảng kết quả: hình chung, vì một lượt có thể phạm ở nhiều giới hạn |
| Hình | Tệp nhiều màu trong `public/assets/`, hiện bằng `<img>`; không còn dùng mask CSS |

## Dòng hướng dẫn (bản nháp, chưa đối chiếu văn bản luật)

Viết theo luật của game trong `docs/game-design.md` mục 4, 5 và 13. Cần người kiểm tra trước khi coi là lời dạy luật.

| Mã | Dòng hướng dẫn |
|---|---|
| `NO_SIGNAL` | Bật xi nhan trước khi chuyển làn hoặc rẽ. |
| `LATE_SIGNAL` | Bật xi nhan ít nhất 1 giây trước khi chuyển làn hoặc rẽ. (1 giây là số của game) |
| `WRONG_SIGNAL` | Rẽ bên nào thì bật xi nhan bên đó. |
| `SIGNAL_NO_TURN` | Đi thẳng thì không bật xi nhan. |
| `WRONG_LANE` | Vào đúng làn của hướng mình đi trước khi tới giao lộ. |
| `SOLID_LINE` | Vạch liền: không chuyển làn, không đè lên vạch. |
| `SPEEDING` | Giữ tốc độ không quá số ghi trên biển. |
| `CARGO_CURVE` | Giảm tốc trước khi vào cua. (luật của game) |
| `CARGO_EMERGENCY` | Phanh sớm và đều, đừng để phải phanh gấp. (luật của game) |
| `YELLOW_LIGHT` | Đèn vàng: dừng lại nếu còn kịp dừng. (mục 9: chưa kiểm tra) |
| `RED_LIGHT` | Đèn đỏ: dừng trước vạch dừng. |
| `NO_ENTRY` | Không đi vào đường có biển cấm. |
| `BAD_STOP` | Không dừng, đỗ ở đoạn có biển cấm. |
| `NO_YIELD` | Giảm tốc và nhường đường. (mục 9: chưa kiểm tra ai được ưu tiên) |
| `ROUNDABOUT_SIGNAL` (thưởng) | Xi nhan cả khi vào và khi ra. (mục 9: chưa kiểm tra) |

Lý do kết thúc: va chạm "Xe đã va chạm. Đơn bị hủy, lượt này không tính điểm."; hủy đơn "Xe đi ngược chiều. …"; hết giờ "Quá hạn giao hàng. …".

## Để sau

- Biến thể câu có số liệu ("Biển 50: bạn đang chạy 57 km/h") và biển đúng giới hạn trong bảng kết quả: cần sim ghi giới hạn kèm mỗi lỗi.
- Điều kiện sao suy ra từ `stars`; nếu luật sao đổi thì để sim trả từng điều kiện.
- W.208 cho trường hợp giao lộ, khi sim tách mã "không nhường đường".
- Màn hình dọc và điện thoại; biển phóng to ở góc phải khi đến gần (mục 6 của thiết kế).
- `DESIGN.md` và `PRODUCT.md` của impeccable.
