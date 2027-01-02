# Plan: âm thanh của game

> **Cho agent thực hiện:** làm theo mục Workflow của `CLAUDE.md`, kiểu subagent như `core-gameplay-plan.md`: mỗi task một agent làm, một agent khác soát (chỉ đọc), sửa xong mới sang task kế. Các bước dùng ô `- [ ]`. **Chưa task nào bắt đầu trước khi chủ dự án duyệt bảng quyết định bên dưới.** Plan này chỉ là tài liệu: chưa có dòng code nào, chưa cài package nào.

**Mục tiêu:** mỗi tiếng trong game nhắc lại một bài học luật đang hiện trên màn hình (xi nhan còn bật, vừa bị phạt nặng hay nhẹ, sắp quá tốc độ, làn bên có xe). Tắt tiếng thì game vẫn đọc được đầy đủ.

**Cách làm:** một hàm thuần đổi hai `RunState` liền nhau thành danh sách tiếng cần phát (`Cue[]`), một "đạo diễn" lo ưu tiên và chống lặp, và một lớp mỏng phát bằng Web Audio. Hai phần đầu test được trong Node, không cần loa. `AudioContext` chỉ được tạo ở lần bấm phím đầu tiên.

**Công nghệ (đề xuất, chờ D1–D2):** Web Audio API có sẵn trong trình duyệt, tiếng tổng hợp bằng code. **Không thêm package.** Phương án thay thế đã tra: `@pixi/sound` 6.2.0.

**Spec:** `docs/game-design.md` mục 4 (điều khiển), 5 (lỗi và mức phạt), 6 (hiển thị); `docs/plans/hud-plates-plan.md` (xi nhan, thông báo phạt, bảng phím).

**Skill đã chạy khi viết plan (2027-01-01):** `writing-plans`, `audio-design`, `pixijs-sound`, `game-feel`. Chưa chạy `save-systems` (Task 4 chạy).

## Quyết định cần duyệt trước khi làm

| Mã | Context | Đề xuất | Note |
|---|---|---|---|
| D1 | Thư viện phát tiếng | **Web Audio thuần**, không package. Lý do ở bảng "Thư viện đã so" | Duyệt? Nếu D2 chọn file thì `@pixi/sound` 6.2.0 (MIT) là lựa chọn hợp lý, và đó là dependency mới cần duyệt riêng |
| D2 | Tiếng lấy từ đâu | **Tổng hợp bằng code** (dao động + nhiễu lọc), khoảng 20 công thức trong một file dữ liệu | Hệ quả từng nguồn ở bảng "Nguồn tiếng". Chưa ai nghe các công thức này: Task 3 dừng chờ nghe duyệt ba tiếng mẫu |
| D3 | Định dạng và ngân sách | Tổng hợp: 0 byte file. Nếu dùng file: mono, `.ogg` kèm `.mp3`, mỗi tiếng ≤ 15 kB, cả bộ ≤ 150 kB | `public/assets/` hiện 268 kB cho toàn bộ hình. File tiếng phải nằm ở `public/sounds/`: `scripts/build-assets.ts` xoá sạch `public/assets/` mỗi lần dựng |
| D4 | Âm lượng và tắt tiếng | Mặc định **bật**, một mức cố định (`MASTER_GAIN = 0.8`, có bộ nén chặn đỉnh). Tắt/bật bằng phím **M** và một nút biển tối trên HUD, cạnh bảng phím. Chưa có thanh âm lượng | M chưa ai dùng (đã grep); H để dành cho còi. Thanh âm lượng làm cùng màn cài đặt sau này |
| D5 | Tiếng động cơ | **Không có tiếng động cơ.** Thay bằng nền gió/mặt đường rất nhỏ, to và sáng dần theo tốc độ, im khi xe đứng | Xe chạy đều suốt 130 giây: một nốt động cơ giữ nguyên thì mỏi tai và che tiếng xi nhan. Chọn khác: (a) im hẳn, (c) động cơ có cao độ |
| D6 | Nhạc | **Không có nhạc** ở bản này | Lượt ngắn, chơi lại liên tục, tiếng xi nhan cần nền yên. Nhạc kéo theo giấy phép và một hệ thống riêng |
| D7 | Tiếng báo trước đèn vàng, đèn đỏ | **Im lặng.** Đèn là thứ phải nhìn; tiếng phạt +30 giây là bài học | Chọn khác: một tiếng ngắn lúc đèn phía trước vừa vàng trong tầm 80 m. Nên quyết sau khi có người chơi thử |
| D8 | Tiếng trợ lái: chuông quá tốc độ, tiếng "làn bên có xe" | **Có cả hai**, vì mỗi tiếng có hình đi kèm (nhãn "QUÁ n", mũi tên gạch chéo) và báo trước khi bị phạt hay bị đâm | Chuông quá tốc độ kêu một lần lúc vượt giới hạn + 4 km/h, tức 1,2 giây trước khi bị phạt. Bỏ được từng tiếng |
| D9 | Phím K (bảng phím) | **Im lặng** | Không dạy luật; thêm tiếng cần một đường gọi riêng từ React cho đúng một chỗ dùng |

### Thư viện đã so (tra 2027-01-01 bằng `npm view` và tarball tải vào scratchpad, không cài vào dự án)

| | Web Audio thuần | `@pixi/sound` 6.2.0 | `howler` 2.2.4 |
|---|---|---|---|
| Giấy phép | chuẩn trình duyệt | MIT | MIT |
| Kích thước | 0 kB thư viện | `dist/pixi-sound.js` 46,9 kB, gzip 12,5 kB | `howler.min.js` 36,2 kB, gzip 9,7 kB |
| Bảo trì | — | npm ghi sửa lần cuối 2026-12-11; peer `pixi.js ^8.0.0` | npm ghi sửa lần cuối 2023-09-19 |
| Mở khoá tiếng | tự viết | chỉ nghe `mousedown`, `touchstart`, `touchend`; **bấm phím không mở khoá** (skill `pixijs-sound`, `references/autoplay-and-ios.md`) | chưa tra |
| Vòng đời | mình tạo, mình đóng | singleton `sound`, tạo `AudioContext` ngay lúc import | singleton toàn cục |
| Tổng hợp tiếng | có sẵn | không; chỉ nhận file hoặc `AudioBuffer` | không |

Vì sao đề xuất Web Audio thuần: game chỉ điều khiển bằng phím nên với `@pixi/sound` vẫn phải tự viết phần mở khoá; singleton tạo context lúc import đi ngược quy tắc "thứ gì `createGame` tạo thì `destroy()` giải phóng"; và tiếng tổng hợp thì thư viện không giúp gì. Kích thước sau tree-shaking trong bundle của Next **chưa đo**.

### Nguồn tiếng: mỗi lựa chọn kéo theo gì

| Nguồn | Kéo theo |
|---|---|
| Tổng hợp bằng code (đề xuất) | Không file, không giấy phép, không có bước nạp để hỏng. Tiếng sẽ "điện tử", hợp với hình phẳng; va chạm và phanh rít khó giống thật. Agent không nghe được: phải có người nghe duyệt |
| File ghi âm hoặc CC0 | Tiếng thật hơn. Mỗi file thêm một dòng nguồn và giấy phép vào danh sách "Trước khi release"; cần nạp, giải mã, hết giờ 5 giây; cần mở rộng pipeline hoặc thư mục `public/sounds/` |
| Sinh bằng AI | Như file, cộng điều khoản của dịch vụ và không lặp lại được. Plan hình đã chọn không dùng công cụ sinh; nên giữ nhất quán |

Đổi nguồn sau này chỉ đụng `sound-recipes.ts`, `voice.ts` và `web-audio-output.ts`; bảng tiếng, hàm ánh xạ và test của chúng giữ nguyên.

## Ràng buộc chung

- **`sim` thuần và tái lập từng bit.** Âm thanh chỉ *đọc* `RunState`; không ghi, không thêm trường, không có logic tiếng trong `src/game/sim/`. `SIM_VERSION` (20) không đổi, replay không dựng lại. `.oxlintrc.json` thêm `**/audio` và `**/audio/**` (mọi độ sâu, kể cả `@/game/audio` và `../audio` không đường dẫn con) vào nhóm cấm import của `sim`, `loop`, `input`; `audio/` cũng như ba thư mục đó cấm `react`, `react-dom` cùng mọi đường dẫn con của chúng (`react/**`, `react-dom/**`).
- **Render chỉ vẽ, không quyết định**; âm thanh cũng vậy: nó không đổi điều gì trong game.
- **PixiJS sau một dynamic import duy nhất.** `src/game/audio/` không import `pixi.js` (kể cả đường dẫn con), `render/`, React, Next hay Supabase (thêm override oxlint); nó được nạp qua `create-game.ts`, tức cùng chunk động.
- **`destroy()` giải phóng hết**: listener, node, `AudioContext.close()`. StrictMode mount hai lần thì còn đúng một context; lần mount đầu không tạo context nào vì chưa có phím bấm.
- **Mất tiếng không bao giờ làm hỏng game**: không `await` nào của game chờ âm thanh; mọi lỗi của lớp phát bị nuốt và hiện thành trạng thái `failed` trên nút.
- Mọi thứ hẹn giờ bằng đồng hồ của `AudioContext`, không dùng `setTimeout`. **Tiếng phát từ bộ đệm dựng sẵn, không có khoản hẹn trước:** sau cử chỉ mở khoá, `renderCues` (`voice.ts`) dựng mỗi `CueId` một lần thành `AudioBuffer` bằng `OfflineAudioContext` ở đúng tần số mẫu của context (22 tiếng, 648 kB, 8–38 ms); `play()` nối một `AudioBufferSourceNode` và gọi `start(0)` (ngay bây giờ), hoặc `start(currentTime + delayMs / 1000)` khi `delayMs` dương (`delayMs` âm tính là 0). Tiếng bắt đầu muộn vẫn phát trọn từ mẫu đầu, nên luồng chính bận không làm mất tiếng nữa. Trạng thái `on` chỉ được báo khi context đã `running` **và** bộ đệm đã dựng xong; tiếng được yêu cầu trước lúc đó **bị bỏ, không phát bù** (cùng hành vi với tiếng của chính phím mở khoá); dựng hỏng thì `failed` và nhả hết. Biến tấu cao độ của một công thức (`detune`) áp bằng `playbackRate` của nguồn (`1 ± detune`, độ dài đổi theo cùng tỉ lệ), không dựng nhiều bản. **Khoản hẹn trước `lead` chỉ còn cho thay đổi âm lượng:** tắt tiếng, giữ `world`, ép nền, mức nền và đoạn tắt dần của một tiếng bị dừng bắt đầu ở `currentTime + lead` (`soon()` trong `voice.ts`). Vì tiếng không còn chờ cùng khoản đó, lớp phát giữ thứ tự quanh nút tắt tiếng bằng hai luật: đang tắt tiếng thì `play()` không phát gì (không có 45 ms đầu lọt ra trước khi `master` về 0), và tiếng được yêu cầu ngay sau khi bật lại (`uiResume`) bắt đầu đúng lúc `master` mở, tức `currentTime + lead`, nên không mất phần đầu. Quy tắc cho mọi thay đổi âm lượng: `cancelScheduledValues(lead)` rồi `setTargetAtTime(đích, lead, hằng số)`, không bao giờ đọc `gain.value` rồi ghi lại ở thời điểm khác. Đường cong đó tự bắt đầu từ giá trị của tham số ở đúng thời điểm `lead`, nên lần bấm thứ hai khi lần trước còn chờ hoặc đang trượt không tạo bậc (Firefox không có `cancelAndHoldAtTime`). Hằng số thời gian: tắt tiếng 2,5 ms, giữ `world` 12,5 ms (`MUTE_S`, `HOLD_S` chia 4), ép nền 20 ms xuống và 100 ms lên, nền 80 ms. Đo ở 48 kHz trên cả hai trình duyệt: bước lớn nhất giữa hai mẫu là 0,0066 (tắt tiếng) và 0,0013 (giữ) trong mọi chuỗi bấm, kể cả bấm lại sau 20, 30, 70 ms (trước: tới 0,8); kể từ lúc gọi, mức xuống −20 dB sau 51,1 ms (trước 54,3) và −40 dB sau 56,9 ms (trước 55,3) khi tắt tiếng, 74,1 ms (trước 90,4) và 102,9 ms (trước 94,8) khi giữ. `lead` là 45 ms làm tròn lên số nguyên khối 128 mẫu của context (`leadOf`: 45,33 ms ở 48 kHz, 46,44 ms ở 44,1 kHz). Lý do: ở Firefox `currentTime` đứng yên suốt một task của luồng chính và lệnh chỉ tới luồng âm thanh khi task xong, nên một đường trượt hẹn "ngay bây giờ" sau khi luồng chính bận đã nằm trong quá khứ và thành một bậc (đoạn trượt 10 ms của tắt tiếng: bước 1,0). Đo trên máy này (Firefox 162, 48 kHz, mỗi vòng của luồng âm thanh 512 mẫu = 10,67 ms): độ chậm bằng thời gian bận làm tròn lên theo bước 10,67 ms. Đo sau khi đổi sang bộ đệm (2027-01-02, context thật, 48 kHz, 12 lần mỗi ô): tiếng tách xi nhan đủ mức (−21,92 / −20,69 dBFS) ở Firefox sau 0, 16, 33, 50 và 100 ms bận (trước: mất 12/12 ở 50 ms, im hẳn ở 100 ms), Chrome như cũ; mức của cả 22 công thức lệch nhiều nhất 0,01 dB so với lúc tổng hợp trực tiếp; từ lúc gọi `play()` tới mẫu đầu ở đầu ra còn 6,02 ms (6 ms nhìn trước của bộ nén) thay vì 51,35 ms ở cả hai trình duyệt khi luồng chính rảnh; ở Firefox cộng thêm thời gian bận của chính task đó (16 ms bận: 16,69–27,35 ms; 50 ms: 38–70 ms; 100 ms: 102–113 ms). e2e "trang bận" ghim điều này bằng ba tiếng tách sau 50 ms bận, trên mọi máy.
- `Math.random` chỉ được dùng trong `voice.ts` (biến tấu cao độ). Nhiễu sinh bằng LCG hạt giống cố định để số đo lặp lại được.
- Không `any`, không `as unknown as`, không comment, file dưới khoảng 250 dòng (`create-game.ts` đang 200 dòng: chỉ nhận các dòng gọi), commit một dòng Conventional Commits theo đường dẫn, test viết trước và thấy đỏ.
- Không bịa số: mọi tần số, độ dài, mức trong plan là **giá trị khởi điểm chưa ai nghe**; số đo thật ghi vào "Tiến độ".

## Bảng tiếng

Cột "Khi nào" là điều kiện trên hai trạng thái liền nhau (`prev` → `next`). Ưu tiên: 1 cao nhất. Mọi tiếng là một phát (one-shot) trừ hai nền ở cuối.

| `CueId` | Tiếng | Khi nào | Ưu tiên, ép nền | Biến tấu | Giúp người chơi đọc gì |
|---|---|---|---|---|---|
| `signalTick` / `signalTock` | tách cao / tách thấp, 12 ms | `lampLit(car)` đổi từ tắt sang sáng / sáng sang tắt (`src/game/signal-blink.ts`, cùng nguồn với đèn trên xe và trên HUD) | 12, không ép | không | Xi nhan còn bật (lỗi "bật xi nhan nhưng đi thẳng", "chuyển làn xong phải tự tắt"). Tiếng tách thứ tư rơi vào lúc `signalTicks` chạm 60 = `SIGNAL_MIN_TICKS` (60 = 3 × `BLINK_TICKS`): nghe đủ bốn tiếng là đã xi nhan đủ 1 giây. Lệch một bước so với lúc luật xét thì chưa kiểm |
| `laneStart` | xoẹt ngắn 180 ms | `car.laneChange` từ `null` sang khác `null` | 10 | cao độ ±4% | Xe *thật sự* bắt đầu sang làn; lỗi xi nhan xét ở đúng lúc này, không phải lúc bấm (lệnh được nhớ 0,5 giây) |
| `laneBarred` | hai tiếng trầm 60 ms | bên S: `laneBusy[S]` vừa bật khi `car.signal === S`, hoặc vừa bấm `laneLeft`/`laneRight` về bên đang bị gạch | 7; thắng `laneStart` cùng khung | không | Mũi tên làn đang gạch chéo: đừng sang. Chỉ kêu khi người chơi đã tỏ ý sang bên đó |
| `overLimit` | chuông đôi 880 Hz | `car.speedingTicks` từ 0 lên > 0 | 8; cách nhau ≥ 180 bước | không | Đã quá giới hạn + 4 km/h, còn 1,2 giây (`SPEEDING_TICKS` 72) trước khi bị phạt |
| `screech` | rít 450 ms | lỗi mới có mã `CARGO_EMERGENCY` | 6 | cao độ ±4% | Phanh gấp khi chở hàng |
| `cargoShift` | thịch trầm 160 ms | lỗi mới có mã `CARGO_CURVE` | 6 | cao độ ±4% | Hàng xô vì vào cua quá nhanh |
| `fineSmall` / `fineMedium` / `fineLarge` | 2 / 2 / 3 nốt đi xuống, dài dần | `penalties` dài thêm; bậc theo `PENALTY_SECONDS` lớn nhất trong các lỗi mới: ≤ 3 / ≤ 10 / > 10 giây. Trễ 150 ms nếu cùng bước có `screech` hoặc `cargoShift` | 4 / 3 / 2; `fineLarge` ép nền 600 ms. Một bước chỉ phát bậc cao nhất | **không** (phải nhận ra ngay) | Vừa bị phạt và nặng cỡ nào, không cần rời mắt khỏi đường. Quá tốc độ lặp mỗi 2 giây thì tiếng cũng lặp |
| `bonus` | 2 nốt đi lên | `bonuses` dài thêm | 5 | không | Được thưởng (xi nhan đủ ở vòng xuyến) |
| `turnNow` / `turnUnset` | một / hai tiếng "đinh" | `TurnHint.metres` vừa về 0 (biển ghi "Ngay"); `turnUnset` khi `onRoute === false`. Bỏ qua khi `turn === "straight"` và `onRoute` | 9; cách nhau ≥ 120 bước | không | Lối rẽ ở ngay đây; hai tiếng = chưa chọn đúng lối ra. Ở vòng xuyến đây là lúc bấm E |
| `crash` | ầm 500 ms | `endCues`: `status === "crashed"` | 1; dừng mọi tiếng khác | không | Lượt bị hủy |
| `runFailed` | 2 nốt trầm | `endCues`: `voided`, `timedOut` | 1; dừng mọi tiếng khác | không | Lượt không tính điểm |
| `delivered`, `star1`–`star3` | hợp âm rải, rồi mỗi sao một nốt cao dần | `endCues`: `delivered`; sao thứ k trễ 400 + 220·k ms, đủ `result.stars` nốt | 1 | không | Giao xong và được mấy sao |
| `uiPause` / `uiResume` | 2 nốt xuống / lên, 60 ms | người chơi bấm Esc (không kêu khi tự tạm dừng vì mất focus); `uiResume` cũng kêu khi bật tiếng lại | 11 | không | Game đã dừng / chạy tiếp |
| `uiRestart` | một nốt 80 ms | R hoặc nút "Chơi lại" | 11 | không | Lượt mới bắt đầu, tiếng lượt cũ đã tắt |
| nền `road` | nhiễu lọc thấp, lặp | mỗi khung: mức = `car.speed / MAX_SPEED`, 0 khi lượt đã kết thúc | dưới mọi tiếng; bị ép | — | Nhanh hay chậm, và im lặng khi đứng chờ đèn |
| nền `brake` | nhiễu lọc dải 700 Hz, lặp | mỗi khung: `min(car.brakeTicks, BRAKE_RAMP_TICKS) / BRAKE_RAMP_TICKS` khi `speed > 0`, ngược lại 0 | dưới mọi tiếng | — | "Giữ S càng lâu phanh càng mạnh": tiếng lớn dần trong 2/3 giây |

**Phải im lặng:** ga (W) và lúc xe tự về số tròn; chọn lối ra ← →; chuyển làn xong; đèn đổi màu (D7); xe khác, xi nhan và phanh của xe khác; người đi bộ; còi (chưa có phím, chưa có luật); đồng hồ và hạn giao; sao không đạt; bảng phím (D9); trang `/dev/parity`.

## Kiến trúc

```
step() ─► RunState ─┬─► render.draw                       (như cũ)
   (sim không biết  │
    gì về tiếng)    └─► tickCues(prev, next) ─┐
hudOf() ─► Hud đổi ───► turnCues(prev, next) ─┤              src/game/audio/
scoreRun() lúc hết ───► endCues(result) ──────┼─► SoundDirector ──► SoundOutput (interface)
mỗi khung ────────────► bedLevels(state) ─────┘   ưu tiên, chống lặp,      │
Esc / R / M ──────────► setPaused / restarted / setMuted   tắt tiếng        ▼
                                                              createWebAudioOutput
phím hoặc chuột đầu tiên ─► AudioGate ─► new AudioContext ─► resume()       │
                                                                            ▼
 tiếng ─► sfx ─┐                                                            
 nền ─► bedDuck ┴► world (tạm dừng: 0) ─┐
 ui ────────────────────────────────────┴► master (tắt tiếng: 0) ─► nén chặn đỉnh ─► loa
```

| File (mới, trong `src/game/audio/`) | Việc | Test trong Node |
|---|---|---|
| `cues.ts` | `CUE_IDS`, `CueId`, `Cue`, `BedLevels`, `SoundStatus`, `SoundOutput`, `CUE_PRIORITY`, `CUE_GAP_TICKS` | qua các spec khác |
| `sound-cues.ts` | bốn hàm thuần ở dưới | `sound-cues.spec.ts`, `sound-cues-town.spec.ts` |
| `sound-director.ts` | gom tiếng theo bước, xả theo khung, ưu tiên, khoảng cách tối thiểu, tạm dừng, chơi lại, tắt tiếng | `sound-director.spec.ts` (đầu ra giả ghi lại lời gọi) |
| `audio-gate.ts` | tạo context ở cử chỉ đầu, `resume`, ẩn tab thì `suspend`, `close` | `audio-gate.spec.ts` (context giả) |
| `sound-recipes.ts` | `RECIPES: Record<CueId, Recipe>`, `BEDS` (dữ liệu) | `sound-recipes.spec.ts` |
| `voice.ts` | `playRecipe` dựng node từ một công thức trên `BaseAudioContext`; `renderCues` dựng mỗi tiếng thành `AudioBuffer`; `playBuffer` phát một bộ đệm (cao độ, tắt dần khi dừng); nền | qua `web-audio-output*.spec.ts` (context giả); tiếng thật đo ở `/dev/sounds` |
| `limiter.ts` | tầng cuối: bộ nén gối cứng và hệ số bù trừ phần khuếch đại tự động của nó; dùng chung cho lớp phát và công cụ đo | qua `web-audio-output.spec.ts`; dựng thật ở `/dev/sounds` (e2e) |
| `web-audio-output.ts` | `SoundOutput` thật: các bus, tầng chặn đỉnh, nền, listener, trần 8 tiếng cùng lúc | `web-audio-output.spec.ts` (context giả: hỏng thì im và nhả hết, trần số tiếng), `-gains.spec.ts` (lịch của tắt tiếng, giữ, ép nền), `-stops.spec.ts` (tắt dần khi dừng), `-routing.spec.ts` (bỏ qua khi context không chạy, bus `ui`); tiếng thật qua e2e |

```ts
export type Cue = { id: CueId; delayMs: number };
export type BedLevels = { road: number; brake: number };
export type SoundStatus = "locked" | "on" | "failed";
export type SoundOutput = {
  play(cue: Cue): void;
  setBeds(levels: BedLevels): void;
  duck(ms: number): void;
  setWorldHeld(held: boolean): void;
  setMuted(muted: boolean): void;
  stopAll(): void;
  destroy(): void;
};

export type SoundView = { state: RunState; laneBusy: LaneWarning };
export function tickCues(prev: SoundView, next: SoundView): Cue[];
export function turnCues(prev: TurnHint | null, next: TurnHint | null): Cue[];
export function endCues(result: RunResult): Cue[];
export function bedLevels(state: RunState): BedLevels;

export type SoundDirector = {
  tick(prev: SoundView, next: SoundView): void;
  hud(prev: Hud | null, next: Hud): void;
  frame(state: RunState): void;
  ended(result: RunResult): void;
  setPaused(paused: boolean, byPlayer: boolean): void;
  restarted(): void;
  setMuted(muted: boolean): void;
  destroy(): void;
};
export function createSoundDirector(output: SoundOutput): SoundDirector;

export type GatePort = {
  readonly state: AudioContextState;
  resume(): Promise<void>;
  suspend(): Promise<void>;
  close(): Promise<void>;
};
export type AudioGate<C extends GatePort> = {
  context(): C | null;
  gesture(): void;
  setHidden(hidden: boolean): void;
  destroy(): void;
};
export function createAudioGate<C extends GatePort>(
  make: () => C,
  onStatus: (status: SoundStatus) => void,
): AudioGate<C>;

export type Tone = {
  wave: OscillatorType | "noise";
  fromHz: number;
  toHz: number;
  startMs: number;
  lengthMs: number;
  peak: number;
  filter: { type: "lowpass" | "bandpass"; hz: number; q: number } | null;
};
export type Recipe = { tones: readonly Tone[]; detune: number };
export function playRecipe(
  context: BaseAudioContext,
  to: AudioNode,
  recipe: Recipe,
  at: number,
): void;
export function renderCues(
  recipes: Record<CueId, Recipe>,
  sampleRate: number,
): Promise<Map<CueId, AudioBuffer>>;
export function playBuffer(
  context: BaseAudioContext,
  to: AudioNode,
  buffer: AudioBuffer,
  detune: number,
  delayS: number,
): CueVoice;

export function createWebAudioOutput(
  onStatus: (status: SoundStatus) => void,
): SoundOutput & { level(): number };
```

Hành vi đã chốt trong thiết kế:

| Tình huống | Hành vi |
|---|---|
| Chính sách autoplay | Không tạo `AudioContext` lúc mount. `keydown` hoặc `pointerdown` đầu tiên trên `window` gọi `gate.gesture()`: tạo context, `resume()`. Listener giữ tới khi `state === "running"` vì Esc và phím tắt của trình duyệt không tính là cử chỉ (MDN "User activation", đọc 2027-01-01) |
| Tiếng của chính phím mở khoá | Đạo diễn vẫn tính tiếng, đầu ra bỏ qua khi context chưa `running` hoặc bộ đệm chưa dựng xong (8–38 ms sau cử chỉ); không dồn lại để phát bù. Số đo dưới đây là của bản tổng hợp trực tiếp, trước khi có bộ đệm. Có kêu hay không là tuỳ trình duyệt: bấm chuột vào nút "Nghe" ở `/dev/sounds` làm lần bấm đầu thì Chrome 159 kêu (context `running` ngay trong `pointerdown`), Firefox 162 chưa kêu (đo 2027-01-02) |
| Tạm dừng (Esc, mất focus) | `setWorldHeld(true)`: bus `world` về 0 trong 50 ms; bus `ui` vẫn kêu. Chạy tiếp thì về 1 |
| Tab ẩn | `gate.setHidden(true)` → `suspend()`; hiện lại → `resume()`. Game vốn đã tự tạm dừng khi ẩn |
| Chơi lại | `restarted()`: `stopAll()`, xoá hàng chờ và mốc chống lặp, phát `uiRestart`. Không bao giờ so trạng thái cuối lượt cũ với trạng thái đầu lượt mới |
| Bắt kịp nhiều bước trong một khung (tối đa 5) | Tiếng gom theo bước, xả một lần mỗi khung: mỗi `CueId` nhiều nhất một lần, nhiều nhất 3 tiếng (không tính `signalTick`/`signalTock`), theo ưu tiên |
| Tắt tiếng | Đạo diễn không gọi `play`; `master` về 0. Nền vẫn được cập nhật để bật lại là có ngay |
| Trang `/dev/parity`, server chạy lại replay | Im lặng theo cấu trúc: chỉ `create-game.ts` dựng âm thanh, `sim` bị lint cấm import `audio` |
| Không có Web Audio, `new AudioContext()` ném lỗi, `resume()` bị từ chối | Trạng thái `failed`, nút ghi "Không có tiếng", game chạy bình thường |
| Nạp trước | Tổng hợp: không có file để nạp; 22 bộ đệm dựng một lần sau cử chỉ mở khoá, hỏng thì `failed`. Nếu D2 chọn file: `fetch` + `decodeAudioData` sau khi có context, bọc trong hàm hết giờ 5 giây như `orNull` của `render/asset-book.ts` (`LOAD_TIMEOUT_MS`); tiếng nào hỏng thì im, các tiếng khác vẫn kêu |

Mức (chủ dự án duyệt 2027-01-02, chờ nghe trong game): tổng `peak` của một công thức ≤ 0,5 (không đổi); mức tiếng nâng ở bus, không ở từng công thức: bus `sfx` × `CUE_GAIN` 2,5 (+8,0 dB), bus `ui` × `UI_GAIN` 1,75 (+4,9 dB, để tiếng giao diện nằm dưới tiếng phạt); nền `road` 0,2 (trong khoảng duyệt 0,15–0,2; trước là 0,05), `brake` ≤ 0,06 (chưa đổi: giờ nhỏ hơn nền đường 14 LU, chủ dự án nghe rồi quyết). Đo bằng `ffmpeg … -af ebur128=peak=true` trên bản dựng ngoài loa 48 kHz qua `master` và tầng chặn đỉnh, cùng các bản phối của bản soát đầu (Chrome; Firefox lệch nhiều nhất 0,1 LU):

| Bản phối | Trước: LUFS tích hợp / true peak | Sau: LUFS tích hợp / true peak |
|---|---|---|
| Đúng luật 20 s (nền 45 km/h, xi nhan nửa thời gian) | −48,5 / −20,6 dBTP | −38,9 / −12,6 dBTP |
| Ẩu 5 s (nền 90 km/h, 3 `fineMedium`, 1 `fineSmall`) | −36,7 / −16,7 dBTP | −27,8 / −8,5 dBTP |
| Nền đường 45 km/h | −53,8 / −41,0 dBTP | −41,7 / −29,0 dBTP |
| Nền đường 90 km/h | −45,1 / −32,8 dBTP | −33,0 / −20,7 dBTP |
| Khung tệ nhất (3 tiếng phạt + tick + tock cùng lúc, hai nền đầy) | — / −9,8 dBTP | — / −5,0 dBTP |
| 8 `fineLarge` cùng lúc (trần số tiếng) | — / −4,4 dBTP | — / −3,1 dBTP |
| 20 `fineLarge` cùng lúc | — / −3,1 dBTP | — / −2,1 dBTP |

Lượt ẩu dừng ở −27,8 LUFS, chưa tới đích −24 ±2: muốn tới phải nâng tiếng thêm khoảng 2–4 dB, khi đó một tiếng `fineLarge` đơn đã chạm bộ chặn đỉnh (với `CUE_GAIN` 3, Firefox đã giảm nó 0,23 dB). Đỉnh một tiếng đơn sau `master` (dBFS, trước → sau): `signalTick` −21,9 → −14,0; `signalTock` −20,7 → −12,7; `fineSmall` −19,2 → −11,2; `fineMedium` −17,0 → −9,0; `fineLarge` −16,6 → −8,7; các tiếng `ui*` −18,5 → −13,6; 14 tiếng còn dùng bíp chung −18,5 → −10,5. Thứ tự giữ nguyên: tick/tock < `ui*` < `fineSmall` < `fineMedium` < `fineLarge`; bộ chặn đỉnh không giảm tiếng đơn nào (0,00 dB trên cả 22 tiếng, hai trình duyệt). Tầng cuối (`limiter.ts`) là bộ nén gối cứng (`threshold` −6 dB, `knee` 0, `ratio` 20, `attack` 3 ms, `release` 250 ms) rồi một hệ số −3,42 dB trừ đúng phần khuếch đại bù mà `DynamicsCompressorNode` tự thêm (0,6 × mức ra ở 0 dBFS), nên dưới ngưỡng tín hiệu đi qua gần nguyên mức: đo được một tiếng đơn nhỏ hơn khoảng 0,15 dB so với trước khi có tầng này. Bộ nén còn nhìn trước 6 ms, nên mọi thứ ra khỏi nó chậm thêm 6 ms. Bộ nén khởi động "lạnh" ở cả hai trình duyệt (bộ dò mức bắt đầu từ 0): khoảng 0,2 giây âm thanh đầu tiên nó xử lý bị giảm (tiếng xi nhan đầu −13 dB, rồi −8, −4,5, −2,7…). Chrome xử lý cả khoảng im nên qua giai đoạn này trước khi có tiếng; Firefox bỏ qua khối im hoàn toàn (`DynamicsCompressorNode.cpp`: `aInput.IsNull()` thì trả ra im, không chạy bộ nén) nên chỉ "ấm" khi có tín hiệu tới. Trong lớp phát thật điều đó luôn có: `build()` gọi `road.set()` / `brake.set()`, và một `GainNode` đang có lịch `setTargetAtTime` ở Firefox vẫn xuất khối số 0 (không phải khối im), nên bộ nén chạy từ lúc dựng và tiếng đầu tiên ra đúng mức (đo 2027-01-02 bằng context thật, Firefox 162: −21,92 dBFS sau 0,5, 2 và 10 giây im, bằng mức khô). Ai dựng `limiterInto` mà không có nền đã `set()` (một đồ thị đo riêng) sẽ thấy tiếng đầu bị giảm ở Firefox; muốn không phụ thuộc vào nền thì nối thêm một `ConstantSourceNode` offset 0 vào bộ nén (đã thử: hết giảm, Chrome không đổi). Nó chặn đỉnh thật: 20 tiếng `fineLarge` cùng lúc (+17,4 dBFS trước tầng này) ra −2,1 dBFS ở Chrome và −2,6 dBFS ở Firefox (dựng ngoài loa, hai dòng cuối của `/dev/sounds`, có e2e). Lớp phát giữ nhiều nhất 8 tiếng cùng lúc, tiếng thứ 9 thế chỗ tiếng cũ nhất (trong ba lượt chạy mẫu nhiều nhất là 4 tiếng cùng lúc). Tiếng bị thế chỗ hoặc bị `stopAll()` không bị cắt ngang mà tắt dần: mỗi tiếng đi qua một `GainNode` riêng (đường bao đã nằm sẵn trong bộ đệm), ở `currentTime + lead` node đó nhận `setTargetAtTime(0, …, 3 ms)` và nguồn dừng sau 20 ms; tiếng chưa bắt đầu tới lúc đó thì bị huỷ hẳn. Bước nhảy lớn nhất giữa hai mẫu sau khi dừng, trước → sau, cả hai trình duyệt: `uiPause` 0,119 → 0,010, `fineMedium` 0,078 → 0,005, `fineLarge` 0,018 → 0,020; các số sau đều không vượt bước tự nhiên của chính dạng sóng khi không dừng (0,010, 0,005, 0,021). `destroy()` và đường hỏng vẫn dừng ngay mọi nguồn, kể cả nguồn đang tắt dần, vì context đóng liền sau đó. Đây vẫn là lưới an toàn chứ không phải cách phối: mức từng tiếng phải đủ thấp để bình thường không chạm ngưỡng. Ép nền: `bedDuck` về 0,3 rồi trả lại, không đụng `master` (theo skill `audio-design`).

## Trợ năng

- **Không điều gì chỉ báo bằng tiếng.** Hình đi kèm từng tiếng: đèn xi nhan HUD và trên xe; thân xe nghiêng khi sang làn; mũi tên gạch chéo; nhãn "QUÁ n"; thông báo phạt và thưởng (vùng `<output>` đã có); biển lối rẽ ghi "Ngay"; bảng kết quả và hàng sao; biển "Tạm dừng". Hai nền `road` và `brake` lặp lại con số trên biển tốc độ.
- Nút tiếng: `<button aria-pressed>` có nhãn chữ, `aria-keyshortcuts="M"`, `tabIndex={-1}` như nút bảng phím (Tab và Space là của xe). Ba trạng thái đọc được bằng chữ: "Tiếng: bấm phím bất kỳ để bật", "Tiếng bật", "Tiếng tắt"; hỏng thì "Không có tiếng".
- **Lưu lựa chọn:** `localStorage`, khoá `blinker:sound`, giá trị `{"v":1,"muted":boolean}`, đọc bằng `parseSoundPrefs` viết tay (không dùng zod, để zod không vào gói tải đầu của `/`); hỏng, sai phiên bản hoặc trình duyệt chặn lưu trữ thì dùng mặc định (bật) và không báo lỗi. Đây là lựa chọn của thiết bị, không lên Supabase.
- `prefers-reduced-motion` **không liên quan**: nó nói về chuyển động. Âm thanh không đọc nó, và bật nó không tắt tiếng nào.
- Tiếng phạt không biến tấu và không to dần khi lặp: người nhạy tiếng ồn tắt bằng M mà không mất thông tin.

## Trọng tâm soát

- Tab ẩn giữa lượt rồi quay lại: không có loạt tiếng dồn phát cùng lúc.
- Giữ R hoặc chơi lại giữa tiếng `fineLarge`: tiếng lượt cũ tắt hẳn, lượt mới không kêu gì ngoài `uiRestart`.
- Khung hình giật (5 bước một khung): không tiếng nào chồng 5 lần.
- Bấm M trước mọi phím khác: không có tiếng nào lọt ra trước khi `master` về 0.
- Chạy quá tốc độ suốt 30 giây: tiếng phạt lặp đều, không cộng dồn âm lượng, không rò node (số nguồn đang sống trở về 0).

---

### Task 1: Bảng tiếng và hàm ánh xạ thuần (cỡ M: ~200 dòng code, ~300 dòng test)

**Files:** tạo `src/game/audio/cues.ts`, `sound-cues.ts`, `sound-cues.spec.ts`, `sound-cues-town.spec.ts`; sửa `.oxlintrc.json`.

- [ ] Test đỏ, `sound-cues.spec.ts`, mỗi `CueId` một ca phát và một ca không phát. Tên và khẳng định chính:
  - `"ticks when the lamp lights and tocks when it goes dark"`: lái bằng `step` với `signalLeft`; số tiếng sau 70 bước là 4, xen kẽ `signalTick`, `signalTock`; ở bước phát tiếng thứ tư `car.signalTicks === SIGNAL_MIN_TICKS`.
  - `"the fourth click is the legal moment"`: `SIGNAL_MIN_TICKS === 3 * BLINK_TICKS`.
  - `"a new fine plays the tier of its seconds"`: `NO_SIGNAL` → `fineSmall`; `SPEEDING`, `NO_ENTRY` → `fineMedium`; `RED_LIGHT` → `fineLarge`; hai lỗi cùng bước → một tiếng, bậc cao hơn.
  - `"cargo fines play their cause first"`: `CARGO_EMERGENCY` → `[screech {0}, fineSmall {150}]`; `CARGO_CURVE` → `[cargoShift {0}, fineMedium {150}]`.
  - `"warns once when the speed passes the margin"`, `"says nothing while a lane is barred and the player shows no intent"`, `"a lane key toward a barred lane warns"`, `"the turn plate reaching Ngay dings once"`, `"a straight turn on route is silent"`.
  - `"end cues"`: `crashed` → `[crash]`; `timedOut`, `voided` → `[runFailed]`; `delivered` 2 sao → `delivered`, `star1` (620 ms), `star2` (840 ms).
  - `"a shorter penalty list plays nothing"`: `tickCues(cuối lượt, initialState(level))` là `[]`.
  - `"every cue id is produced by some case"`: hợp các id sinh ra trong file, cộng ba id `ui*`, bằng `CUE_IDS`.
  - `bedLevels`: đứng yên `{0, 0}`; 45 km/h `road === 0.5`; `brakeTicks` 20 khi đang chạy `brake === 0.5`; lượt đã kết thúc `{0, 0}`.
- [ ] Test đỏ, `sound-cues-town.spec.ts`: chạy `SAMPLES` bằng `runReplay(level, replay, watch)`. `test-town-clean`: không tiếng `fine*`; không `CueId` nào phát ở hai bước liền nhau; tổng số tiếng dưới một trần đặt sau khi đo lần đầu (ước lượng: dưới 600). `test-town-reckless`: số bước có tiếng `fine*` bằng số bước khác nhau trong `end.penalties`.
- [ ] Viết `cues.ts`, `sound-cues.ts`; thêm luật lint. `bun run test`, `typecheck`, `lint`.
- [ ] Commit `feat(audio): map run state changes to sound cues`. **Cổng soát:** agent khác đối chiếu bảng tiếng với code và với mục 5 của thiết kế.

### Task 2: Đạo diễn (cỡ S–M: ~150 dòng code, ~200 dòng test)

**Files:** tạo `src/game/audio/sound-director.ts`, `sound-director.spec.ts`.

- [ ] Test đỏ với đầu ra giả: `"flushes each cue id once per frame"` (5 lần `tick` cùng tiếng rồi `frame` → 1 lần `play`); `"keeps the three highest priorities"`; `"never drops the indicator click"`; `"drops a cue inside its gap"` (`overLimit` hai lần cách 100 bước → 1 lần); `"a barred lane beats the lane start"`; `"a large fine ducks the beds"` (`duck(600)`); `"plays nothing while muted and updates the beds"`; `"restart stops everything and plays only the restart cue"`; `"a pause by blur is silent, a pause by the player is not"`; `"an ended run stops the beds and plays the end cues"`; `"destroy destroys the output once"`; `"beds are sent only when they change by 0.02 or more"`.
- [ ] Viết `sound-director.ts`. Commit `feat(audio): add the sound director`. **Cổng soát.**

### Task 3: Cổng audio, lớp phát, ba tiếng mẫu, bảng nghe thử (cỡ L: ~400 dòng)

**Skill:** `prototype-fast` cho bước đầu, `playwright-best-practices`.

**Files:** tạo `src/game/audio/audio-gate.ts`, `audio-gate.spec.ts`, `sound-recipes.ts`, `sound-recipes.spec.ts`, `voice.ts`, `web-audio-output.ts`, `src/features/dev/sound-board.tsx`, `src/app/dev/sounds/page.tsx` (mở theo cùng điều kiện với `/dev/parity`), `e2e/sound-board.e2e.ts`; dùng lại lớp CSS của `src/styles/parity.css`.

- [ ] **Kiểm trước (chưa xác minh):** trong Chromium và Firefox của Playwright, `new AudioContext()` rồi `resume()` trong `keydown` có tới `running` không. Nếu Firefox không tới, ghi lại và báo trước khi viết tiếp.
- [ ] Test đỏ, `audio-gate.spec.ts`: `"makes no context before a gesture"`; `"one gesture makes one context and reports on once it runs"`; `"a gesture that leaves it suspended stays locked and the next one resumes"`; `"a throwing constructor reports failed and later gestures do nothing"`; `"a rejected resume reports failed"`; `"hidden suspends, shown resumes"`; `"destroy closes once and later gestures make nothing"`; `"mount, destroy, mount leaves one open context after a gesture"`.
- [ ] Test đỏ, `sound-recipes.spec.ts`: mọi `CueId` có công thức; tổng `peak` ≤ 0,5; độ dài ≤ 1200 ms; `signalTick` ≤ 40 ms; `fineLarge` dài hơn `fineMedium` dài hơn `fineSmall`.
- [ ] Viết ba công thức mẫu thật (`signalTick`/`signalTock`, `fineSmall`, `fineLarge`) và nền `road`; các id còn lại tạm dùng một tiếng "bíp" chung để test trên xanh.
- [ ] `/dev/sounds`: mỗi `CueId` một dòng có nút "Nghe" và ba số đo bằng `OfflineAudioContext` (`data-peak`, `data-rms`, `data-ms`); một ô "Tín hiệu" đọc `level()` sau bus `master`; nút tắt tiếng.
- [ ] `e2e/sound-board.e2e.ts`: `"every cue renders a signal under the ceiling"` (số dòng bằng `CUE_IDS.length`, mọi `data-peak` trong 0,02–0,5); `"muting silences the master"` (bấm "Nghe" → ô "Tín hiệu" ghi "có"; tắt tiếng, bấm lại → "không"; bật lại → "có").
- [ ] Commit `feat(audio): add the web audio output and the sound board`. **Cổng soát, rồi dừng: chủ dự án mở `/dev/sounds`, nghe ba tiếng mẫu và nền, duyệt hướng tiếng (hoặc đổi D2).**

### Task 4: Nối vào game, nút tiếng, lưu lựa chọn (cỡ M: ~200 dòng)

**Skill:** `save-systems`, `game-ui-ux`, `vercel-react-best-practices`, `playwright-best-practices`, `next-dev-loop`.

**Files:** sửa `src/game/create-game.ts` (`GameEvents` thêm `onSound(status: SoundStatus): void`; `Game` thêm `setMuted(muted: boolean): void` và `soundLevel(): number`; `createGame` nhận thêm `options: { muted }` để lựa chọn đã lưu có hiệu lực từ lúc tạo; đầu ra và đạo diễn tạo trong `start`, `destroy` qua `release.beforeApp`), `src/game/audio/sound-director.ts`, `src/features/play/game-stage.tsx`, `hud.tsx`, `src/styles/hud-panels.css`, `hud.css`; tạo `src/features/play/sound-toggle.tsx`, `sound-prefs.ts`, `sound-prefs.spec.ts`, `e2e/sound.e2e.ts`; thêm test vào `e2e/sound-gate.e2e.ts`; thêm dòng "M: tiếng" vào `KEYS` của `keys-legend.tsx` (test đếm 9 dòng; các e2e tìm nút bảng phím bằng tên "Phím K" vì nút tiếng khi khoá cũng có chữ "phím").

```
bước cố định: advance() ── step ──► sound.tick({state, laneBusy} trước, sau) ── hết lượt ──► sound.ended(result) một lần
mỗi khung:    draw()    ── sound.hud(shown, hud) · sound.frame(state)
tạm dừng:     setPaused(next, byPlayer) chỉ khi đổi ──► sound.setPaused   (Esc: byPlayer = true · mất tiêu điểm, ẩn tab, bỏ tạm dừng trong chơi lại: false)
chơi lại:     sound.restarted() ──► draw ──► setPaused(false, false)
nút / phím M: saveSoundMuted ──► game.setMuted ──► sound.setMuted
```

- Gọi đạo diễn một lần cho mỗi sự kiện: `ended` một lần khi lượt hết, `setPaused` chỉ khi trạng thái đổi.
- Phím làn còn giữ qua lần chơi lại: bộ ghi phím phát lại "press" ở tick 1, nên đạo diễn bỏ riêng `laneBarred` của bước đầu sau `restarted()` (các tiếng khác của bước đó vẫn phát); lần bấm sau đó kêu như thường.
- Số đọc cho test: khi `NODE_ENV !== "production"` hoặc `NEXT_PUBLIC_DEV_PAGES=1` (cùng cổng với trang dev), `game-stage.tsx` ghi đỉnh của master mỗi khung vào `data-sound-peak` trên phần tử chứa canvas. Bản phát hành không có vòng này và không có biến toàn cục nào.
- Nút tiếng là `<button>` DOM ở góc dưới phải, trên bảng phím: "Tiếng: bấm phím bất kỳ để bật" / "Tiếng bật" / "Tiếng tắt" / "Không có tiếng" (khoá, không bấm được), `aria-pressed`, `data-sound`; ẩn cùng bảng phím khi bảng kết quả hiện.

- [x] `sound-prefs.spec.ts`: `parseSoundPrefs(null)`, chuỗi rác, `{"v":2,…}` → `{ muted: false }`; `{"v":1,"muted":true}` → `{ muted: true }`; lưu dưới khoá có phiên bản; lưu trữ bị chặn thì giữ lựa chọn trong phiên và không ném lỗi.
- [x] `e2e/sound.e2e.ts`:
  - `"the sound control waits for a key, then the indicator it switched on ticks at the master"`: trước: `data-sound="locked"`, đỉnh 0; bấm `KeyQ`; sau: `data-sound="on"`, chữ "Tiếng bật", đỉnh master > 0,05; không lỗi console.
  - `"M mutes and unmutes, the master goes silent, and the choice survives a reload"`: `aria-pressed` false → `KeyM` → true, "Tiếng tắt", đỉnh < 0,001 → tải lại → vẫn true, xi nhan chạy mà master im → `KeyM` → false, có tiếng lại → bấm chuột vào nút → true, nút không giữ tiêu điểm.
  - `"a pause holds the road sound and the indicator, and running again brings them back"`: đang chạy có tiếng → `Escape` → đỉnh < 0,001 → `Escape` → có tiếng lại.
  - `"the game runs when audio cannot start"`: `addInitScript` thay `AudioContext` bằng hàm ném lỗi; bấm `KeyW`; tốc độ tăng, nút ghi "Không có tiếng", không có lỗi console.
  - `"a run and three restarts leave one open audio context"`: `addInitScript` đếm context tạo và đóng; sau một lần bấm phím đếm là 1; chơi lại 3 lần vẫn 1.
- [x] `e2e/sound-gate.e2e.ts` (`test.use({ trace: "off" })`, không locator hay `evaluate` nào trước phím đầu tiên): `"in the game Escape alone leaves the sound locked and a letter key turns it on"`.
- [x] StrictMode: `next dev` của bản này trên cổng 3291, một script Playwright đếm context và canvas trong Chrome và Firefox: 1 context, 1 canvas, không lỗi (`agent-browser` không có trên máy nên không dùng được `next-devtools` cho việc đếm; `get_compilation_issues` trả rỗng).
- [x] `typecheck`, `lint`, `test`, `test:e2e`. Commit `feat(play): play sound cues and add the sound control`. **Cổng soát.**

### Task 5: Bộ tiếng đầy đủ, nền, ép nền (cỡ M: ~150 dòng dữ liệu)

**Skill:** `audio-design`, `game-feel`, `web-game-playtest`.

- [ ] Viết các công thức còn lại và nền `brake` theo bảng tiếng; giá trị khởi điểm: `fineSmall` 392 → 330 Hz, `fineMedium` 392 → 311 Hz, `fineLarge` 392 → 311 → 233 Hz (200, 200, 400 ms); `bonus` 659 → 880 Hz; `turnNow` 1047 Hz 140 ms; `overLimit` 880 Hz 2 × 90 ms; `signalTick` 1200 Hz, `signalTock` 900 Hz.
- [ ] `e2e/sound-board.e2e.ts` thêm: không hai `CueId` nào có cùng bộ ba (`data-peak`, `data-rms`, `data-ms`), tức không còn tiếng "bíp" chung.
- [ ] Chơi một lượt đúng luật và một lượt ẩu bằng `web-game-playtest`; ghi số nguồn đang sống cuối lượt (phải 0) và thời gian khung p95 trước và sau (bản soát hình ghi 0,8 ms).
- [ ] Commit `feat(audio): add the full sound set`. **Cổng soát, rồi chủ dự án nghe duyệt lần hai trong game.**

### Task 6: Tài liệu và soát cuối (cỡ S)

**Skill:** `game-docs`, `/code-review`.

- [ ] `docs/game-design.md`: thêm đoạn "Âm thanh" vào mục 6 (bảng tiếng rút gọn, phím M) và dòng M vào bảng phím mục 4.
- [ ] `CLAUDE.md`: bỏ "or sound yet", thêm `audio/` vào cấu trúc và quy tắc "âm thanh chỉ đọc `RunState`".
- [ ] Cập nhật "Tiến độ" ở đây. Commit `docs: record the game's sound`. **Soát cuối cả nhánh.**

## Rủi ro

| Rủi ro | Xử lý |
|---|---|
| Tiếng tổng hợp nghe rẻ hoặc khó chịu; agent không nghe được | Hai cổng nghe duyệt (Task 3, Task 5); đổi nguồn chỉ đụng ba file |
| Firefox hoặc WebKit không màn hình không đưa context sang `running` | Chrome và Firefox tới `running` sau một phím chữ (đã kiểm); WebKit chạy được trên CI (lượt 53243352997) |
| Máy không có thiết bị hay máy chủ âm thanh (runner của CI, máy chủ không loa) | Đo 2027-01-02 trong container Debian không có PulseAudio/PipeWire và trên máy này với `media.cubeb.force_null_context`: ở Firefox `resume()` không bao giờ xong, `state` đứng ở `suspended`, `currentTime` đứng 0, không có `statechange`; Chrome và WebKit vẫn chạy bằng đầu ra giả. Game chơi bình thường, nút vẫn ghi "Tiếng: bấm phím bất kỳ để bật" (không nói là đã bật), không lỗi; mỗi lần bấm phím (không tính phím giữ lặp) gọi `resume()` lại một lần, nên cắm loa rồi bấm là có tiếng. Không có pref nào của Firefox cho context chạy không cần backend (đã thử `media.cubeb.force_null_context`, `force_mock_context`, `media.cubeb.backend`, `dom.audiocontext.testing`). CI vì thế khởi động PulseAudio với sink rỗng trước e2e (`.github/workflows/ci.yml`): trong cùng container, 4 test tiếng của Firefox trượt khi không có nó và qua khi có |
| Tiếng phạt lặp mỗi 2 giây gây bực | Đúng ý (đang phạm luật liên tục); nếu chơi thử thấy quá, giảm mức từ lần lặp thứ ba, không bỏ |
| Tiếng "trợ lái" làm người chơi nghe thay vì nhìn | D7 im lặng; D8 chỉ báo điều đã hiện trên HUD |
| `page.clock.install()` trong e2e ảnh hưởng đồng hồ của `AudioContext` | Chưa xác minh; các test tiếng không cài đồng hồ giả |
| Tiếng tới sau hình: 6 ms nhìn trước của bộ nén (đo từ lúc gọi `play()` tới mẫu đầu ở đầu ra: 6,02 ms ở 48 kHz; trước khi dựng sẵn bộ đệm là 51,35 ms), cộng độ trễ ra loa của trình duyệt (`outputLatency` đo trên máy này: Firefox 46–55 ms, Chrome 24–48 ms) | Chấp nhận; đèn xi nhan cũng chỉ hiện ở khung kế tiếp. Tắt tiếng, tạm dừng và ép nền vẫn trễ thêm 45 ms |

## Ngoài phạm vi

Nhạc; còi; tiếng xe khác và âm thanh theo vị trí (trái/phải); thanh âm lượng và màn cài đặt; rung màn hình, hit-stop (đụng thời gian của `sim`); điện thoại và chế độ im lặng của iOS; lồng tiếng đọc luật; đổi bất kỳ luật hay hằng số nào của `sim`.

## Trước khi release

- [ ] Thu một lượt đúng luật và một lượt ẩu thật trong game, đo bằng `ffmpeg … -af ebur128=peak=true`: true peak ≤ −1 dBTP; ghi lại loudness tích hợp (số hiện có ở đoạn "Mức" là của bản phối dựng ngoài loa, không phải lượt chơi thật).
- [ ] Nghe trên loa laptop và tai nghe.
- [ ] Nếu có bất kỳ file tiếng nào: ghi nguồn, tác giả, giấy phép, ngày tải vào `assets/sounds/SOURCES.md`, như danh sách của `game-assets-plan.md`.

## Chưa xác minh

- Chưa ai nghe bất kỳ công thức nào; mọi tần số, độ dài, mức là điểm khởi đầu.
- `AudioContext` trong WebKit không màn hình của Playwright có tới `running` sau một phím bấm không (Chrome và Firefox: có, xem "Tiến độ sau Task 1–3").
- Kích thước `@pixi/sound` và `howler` sau tree-shaking; số trong bảng là file dựng sẵn trong tarball.
- `howler` mở khoá tiếng bằng sự kiện nào.
- Safari có giải mã `.ogg` không (chỉ cần nếu D2 chọn file).
- `hud-plates-plan.md` nhắc "mục 13.2 của thiết kế" cho phím H; `docs/game-design.md` hiện không có mục 13.2.
- Luật xi nhan trễ xét `signalTicks` ở đúng bước nào so với tiếng tách thứ tư (lối rẽ dùng `signalTicks - 1` trong `sim/path.ts`): có thể lệch một bước.
- Cỡ từng task là ước lượng.

## Tiến độ (cập nhật 2027-01-01)

| Task | Trạng thái | Commit |
|---|---|---|
| Duyệt D1–D9 | chưa làm | — |
| 1 Bảng tiếng và hàm ánh xạ | chưa làm | — |
| 2 Đạo diễn | chưa làm | — |
| 3 Cổng audio, lớp phát, tiếng mẫu, bảng nghe thử | chưa làm | — |
| 4 Nối vào game, nút tiếng, lưu lựa chọn | chưa làm | — |
| 5 Bộ tiếng đầy đủ | chưa làm | — |
| 6 Tài liệu, soát cuối | chưa làm | — |

Quyết định (2027-01-01): người điều phối chốt D1–D9 theo đề xuất trong plan (Web Audio thuần, âm tổng hợp bằng code, không tiếng máy, không nhạc, tắt tiếng bằng `M`) để làm tiếp khi chủ dự án vắng; chủ dự án duyệt lại sau. Hai điểm dừng nghe thử (Task 3, Task 5) vẫn giữ: làm tới đó thì để sẵn trang nghe thử.

### Tiến độ sau Task 1–3 (2027-01-01)

- Task 1 xong (`983b5c4`, `c48d462`): 22 mã tiếng, `tickCues` / `turnCues` / `endCues` / `bedLevels`, luật oxlint cấm `sim/` import `audio/`. Lượt chạy mẫu sạch phát 313 tiếng (trần đặt 400), 300 trong đó là tiếng xi nhan.
- Task 2 xong (`ec1cea2`): đạo diễn, 15 test; lần `hud()` đầu sau khi tạo hoặc chơi lại chỉ là mốc, không kêu.
- Task 3 xong (`fefcd10`), chờ chủ dự án nghe: cổng audio, lớp phát Web Audio, tiếng thật cho xi nhan (tick, tock), ba mức phạt và nền mặt đường; 17 tiếng còn lại dùng chung một tiếng bíp 660 Hz. Trang nghe thử `/dev/sounds`. Chưa nối vào game.
- Đã xác minh: Chrome 159 và Firefox 162 không giao diện đều tới `running` sau một phím chữ, và đều CHẶN khi chưa có thao tác (context tạo trong `keydown` của Escape hay Shift đứng ở `suspended`, trình duyệt ghi cảnh báo autoplay). Ghi chú cũ "không có thao tác nào cũng tới `running`" là sai: thứ mở khoá là lệnh của Playwright chạy mã trong trang (locator, `evaluate`, và ảnh chụp của trace khi `trace` bật). Test "Escape không mở khoá tiếng" vì thế viết được (`e2e/sound-gate.e2e.ts`): tắt trace, chờ trang gắn xong qua một dòng console, bấm Escape, chờ 500 ms, rồi mới đọc trạng thái. Tiếng xi nhan thứ tư rơi đúng lúc `signalTicks === 60`.
- Đo (`OfflineAudioContext` 44,1 kHz của `measure-sounds.ts`, trước hệ số 0,8; context thật trên máy này chạy 48 kHz): mọi tiếng đỉnh từ −20 đến −15 dBFS; nền mặt đường ở tốc độ tối đa RMS −43 dBFS, có thể không nghe thấy trên loa laptop.
- Người điều phối tự chạy lại: 7 file, 77 test của `src/game/audio` qua. Chưa tự chạy lại toàn bộ vì cây code đang có file dở của agent khác; agent báo xanh trong worktree sạch (180 file, 1736 qua).
- Chưa kiểm: `/dev/sounds` trả 404 khi build không có `NEXT_PUBLIC_DEV_PAGES`; WebKit; đường lỗi `failed` trong trình duyệt thật. Một phím làn bấm và nhả trong cùng một bước không kích được tiếng "làn bị chặn".

### Soát Task 1–3 (2027-01-02, ở `1771d0b`, `SIM_VERSION` 25)

Một agent khác soát chỉ đọc (skill `audio-design`, `web-security-review`). Không có gì chặn buổi nghe thử; bốn điểm cần xử lý trước hoặc trong Task 4.

- Vừa: sau một ngoại lệ, đầu ra báo "failed" nhưng tiếng nền vẫn kêu và tắt tiếng, tạm dừng, `setBeds` hết tác dụng (`web-audio-output.ts:92-99`); chỉ xảy ra khi một công thức âm có tham số hỏng (`toHz: 0`), mà spec công thức chưa kiểm `toHz` và tính hữu hạn.
- Vừa: phím đổi làn bấm rồi nhả giữa hai khung hình phát tiếng "đổi làn" thay vì tiếng cảnh báo (`sound-cues.ts:55-62`). Người bấm thật hiếm khi chạm; `page.keyboard.press` thì luôn chạm.
- Vừa, plan ghi sai: trình duyệt không giao diện CÓ chặn âm thanh khi chưa có thao tác (Chrome 159, Firefox 162, 3/3 lần); chính lệnh đầu tiên của Playwright mở khoá. Test "Escape không mở tiếng" viết được: `goto`, bấm Escape, chờ, rồi mới kiểm.
- Vừa, người nghe quyết: cả bản phối thấp hơn mốc thường dùng cho game 12–24 LU (lượt lái đúng luật −48,5 LUFS, lượt ẩu −36,5 LUFS; mốc tham chiếu −24 ±2 LUFS). Tiếng đường ở tốc độ trong thị trấn khoảng −50 đến −55 dBFS, gần như không nghe được. Đề xuất của người soát: `BEDS.road.gain` 0,05 → 0,15–0,2 và đỉnh các tiếng +6–10 dB.
- Nhẹ: bộ nén cuối không giới hạn thật (20 tiếng phạt lớn cùng lúc ra +7,9 dBFS); tiếng phạt nhỏ và vừa có thể khó phân biệt (330 Hz so với 311 Hz, lệch 2,2 dB); đổi xi nhan trái sang phải cho ba tiếng tách trong 50 ms; 7 trên 79 đột biến sống sót; luật lint hở hai chỗ (`**/audio/*` chỉ một cấp; audio vẫn import được `render`).
- Ổn: mọi tiếng phát đúng lúc, một lần, không dồn (đếm trên ba lượt chạy mẫu và 42 lượt bay); mọi mã phạt có tiếng; `laneBarred` không lải nhải dù cảnh báo làn rộng hơn (3–5 lần bật mỗi lượt, cách nhau ít nhất 387 bước); không tạo `AudioContext` trước thao tác; `destroy()` nhả hết; `/dev/sounds` 404 trong bản production; `/` không tải mã âm thanh; e2e 80/80 qua 10 lần lặp.
- Chưa từng phát trong lượt chạy nào (chỉ có test dựng trạng thái): `screech`, `cargoShift`, `turnUnset`, `crash`, `runFailed`, ba tiếng `ui*`.
- Máy rảnh: 199 file, 1911 test qua, 5 trượt có chủ đích. Kịch bản và mẫu âm của bản soát: `/tmp/claude-1000/s/210277610991/scratchpad/audio-rev/`.

### Sửa sau bản soát Task 1–3 (2027-01-02)

- `9450d0f`, `02e4eca`: đầu ra hỏng thì im hẳn và nhả mọi thứ (`fail()` gọi `release()`); spec công thức kiểm mọi giá trị hữu hạn và trong khoảng Web Audio nhận. Có `web-audio-output.spec.ts` với context giả.
- `e9b1684`: bấm rồi nhả phím đổi làn trong một bước khi làn bị chặn cho `laneBarred` (dòng "không kích hoạt" ở mục Tiến độ phía trên không còn đúng). Còn hở: bấm đảo chiều một lần đổi làn đang diễn ra, và bấm một bên khi đang chờ bên kia.
- `bfa36e1`: bộ giới hạn thật (`limiter.ts`: ngưỡng −6, knee 0, tỉ lệ 20, bù −3,42 dB; đo lại sau đó: tiếng đơn nhỏ hơn khoảng 0,15 dB so với trước, không phải "không đổi") và trần 8 tiếng cùng lúc (tiếng thứ 9 cắt tiếng cũ nhất). 20 tiếng phạt lớn cùng lúc: −3,2 dBFS (Chrome), −4,0 dBFS (Firefox); trước là +7,6.
- `9fa1381`, `bc4728e`: test cho các đột biến còn sống. `da635bb`: luật lint kín (`**/audio/**`; audio không import `render`, `pixi.js/**`). `7a2c2e4`: test cổng thao tác ở file riêng `e2e/sound-gate.e2e.ts` (phải tắt trace: ảnh chụp trace chạy mã trong trang và mở khoá âm thanh). `a093a64`, `1f8d805`: chữ trên bảng nghe thử và plan.
- Không đổi: mức của mọi công thức, tiếng đường, âm lượng tổng (chờ chủ dự án nghe).
- Đã kiểm lại (2027-01-02), không phải lỗi của lớp phát: số "tiếng xi nhan −28,7 dBFS so với −21,9 ở Firefox sau khoảng im" là của đồ thị đo riêng (bộ nén không có nền nào được `set()`), ở đó bộ nén của Firefox khởi động lạnh vì nó không xử lý khối im; độ dài khoảng im không liên quan, và qua khoảng 0,2 giây tín hiệu là hết hẳn, không lặp lại. `createWebAudioOutput` không bị, cả với context thật: hai nền được `set()` lúc dựng giữ bộ nén chạy (xem đoạn "Mức" ở mục Kiến trúc). Không đổi mã.
- Người điều phối tự chạy lại ở `1f8d805`: typecheck, lint, prettier sạch; 202 file, 1958 test qua, 5 trượt có chủ đích; `replays:build` không lệch; e2e 42 qua.

### Kiểm "tiếng nhỏ sau khoảng im trên Firefox" (2027-01-02)

- Không có thật trong đầu ra của game (`2f48182`, chỉ sửa plan): hiện tượng đến từ đồ thị thử, không đi qua `createWebAudioOutput`. Bộ nén khởi động "nguội" ở cả hai trình duyệt (khoảng 0,2 s đầu bị giảm); Firefox bỏ qua bộ nén khi đầu vào im hẳn nên phần khởi động rơi vào tiếng đầu tiên. Đầu ra thật đặt lịch cho hai tiếng nền ngay khi dựng, nên bộ nén chạy từ đầu: tiếng xi nhan đầu tiên sau 0,5 / 2 / 10 s im đều −21,92 dBFS trên Firefox.
- Lỗi thật mới thấy, chưa sửa: trên Firefox, tiếng ngắn phát với `delayMs: 0` bị mất gần hết khi luồng chính bận trước lúc `play()` (bận 10 ms: cả năm lần −57,55 dBFS thay vì −21,92; không bận: một trên năm lần). Với `delayMs: 30` thì đủ cả cho tới 20 ms bận. Chrome không bị. Nguyên nhân khả dĩ (chưa xác nhận trong mã Firefox): `currentTime` ở luồng chính chậm hơn luồng âm thanh, nên tiếng đặt lịch "ngay bây giờ" có phần đầu nằm trong quá khứ; tiếng xi nhan dài 12 ms, đỉnh trong 2,4 ms đầu.
- Người điều phối chạy lại ở `2f48182`: chỉ có plan đổi so với `c3fc8bf` (đã xanh).

### Sửa mất tiếng ngắn trên Firefox (2027-01-02)

- Nguyên nhân đã đo: Firefox giữ nguyên `currentTime` suốt một lượt xử lý của trang và chỉ gửi lịch phát sang luồng âm thanh khi lượt đó kết thúc; Chrome đọc đồng hồ mới ngay trong lượt. Độ trễ thật trên Firefox bằng thời gian bận làm tròn lên theo bước 10,67 ms (máy này). Đã được mô tả ở issue 2467 của đặc tả Web Audio.
- `cc59e3f`: mọi tiếng, mọi thay đổi âm lượng (tắt tiếng, giữ thế giới, hạ nền, tiếng nền) đặt lịch sớm nhất ở `currentTime` + 45 ms, làm tròn lên theo khối 128 mẫu (45,33 ms ở 48 kHz); `delayMs` âm bị kẹp về 0. `b346df9`: bảng nghe thử hiện đỉnh vừa nghe. `f293ec0`: e2e "tiếng xi nhan còn đủ sau 20 ms trang bận" (trước bản sửa: Firefox trượt 5/5). `e2eedf4`: plan.
- Kết quả trên Firefox: tiếng xi nhan đủ mức sau tới 33 ms bận (trước: mất từ 5 ms). Chrome: mức của bảy công thức không đổi. Các thay đổi âm lượng trên Firefox không còn bước nhảy (tắt tiếng: bước 1,0 → 0,0021).
- Không đạt hai yêu cầu của người điều phối: khoảng trễ 45 ms vượt mốc 40 ms (40 ms: đo lại là 25/80 lần còn thấp 2,5–3,7 dB sau 33 ms bận, không phải 5/80); tiếng trễ hơn khoảng đó vẫn mất (50 ms bận: 9/10 tiếng ở −46 dBFS).
- Giá: mọi tiếng trên Chrome trễ thêm 45 ms dù Chrome không cần; tắt tiếng và tạm dừng cũng trễ thêm 45 ms. Chờ chủ dự án nghe và quyết: giữ khoảng trễ cố định, hay đổi sang tiếng dựng sẵn thành `AudioBuffer` (không cần trễ, tiếng muộn vẫn phát trọn), hay ước lượng theo `performance.now()` (trễ 15–25 ms, phức tạp hơn).
- Người điều phối tự chạy lại ở `e2eedf4`: typecheck, lint, prettier sạch; 202 file, 1961 test qua, 5 trượt có chủ đích; `replays:build` không lệch; e2e 44 qua.

### Soát các bản sửa âm thanh (2027-01-02, ở `9370963`)

Một agent khác soát chỉ đọc 12 commit sửa (skill `audio-design`). Không có gì chặn buổi nghe thử. Máy rảnh: 202 file, 1961 test qua, 5 trượt có chủ đích; e2e hai file âm thanh 120/120 qua 10 lần lặp.

- Vừa: bấm tắt tiếng hoặc tạm dừng lần hai trong lúc lần trước chưa xong tạo bước nhảy âm lượng tới 0,8 (`web-audio-output.ts:66-71`, `glide` đọc giá trị hiện tại nhưng ghi ở `now + lead`). Lỗi có từ trước khoảng trễ (chỉ giữa đoạn dốc); khoảng trễ nới cửa sổ từ 10/50 ms lên khoảng 55/95 ms.
- Vừa, giới hạn thiết kế: khoảng trễ khớp với bước 10,67 ms của Firefox trên máy này và có vách: đủ tới 42 ms bận, mất từ 46 ms. 42,67 ms (16 khối) tốt ngang 45,33 ms; 40 ms thiếu vì dưới bốn bước, không phải do làm tròn (25/80 lần thấp, không phải 5/80). Cả lượt xử lý được tính, gồm phần vẽ sau `play()`.
- Nhẹ–vừa: tiếng bị dừng (chơi lại, kết thúc lượt) bị cắt ngang, tạo tiếng "tách" ở mức của chính nó (`uiPause` bước 0,119); tiếng thay thế đến sau 45 ms nên không che.
- Nhẹ: test chưa ghim việc bỏ qua khi context không chạy và việc tiếng `ui*` đi bus riêng; cờ `broken` thừa sau khi có `release()`; e2e "trang bận" chỉ chứng minh khoảng trễ > 0 (đặt 20 ms vẫn qua); ba kẽ hở nhỏ của bấm làn trong một bước (không đáng kể khi chơi thật); luật lint còn hở `@/game/audio` không đường dẫn con và `react/**`, `react-dom/**`.
- Plan ghi lệch so với đo: tiếng đơn nhỏ hơn 0,15 dB so với trước bộ giới hạn mới (không phải "không đổi"); độ trễ tới đầu ra là 51,35 ms vì bộ nén nhìn trước 6 ms; trần 8 tiếng không bao giờ chạm trong lượt thật (nhiều nhất 4).
- Ổn: mọi thời điểm đặt lịch đều từ `currentTime + lead`; khoảng cách 150 ms giữ đúng; mức Chrome của bảy công thức không đổi so với trước khoảng trễ; đường hỏng im và vô hại trên trình duyệt thật; số tiếng trên ba lượt chạy mẫu không đổi.
- Ý kiến người soát về lựa chọn để ngỏ: dựng sẵn tiếng thành `AudioBuffer` (Firefox đủ mức 24/24 ở 0–100 ms bận, Chrome không trễ, khoảng 60–80 dòng, dựng 22 tiếng mất 8–38 ms), chỉ giữ khoảng trễ cho thay đổi âm lượng. Chủ dự án quyết.
- Kịch bản và số liệu: `/tmp/claude-1000/s/210277610991/scratchpad/audio-rev2/`.

### Sửa sau bản soát thứ hai (2027-01-02)

- `79e2a10`: thay đổi âm lượng dùng `setTargetAtTime` tại thời điểm đã cộng khoảng trễ (hằng số 2,5 ms cho tắt tiếng, 12,5 ms cho giữ thế giới). Tắt rồi bật lại sau 20 ms: bước nhảy 0,8 → 0,0066; giữ rồi nhả sau 70 ms: 0,331 → 0,0013 (Chrome và Firefox như nhau). Tới −60 dB chậm hơn: tắt tiếng 55,3 → 62,6 ms, giữ 95,3 → 131,7 ms.
- `af72915`: tiếng bị dừng hoặc bị trần 8 tiếng thay thế thì tắt dần (hằng số 3 ms, dừng nguồn sau 20 ms); `destroy()` và đường hỏng cắt ngay. Bước mẫu lớn nhất sau khi dừng: `uiPause` 0,119 → 0,010, `fineMedium` 0,073–0,079 → 0,005.
- `c9d05b6`: e2e "trang bận" phát ba tiếng sau 36 ms bận; đặt khoảng trễ 40 ms thì Firefox trượt 20/20. Trên CI test vẫn dùng 20 ms bận (vách mới chỉ đo trên máy này): chủ dự án quyết có bỏ điều kiện đó không.
- `96dd5db`, `e63be1b`: test cho việc bỏ qua khi context không chạy và cho bus `ui*`; bỏ cờ `broken` thừa. `04eee69`: luật lint thêm `**/audio`, `react/**`, `react-dom/**`. `be9dfb9`: plan.
- Người điều phối tự chạy lại ở `be9dfb9`: typecheck, lint, prettier sạch; 205 file, 1971 test qua, 5 trượt có chủ đích; `replays:build` không lệch; e2e 44 qua (lượt e2e đầu không in kết quả, chạy lại riêng thì qua).

### Chủ dự án duyệt (2027-01-02)

Chủ dự án trả lời "duyệt hết" trước bảng các việc chờ quyết. Cách hiểu của người điều phối, để chủ dự án sửa nếu khác ý:

- Khoảng trễ 45 ms: đổi sang tiếng dựng sẵn thành `AudioBuffer` như người soát khuyên; chỉ giữ khoảng trễ cho thay đổi âm lượng.
- Âm lượng: áp đề xuất của người soát (`BEDS.road.gain` 0,05 → khoảng 0,15–0,2; đỉnh các tiếng +6–10 dB, hướng tới khoảng −24 LUFS cho lượt chạy bận), đo lại bằng LUFS; chủ dự án chỉnh tiếp sau khi nghe trong game.
- Task 4 (nối vào game, nút tắt tiếng, lưu lựa chọn) được làm, không chờ buổi nghe thử riêng.
- Tiếng phạt nhỏ và vừa, ba tiếng khi đổi xi nhan: giữ nguyên, chờ chủ dự án nghe trong game.

### Tiếng dựng sẵn, âm lượng mới, nối vào game (2027-01-02)

- Tiếng dựng sẵn (`47205f8`, `c0877e0`, `15d9dcd`, `5906c09`): 22 tiếng dựng một lần bằng `OfflineAudioContext` sau thao tác mở khoá, phát bằng `start(0)`; khoảng trễ 45 ms chỉ còn cho thay đổi âm lượng. Tiếng gọi trước khi dựng xong bị bỏ. Đo của agent: bấm tới mẫu đầu 51,35 → 6,02 ms; Firefox đủ mức sau 50 và 100 ms bận (12/12); mức 22 tiếng lệch dưới 0,01 dB. Không phát tiếng khi đang tắt tiếng (tiếng phát ngay còn tắt tiếng trễ 45 ms nên có thể lọt).
- Âm lượng (`2d58ebc`): `BEDS.road.gain` 0,05 → 0,2; `CUE_GAIN` 2,5 (+7,96 dB), `UI_GAIN` 1,75 (+4,86 dB) đặt ở bus, công thức không đổi. Lượt đúng luật −48,5 → −38,9 LUFS; lượt ẩu −36,7 → −27,8 LUFS, chưa tới mốc −24 ±2 (với `CUE_GAIN` 3 bộ giới hạn của Firefox cắt tiếng phạt lớn 0,23 dB). Đỉnh thật mọi bản phối dưới −1 dBTP. Mốc test tiếng đường đổi sang 0,15–0,2 theo mức đã duyệt. Mẫu: `/tmp/claude-1000/s/210277610991/scratchpad/audio/samples-v2/`.
- Task 4 (`c6b1a3c`, `4a488d9`, `6e46550`): `create-game.ts` tạo và nhả đầu ra cùng ứng dụng, gọi director mỗi sự kiện một lần; nút tắt tiếng DOM và phím M; lựa chọn lưu ở `localStorage` khoá `blinker:sound` (`{"v":1,"muted":…}`, đọc bằng tay để không kéo zod vào gói đầu); phím làn giữ qua lúc chơi lại không báo `laneBarred`. Gói đầu của `/` +2.252 byte, không có mã âm thanh. e2e mới `sound.e2e.ts` (5 test) và thêm một test ở `sound-gate.e2e.ts`.
- CI (`0f913ee`, `3a184bc`): Firefox không có thiết bị âm thanh thì `resume()` không bao giờ xong (tái hiện ba cách, gồm container sạch trượt đúng 4 test của CI). Workflow khởi động PulseAudio với thiết bị giả trước e2e; không bỏ qua test nào. Chưa kiểm trên runner thật.
- Chờ chủ dự án nghe: âm lượng tổng; tiếng phạt vừa và lớn cách 0,3 dB; tiếng phanh (0,06, không đổi) giờ thấp hơn tiếng đường khoảng 14 LU; M là phím mở khoá hợp lệ nên bấm M đầu tiên sẽ mở rồi tắt ngay; trên Firefox không có thiết bị nút ghi "bấm phím bất kỳ" mãi.
- Người điều phối tự chạy lại ở `6e46550`: typecheck, lint, prettier sạch; 213 file, 2030 test qua, 5 trượt có chủ đích; `replays:build`, `assets:build` không lệch; e2e 58 qua.
- Còn lại của plan: Task 5–6 (tiếng còn dùng chung tiếng bíp tạm, ghi vào bản thiết kế). `CLAUDE.md` đã cũ ở dòng "No … sound yet" và thiếu `game/audio/` trong cấu trúc.
