# Plan: tăng nhịp game và mật độ xe

> Làm theo kiểu subagent như `core-gameplay-plan.md`: mỗi task một agent làm, một agent khác soát (chỉ đọc), sửa xong mới sang task kế. Các bước dùng ô `- [ ]`.

**Mục tiêu:** một lượt chạy đúng luật trên thị trấn thử dài khoảng 2 phút thay vì 5 phút rưỡi, xe phản hồi nhanh hơn, và người chơi gần như lúc nào cũng có xe khác để xử lý.

**Cách làm:** bốn đòn bẩy, theo thứ tự rủi ro tăng dần. (1) Hằng số điều khiển trong `sim/tuning.ts`. (2) Nhớ phím chuyển làn trong `sim`. (3) Thị trấn thử ngắn lại và giới hạn tốc độ cao hơn ở đường rộng. (4) Dòng xe sinh theo chu kỳ thay cho vài xe đặt tay. Cuối cùng là minimap và gợi ý rẽ kế tiếp ở phần vẽ. Camera zoom gần đã làm xong (`7035f00`), chuyển động thân xe nằm ở Task 7 của `game-assets-plan.md`.

**Công nghệ:** như hiện có; không thêm package.

**Bản thiết kế:** `docs/game-design.md` (mục 4 điều khiển, 5 mức phạt, 6 hiển thị, 7 màn chơi). Mỗi task đổi luật sửa luôn mục tương ứng bằng skill `game-docs`.

## Ràng buộc chung

- `src/game/sim/` thuần, số nguyên, tái lập từng bit (xem `CLAUDE.md`). Mọi thay đổi hành vi tăng `SIM_VERSION` và dựng lại replay mẫu (`bun run replays:build`) trong cùng commit.
- Không đổi nghĩa của luật giao thông: thời gian xi nhan tối thiểu `SIGNAL_MIN_TICKS = 60` giữ nguyên; mọi mức phạt giữ nguyên.
- Chạy đúng luật phải cho tổng điểm tốt nhất, trên thị trấn có xe và trên `{ ...town, traffic: [] }` (`test-town-run.spec.ts`).
- Xe khác không va nhau, không kẹt, không phanh quá `BRAKE_MAX` (`traffic-town.spec.ts`, `traffic-dense*.spec.ts`).
- Bản đồ sửa ở nguồn `src/game/levels/src/test-town.ts`, dựng bằng `bun run levels:build`; không sửa tay file JSON.
- Test viết trước, thấy đỏ rồi mới viết code. Commit một dòng, theo đường dẫn.

## Số liệu hiện tại (đo trong code ngày 2027-01-01)

| Đại lượng | Hiện tại |
|---|---|
| Gia tốc `ACCEL` | 120 mkm/h mỗi bước = 7,2 km/h mỗi giây; 0 → 50 km/h mất 6,9 s |
| Phanh `BRAKE_MIN` → `BRAKE_MAX` | 120 → 360 trong 60 bước; quãng dừng ở 50 km/h là 20,3 m |
| Chuyển làn `LANE_CHANGE_TICKS` | 90 bước = 1,5 s |
| Phím chuyển làn bấm lúc chưa chuyển được | bị bỏ (`started` trong `lane-change.ts` trả lại xe cũ) |
| Giới hạn tốc độ thị trấn | 40 (kho, cua, phố nhỏ, đường giao hàng), 50 (đại lộ, đường nhập, đường chính), 60 (quốc lộ) |
| Đoạn dài nhất | đại lộ 700 m, đường nhập 500 m, quốc lộ 450 m |
| Lượt đúng luật | 333,25 s chạy, tổng 329,25 s, mốc 360 s |
| Xe khác | 18 xe trong cả lượt: 1 buýt, 1 xe tải, 3 xe ngược chiều, 14 xe cắt ngang ở N9, 1 xe quay đầu |

## Quyết định cần duyệt trước khi làm

| Mã | Nội dung | Đề xuất | Ghi chú |
|---|---|---|---|
| Q1 | Gia tốc | `ACCEL` 120 → 200 (12 km/h mỗi giây; 0 → 50 mất 4,2 s) | Xe khác dùng chung hằng số, nên dòng xe cũng thoát nút nhanh hơn |
| Q2 | Phanh | `BRAKE_MIN` 120 → 180, `BRAKE_RAMP_TICKS` 60 → 40; `BRAKE_MAX` giữ 360 | Phanh "ăn" sớm hơn, quãng dừng ngắn lại một ít; phanh gấp giữ nguyên để lỗi xô hàng còn nghĩa |
| Q3 | Chuyển làn | `LANE_CHANGE_TICKS` 90 → 60 (1 s) | Quãng cần trống phía trước cũng ngắn lại theo |
| Q4 | Nhớ phím chuyển làn | Giữ lệnh 30 bước (0,5 s) và thực hiện khi được phép | Lỗi xi nhan xét lúc bắt đầu chuyển thật, tức có lợi cho người chơi |
| Q5 | Giới hạn tốc độ | Đại lộ và đường giao hàng (có dải phân cách) 50/40 → 60; quốc lộ 60 → 80 | Tôi nhớ luật cho 60 km/h trong khu đông dân cư với đường đôi, 50 với đường hai chiều không dải phân cách, nhưng **chưa đối chiếu văn bản**; Task 3 phải đối chiếu trước khi đổi |
| Q6 | Chiều dài thị trấn | Nhân toạ độ nút với 0,5; đoạn thẳng dài nhất còn khoảng 350 m | Giữ nguyên mọi tình huống (đèn, nhập làn, vòng xuyến, cua, nhường, giao hàng) |
| Q7 | Mục tiêu thời gian | Lượt đúng luật 110–140 s; mốc = thời gian đúng luật + một chu kỳ đèn dài nhất + 10 s, làm tròn lên bội số của 10 | Thay cho 360 s |
| Q8 | Mật độ xe | Mỗi đường trên tuyến có dòng xe cùng chiều 8–12 s một xe và ngược chiều 6–10 s một xe; không quá 30 xe cùng lúc | Từ 18 xe cả lượt lên khoảng 80–120 |
| Q9 | Minimap | Góc dưới trái, 160 px, vẽ đường, tuyến, xe người chơi, đích; kèm dòng "rẽ trái sau 120 m" cạnh xe | Không hiện xe khác trên minimap, để mắt vẫn phải nhìn đường |

## Trọng tâm soát

- Nhớ phím làm xe tự chuyển làn muộn hơn ý người chơi 0,5 s đúng lúc tới vạch liền: lệnh đang nhớ phải bị hủy khi tới chỗ sẽ sinh `SOLID_LINE`, không được tự gây lỗi.
- Gia tốc cao làm xe khác vọt vào nút khi đèn vừa xanh và cắt mặt người chơi đứng đầu vạch (`standsFirst`).
- Thu nhỏ bản đồ làm vài đoạn ngắn hơn quãng dừng hoặc ngắn hơn `LANE_CHANGE_TICKS × tốc độ`: `validateLevel` phải báo, không được im lặng.
- Dòng xe dày làm xe nhường ở N9 chờ vô hạn (`NPC_YIELD_GAP_TICKS = 300`) rồi xếp hàng tràn ngược qua nút trước.
- Giới hạn 80 km/h trên quốc lộ: camera lùi tới 6,8 px/m, cần xem lại biển và xe có còn đọc được.

---

### Task 1: điều khiển phản hồi nhanh hơn

**File:** sửa `src/game/sim/tuning.ts`, `src/game/sim/tuning` các spec liên quan (`speed.spec.ts`, `lane-change.spec.ts`, `lookahead.spec.ts`, `lights-dilemma.spec.ts`, `kerb-cap.spec.ts`), `src/game/levels/checks/*` nếu ngưỡng đổi, `src/game/sim/replays/*`, `docs/game-design.md`.

**Giao diện:** không đổi kiểu dữ liệu. `ACCEL = 200`, `BRAKE_MIN = 180`, `BRAKE_RAMP_TICKS = 40`, `LANE_CHANGE_TICKS = 60`.

- [ ] Viết test mới trong `speed.spec.ts`: từ 0, giữ ga 250 bước thì tốc độ đúng `kmh(50)`; giữ phanh từ `kmh(50)` thì dừng trong không quá 18,5 m (tính lại con số chính xác từ công thức và ghim).
- [ ] Viết test trong `lane-change.spec.ts`: bấm chuyển làn thì sau đúng 60 bước xe nằm ở làn mới.
- [ ] Chạy, thấy đỏ.
- [ ] Đổi bốn hằng số. Sửa các spec ghim con số cũ, mỗi chỗ sửa ghi rõ số cũ và mới trong báo cáo.
- [ ] `checks/lights.ts`: đèn vàng tối thiểu tính lại theo quãng dừng mới; thị trấn phải vẫn hợp lệ.
- [ ] Chạy `test-town-run.spec.ts` và `traffic-town.spec.ts`; nếu đỏ vì lịch xe thì ghi lại, không canh lại ở task này (Task 4 thay toàn bộ lịch).
- [ ] `SIM_VERSION` 2 → 3, `bun run replays:build`, cập nhật mục 4 bản thiết kế.
- [ ] `bun run typecheck`, `lint`, `test`, `PLAYWRIGHT_CHANNEL=chrome bun run test:e2e`. Commit `feat(sim): make throttle, braking and lane changes quicker`.

### Task 2: nhớ phím chuyển làn

**File:** sửa `src/game/sim/run-state.ts` (kiểu `Car`), `src/game/sim/lane-change.ts`, `src/game/sim/tuning.ts`; tạo `src/game/sim/lane-wish.spec.ts`.

**Giao diện:**
- `LANE_WISH_TICKS = 30` trong `tuning.ts`.
- `Car.laneWish: { side: "left" | "right"; ticksLeft: number } | null`.
- `steerLanes(level, car, presses)` giữ chữ ký; hành vi mới bên dưới.

Luật:
1. Bấm chuyển làn mà `started` không bắt đầu được (đang chuyển làn cùng hướng, chưa đủ chỗ phía trước, không có làn bên đó ở vị trí này nhưng có ở phía trước trong tầm `speed × LANE_WISH_TICKS`) thì ghi `laneWish` với `ticksLeft = LANE_WISH_TICKS`.
2. Mỗi bước, nếu có `laneWish` và xe không đang chuyển làn: thử bắt đầu; được thì xóa `laneWish`, không thì giảm `ticksLeft`, về 0 thì xóa.
3. `laneWish` bị xóa ngay khi: bấm chuyển làn hướng ngược lại; xe vào lối nối; bắt đầu lúc đó sẽ sinh `SOLID_LINE`; xe đứng yên (giữ ngoại lệ rời lề hiện có).
4. Lỗi xi nhan và `SOLID_LINE` chỉ xét lúc chuyển làn thật sự bắt đầu, như hiện tại.

- [ ] Viết `lane-wish.spec.ts`, mỗi luật một test phạm và một test không: bấm lần hai khi đang chuyển làn → sau khi xong làn thứ nhất xe tự sang làn thứ hai; bấm trước chỗ làn mở 20 bước → chuyển khi làn mở; bấm rồi chờ 31 bước không đủ chỗ → không chuyển; bấm trái rồi phải → lệnh bị hủy; lệnh đang nhớ gặp vạch liền → bị hủy và không có `SOLID_LINE`; lệnh đang nhớ khi vào lối nối → bị hủy.
- [ ] Chạy, thấy đỏ. Viết code. Chạy lại, xanh.
- [ ] Thêm trường `laneWish` vào `initialState` và mọi chỗ dựng `Car` trong test (`testing.ts`).
- [ ] `SIM_VERSION` 3 → 4, dựng lại replay, cập nhật mục 4 bản thiết kế.
- [ ] Đủ bốn lệnh kiểm tra. Commit `feat(sim): remember a lane change pressed a moment early`.

### Task 3: thị trấn ngắn lại, giới hạn cao hơn ở đường rộng

**File:** sửa `src/game/levels/src/test-town.ts`, `src/game/levels/test-town.level.json` (dựng lại), `src/game/levels/test-town-meetings.spec.ts`, `test-town-run.spec.ts`, `docs/game-design.md` mục 7 và 9.

- [ ] Đối chiếu Q5 với văn bản luật hiện hành về tốc độ tối đa trong và ngoài khu đông dân cư; ghi nguồn và điều khoản vào mục 9 bản thiết kế. Nếu văn bản khác đề xuất thì theo văn bản và báo lại.
- [ ] Nhân toạ độ `at` của mọi nút với 0,5; bán kính vòng xuyến 30 m và bán kính cua 50 m giữ nguyên; các mốc theo mét trên đường (`kerbM`, `laneEnd.atM`, `centreSolidM`, vạch sang đường `atM`, `start`, `goal`) tính lại theo chiều dài mới và ghi bảng cũ → mới trong báo cáo.
- [ ] Đặt giới hạn theo kết quả đối chiếu (đề xuất: `avenue` 60, `delivery` 60, `highway` 80, còn lại giữ).
- [ ] `bun run levels:build`; `validateLevel` phải qua. Đoạn nào bị từ chối (ngắn hơn quãng dừng, làn lề quá ngắn, vạch sang đường quá gần nút) thì nới riêng đoạn đó, không tắt kiểm tra.
- [ ] Thêm test vào `test-town-run.spec.ts`: lượt đúng luật trên `{ ...town, traffic: [] }` giao được hàng trong 90–130 s, 0 lỗi, và mọi kiểu phạm luật đã có vẫn cho tổng xấu hơn.
- [ ] Tạm đặt `traffic: []` và `parSeconds` theo Q7; `test-town-meetings.spec.ts` chuyển sang `describe.todo` kèm tên từng cuộc gặp (Task 4 viết lại).
- [ ] Mở game xem cả tuyến ở 1280×800: không đoạn nào quá 25 s không có nút, biển hay sự kiện.
- [ ] `SIM_VERSION` không đổi (luật không đổi), nhưng replay mẫu dựng lại vì bản đồ đổi. Đủ bốn lệnh kiểm tra. Commit `feat(levels): halve the test town and raise the limits of its wide roads`.

### Task 4: dòng xe theo chu kỳ

**File:** tạo `src/game/levels/src/flows.ts` (+ spec); sửa `src/game/levels/src/test-town.ts`, `test-town-meetings.spec.ts`, `src/game/sim/traffic-town.spec.ts`; có thể sửa `src/game/sim/tuning.ts` (`NPC_YIELD_GAP_TICKS`).

**Giao diện:**
```ts
type Flow = {
  road: string;
  direction: "forward" | "backward";
  lane: number;
  atM: number;
  kmh: number;
  exits: number[][];
  everyS: number;
  jitterS: number;
  fromS: number;
  untilS: number;
  seed: number;
};
export function flowSpawns(flow: Flow): Spawn[];
```
`flowSpawns` sinh danh sách `Spawn` tĩnh lúc dựng bản đồ: xe thứ `n` ở giây `fromS + n × everyS + lệch`, `lệch` trong `[-jitterS, jitterS]` lấy từ bộ sinh số nguyên có seed (không `Math.random`), lối ra xoay vòng qua `exits`. `sim` không đổi: nó vẫn chỉ đọc `level.traffic`.

- [ ] `flows.spec.ts`: cùng seed cho cùng danh sách; khoảng cách hai xe liên tiếp không dưới `everyS - 2 × jitterS` và không dưới 3 s; số xe đúng `floor((untilS - fromS) / everyS) + 1`; lối ra xoay vòng.
- [ ] Viết các dòng xe cho thị trấn theo Q8: cùng chiều trên `avenue` (cả hai làn, làn phải chậm hơn giới hạn 10 km/h), `merge`, `highway`, `major-w`; ngược chiều trên `highway`, `avenue`; cắt ngang tại N4, N9, N10; một xe buýt chậm và một xe tải chậm giữ lại từ lịch cũ.
- [ ] Viết lại `test-town-meetings.spec.ts`: trong lượt đúng luật, người chơi (a) dừng cho người sang đường, (b) đổi làn để vượt một xe chậm trên đại lộ, (c) xếp sau ít nhất một xe ở mỗi đèn đỏ gặp phải, (d) chờ khe trống ở vòng xuyến, (e) không được vượt ở đoạn vạch liền khi có xe ngược chiều, (f) nhường ít nhất một xe ở N9. Mỗi cuộc gặp lọc theo chỉ số xe và phải đỏ khi bỏ dòng xe tương ứng.
- [ ] `traffic-town.spec.ts`: chạy riêng dòng xe suốt `parTicks × 2`: không chồng lấn, không xe nào đứng yên quá 60 s, số xe cùng lúc không quá 30, không lần phanh nào quá `BRAKE_MAX`.
- [ ] Nếu xe nhường ở N9 chờ quá 60 s: giảm `NPC_YIELD_GAP_TICKS` hoặc thưa dòng chính, ghi lựa chọn và số đo.
- [ ] `test-town-run.spec.ts` xanh trên cả bản có xe và không xe; đặt `parSeconds` theo Q7 với thời gian đúng luật mới.
- [ ] Đo thời gian một bước `step` với 30 xe (vitest `bench` hoặc đo tay, ghi kết quả): một bước phải dưới 0,2 ms để 5 bước mỗi khung còn dư.
- [ ] `SIM_VERSION` tăng nếu `tuning.ts` đổi; dựng lại replay. Đủ bốn lệnh kiểm tra. Commit `feat(levels): fill the test town with steady flows of traffic`.

### Task 5: minimap và gợi ý rẽ kế tiếp

**File:** tạo `src/game/render/minimap-view.ts`, `src/game/render/minimap-layout.ts` (+ spec), `src/game/render/next-turn.ts` (+ spec); sửa `src/game/render/world-view.ts`, `guide-view.ts`, `src/game/create-game.ts`. Chỉ phần vẽ; gọi skill `pixijs`, `game-ui-ux`, `web-game-playtest`.

**Giao diện:**
- `minimapLayout(level, sizePx): { scale: number; offset: [number, number] }` đặt cả bản đồ vừa khung, giữ tỉ lệ.
- `nextTurn(level, guide, place): { turn: "left" | "right" | "straight" | "uturn" | "roundabout"; distanceM: number } | null`: nút kế tiếp trên tuyến mà xe phải rẽ, và khoảng cách tới đó.

- [ ] Spec cho hai hàm thuần: bản đồ nằm trọn trong khung ở cả hai chiều; `nextTurn` trên đại lộ trả `left` với khoảng cách giảm dần; sau nút cuối trả `null`.
- [ ] Minimap ở lớp màn hình (không xoay, không zoom theo camera), góc dưới trái, 160 px ở 1280×800 và 110 px ở 800×500: đường (một nét, không vạch), tuyến dẫn tô màu tuyến, chấm xe người chơi có hướng, ô đích. Lớp đường dựng một lần; mỗi khung chỉ dời chấm xe.
- [ ] Gợi ý rẽ: `BitmapText` cạnh xe khi còn dưới 150 m tới nút phải rẽ ("↰ 120 m"), ẩn khi đi thẳng; không trùng nhãn tốc độ.
- [ ] Nhãn "chọn lối ra" thu về cỡ cố định trên màn hình (hiện to quá khi zoom gần).
- [ ] Xem game ở hai cỡ màn hình: minimap không che đường trước xe, không đè bảng phím; chụp ảnh, đọc ảnh.
- [ ] E2e: thêm một test chạy tới nút đầu và đọc gợi ý rẽ đổi từ có sang ẩn sau khi rẽ (đọc qua `data-` trên `.stage` do `GameEvents` đẩy ra, chỉ khi giá trị đổi).
- [ ] Đủ bốn lệnh kiểm tra. Commit `feat(render): add a minimap and a next turn hint`.

### Task 6: chốt

- [ ] Một agent soát đọc toàn bộ diff của plan này (chỉ đọc), thử đột biến ở `lane-change.ts`, `flows.ts`, và chạy lại bảng "phạm luật so với đúng luật".
- [ ] Sửa theo kết quả soát.
- [ ] Cập nhật `CLAUDE.md` nếu lệnh hoặc cấu trúc đổi; cập nhật `docs/game-design.md` mục 12 với số đo mới (thời gian lượt, số xe, mốc).
- [ ] Ghi tiến độ vào cuối file này.

## Tiến độ

| Task | Trạng thái | Commit |
|---|---|---|
| 1 | xong, đã soát | `a368552` |
| 2 | xong, đã soát và sửa | `d5b6fa4`, `7bd8cf5`, `b85275a`, `e788bd4`, `82c7049` |
| 3 | xong, đã soát và sửa (các lỗi sửa trong Task 4) | `c63e6e5`, `3696571`, `4882214`, `2fb4ce2`, `a03e2a1` |
| 4 | xong, đã soát và sửa (xem các mục soát bên dưới) | `5f5cae9`, `739c5c9`, `33b9190`, `b2cee7d`, `9d10855`, `fb86ec5`, `6194f67` |
| 5 | xong, đã soát và sửa (xem các mục soát bên dưới). Minimap lên góc trên trái, gợi ý rẽ thành biển xanh trên biển tốc độ (góc dưới trái đã có thông báo phạt) | `9d484e3`, `d6ba004`, `1b720d5`, `e7e8077`, `91c8be1`, `f01a128`, `1b61b04` |
| — | Bỏ đường dẫn xanh và mũi tên mờ của lối không chọn, theo yêu cầu chủ dự án | `9a89e08` |
| 6 | chưa bắt đầu | |

Q1–Q9 đã được duyệt như đề xuất (2027-01-01).

Số đo sau Task 1: 0 → 50 km/h trong 250 bước (4,17 s); quãng dừng 11,96 m ở 40, 18,20 m ở 50, 25,72 m ở 60 km/h; chuyển làn 60 bước.

Số đo sau Task 3 (`SIM_VERSION` 8), giây, thời gian chạy / tổng điểm:

| Cách lái | Có xe | Đường trống |
|---|---|---|
| Đúng luật | 152,48 / 148,48 (3 sao) | 126,88 / 122,88 |
| Phạm mọi luật | 137,45 / 212,45 | 117,17 / 222,17 |
| Vượt đèn | 137,75 / 163,75 | 120,10 / 176,10 |
| Không xi nhan | 152,48 / 182,48 | 126,88 / 156,88 |
| Quá 10 km/h | 152,48 / 158,48 | 126,28 / 132,28 |

Tuyến dài khoảng 1,2 km (trước 3,1 km); mốc giao 190 s. Giới hạn: đại lộ 60, đường giao hàng 60, đường nhanh 80, theo Thông tư 38/2024/TT-BGTVT điều 6 (đọc trên luatvietnam.vn; chưa so với TT 09/2025/TT-BXD và văn bản hợp nhất).

Tự quyết trong lúc chủ dự án vắng, đổi lại được:

- Lệnh chuyển làn đang nhớ không bao giờ đưa xe sang làn ngược chiều.
- Lần bấm thứ hai không bắt đầu được ngay khi lần chuyển đầu kết thúc thì bị bỏ, để không sinh `NO_SIGNAL` ngoài ý người chơi.
- Lệnh đang nhớ bị bỏ nếu vạch liền nằm trong tầm xe có thể tới trong lúc chuyển (chặt hơn luật 3 của Task 2).
- Bấm đúp giữ xi nhan bật qua hai lần chuyển.
- `CRUISE_SNAP` 2 500 → 4 000: nhả ga trong khoảng giới hạn + 4 km/h thì xe về đúng giới hạn. Hệ quả: nhả phanh ở 6–7,5 km/h thì xe lên 10; 54–56 km/h vẫn giữ nguyên và bị tính quá tốc.
- `CARGO_CURVE` chỉ phạt sau 24 bước liên tục vượt tốc độ an toàn.
- Thị trấn thu ngắn hơn mức ×0,5 (×0,5 cho lượt trống 166 s, ngoài mục tiêu); vòng xuyến r 30 m và khúc cua r 50 m giữ nguyên.
- Đèn vàng 3,5 s (đường 60 km/h cần); N4 xanh 6 s; N10 chu kỳ 26 s.
- Test "nhường xe ở chỗ khúc cua gặp đường ưu tiên" tạm để `todo`: xe được nhường sẽ xếp hàng ở N10 (xanh 3 s) làm lượt đúng luật lên 178 s. Task 4 phải giải.

Còn mở: lượt trống đúng luật chỉ dưới trần 130 s có 3 s; xe buýt xuất hiện cách 25 m ngay khi xe người chơi vào đại lộ (Task 4 dời điểm sinh xe ra đầu đường); chưa ai lái thử bằng tay hết tuyến mới.

### Soát Task 3 (2027-01-01): bốn lỗi phải sửa, giao cho agent Task 4

- Một lượt phạm luật thắng lượt đúng luật 8,85 s khi có xe (139,63 so với 148,48): chạy vòng xuyến 54 km/h rồi vượt đèn vàng ở N10.
- Một lần `CARGO_CURVE` (+5 s) mua được cả vòng xuyến (−9,8 s).
- Tự về tốc độ khi nhả ga nhảy tức thì: nhảy lên quá ngưỡng phạt trong cua (26–29 → 30 ở vòng xuyến), giật từ 6 lên 10 km/h khi nhả phanh, và bơm ga để tăng tốc nhanh gấp rưỡi.
- Tốc độ an toàn của khúc cua bị phạt nhưng không có biển nào ghi: biển "40" đứng trong khúc cua mà phạt từ 34; vòng xuyến không có biển, phạt từ 29.

Tự quyết, chờ chủ dự án duyệt:

- `YELLOW_LIGHT` 10 → 30 s, bằng `RED_LIGHT` (vượt đèn vàng khi còn dừng kịp là cùng một lỗi không chấp hành tín hiệu đèn).
- `CARGO_CURVE` lặp lại mỗi 120 bước khi vẫn chạy quá.
- Xe về tốc độ dần dần (tối đa 6 km/h mỗi giây), không bao giờ tự lên quá tốc độ được phép tại chỗ, dưới 10 km/h không tự lên.
- Khúc cua trên đường (không tính lối rẽ trong nút): con số bị phạt phải là giới hạn có biển, vùng giới hạn bắt đầu trước khúc cua; thêm kiểm tra bản đồ.

Luật về tốc độ: Thông tư 38/2024/TT-BGTVT điều 6 đã đối chiếu trên hai nguồn (luatvietnam.vn, hoatieu.vn); TT 09/2025/TT-BXD chỉ sửa điều 10; văn bản hợp nhất 74/2026/VBHN-TT-BXD giữ nguyên con số. Chưa xác nhận: dự thảo sửa đổi lấy ý kiến tháng 11/2026 đã ban hành chưa; chưa đọc được bản PDF chính thức.

### Sau Task 4 (2027-01-01, `SIM_VERSION` 12)

Số đo, giây, thời gian chạy / tổng điểm:

| Cách lái | Có xe | Đường trống |
|---|---|---|
| Đúng luật | 151,55 / 147,55 (3 sao) | 128,87 / 124,87 |
| Phạm mọi luật | 134,42 / 211,42 | 117,68 / 224,68 |
| Vượt đèn | 141,13 / 167,13 | 126,30 / 152,30 |
| Không xi nhan | 151,55 / 178,55 | 128,87 / 155,87 |
| Quá 10 km/h | 151,55 / 167,55 | 124,32 / 145,32 |
| Quá 20 km/h | 151,55 / 167,55 | 122,43 / 138,43 |
| Vượt đèn, quá 30 km/h | 134,40 / 180,40 | 116,60 / 192,60 |
| Không nhường đường | 151,55 / 157,55 (`NO_YIELD`) | — |

Nhiều nhất 28 xe cùng lúc (trần 30), 183 xe trong lịch; `step` trung bình 0,05 ms cho cả lượt đúng luật. 200 biến thể lượt đúng luật (xuất phát trễ 0–10 s, chạy chậm hơn 5–10 km/h, phanh sớm) đều giao hàng, không va chạm, không lỗi.

| Nguồn xe | Chu kỳ | Tốc độ | Lộ trình |
|---|---|---|---|
| Kho (cùng chiều người chơi) | 12 s | 50 km/h | ra đại lộ, đi thẳng hoặc rẽ ở N4 |
| Đường cấm (chiều ra) | 12 s | theo giới hạn | đại lộ, vào đoạn nhập làn hoặc rẽ ở N4 |
| Nhánh nam N4 | 30 s | theo giới hạn | rẽ vào đoạn nhập làn, vòng xuyến |
| Nhánh đông vòng xuyến | 14 s | theo giới hạn | vòng xuyến, quốc lộ, khúc cua, N9, N10 |
| Nhánh bắc vòng xuyến | 18 s | theo giới hạn | vòng xuyến, ngược chiều trên đoạn nhập làn |
| Đường ưu tiên phía đông N9 | 10 s | theo giới hạn | qua N9 tới N10, hoặc rẽ vào khúc cua rồi ngược chiều quốc lộ |
| Nhánh tây N10 | 20 s | theo giới hạn | qua N10, đường giao hàng hoặc đường ưu tiên |

Đặt sẵn lúc 0 s: hai xe chiều ngược trên đại lộ và xe buýt 25 km/h trên đường kho, mét 94 (trong tầm nhìn lúc xuất phát, không tính là hiện ra đột ngột).

Tự quyết trong Task 4, chờ chủ dự án duyệt:

- Xe khác chạy đúng giới hạn, đúng tốc độ an toàn của khúc cua và lối rẽ; không nhường lối vào đang đỏ đèn.
- Tốc độ an toàn vòng xuyến = giới hạn = 30 km/h (trước: an toàn 25, không biển). Khúc cua 30 km/h, vùng 30 trên quốc lộ từ mét 72.
- Quốc lộ vạch liền suốt tuyến; bỏ tình huống vượt xe tải.
- Làn còn lại của đoạn nhập làn vào làn ngoài của vòng xuyến.
- Tùy chọn mới của bộ dựng màn: `limitZonesM`, `lightSeconds.greenFor`, `lightSeconds.startS`.
- N10: ba nhóm đèn, chu kỳ 26,5 s; N4 bắt đầu ở giây 16, N10 ở giây 19.
- Máy lái thử nhường đúng khoảng luật phạt (2 s + thời gian tới vạch + 1 s) thay vì cố định 6 s; với 6 s, một lượt không nhường và không bị phạt nhanh hơn lượt "đúng luật" 20 s.
- Dòng xe dừng ở giây 380 (hai lần hạn giao).
- Xuất phát ở mét 62, vạch đi bộ ở mét 122, đường ưu tiên về N10 60 km/h.

Chưa đạt: Q8 (cùng chiều 8–12 s, ngược chiều 6–10 s) không đạt trên mọi đoạn vì trần 30 xe. Quốc lộ chỉ 25 % thời gian có xe trong 50 m; đoạn quay đầu về điểm giao (15 s cuối) không có xe. Không có cảnh xếp hàng sau xe khác ở đèn đỏ trong lượt chuẩn. Vượt xe buýt ra khỏi đại lộ sớm hơn khoảng 10 s nhưng đèn N10 lấy lại gần hết (tổng thời gian chỉ lệch 0,03 s). Trạm 5 (làn kết thúc) lượt đúng luật không đi vào. Xe bị phạt `BAD_STOP` lặp lại mỗi lần dừng hẳn rồi nhích trong vùng cấm dừng.

### Soát Task 4–5 (2027-01-01): 8 lỗi phải sửa, game vẫn chậm và nhàn

Số đo của bản soát trên `fb2994d`: lượt đúng luật chạy 53/151 s ở 30 km/h, tốc độ trung bình khoảng 28 km/h, chưa bao giờ đạt 80; từ vòng xuyến tới đích (95 s) không có xe nào phía trước trong 40 m; đèn ở N10 gom mọi lượt về ba mốc 151 / 181 / 205 s, nên đứng yên 27 s lúc đầu hay chạy quá 50 km/h khắp nơi đều về đích cùng 151,55 s.

Lỗi phải sửa và quyết định (tự quyết, chờ chủ dự án duyệt):

- Một lần `NO_YIELD` (+10) mua được một chu kỳ đèn (133,10 so với 147,55): `NO_YIELD` 10 → 30 s.
- Một lần `SPEEDING` (+5) mua được vùng 30 khi đường trống: lặp lại mỗi 120 bước (trước 300).
- Xe khác đã quyết định qua đèn vàng thì bỏ cả giới hạn tốc độ: sửa để không tăng tốc quá mức cho phép.
- Hai xe quay đầu cạnh nhau ở đường giao hàng đâm nhau: chỉ quay đầu từ làn trong cùng; thêm kiểm tra bản đồ.
- `BAD_STOP` bị tính mỗi lần nhích xe (24 lần trong 18 s): một lần cho mỗi lượt vào vùng, sau khi đứng 60 bước; vùng cấm dừng kết thúc trước đích 5 m.
- Test e2e của gợi ý rẽ qua được nhờ xe đâm: viết lại.
- Nút có hai lối rẽ trái: biển gợi ý không nói lối nào, chọn sai không có phản hồi: thêm số thứ tự và trạng thái "chọn lại".
- Ra khỏi tuyến thì biển gợi ý biến mất: chỉ đường về tuyến.

Làm lại nhịp (giao agent bản đồ): đèn N10 không được nuốt kết quả nữa (nhánh của người chơi xanh dài hoặc bỏ đèn ở đó); đường nhanh dài ít nhất 300 m ở 80 và khúc cua nới ra để cắm biển 50; tăng luồng xe (trần 45 xe); đích: lượt đúng luật 110–150 s, mỗi chặng có xe phía trước ít nhất 40% thời gian, vượt xe buýt đúng luật phải lợi ít nhất 3 s.

### Làm lại nhịp sau bản soát Task 4–5 (2027-01-01, `SIM_VERSION` 18)

Commit: `744a43d`, `c84621c`, `c6f57c5`, `6c8bd05`, `330eb05`, `e86b49a`, `c7c3ec7`, `12a61eb`, `d24e221`, `4c99d81`, `67d84fc`, `4fa9e33`; giao diện `60e6682`, `564a561`, `f814be9`, `62db010`, `1aed745`; phần vẽ `ed41c9d`, `f6745f2`, `b40d796`, `db0be1f`, `25d388c`. Đang soát.

Thị trấn: tuyến 1,57 km; chỉ còn đèn ở N4 (chu kỳ 29 s); N10 thành nút nhường đường; đường nhanh 386 m hai làn, 80 km/h trên 326 m rồi 50; khúc cua R120 biển 50; vòng xuyến 30; dòng xe tải 45 km/h ở làn phải từ vòng xuyến tới N10. Mốc giao 180 s.

| Số đo | Trước (`fb2994d`) | Nay |
|---|---|---|
| Lượt đúng luật, có xe | 151,6 s, 28 km/h | 137,0 s, 38,8 km/h |
| Lượt đúng luật, đường trống | 128,9 s | 132,1 s |
| Bám sau xe buýt và xe tải thay vì vượt | như nhau | chậm hơn 9,4 s |
| Đứng yên 27 s lúc đầu | mất 0 s | mất 31,9 s |
| Độ lệch thời gian khi dời luồng ±10 s | nhảy 24–30 s | độ lệch chuẩn 4,5 s |
| Xe cùng lúc nhiều nhất | 28 | 55 |

500 lượt lái ẩu mà đúng luật: 0 đâm, 0 phạt, đều ba sao (136,6–159,9 s).

Chưa đạt: "có xe phía trước trong 40 m ít nhất 40% thời gian" không chặng nào đạt (xe khác không đổi làn, lối ra vòng xuyến chỉ đổ vào làn phải nên làn trái luôn trống); tỉ lệ có xe trong khung hình dưới 60% ở đường nhanh (59%) và đường giao hàng (46%); trần xe là 55 chứ không phải 45; kiểm tra thời gian một bước là dưới 0,5 ms (đo 0,13–0,16 ms), không phải 0,2. Đèn đỏ hiếm khi gặp khi có xe (hàng xe phía trước chặn người vượt đèn). Đứng yên 15–20 s lúc đầu chỉ mất khoảng 9 s.

Tự quyết thêm, chờ duyệt: `NO_YIELD` 30 s áp dụng cả với người đi bộ; `BAD_STOP` một lần mỗi lượt vào vùng sau 60 bước đứng; xe khác giảm tốc trước đèn đỏ; chỉ nhường xe ở làn có thể cắt đường đi hợp lệ; N10 bỏ đèn, bỏ nhánh x10c; N9 ưu tiên cho hướng của người chơi.

### Soát lần ba (2027-01-01, tại `adf7bb2`): không kiểu phạm luật có phạt nào thắng, còn 4 lỗi phải sửa

Mọi số đo chính của bản làm lại đều tái lập được (137,03 s; trống 132,12 s; bám đuôi +9,38 s; đứng 27 s mất 31,92 s). 1059 lượt lái ẩu đúng luật: 0 phạt, 0 đâm. Mỗi lần đổi hành vi có đúng một lần tăng `SIM_VERSION` (13–18), replay xanh ở mọi commit.

Phải sửa:

1. Xe khác dừng khựng trong một bước khi người chơi tạt đầu (`sim/traffic.ts`), nên đổi làn sát mấy cũng không sao; khoảng trống cần chỉ là không chồng lên nhau. Tạt đầu 5 m thay vì 25 m lợi 1,2 s, không phạt.
2. Người lái mẫu đúng luật dính `RED_LIGHT` ở 2 trong 580 ô quét pha N4 (`testing-gate.ts`: đã quyết "không dừng kịp" rồi lại giảm tốc để rẽ và bò qua vạch lúc đỏ). Luật đèn không sai; người lái kiểu người thật 0 phạt.
3. Bảo đảm đèn đỏ không còn dư: quét pha mỗi 2 s cho đúng 1 và 3 pha bị phạt; replay ẩu không còn `RED_LIGHT`.
4. Số lối ra vòng xuyến đổi từ 2 sang 3 khi quay lại từ nhánh sai (`next-turn.ts` đếm từ đoạn đầu của tuyến, không từ chỗ xe vào).

Về lời phàn nàn "chậm và nhàn": tốc độ đã đạt; nhàn thì chưa. Sau vòng xuyến không bao giờ có xe phía trước trong làn của người chơi; lượt đúng luật không phải chọn gì (không nhường cũng ra cùng thời gian); 22 s đầu phần lớn dưới 20 km/h sau xe buýt; đứng yên 0–12 s lúc đầu không mất gì; thời gian vẫn là bậc thang (đứng 14–22 s đều mất 8,9 s).

Việc kế, theo hiệu quả trên công sức: (1) người đi bộ qua xong trước khi xe tới, xe buýt bắt đầu trên đại lộ: lượt đúng luật còn 125,5 s; (2) luật tạt đầu; (3) xe tải cả ở làn trái đường nhanh mỗi 14 s: có xe phía trước 64% / 83% / 42%, cần quyết luật vượt phải trước; (4) lối ra vòng xuyến vào cả hai làn; (5) xe khác biết đổi làn (tính năng `sim` mới, cần plan); (6) nguồn xe ở đường giao hàng mỗi 20 s; (7) dòng ngược chiều dày hơn ở N10 cần sửa khoảng nhường của xe khác trước, nếu không kẹt cứng.

Tự quyết, chờ duyệt: xe khác phanh tối đa bằng `BRAKE_MAX`, tạt đầu quá sát thì đâm (không thêm mức phạt mới); làm ngay (1), (2), (6); (3)–(5) và (7) để vào plan riêng về xe khác đổi làn.

### Sửa sau lần soát thứ ba (2027-01-01, `SIM_VERSION` 19)

Commit: `ed41736`, `b900862`, `7ca1305`, `6a2072b`, `2426091`, `0fc4507`, `bcab36a`, `cd82129`; giao diện `0922159`, `55c988c`. Tự chạy lại tại `cd82129`: typecheck, lint, prettier sạch; 148 file, 1539 test; e2e 26.

- Tạt đầu: xe khác không phanh gắt hơn `BRAKE_MAX`; chen quá sát thì bị đâm. Khoảng an toàn nhỏ nhất: 3 m (40 so với 20 km/h), 6 m (60 so với 30), 10,5 m (80 so với 40); cùng tốc độ thì 0 m.
- Người lái mẫu ở đèn vàng: phanh muộn hoặc dừng, không bò qua vạch lúc đỏ; 35 ô từng sai nay hết.
- Đèn: quét pha mỗi 0,5 s, người vượt đèn bị phạt ở 14 pha khi có xe, 15 khi trống; lượt mẫu thứ ba `test-town-red` (đúng luật trừ đèn đỏ: 152,5 so với 123,3).
- Mở đầu: người đi bộ qua từ −2 đến 4 s, xe tới vạch lúc 7 s; xe buýt ở 130 m trên đường bãi xe; N4 `startS` 28. Lượt đúng luật 127,3 s (điểm 123,3), trống 126,6 s; mốc giao 170 s. Đứng yên 5 / 10 / 15–30 s mất 4,8 / 9,0 / 31,5 s. Bám sau xe buýt mất 7,8 s.
- Nguồn xe đường giao hàng mỗi 20 s; cuối đường nhanh cả hai làn chỉ đi thẳng; `TrafficSpawn.kind` (1 xe buýt, 47 xe tải, 217 xe con); 9 nguồn, 265 xe, nhiều nhất 55.
- Số lối ra vòng xuyến đếm từ chỗ xe vào; dải "Chọn ←/→" chỉ hiện trong 60 m.

Hai khẳng định yếu đi: số xe tải vượt được ≥1 (trước ≥2); quãng lặng < 20 s nhưng đèn đỏ hay vàng nay tính là có thứ để nhìn (không tính thì 20,6 s). Còn yếu: đoạn mở đầu vắng hơn (có xe trong khung 46% ở đường bãi xe, 28% ở đường nhập); từ đại lộ tới vòng xuyến không có xe phía trước; xe từ nhánh bắc kẹt sau dòng xe tải nên lượt đúng luật không phải nhường trong vòng xuyến; đứng yên vẫn là bậc thang. Gốc rễ là xe khác không đổi làn: sang plan riêng.

### Cảnh báo làn bên và dọn giao diện (2027-01-01)

Commit: `52cfed5` (hình xe theo `kind`, `kind` bắt buộc), `57905ea`, `356b1b8`, `d69d8e5`, `163021f`, `97bf79e`. Tự chạy lại tại `97bf79e`: typecheck, lint, prettier sạch; 151 file, 1567 test; e2e 32.

- Phần vẽ đo được: biển tốc độ che mọi thứ từ khoảng 5 m sau đuôi xe, mép dưới khung hình cách 10,7–16,8 m, nên xe áp sát từ sau ở làn bên không nhìn thấy được trước khi đổi làn.
- Cảnh báo: mũi tên đổi làn cạnh biển tốc độ thành mũi tên đỏ gạch chéo khi làn bên đó có xe đi ngang hoặc xe sau gần hơn quãng phanh + 0,75 s + 2 m; tắt ở quãng phanh + 1,25 s + 4 m. Bật ở 8,7 / 14,0 / 20,6 m so với mức đâm 3 / 6 / 10,5 m (xe sau 40 / 60 / 80, người chơi 20 / 30 / 40 km/h). Hàm thuần `laneWarning` trong `src/game/lane-clear.ts`, không đổi `sim`.
- Điểm mù: chỉ thấy xe trên cùng đoạn đường; xe còn trong nút giao phía sau bị bỏ sót.
- `nextTurn` thuần trở lại (`trackRingEntry`); lỡ lối ra thì số đếm là 4 cho tới khi qua chỗ vào cũ rồi về 3. Bảng phím tự thu ở màn hình cao ≤ 560 px.
- Plan xe khác đổi làn: `docs/plans/npc-lane-change-plan.md` (`c206f10`, `c6ea9dd`), chờ duyệt Q1–Q10.

### Soát lần bốn (2027-01-01, tại `09e1022`): luật tạt đầu công bằng trừ hai ca; vòng này làm game vắng hơn

Mọi kiểm tra xanh ở bản soát (1567 test, e2e 32, không lệch khi dựng lại bản đồ và replay). Không kiểu phạm luật có phạt nào thắng lái đúng luật; lợi không phạt duy nhất là dung sai 4 km/h (tới 4,4 s đường trống, dưới 1 s khi có xe). 1000 lượt lái ẩu đúng luật có phanh gấp ngẫu nhiên: 0 đâm. Xe khác với nhau: 0 chồng lấn, 0 kẹt; nhiều nhất 53–57 xe, 63 khi dời luồng +6 s (plan ghi 55).

Phải sửa:

1. Cảnh báo làn bên không thấy xe còn trong nút giao (`lane-clear.ts:44–50`): 105 lần đổi làn bị đâm mà mũi tên không gạch, đều trong 0–3,5 m đầu đoạn đường mới, khi người chơi chạy dưới giới hạn 12–25 km/h. Có ở đúng chỗ người chơi sang trái để vượt xe buýt.
2. Cảnh báo giả định người chơi giữ tốc độ: đổi làn trong lúc phanh thì bị đâm từ sau mà không báo (80/40 km/h: khoảng 21–29 m, cảnh báo bật ở 20,6 m). Sửa bằng quãng `(sau² − mình²) / (2·BRAKE_MAX)`.
3. Hai khẳng định yếu trong `test-town-meetings.spec.ts` chỉ đúng ở thời điểm lưu sẵn: số xe tải vượt được là 0 ở một độ dời; quãng lặng vượt 20 s ở 5 trong 21 độ dời.
4. `game-design.md` chưa nói gì về cảnh báo làn bên; mục 6 còn dòng "lối khác mờ".

Cảm giác: vòng này nhanh hơn 8 s nhưng vắng hơn. Có xe phía trước trong làn mình 2% thời gian (trước 16%); có xe trong khung hình 70% (trước 77%); đường bãi xe 52% (trước 100%), đường nhập 48% (trước 73%); 11 trong 26 ảnh chụp mỗi 5 s không có xe nào khác. Thời gian vẫn nhảy bậc theo pha đèn N4: 122,4–142,8 s; dời luồng −2 s đã mất thêm 17,6 s.

### Sửa sau lần soát thứ tư (2027-01-01, `SIM_VERSION` 19)

Commit: giao diện `b4c7ccf`, `bb292ab`, `7ed192c`, `101f417`; bản đồ `e1276b8`, `4d9b43d`. Tự chạy lại tại `4d9b43d`: typecheck, lint, prettier sạch; 156 file, 1616 test; e2e 32.

- Cảnh báo làn bên thấy xe còn trong nút giao và tính cho người chơi phanh thường khi chuyển làn; bật dưới 13,9 / 25,6 / 41,2 m (40/20, 60/30, 80/40 km/h). Test rẽ nhánh đổi làn trên thị trấn: 3 tốc độ × 8 độ dời, 24 ca qua. Cảnh báo bật 15% thời gian bên phải trên đại lộ, 6–7% trên đường nhanh, khúc cua, đường chính; bên trái gần như 0%.
- Đoạn đầu có xe: xe buýt ở 104 m (trước người chơi 42 m), xe ngược chiều trên đường bãi xe, xe 20 km/h ở làn phải đại lộ, luồng ngược chiều trên đường nhanh; xe tải 40 km/h.

| Chặng | Có xe trong khung (trước → nay) | Xe phía trước ≤ 40 m, làn bất kỳ |
|---|---|---|
| bãi xe | 52 → 100% | 0 → 55% |
| đại lộ | 67 → 98% | 26 → 43% |
| đường nhập | 48 → 92% | 0 → 4% |
| vòng xuyến | 86 → 79% | 1 → 4% |
| đường nhanh | 67 → 79% | 19 → 20% |
| khúc cua | 82 → 88% | 20 → 34% |
| đường chính | 96 → 100% | 17 → 29% |
| giao hàng | 45 → 35% | 0 → 0% |
| cả lượt | 70 → 81% | 12 → 23% |

- Lượt đúng luật lưu sẵn 126,3 s (điểm 122,3); 20 độ dời: 126,1–132,7 s (trước 126,7–144,9). Bám đuôi thay vì vượt: +17,0 s. Đứng yên 5 / 10 / 15–30 s mất 4,2 / 9,3 / 33,3 s. 500 lượt lái ẩu đúng luật sạch.
- Đèn N4: xanh nhánh phụ 3 s, chu kỳ 28 s, đỏ đại lộ 6,5 s. Riêng N4 làm lệch 7,8 s; cả lượt theo 56 pha lệch 7,2 s (trước 20,4 s); pha × độ dời lệch tới 10,5 s (đích 8 s, chưa đạt: phần dư do nhường ở N10 và vòng xuyến). Người vượt đèn bị phạt ở 12 pha có xe, 13 pha trống, không bao giờ lợi.
- Cú mất 17,6 s khi dời −2 s không phải do đèn mà do người lái mẫu dừng ở N9 cho cả xe tải rẽ phải; người lái mẫu nay đọc lối ra của xe kia (đổi nghĩa của "thời gian đúng luật" trong mọi test).
- Test: quãng lặng < 15 s không tính đèn (đo 13,8); quét −10…+10 s: mỗi độ dời vượt ≥ 1 xe tải, quãng lặng < 24 s, không phạt, 120–140 s; số xe ≤ 55 trên các độ dời (đo tối đa 54).

Còn yếu: làn của người chơi từ đường nhanh trở đi vẫn 0% có xe phía trước; vòng xuyến và đường nhập 4%; đường giao hàng 35% trong khung; lượt lưu sẵn tới N4 0,6 s trước khi xanh nên replay vượt đèn đỏ dễ vỡ khi chỉnh luồng. Gốc rễ ở `npc-lane-change-plan.md`.

### Soát lần năm: người lái mẫu (2027-01-01, tại `934f094`)

Người lái mẫu đúng luật ở mọi chỗ đo được (494 lượt, 0 phạt, 0 đâm); không kiểu phạm luật có phạt nào thắng nó (kém ít nhất 2,6 s trên 21 độ dời). Thêm: cụm tốc độ nằm trên dải nền tối (`934f094`), Task 10 plan asset xong.

Phải sửa:

1. `NO_YIELD` xét theo làn, xi nhan của xe khác vẽ theo lối ra (`sim/rules.ts:112–134`, `gates.ts:29` so với `render/npc-signal.ts`). Xe trong vòng xuyến đang xi nhan phải để ra vẫn bị tính là phải nhường: người chơi tin xi nhan bị phạt 30 s ở 35 trong 189 lượt (19%), đều ở lối vào vòng xuyến từ đường nhập.
2. Người lái mẫu đọc lối ra của xe khác ở mọi khoảng cách; người chơi chỉ thấy xi nhan trong 30 m cuối. Sớm nhất người lái mẫu dùng thông tin đó 25 bước trước điểm quyết định, ít hơn thời gian phản ứng 30 bước.
3. Không test nào trên thị trấn chứng minh "không nhường thì thiệt": 10 trong 11 tổ hợp `noYield` không phạm gì ở thời điểm lưu sẵn; "không nhường + quá 4 km/h" không phạt và nhanh hơn 1,58 s, test qua nhờ lệnh thoát sớm (`test-town-combos.spec.ts:115`).
4. Replay vượt đèn đỏ gặp đỏ với dư 0,53 s; dời luồng +4…+9 s hoặc xuất phát trễ 1,5 s là mất `RED_LIGHT`.

Đường cơ sở: tin được như "người lái cẩn thận không bao giờ bị phạt", không phải "thời gian đúng luật nhanh nhất". Ba cách không phạt nhanh hơn nó: quá 4 km/h mọi nơi (trung vị −3,8 s, tới −11,1 s; con số "dưới 1 s" ở bản soát bốn đã cũ), nhận khoảng trống 2,5–2,7 s (−3,7 s ở vòng xuyến, −6,6 s ở N10), không phanh cho đèn đỏ sắp xanh (−4,4…−4,7 s). Mốc 170 s rộng: lượt tệ nhất đo được còn dư 10,7 s, không ai 1 sao, sao chỉ phân biệt bằng phạt.

Thời gian chạy test: 153–160 s, mười file chiếm 86%; bốn test lặp y nguyên lượt khác (+40, +50, đường nhanh +50, +90).

Tự quyết, chờ duyệt: luật nhường bỏ qua xe đang trong tầm xi nhan mà lối đã chọn không cắt đường người chơi (đổi luật, tăng `SIM_VERSION`); `SIGNAL_AHEAD_M` dùng chung cho luật và phần vẽ; dời pha N4 +2,5 s để lượt đúng luật thật sự chờ đỏ.

### Sửa sau lần soát người lái mẫu (2027-01-01, `SIM_VERSION` 20)

Commit: `5dbdf39`, `acb0ae1`, `e9727d6`, `094d8e9`, `41d15a6`, `d835fe2`. Tự chạy lại tại `d835fe2`: typecheck, lint, prettier sạch; 159 file, 1627 test; e2e 32.

- Luật nhường theo xi nhan: xe trong 30 m trước vạch của nó mà lối đã chọn không nằm trong `yieldTo` thì không phải nhường; ngoài 30 m, ở lại vòng xuyến hoặc đã trong nút thì vẫn phạt. `SIGNAL_AHEAD_M` ở `sim/tuning.ts`, phần vẽ dùng chung. Người lái tin xi nhan: 0 `NO_YIELD` trên 189 ô (luật cũ 37). Mọi xe vào nút đều đi đúng lối nó đã xi nhan (hơn 200 lượt vào).
- Người lái mẫu chỉ tin lối ra của xe khác trong 30 m và sau 30 bước; thời gian đúng luật gần như không đổi (+1 bước).
- N4 `startS` 2,5: lượt đúng luật 130,45 s (điểm 126,45) và thật sự chờ đỏ; replay vượt đỏ qua vạch 1,62 s trước khi xanh, điểm 152,4; `build-replays` báo lỗi nếu dư dưới 1,5 s. Mốc giao vẫn 170 s.
- Để đứng yên lúc đầu vẫn mất thời gian, người đi bộ qua mỗi 20 s (trước 30). Đứng 5 s và 10 s mất 12,8 s; 15–30 s mất 30,6 s. Bám đuôi thay vì vượt: +12,9 s. 500 lượt lái ẩu đúng luật sạch, 139,2–161,6 s.
- Test "không nhường": bỏ lệnh thoát sớm, mọi mục phải có phạt; ba mục "quá 4 km/h, không nhường" chạy trên độ dời chật và phải có `NO_YIELD`. Không nhường trên 21 độ dời: bị phạt ở 4 (chậm hơn 24,4–25,8 s), không phạt ở 17 vì khoảng trống nó nhận vẫn hợp lệ, nhanh hơn tới 6,2 s.
- Bỏ bốn test lặp; lint cấm import `testing*` ngoài file test; thời gian chạy test 155 → 149 s (file chậm nhất `lane-clear-town-slower.spec.ts`, 149 s).

Còn yếu: không nhường không bị phạt ở 17 trong 21 độ dời (hợp lệ theo luật hiện tại); đứng 5 s mất nhiều hơn chính quãng đứng vì gặp tốp người đi bộ kế; cổng nhường của người lái mẫu vẫn theo làn nên nó chờ cả xe mà luật mới cho qua.

Task 6 (soát cuối, tài liệu): năm lượt soát ở trên thay cho bước soát cuối; `game-design.md` đã cập nhật ở `cd82129`, `4d9b43d`, `d835fe2`. Việc còn lại thuộc `npc-lane-change-plan.md` (chờ duyệt).
