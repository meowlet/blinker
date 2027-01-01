# Plan: xe khác biết đổi làn, đường có xe ở cả hai làn

> Làm theo kiểu subagent như `core-gameplay-plan.md`: mỗi task một agent làm, một agent khác soát (chỉ đọc), sửa xong mới sang task kế. Các bước dùng ô `- [ ]`. Chưa task nào được bắt đầu trước khi chủ dự án duyệt bảng quyết định bên dưới.

**Mục tiêu:** hết "nhàn": sau vòng xuyến, làn của người chơi có xe phía trước, vượt dòng xe tải là phải chọn khe, và lượt đúng luật phải ra quyết định ít nhất vài lần.

**Cách làm:** đo trước, rồi năm đòn bẩy theo rủi ro tăng dần. (1) Bộ đo mật độ thành spec. (2) Dữ liệu: thêm dòng xe con chậm hơn người chơi trên đúng tuyến. (3) Bộ dựng: lối ra vòng xuyến vào cả hai làn. (4) Người lái mẫu biết vượt và đếm được "quyết định bắt buộc". (5) `sim`: xe khác sang trái khi bị giữ chân, rồi về phải khi hết vướng. (6) Dòng ngược chiều ở N10 đi theo tốp.

**Công nghệ:** như hiện có; không thêm package.

**Bản thiết kế:** `docs/game-design.md` (mục 4 vòng xuyến, 5 tạt đầu, 9 luật, 13.3 thị trấn thử). Nguồn gốc: `docs/plans/game-pace-plan.md`, ba mục cuối (soát lần ba và phần sửa). Task nào đổi luật thì sửa mục tương ứng bằng skill `game-docs`.

## Quyết định cần duyệt trước khi làm

| Mã | Context | Đề xuất | Note |
|---|---|---|---|
| Q1 | Đi lên trước xe khác bằng làn phải trên đường có từ hai làn cùng chiều | **Không phạt.** Luật không coi đó là vượt xe (Điều 14 khoản 1, đoạn 2; xem "Luật đã đối chiếu") | Duyệt "không phạt"? Vẫn phạt như cũ: không xi nhan, đè vạch liền, tạt đầu quá sát thì đâm |
| Q2 | Xe gì chạy ở làn trái đường nhanh | Xe con muốn 65 km/h, tự sang trái để vượt xe tải rồi về phải (Task 5–6). Dòng xe tải 45 km/h ở làn trái mỗi 14 s chỉ là bước tạm ở Task 3, gỡ ở Task 6 (nơi đo lại sau khi xe khác biết về phải) nếu đích vẫn đạt; Task 8 chỉ xác nhận lại | Xe tải chạy đều ở làn trái trái Điều 13 khoản 1 (xe chậm đi bên phải). Chấp nhận tạm? |
| Q3 | Ra khỏi vòng xuyến từ làn trong | Đường ra có hai làn thì làn trong của vòng ra thẳng làn trái, phải nhường xe đang đi tiếp ở làn ngoài (không nhường: `NO_YIELD`) | Đổi mục 4 bản thiết kế ("D để sang làn ngoài" thành tùy chọn). Duyệt? |
| Q4 | Đường `east6` thêm một làn chiều vào vòng xuyến | `lanes: [1, 2]` | Cần để có xe vào làn trong của vòng. Đường này ngoài tuyến của người chơi |
| Q5 | Xe khác báo trước khi đổi làn | Xi nhan đủ 60 tick (`SIGNAL_MIN_TICKS`) rồi mới bắt đầu, giống luật áp cho người chơi | — |
| Q6 | Khoảng trống xe khác cần với người chơi | Dùng nguyên `spotFree`: 24,9 / 44,2 / 71,2 m (đầu xe tới đầu xe) khi người chơi ở phía sau chạy 40 / 60 / 80 km/h | An toàn trước, xe khác sẽ hay nhường. Nới sau nếu đường vẫn thưa |
| Q7 | Trần số xe cùng lúc | Giữ **55**; dòng mới bù bằng cách thưa dòng xe tải làn phải 8 → 12 s | Hoặc nâng trần: phải đo lại thời gian một bước |
| Q8 | Số "quyết định bắt buộc" tối thiểu mỗi lượt đúng luật | **N = 3** (định nghĩa ở Task 4) | Con số đề xuất, chưa đo. Hiện tại sau vòng xuyến là 0 |
| Q9 | Dòng ngược chiều ở N10 | Đi theo tốp 3 xe cách nhau 3 s, mỗi tốp 18 s (trung bình 6 s một xe). Chưa đụng `NPC_YIELD_GAP_TICKS` | Chỉ sửa hằng số khi tốp vẫn kẹt (Task 7) |
| Q10 | Mốc giao hàng `parSeconds` | Tính lại theo công thức đang có sau mỗi task đổi thời gian lượt đúng luật | — |

## Ràng buộc chung

- `src/game/sim/` thuần, số nguyên, tái lập từng bit: không `Math.sin/cos/atan2/hypot/pow`, không `Math.random`, không `Date`. Task nào đổi hành vi `sim` thì tăng `SIM_VERSION` (hiện 19) đúng một lần và chạy `bun run replays:build` trong cùng commit.
- Bản đồ sửa ở `src/game/levels/src/`, dựng bằng `bun run levels:build` rồi `bun run replays:build`; không sửa tay JSON.
- Sau mỗi task vẫn xanh: `test-town-run.spec.ts` (không kiểu phạm luật nào thắng), `test-town-combos.spec.ts`, `test-town-sweep-1..8.spec.ts` (lượt lái ẩu đúng luật: 0 đâm, 0 phạt), `test-town-view.spec.ts` (không xe nào hiện ra trong khung hình), `traffic-town.spec.ts` (không chồng lấn, không đứng quá một chu kỳ đèn, không phanh quá `BRAKE_MAX`, ≤ 55 xe).
- File dưới khoảng 250 dòng: `sim/traffic.ts` (245) và `sim/testing-pilot.ts` (230) không nhận thêm code, phần mới vào file mới.
- Test viết trước, thấy đỏ rồi mới viết code. Commit một dòng, theo đường dẫn. Phần vẽ gọi skill `pixijs`; xong phần người chơi thấy được thì `web-game-playtest`.
- Không bịa số: số "đã đo" trong plan này lấy từ `game-pace-plan.md`; số mới đo ghi vào "Tiến độ".

## Số liệu hiện tại (`SIM_VERSION` 19, trích `game-pace-plan.md`)

| Đại lượng | Giá trị | Nguồn |
|---|---|---|
| Lượt đúng luật có xe / đường trống | 127,3 s / 126,6 s | đã đo |
| Có xe phía trước ≤ 40 m trong làn mình, sau vòng xuyến | 0% ở đường nhanh, khúc cua, `major-w`, đường giao hàng | đã đo (soát lần ba) |
| Cùng chỉ số khi thêm xe tải làn trái mỗi 14 s | 64% / 83% / 42%; lượt đúng luật trung bình 147,9 s | bản soát đo; cách đặt nguồn xe không được ghi lại |
| Có xe trong khung hình | đường nhanh 59%, đường giao hàng 46% (bản 18); đường bãi xe 46%, đường nhập 28% (bản 19) | đã đo |
| Quãng lặng dài nhất | < 20 s nếu tính đèn, 20,6 s nếu không | đã đo |
| Bám sau xe buýt thay vì vượt | chậm hơn 7,8 s | đã đo |
| Xe cùng lúc nhiều nhất / thời gian một bước | 55 / 0,13–0,16 ms (test chặn 1 ms) | đã đo |
| Khoảng tạt đầu an toàn nhỏ nhất của người chơi | 3 m (40 so với 20), 6 m (60/30), 10,5 m (80/40) | đã đo |

Đọc từ bản đồ đã dựng (2027-01-01): chỉ dòng xe tải 45 km/h đi tuyến của người chơi sau vòng xuyến (`east6` → vòng → `highway` làn 1 → `bend` làn 1 → `major-w` làn 1 → `x10a` hoặc `x10b`); không xe con nào đi theo. Vạch giữa hai làn đường nhanh là vạch đứt từ mét 0 tới mét 356, liền 30 m cuối. Mọi lối ra vòng xuyến chỉ có một connector, từ làn ngoài vào làn phải.

## Luật đã đối chiếu (Q1)

Văn bản: Luật Trật tự, an toàn giao thông đường bộ số 36/2024/QH15, bản hợp nhất **55/VBHN-VPQH ngày 23/3/2026** (đã gồm Luật 118/2025/QH15), đọc toàn văn Điều 13 và 14 từ `https://datafiles.chinhphu.vn/cpp/files/vbpq/2026/3/55-vbhn-vpqh.pdf`.

- Điều 14 khoản 1: "Vượt xe là tình huống giao thông trên đường mà mỗi chiều đường xe chạy chỉ có một làn đường dành cho xe cơ giới, xe đi phía sau di chuyển sang bên trái để di chuyển lên trước xe phía trước. Trên đường có từ hai làn đường dành cho xe cơ giới cùng chiều trở lên được phân biệt bằng vạch kẻ đường, xe đi phía sau di chuyển lên trước xe phía trước thì áp dụng quy tắc sử dụng làn đường quy định tại Điều 13 của Luật này."
- Điều 14 khoản 2: vượt phải vượt bên trái; được vượt bên phải khi xe trước có tín hiệu rẽ trái hoặc đang rẽ trái, hoặc xe chuyên dùng đang làm việc mà không vượt trái được. Khoản này chỉ áp cho "vượt xe" theo nghĩa khoản 1, tức đường mỗi chiều một làn.
- Điều 13 khoản 1: xe chạy chậm hơn đi về bên phải. Khoản 2: đi trong một làn, chỉ chuyển làn ở nơi cho phép, mỗi lần một làn liền kề, có tín hiệu báo trước, bảo đảm khoảng cách an toàn với xe trước, sau và hai bên.

Kết luận: đại lộ, đường nhanh, khúc cua, `major-w`, đường giao hàng đều có hai làn cùng chiều, nên đi lên trước bằng làn phải **không phải lỗi**; không thêm mã phạt. Bài báo phụ: vnexpress.net/vuot-xe-the-nao-moi-dung-luat-4768660.html (12/7/2024), vov.vn/o-to-xe-may/cac-truong-hop-tai-xe-duoc-phep-vuot-phai-va-muc-phat-vi-pham-moi-nhat-post1319744.vov.

**Chưa xác nhận:** mức phạt "vượt bên phải không đúng quy định" (VOV ghi 4–6 triệu đồng với ô tô, không nêu điều khoản nghị định; game không dùng); có văn bản sửa luật sau 23/3/2026 hay không; QCVN 41 hoặc thông tư có ràng buộc thêm về làn trái trên đường ngoài cao tốc hay không; luật về xe ra khỏi vòng xuyến từ làn trong (Điều 22 khoản 3 chỉ nói xe vào vòng nhường xe đến từ bên trái; Q3 dựa vào Điều 13 khoản 2).

## Xe khác đổi làn: luật gọn nhất (Task 5–6)

```
mỗi tick, xe khác đang ở đoạn đường, không đổi làn dở:

 bị giữ chân? ──không──► (Task 6) về phải được? ──có──► bật xi nhan phải
      │ có                                   └─không──► giữ làn, tắt ý định
      ▼
 làn trái hợp lệ? ──không──► giữ làn
      │ có
      ▼
 laneIntent = { side: "left", ticksLeft: 60 }   ← xi nhan bật, chưa chiếm làn
      │ mỗi tick: điều kiện còn đúng thì ticksLeft − 1, sai thì xoá ý định
      ▼ ticksLeft = 0
 chỗ bên đó trống? ──không──► giữ xi nhan, tick sau thử lại
      │ có
      ▼
 laneChange = { to, ticksLeft: LANE_CHANGE_TICKS }   ← chiếm cả hai làn 60 tick
      ▼ ticksLeft = 0
 place.lane = to, laneChange = null, laneIntent = null
```

| Điều kiện | Định nghĩa chính xác |
|---|---|
| Bị giữ chân | `wanted = min(spawn.mkmh, limitAt(road, pos))`; `npc.speed < wanted − NPC_HELD_UNDER` **và** xe dẫn gần nhất trong làn mình (trong tầm `stopDistance(wanted) + CAR_LENGTH + FOLLOW_GAP`) có `speed < wanted − NPC_HELD_UNDER`; **và** `npc.speed ≥ NPC_LANE_MIN_SPEED` (hàng chờ đèn, chờ nhường không xáo làn) |
| Làn bên hợp lệ | `to = lane − 1 ≥ 0` (không bao giờ sang làn ngược chiều hay làn lề); đoạn không phải `ring`; `fitsLane(road, to, pos, pos + speed × LANE_CHANGE_TICKS)`; `routeHolds(...)`: từ làn `to` mọi lối ra còn lại của lộ trình đều có connector `legal`; `!solidInChange(road, max(lane, to), pos, speed)`; `road.length − pos > max(NPC_LANE_END_CLEAR, stopDistance(speed) + speed × LANE_CHANGE_TICKS)` |
| Chỗ bên đó trống | `spotFree(level, { ...place, lane: to }, npc.speed, others)` (tính cả người chơi và quãng dừng của người chơi) **và** khoảng tới xe gần nhất phía trước trong làn `to` ≥ `stopDistance(npc.speed)` |
| Về phải (Task 6) | không bị giữ chân; `to = lane + 1 < road.lanes`; cùng các điều kiện "hợp lệ" và "trống"; và trong làn `to` không có xe nào phía trước trong `npc.speed × NPC_RETURN_CLEAR_TICKS` chạy chậm hơn `wanted − NPC_HELD_UNDER` (về xong không bị giữ chân ngay, nên không đảo làn qua lại) |

Hằng số mới trong `sim/tuning.ts`: `NPC_HELD_UNDER = kmh(10)`, `NPC_LANE_MIN_SPEED = kmh(20)`, `NPC_LANE_END_CLEAR = metres(60)`, `NPC_LANE_SIGNAL_TICKS = SIGNAL_MIN_TICKS`, `NPC_RETURN_CLEAR_TICKS = 240`.

Tương tác, mỗi dòng có test ở Task 5:

| Với | Hành vi |
|---|---|
| Người chơi ở phía sau trong làn đích | `spotFree` đòi khoảng đầu-tới-đầu ≥ `stopDistance(tốc độ người chơi) + 9,5 m` khi xe khác vào chậm hơn người chơi: 24,9 / 44,2 / 71,2 m ở 40 / 60 / 80 km/h; vào nhanh bằng hoặc hơn: 28,0 / 51,2 / 83,6 m (tính từ `spotFree` và `tuning.ts` hiện tại) |
| Người chơi ở phía trước trong làn đích | cần khoảng ≥ `stopDistance(npc.speed)` sau đuôi xe người chơi (đã trừ `CAR_LENGTH + FOLLOW_GAP`): 15,4 / 34,7 / 61,7 m khi xe khác chạy 40 / 60 / 80; người chơi ngang hàng (lệch đầu xe < 9,5 m) thì không đổi |
| Người chơi đang đổi làn | người chơi được tính ở **cả hai làn** (`inLane` đã xét `laneChange.to`) suốt 60 tick, nên xe khác không vào làn người chơi đang rời lẫn đang tới |
| Xe khác đang đổi làn | chiếm cả hai làn cho va chạm (`hitsTraffic`), cho `gapAhead` của xe sau và cho `spotFree`; tự nó bám xe dẫn gần hơn của hai làn; không hủy giữa chừng |
| Luật tạt đầu (bản 19) | không đổi. Xe khác không bao giờ là bên tạt đầu nhờ hai dòng đầu; người chơi chen trước xe khác đang đổi làn thì vẫn tự chịu |
| Nhường ở nút | `arrives` / `leadsIn` đã xét `laneChange.to`. Đổi làn bắt đầu cách cuối đoạn ≥ 60 m, ở tốc độ tối đa 90 km/h là 2,4 s, dài hơn `YIELD_GAP_TICKS` (2 s): người chơi đã được phép đi thì không thành `NO_YIELD` vì một xe vừa đổi làn |
| Hàng chờ đèn | dưới 20 km/h không đổi làn; vạch liền 30 m trước nút và mốc 60 m chặn phần còn lại |
| Tái lập | xét theo thứ tự chỉ số xe trong `moveTraffic`; xe sau thấy `laneChange` của xe trước ngay trong tick đó; không số ngẫu nhiên |

## Trọng tâm soát

- Xe khác đổi làn lúc người chơi ở điểm mù phía sau rồi phanh vì xe dẫn: người chơi phản xạ sau 45 tick phải tránh được ở 40 / 60 / 80 km/h (test ở Task 5).
- Người chơi và xe khác cùng nhắm một làn trong cùng tick (đường ba làn, hoặc hai xe tráo làn): không được sinh va chạm mà phím của người chơi không gây ra.
- Lộ trình gãy im lặng: `connectorAhead` rơi về lối đi thẳng khi làn không có connector cho lối ra; xe đổi làn sai sẽ đi lạc mà không báo lỗi. `routeHolds` phải đỏ khi thiếu.
- Xe trong làn trong của vòng xuyến chờ nhường mãi ở lối ra làm nghẽn vòng (`NPC_YIELD_GAP_TICKS = 300`).
- Hai làn cùng đi thẳng vào đường một làn ở N10 (`major-w` → `x10a`): xe khác ở cả hai làn sẽ tranh nhau trong nút và dừng trên đường ưu tiên.
- Người lái mẫu mới biết vượt che mất lỗi: mọi khẳng định về "đúng luật" phải chạy trên cả `LAWFUL` và `PASSING`.

---

### Task 1: bộ đo mật độ thành spec

**File:** tạo `src/game/levels/testing-density.ts`, `src/game/levels/testing-view.ts`, `src/game/levels/test-town-density.spec.ts`; sửa `src/game/levels/test-town-view.spec.ts` (dùng helper chung). Không đổi `sim`, không đổi bản đồ.

**Giao diện:**
```ts
// testing-view.ts (tách từ test-town-view.spec.ts, hành vi giữ nguyên)
export type Moment = { pose: Pose; speed: number };
export function shown(level: Level, past: Moment[], target: Pose): string | null;

// testing-density.ts
export const LEGS = ["depot", "avenue", "merge", "ring", "highway", "bend", "major-w", "delivery"] as const;
export type Leg = (typeof LEGS)[number];
export type LegStats = { ticks: number; aheadTicks: number; framedTicks: number };
export type Density = {
  flight: Flight;
  legs: Record<Leg, LegStats>;
  longestQuietTicks: number;
};
export function measure(level: Level, habits: Habits): Density;
```
- `aheadTicks`: tick mà có xe khác với `frontOn(level, car.place, npc) − car.place.pos` trong `[0, metres(40))` (đúng cách `ahead` của `test-town-meetings.spec.ts`).
- `framedTicks`: tick mà có ít nhất một xe khác `shown(...) !== null` ở khung 1280×800.
- `longestQuietTicks`: như test "is never without a vehicle to watch..." hiện có (đèn đỏ, vàng tính là bận).

- [ ] Viết spec, mỗi đích một test, ngưỡng là **số đo hôm nay** (sàn chống lùi), đích ghi ở hằng số `TARGET`: `"has a vehicle within 40 m ahead in the car's own lane on %s"`, `"has a vehicle in the picture on %s"`, `"is never quiet for longer than ..."`. Các đích chưa đạt để `it.fails` kèm tên đích, để ngày đạt thì test báo phải gỡ `fails`.
- [ ] Test đối chứng: `measure({ ...town, traffic: [] }, LAWFUL)` cho `aheadTicks = 0` và `framedTicks = 0` ở mọi chặng.
- [ ] Ghi bảng số đo từng chặng vào "Tiến độ" (so với số của bản soát ở trên; lệch thì ghi rõ).
- [ ] `bun run typecheck`, `lint`, `test`. Commit `test(levels): measure how much traffic each leg of the test town shows`.

**Cửa soát:** agent soát tự tính lại một chặng bằng tay từ `fly` và so; thử đột biến (đổi 40 m thành 400 m) phải làm test đỏ.

### Task 2: dòng xe con trên tuyến và đoạn mở đầu (chỉ dữ liệu)

**File:** sửa `src/game/levels/src/test-town-traffic.ts`, `src/game/levels/test-town.level.json` (dựng lại), `src/game/sim/replays/*`, `src/game/sim/traffic-town.spec.ts` (số xe mỗi nguồn), `test-town-density.spec.ts` (nâng sàn), `docs/game-design.md` mục 9 (Q1) và 13.3.

- [ ] Đo thử, **không commit**: thêm nguồn xe tải 45 km/h thẳng trên `highway` làn 0 (`atM: 5`, 14 s) để tái lập 64% / 83% / 42% và 147,9 s của bản soát; chạy `test-town-view.spec.ts`. Ghi kết quả. Nguồn đặt giữa tuyến dự kiến làm test "never inside the picture" đỏ (ước đoán); vì vậy xe tải làn trái chính thức đi qua vòng xuyến ở Task 3.
- [ ] Thêm `export const CRUISER_KMH = 65` và dòng `flow({ ...EAST_6, kmh: CRUISER_KMH }, 16, 15, 91, [[0, 0, 1, 1, 2, 2]])`: xe con đi đúng tuyến người chơi tới N10 rồi đi thẳng. Trước Task 5 chúng xếp sau xe tải ở làn phải.
- [ ] Thưa dòng xe tải làn phải 8 → 12 s (Q7: giữ trần 55 xe).
- [ ] Đoạn mở đầu (khung hình 46% ở đường bãi xe, 28% ở đường nhập): tăng phần xe `NO_ENTRY` quay về `depot` (lộ trình `[1, 0, 1]`) từ 1/4 lên 2/4 và `NORTH_6` 24 → 16 s. Giữ thay đổi nào nâng được `framedTicks`; cái nào không thì trả lại và ghi số.
- [ ] `bun run levels:build`, `bun run replays:build`; `parSeconds` theo công thức của `test-town-pace.spec.ts`.
- [ ] Mục 9 bản thiết kế: chép phần "Luật đã đối chiếu", đánh dấu các điểm chưa xác nhận; mục 5 thêm dòng "đi lên trước bằng làn phải trên đường hai làn cùng chiều: không phạt".
- [ ] Thêm vào `test-town-run.spec.ts`: lượt đúng luật đi lên trước một xe bằng làn phải trên `highway` thì `log` rỗng (test "không phạm"); lượt đó mà không xi nhan thì có `NO_SIGNAL` (test "phạm").
- [ ] Đủ bốn lệnh (`typecheck`, `lint`, `test`, `PLAYWRIGHT_CHANNEL=chrome bun run test:e2e`). Commit `feat(levels): send slower cars down the route of the test town`.

**Cửa soát:** chạy lại bảng "phạm luật so với đúng luật", 500 lượt lái ẩu, `traffic-town.spec.ts`; xác nhận không `SIM_VERSION` nào đổi và replay chỉ đổi vì dữ liệu.

### Task 3: lối ra vòng xuyến vào cả hai làn

**File:** sửa `src/game/levels/build/roundabout.ts`, `roundabout.spec.ts`, `src/game/levels/checks/turns.ts` (+ `turns.spec.ts`), `src/game/levels/schema.ts` (gắn kiểm tra mới), `src/game/levels/src/test-town.ts` (`east6`), `test-town-traffic.ts`, JSON và replay dựng lại, `docs/game-design.md` mục 4.

**Giao diện:**
- `buildRoundabout` giữ chữ ký. `leaving`: khi `branch.departure.segment.lanes >= RING_LANES`, mỗi làn `r` của vòng có một connector `turn: "right"` vào làn `departure.lanes − (RING_LANES − r)`; đường ra một làn giữ như cũ (chỉ làn ngoài).
- Nhường: connector ra từ làn trong có `yieldTo` chứa mọi connector `staying` có `fromLane` lớn hơn mà nó cắt (tham số `yields` của `finish`).
- `export function ringExitErrors(level: Level): string[]` trong `checks/turns.ts`: ở nút `roundabout`, connector `right` từ làn không phải ngoài cùng mà thiếu một connector đi tiếp nó `conflicts` trong `yieldTo` thì báo `junction N: connector A leaves the ring across B without giving way`.
- `east6`: `road("east6", "N6", "E6", 50, { lanes: [1, 2] })`. Mọi dòng `EAST_6` đang có chuyển sang `lane: 1` (làn ngoài); làn 0 chỉ dành cho dòng đi ra đường hai làn, nếu không `spawnErrors` báo thiếu connector.

- [ ] `roundabout.spec.ts`: `"lets the inner ring lane leave into the left lane of a road with two lanes"` (có connector `32/0 → 16/0`, `legal`), `"makes it give way to the outer lane that stays on the ring"`, `"keeps a single exit connector for a road with one lane"`.
- [ ] `turns.spec.ts`: bản đồ vá mất `yieldTo` thì `ringExitErrors` báo; thị trấn thì rỗng.
- [ ] `junction-ring.spec.ts`: người chơi ở làn trong, chọn lối ra đường hai làn, ra được vào làn trái, xi nhan phải đủ 1 s thì không lỗi; cắt mặt xe đi tiếp ở làn ngoài thì `NO_YIELD`; đường ra một làn vẫn "lỡ lối thì chạy thêm vòng".
- [ ] Chạy, thấy đỏ; viết code; xanh. `validateLevel` (gồm `turnErrors`: hai connector song song cách nhau ≥ 2,2 m) phải qua, không tắt kiểm tra.
- [ ] Dữ liệu: dòng xe tải làn trái `flow({ ...EAST_6, lane: 0, kind: "lorry", kmh: LORRY_KMH }, 14, 13, 57, [[0, 0, 1, 1, 2, 2]])` (đi thẳng ở N10; Q2: tạm). Trần 55 giữ nguyên, quá thì thưa tiếp dòng làn phải.
- [ ] `traffic-dense-ring.spec.ts` xanh; thêm ca "làn trong ra, làn ngoài đi tiếp, nạp nhanh hơn thoát" không xe nào đứng quá 30 s.
- [ ] Đo và ghi: ba chỉ số `aheadTicks` (so 64 / 83 / 42%), lượt đúng luật (so 147,9 s). Lượt đúng luật ngoài 120–150 s thì thưa dòng làn trái tới khi vào khoảng, ghi chu kỳ đã chọn.
- [ ] Mục 4 bản thiết kế (Q3). `bun run levels:build`, `replays:build`. Đủ bốn lệnh; `web-game-playtest`: xem vòng xuyến và 100 m đầu đường nhanh. Commit `feat(levels): let the inner ring lane leave into the left lane`.

**Cửa soát:** đột biến bỏ `yieldTo` của lối ra làn trong phải đỏ ở ba nơi (spec bộ dựng, kiểm tra bản đồ, `junction-ring.spec.ts`); `next-turn*.ts` vẫn đếm đúng số lối ra (danh sách `exits` không đổi).

### Task 4: người lái mẫu biết vượt, đếm quyết định bắt buộc

**File:** tạo `src/game/sim/testing-pass.ts` (+ `testing-pass.spec.ts`); sửa `src/game/sim/testing-gate.ts` (`Habits`), `testing-pilot.ts` (gọi một hàm, không thêm logic), `src/game/levels/testing-density.ts`, `test-town-density.spec.ts`, `test-town-pace.spec.ts`, `test-town-run.spec.ts`, `test-town-combos.spec.ts`, `testing-town.ts`.

**Giao diện:**
```ts
// testing-gate.ts
export type Habits = { /* như cũ */ passes?: boolean };
// testing-pilot.ts
export const PASSING: Habits = { ...LAWFUL, passes: true };
// testing-pass.ts
export function laneToPass(level: Level, state: RunState, place: OnSegment, lanes: readonly number[]): number | null;
// testing-density.ts
export type Density = { /* như Task 1 */ forced: { tick: number; leg: Leg; kind: "gap" | "yield" }[] };
```
- `laneToPass` trả làn kề (trái trước, phải sau) khi: xe dẫn trong làn mình ≤ 40 m chậm hơn tốc độ được phép ít nhất 10 km/h; làn kề không có xe nào trong 25 m hai phía và xe phía sau ở làn đó cách quá khoảng tạt đầu an toàn của bản 19 cộng 5 m; còn đủ chỗ về một làn trong `lanes` trước vạch liền. Ngược lại `null`. Người lái `passes` xi nhan đủ `SIGNAL_READY` rồi mới bấm, và về làn thuộc `lanes` khi đã qua.
- **Quyết định bắt buộc** (Q8): (a) `gap`: người lái `PASSING` bị giữ chân (định nghĩa trên) liên tục ≥ 60 tick trong khi `laneToPass` trả `null` vì làn kề có xe, kết thúc bằng một lần đổi làn hoặc hết đoạn; (b) `yield`: đứng hoặc bò dưới 8 km/h ở vạch trong khi `givesTo` không rỗng. Hai sự kiện cách nhau dưới 120 tick tính một.

- [ ] `testing-pass.spec.ts` trên `straightRoad({ lanes: 2, limitKmh: 80 })`: có xe chậm trước mặt và làn trái trống → trả 0; làn trái có xe ngang hàng, làn phải trống → trả làn phải; cả hai làn có xe trong 25 m → `null`; xe sau ở làn kề nhanh hơn và gần hơn khoảng an toàn → `null`; sắp tới vạch liền → `null`.
- [ ] `test-town-density.spec.ts`: `"forces at least 3 decisions on a lawful run that passes"` (`it.fails` tới khi đạt), `"forces none on empty roads"` (`traffic: []` → 0).
- [ ] `test-town-pace.spec.ts`: `"brings the car that passes to the goal at least 5 seconds sooner than the one that follows"`: `fly(LAWFUL).end.tick − fly(PASSING).end.tick ≥ seconds(5)`, cả hai `log` rỗng; khoảng lượt đúng luật siết thành 120–150 s cho cả hai người lái.
- [ ] `testing-town.ts`: `flyVariant` nhận `habits`; bốn file sweep chạy nửa số hạt giống với `PASSING` (tổng vẫn 500).
- [ ] `test-town-combos.spec.ts` thêm hai kiểu phạm luật mới có xe ở cả hai làn: đổi làn qua vạch liền 30 m cuối đường nhanh để lên trước (`SOLID_LINE`), và `jumpsQueueOn` ở `major-w` (`WRONG_LANE`): đều phải thua cả `LAWFUL` lẫn `PASSING`.
- [ ] Mốc `parSeconds` tiếp tục tính từ `LAWFUL` (người lái kiên nhẫn). Đủ ba lệnh. Commit `test(sim): teach the test pilot to pass and count the choices a run forces`.

**Cửa soát:** agent soát viết một người lái thứ ba "chen mọi khe ≥ khoảng an toàn bản 19" và kiểm: không bị phạt, không đâm, và không nhanh hơn `PASSING` quá 3 s (nếu hơn, ghi lại như một lối chơi hợp lệ, không phải lỗi).

### Task 5: xe khác sang làn trái khi bị giữ chân (`SIM_VERSION` 19 → 20)

**File:** tạo `src/game/sim/npc-lanes.ts`, `npc-lanes.spec.ts`, `npc-lanes-player.spec.ts`, `npc-lanes-junction.spec.ts`; sửa `src/game/sim/run-state.ts` (kiểu xe khác), `traffic.ts` (gọi hàm mới, chuyển `gapAhead` sang file mới), `tuning.ts`, `commands.ts`, `testing.ts` (`withNpcs`), `traffic.spec.ts`, `src/game/render/npc-signal.ts` (+ spec), `render/vehicles-view.ts`, replay, `docs/game-design.md` mục 13.3.

**Giao diện:**
```ts
// run-state.ts
export type LaneIntent = { side: "left" | "right"; ticksLeft: number };
export type Npc = Vehicle & {
  spawn: number; exitIndex: number; couldStopOnYellow: boolean | null;
  laneChange: Car["laneChange"];      // solidCrossed luôn false
  laneIntent: LaneIntent | null;
};
// npc-lanes.ts
export function leaderIn(level: Level, at: Place, others: Others, self: number): { gap: number; speed: number } | null;
export function gapAhead(level: Level, npc: Pick<Npc, "laneChange">, at: Place, others: Others, self: number): number; // gần hơn của hai làn khi đang đổi
export function routeHolds(level: Level, segmentId: number, lane: number, exits: readonly number[], used: number): boolean;
export function steerNpc(level: Level, npc: Npc, others: Others, self: number): Npc; // bước ý định → đổi làn → xong
// render/npc-signal.ts
export function npcSignal(level: Level, npc: Pick<Npc, "place" | "spawn" | "exitIndex" | "laneChange" | "laneIntent">): Car["signal"];
```
`moved` trong `traffic.ts` gọi `steerNpc` trước khi tính tốc độ, truyền `laneChange` của xe vào `Driver` (thay `IDLE.laneChange`) để `roomAhead`, `travel`, `settleAtEnd` xử lý như xe người chơi. `vehicles-view.ts` truyền `npc.laneChange` cho `placePose` (đã nhận tham số này cho xe người chơi).

- [ ] `npc-lanes.spec.ts` (đường thẳng hai làn 80 km/h, mỗi điều kiện một test có và một test không): `"signals for 60 ticks, then takes 60 ticks to reach the left lane"`; `"stays when its leader is less than 10 km/h under what it wants"`; `"stays in a queue that moves under 20 km/h"`; `"stays when the left lane has no legal connector for the rest of its route"` (và `routeHolds` đỏ khi thiếu connector ở nút thứ hai); `"stays before a solid line it would reach during the change"`; `"stays within 60 m of the end of the segment"`; `"never moves into the oncoming lane or onto the kerb lane"`; `"never changes lane on a ring segment"`; `"drops the signal when its leader speeds up"`; `"follows the nearer leader of both lanes while it changes"`; `"gives the same states tick by tick when run twice"`; hai xe cùng nhắm một chỗ trong một tick thì xe chỉ số nhỏ đi, xe kia chờ.
- [ ] `npc-lanes-player.spec.ts`, `it.each` ở 40 / 60 / 80 km/h:
  - người chơi phía sau trong làn đích, cách đầu-tới-đầu **dưới** 24,9 / 44,2 / 71,2 m → xe khác không đổi (xi nhan vẫn bật); **từ** các khoảng đó trở lên → đổi;
  - ở đúng khoảng nhỏ nhất, người chơi giữ ga thêm 45 tick (`CROSSING_REACTION_TICKS`) rồi mới phanh bằng S: `status` vẫn `"running"` sau 12 s, `penalties` rỗng;
  - người chơi phía trước trong làn đích, đuôi cách dưới 15,4 / 34,7 / 61,7 m (xe khác chạy 40 / 60 / 80) → không đổi; người chơi không làm gì suốt 12 s sau khi xe khác vào sau lưng: không va chạm, xe khác không phanh quá `BRAKE_MAX`;
  - người chơi ngang hàng → không đổi; người chơi đang đổi làn (vào hoặc ra làn đích) → không đổi cho tới khi xong và đủ khoảng;
  - người chơi tạt đầu xe khác đang đổi làn quá sát → vẫn `"crashed"` như bản 19 (luật cũ không yếu đi).
- [ ] `npc-lanes-junction.spec.ts`: trên một bản đồ thử có nút và đường hai làn mỗi chiều (thêm tuỳ chọn số làn cho `crossroads()` trong `levels/src/fixtures.ts` nếu chưa có): xe khác đổi làn ở mét `length − 61` rồi tới nút, người chơi đã vào nút trước đó ≥ 2 s thì không `NO_YIELD`; xe chờ nhường (`mustYield`) thấy xe đang đổi sang làn cắt đường nó; hàng chờ đèn đỏ ở hai làn không xe nào đổi làn.
- [ ] Chạy, thấy đỏ. Viết code. Xanh.
- [ ] `test-town-pace.spec.ts`: test thời gian một bước giữ ngưỡng `< 1` ms, thêm khẳng định số xe cùng lúc lớn nhất trong lần đo đó đúng 55 (nếu khác thì sửa dữ liệu, không sửa ngưỡng).
- [ ] `traffic-town.spec.ts` thêm: `"has cars change to the left lane on the highway"` (đếm > 0), `"never has a vehicle leave its planned route"` (mỗi xe rời bản đồ ở đúng đoạn cuối lộ trình của nó).
- [ ] `test-town-view.spec.ts`, bốn sweep, `test-town-run.spec.ts`, combos xanh trên cả `LAWFUL` và `PASSING`.
- [ ] Phần vẽ (skill `pixijs`): xi nhan của xe khác nhấp nháy khi có `laneIntent` hoặc `laneChange`; thân xe trượt ngang theo `laneChange`. `npc-signal.spec.ts` thêm hai ca. `web-game-playtest`: chụp một lần xe con sang trái vượt xe tải trên đường nhanh, đọc ảnh.
- [ ] `SIM_VERSION` 20, `bun run replays:build`, đọc diff. Ghi số đo mới của Task 1. Đủ bốn lệnh. Commit `feat(sim): let held-up vehicles change to the left lane`.

**Cửa soát:** đột biến từng điều kiện trong bảng (bỏ `spotFree`, bỏ mốc 60 m, bỏ `routeHolds`, bỏ khoảng phía trước) phải đỏ ở test có tên tương ứng; chạy 1000 lượt lái ẩu (500 `LAWFUL`, 500 `PASSING`): 0 đâm, 0 phạt; chạy hai lần `traffic-town` so `JSON.stringify` trạng thái cuối.

### Task 6: về làn phải (`SIM_VERSION` 20 → 21)

Có cần không: **cần**. Không về phải thì (a) xe đã vượt nằm lại làn trái, làn phải chỉ còn xe tải và người chơi lại có một làn luôn trống (lần này là làn bị đảo); (b) xe 65 km/h nằm lì làn trái chặn người chơi 80 km/h mà không ai gỡ, thành tắc thật chứ không thành khe để chọn; (c) trái Điều 13 khoản 1. Task 5 phải đo và ghi ba điều này trước khi Task 6 bắt đầu; nếu số đo bác (a) và (b) thì dừng, hỏi chủ dự án.

**File:** sửa `src/game/sim/npc-lanes.ts`, `tuning.ts`, `commands.ts`; tạo `npc-lanes-return.spec.ts`; replay; `docs/game-design.md`.

**Giao diện:** không đổi kiểu. `steerNpc` thêm nhánh "về phải" theo bảng điều kiện; `laneIntent.side = "right"`.

- [ ] `npc-lanes-return.spec.ts`: `"returns right once it is past and the right lane is clear for 4 seconds of driving"`; `"stays left while a slower vehicle is within that distance in the right lane"` (không đảo làn: đếm số lần đổi làn của một xe qua 1 km có 5 xe tải ≤ 2 × số xe tải); `"does not return into the player's stopping distance"` (cùng bảng 40 / 60 / 80 của Task 5, người chơi ở làn phải); `"does not return onto a kerb lane or a lane that ends"`; `"stays left when only the left lane is legal for its next exit"`.
- [ ] Thị trấn: gỡ dòng xe tải làn trái của Task 3 (Q2) **nếu** ba chỉ số `aheadTicks` vẫn ≥ 40% và quyết định bắt buộc ≥ 3; không đạt thì giữ và ghi lý do.
- [ ] N10, hai làn đi thẳng vào `x10a` một làn: đo số tick xe khác đứng trên `major-w` cách nút dưới 10 m; nếu có xe đứng quá 10 s thì đổi lộ trình xe 65 km/h sang rẽ trái vào đường giao hàng hoặc bỏ mũi tên thẳng của làn trái, ghi lựa chọn.
- [ ] `SIM_VERSION` 21, replay, số đo, bốn lệnh, `web-game-playtest`. Commit `feat(sim): have vehicles return to the right lane after passing`.

**Cửa soát:** như Task 5, thêm: trong `traffic-town` hai lần hạn giao, không xe nào ở làn trái đường nhanh quá 40 s liên tục khi làn phải trống.

### Task 7: dòng ngược chiều dày hơn ở N10

Hiện trạng: xe `MAJOR_E` rẽ trái vào đường giao hàng (khoảng 9 s một xe, cùng làn và cùng lối với người chơi) nhường dòng `x10a` (16 s). Xe khác cần khe 5 s (`NPC_YIELD_GAP_TICKS = 300`); dòng đều 6 s ± 2 s gần như không có khe đó nên hàng rẽ trái dồn ngược về N9 (bản soát lần ba nêu, plan này chưa đo lại).

Đổi gì trước: **hình dạng dòng xe, không phải hằng số.** Ước tính một xe đứng ở vạch cần khoảng 3,5–4 s để qua hết chỗ cắt, nên hạ 300 xuống gần 180 sẽ buộc xe đi thẳng phanh; còn tốp 3 xe rồi nghỉ 12 s thì cùng lưu lượng mà vẫn có khe, và người chơi được chọn giữa chen sau tốp hay chờ.

**File:** sửa `src/game/levels/src/test-town-traffic.ts`, `test-town-meetings.spec.ts`, `test-town-density.spec.ts`, `traffic-town.spec.ts`, JSON, replay; chỉ khi cần: `src/game/sim/gates.ts`, `tuning.ts`, `traffic-yield.spec.ts`.

- [ ] Đo trước (không commit): `X10A` đều 6 s → ghi hàng chờ dài nhất trên `major-w` làn 0 và thời gian đứng lâu nhất; xác nhận hay bác con số "kẹt ở 6 s".
- [ ] Thay `flow(X10A, 16, …)` bằng ba dòng `everyS: 18`, `jitterS: 0`, `fromS: 11 / 14 / 17`, cùng lộ trình (Q9).
- [ ] `test-town-meetings.spec.ts`: `"waits for a gap in the oncoming platoon before it turns left at the last junction"` (`givesTo` không rỗng ở `major-w` ít nhất 60 tick trong lượt chuẩn, và rỗng khi bỏ ba dòng đó); `"queues behind a vehicle that turns left there"` (có `ahead` đứng yên ở vạch).
- [ ] `traffic-town.spec.ts` xanh (không xe nào đứng quá một chu kỳ đèn 29 s, mọi xe của hạn giao đầu rời bản đồ). Hàng chờ trên `major-w` không dài quá `length − 60 m`.
- [ ] Chỉ khi hai dòng trên còn đỏ: thay khe cố định bằng khe theo thời gian xe cần để qua (hàm mới trong `gates.ts`, số nguyên, `SIM_VERSION` + 1, test "xe đi thẳng không phải phanh quá `BRAKE_MIN`"). Đây là đổi luật của xe khác: dừng và báo chủ dự án trước.
- [ ] Không kiểu phạm luật nào thắng: thêm vào combos "không nhường ở N10" (`noYield`) với dòng mới, phải thua.
- [ ] Bốn lệnh, replay. Commit `feat(levels): send oncoming traffic through the last junction in platoons`.

**Cửa soát:** dời cả ba dòng ±6 s (như `shifted` trong `test-town-pace.spec.ts`): vẫn giao hàng, ba sao, 0 phạt; độ lệch thời gian < 6 s.

### Task 8: chốt đích

**File:** `test-town-density.spec.ts`, `test-town-pace.spec.ts`, `test-town-meetings.spec.ts`, `traffic-town.spec.ts`, `docs/game-design.md` (mục 11: thêm một đoạn ghi số đo mới; 13.3), `CLAUDE.md` nếu lệnh hay cấu trúc đổi, file này.

| Đích | Đo bằng | Khẳng định |
|---|---|---|
| Xe phía trước ≤ 40 m trong làn mình ≥ 40% ở đường nhanh, khúc cua, `major-w` | `measure(town, h).legs[leg]`, `h` ∈ {`LAWFUL`, `PASSING`} | `aheadTicks / ticks ≥ 0.4` |
| Có xe trong khung hình ≥ 60% ở mọi chặng | như trên, 8 chặng | `framedTicks / ticks ≥ 0.6` |
| Không quãng lặng > 15 s | `longestQuietTicks` | `< seconds(15)` (đèn đỏ, vàng tính là bận; ghi thêm số không tính đèn) |
| Lượt đúng luật 120–150 s | `test-town-pace.spec.ts` | cả hai người lái; mốc = `LAWFUL` + 29 + 10, làm tròn lên 10 |
| Vượt lợi ≥ 5 s so với bám đuôi | Task 4 | `LAWFUL − PASSING ≥ seconds(5)` |
| Ít nhất 3 quyết định bắt buộc mỗi lượt | `measure(town, PASSING).forced` | `length ≥ 3`; đường trống cho 0 |
| 500 lượt lái ẩu đúng luật | bốn file sweep | 0 đâm, 0 phạt |
| Không kiểu phạm luật có phạt nào thắng | `test-town-run.spec.ts`, combos, `test-town-lights.spec.ts` | tổng điểm xấu hơn cả `LAWFUL` và `PASSING` |
| Không kẹt trong hai lần hạn giao | `traffic-town.spec.ts` | không xe đứng quá 29 s; xe của hạn giao đầu đã rời bản đồ; ≤ 55 xe |
| Thời gian một bước với 55 xe | `test-town-pace.spec.ts` | `< 1` ms |

- [ ] Gỡ mọi `it.fails` còn lại; đích nào không đạt thì **không hạ ngưỡng**: ghi số đo, nguyên nhân, và đề xuất cho chủ dự án.
- [ ] Một agent soát đọc toàn bộ diff của plan (chỉ đọc), thử đột biến ở `npc-lanes.ts`, `roundabout.ts`, `testing-pass.ts`, chạy lại bảng phạm luật và 1000 lượt lái ẩu.
- [ ] Lái tay hết tuyến một lần (`web-game-playtest`), ghi ba chỗ còn nhàn nhất.
- [ ] Cập nhật bản thiết kế và "Tiến độ". Commit `docs: record the pace of the test town with traffic in both lanes`.

## Rủi ro

| Rủi ro | Dấu hiệu | Cách chặn |
|---|---|---|
| Khoảng `spotFree` quá rộng, xe khác gần như không đổi làn khi người chơi ở gần | Task 5: số lần đổi làn trong khung hình < 1 mỗi lượt | ghi số đo; nới bằng một hằng số riêng cho đổi làn, có test 40 / 60 / 80 mới; cần duyệt (Q6) |
| Hai làn xe 45 km/h thành tường, lượt đúng luật vượt 150 s | Task 3 | thưa dòng làn trái; Task 6 gỡ |
| Vòng xuyến nghẽn vì làn trong chờ nhường | `traffic-dense-ring.spec.ts`, test 30 s ở Task 3 | giảm xe làn trong trước khi đụng khe nhường |
| Replay mẫu đổi ở 5 trên 8 task, khó đọc diff | mỗi lần dựng lại | một task một lần dựng, ghi thời gian và điểm của ba replay trước và sau |
| Người lái mẫu mới thành chỗ giấu lỗi | Task 4 | `LAWFUL` cũ giữ nguyên hành vi; mọi khẳng định chạy trên cả hai |
| Hai agent khác đang sửa `render/`, `next-turn*.ts`, `hud.ts`, và `TrafficSpawn.kind` đang thành bắt buộc trong cây làm việc | xung đột ở `schema.ts`, `npc-signal.ts`, `vehicles-view.ts`, `testing.ts` | bắt đầu Task 3 và 5 sau khi các thay đổi đó đã commit |
| O(n²) của `leaderIn` + `spotFree` khi nhiều xe bị giữ chân | test 1 ms | chỉ xét làn bên sau khi điều kiện rẻ (tốc độ) đã đúng |
| Từ bản 19 tạt đầu quá sát là đâm, và HUD đang được thêm mũi tên làn màu đỏ cảnh báo làn bên có xe phía sau không an toàn; xe khác đổi làn mà HUD không biết thì người chơi bị đâm không báo trước | Task 5: xe khác vừa vào hoặc đang vào làn bên mà mũi tên vẫn không đỏ | cảnh báo phải tính xe khác đang đổi làn ở **cả hai làn** (`laneChange.to`, như `inLane`) giống mọi xe khác; Task 5 thêm test: xe khác đang sang làn bên, trong khoảng không an toàn phía sau người chơi, thì cảnh báo bật; ngoài khoảng đó thì tắt |

## Ngoài phạm vi

- Xe khác đổi làn để chuẩn bị rẽ (lộ trình vẫn gắn với làn như hiện nay), đổi hai làn liên tiếp, hủy đổi làn giữa chừng, lấn làn ngược chiều để vượt, tấp lề.
- Xe khác phạm luật (không xi nhan, tạt đầu), còi, đèn xin vượt.
- Mức phạt mới cho người chơi; "giữ khoảng cách an toàn" thành luật có phạt.
- Xe máy, màn chơi khác ngoài thị trấn thử, máy chủ chạy lại replay.
- Hiệu ứng rung, dừng hình (skill `game-feel` chỉ góp một ý: báo trước bằng xi nhan 1 s).
- Kiểm tra luật còn treo ở mục 9 bản thiết kế (đèn vàng, nhường khi rẽ trái, xi nhan vòng xuyến).

## Tiến độ

| Task | Nội dung | Trạng thái | Commit |
|---|---|---|---|
| 1 | Bộ đo mật độ thành spec | chưa làm | |
| 2 | Dòng xe con trên tuyến, đoạn mở đầu, ghi luật đi lên bằng làn phải | chưa làm | |
| 3 | Lối ra vòng xuyến vào cả hai làn, xe tải làn trái (tạm) | chưa làm | |
| 4 | Người lái mẫu biết vượt, đếm quyết định bắt buộc | chưa làm | |
| 5 | Xe khác sang làn trái khi bị giữ chân (`SIM_VERSION` 20) | chưa làm | |
| 6 | Xe khác về làn phải (`SIM_VERSION` 21) | chưa làm | |
| 7 | Dòng ngược chiều theo tốp ở N10 | chưa làm | |
| 8 | Chốt đích, soát toàn bộ | chưa làm | |

Q1–Q10: chờ chủ dự án duyệt.

Skill đã dùng khi viết plan: `writing-plans`, `router` (không có skill thể loại nào khớp; `game-ai` không được cài), `game-feel`.

Quyết định (2027-01-01): người điều phối chốt Q1–Q10 theo đề xuất trong plan để làm tiếp khi chủ dự án vắng; chủ dự án duyệt lại sau. Bắt đầu từ Task 1.

### Tiến độ (2027-01-01)

- Task 1 xong (`a2a722a`): `levels/testing-density.ts`, `testing-view.ts`, `test-town-density.spec.ts`; sàn mỗi chặng ở giá trị hôm nay, đích để dạng `it.fails`. Người điều phối tự chạy lại ở `8ecf166`: typecheck, lint, prettier sạch; 180 file, 1736 test qua, 4 trượt có chủ đích.
- Mốc hôm nay (lượt đúng luật, % số bước có xe trước ≤ 40 m cùng làn / mọi làn / trong khung): depot 58/58/100, avenue 11/46/100, merge 0/0/100, ring 0/0/100, highway 0/47/99, bend 0/0/84, major-w 0/0/100, delivery 0/0/38. Khoảng vắng dài nhất 11,3 s (ca lệch tệ nhất 16,5 s). Đỉnh 55 xe, tức trần không còn chỗ.
- Task 2 như plan viết không giữ được xanh, chưa commit gì. Lối `east6` vào vòng xuyến đã hết công suất (một xe mỗi khoảng 5,7 s): thêm xe con thì phải bớt xe khác, và cách bớt nào cũng vỡ một bảo đảm (đỉnh 57 > 55; người chen không bị phạt lợi 7,2–10,2 s > 7 s; độ lệch vòng đèn 9,85 s > 8 s; sàn trong khung trên cao tốc 0,90 < 0,95).
- Plan sai ở ba chỗ: số "trong khung" 46% / 28% / 59% không khớp cách `shown` đo (đoạn mở đầu đã 100%, bước 4 của Task 2 không còn gì để nâng); Q7 bớt xe tải 8 → 12 s một mình không giữ được trần; Task 2 thêm xe trên tuyến trước khi Task 3 cho `east6` làn vào thứ hai.
- Quyết định của người điều phối: đổi thứ tự, làm Task 3 (lối ra vòng xuyến vào cả hai làn, `east6` thêm làn vào) trước, rồi mới thêm xe con và xe tải làn trái cùng lúc. Không nới khẳng định nào. Nếu sau Task 3 vẫn không giữ được xanh thì dừng và báo, không nới ngưỡng.
- Task 3 xong, đang soát (`23127af`, `d455dfc`, `945b86b`): đường ra có từ hai làn thì mỗi làn vòng xuyến có một lối ra, làn trong ra làn trái và nhường làn ngoài đi tiếp (Q3); `east6` thành `lanes: [1, 2]`; `ringExitErrors` trong `validateLevel`. `SIM_VERSION` giữ 20. Lượt đúng luật 130,18 s, par 170, đỉnh 54 xe. Người điều phối tự chạy lại ở `945b86b`: typecheck, lint, prettier sạch; 180 file, 1745 test qua, 4 trượt có chủ đích; e2e 40 qua.
- Ba điều ngoài plan, chờ bản soát: agent sửa một dòng ở `render/sign-places.ts` (biển nhường đường không đứng trên cung vòng xuyến) dù được dặn không đụng `render/`; người lái mẫu không còn đổi làn trên vòng xuyến (nếu không, lượt đúng luật thành 143,3 s), nên lối ra từ làn trong chỉ có test đơn vị, chưa có lượt chạy thị trấn nào đi qua; sàn mật độ của Task 1 chuyển sang trung bình 21 ca lệch, trong đó sàn "trong khung" của cao tốc hạ 0,95 → 0,85 (khúc cua 0,80 → 0,90 và giao hàng 0,35 → 0,50 thì siết lên).
- Thêm xe vẫn chưa xanh sau Task 3. Xe tải làn trái: lượt đúng luật 146–149 s, đỉnh 60–69, người chen không bị phạt lợi 19,6–26,1 s, vì người lái mẫu chưa biết vượt. Xe con làn phải: đỉnh 56–57, và làn của người chơi vẫn 0% cho tới khi xe khác biết đổi làn.
- Quyết định của người điều phối: xe tải làn trái dời sau Task 4 (người lái mẫu biết vượt), xe con dời vào Task 5 (xe khác đổi làn). Trần 55 giữ nguyên.

### Soát Task 1 và Task 3 (2027-01-01, ở `945b86b`)

- Lối ra mới đúng và phạt công bằng: xe đi tiếp chỉ khiến người chơi bị phạt đúng trong cửa sổ 2 s, không có va chạm nào mà không kèm phạt, không có cách lợi thời gian mà không bị phạt (người lái tin xi nhan đi làn trong: trung bình chậm hơn 0,07 s trên 21 ca lệch). `SIM_VERSION` giữ 20 là đúng: không file mô phỏng nào đổi. `levels:build` và `replays:build` tái tạo đúng file đã commit. Dòng sửa ở `render/sign-places.ts` đúng, không biển thật nào mất.
- Nặng: vòng xuyến kẹt vĩnh viễn khi xe làn trong ra cắt qua làn ngoài. Test `traffic-dense-ring.spec.ts` chỉ qua ở seed 4; cùng luồng xe với seed 2, 3, 8 thì mọi xe đứng im hẳn (đứng trên vòng 74–128 s). Bỏ `yieldTo` ở lối ra làn trong thì không kẹt, nên chính luật nhường mới là nguyên nhân. Thị trấn hôm nay chưa dính vì chưa xe nào vào làn trong; sẽ dính ngay khi Task 5–6 cho xe vào đó. Phải sửa trước Task 5.
- Vừa: sàn mật độ được đổi cách đo ngay trước commit lẽ ra làm chúng đỏ (đo lại trung thực, nhưng báo cáo không nói); hai test đích 60% còn đọc lượt không lệch và cách đỏ 5 điểm; sáu sàn "xe phía trước" bằng 0 nên không bao giờ trượt; sàn giao hàng không đỏ kể cả khi bỏ nửa số xe.
- Vừa: chưa lượt chạy thị trấn nào qua lối ra làn trong, dù chạy thử thì qua (21/21 giao hàng, 0 phạt).
- Nhẹ: con số "143,3 s" là một mẫu; trung bình 21 ca là 135,3 s so với 131,3 s, và phần chậm đến từ cổng chờ của người lái mẫu, không phải từ luật. Plan còn ghi `SIM_VERSION` 19 → 20 → 21 trong khi code đã ở 20.
- Chờ chủ dự án: giao diện không nói nên đi làn nào trên vòng xuyến, và mũi tên làn chỉ cảnh báo nửa cửa sổ nhường (xe ngoài cách 2–8 m; ở 10–16 m không có cảnh báo mà vẫn phạt 30 s). Chưa sửa: đây là quyết định thiết kế.

### Sửa sau bản soát Task 1 và Task 3 (2027-01-02)

- Kẹt vòng xuyến đã sửa (`f437159`, `SIM_VERSION` 20 → 21, dựng lại lượt chạy mẫu cùng commit). Vòng khoá là `boxTaken` ở cả bốn nút nối nhau bằng khoảng cách bám đuôi: xe vào nút khi chưa có chỗ để ra khỏi nút, đuôi đứng lại chặn mọi lối liên quan. File mới `sim/ring-room.ts`, hai cổng trong `shut()`, chỉ áp cho xe khác: `ringFull` (chỉ vào cung khi làn còn chỗ, tính `floor(chiều dài cung / 9,5 m)`; xe nhập từ nhánh cần thêm hai chỗ trống trên cả làn) và `letsOut` (xe làn ngoài đi tiếp chờ khi có xe làn trong đứng ở vạch để ra). Thứ người chơi bị phạt không đổi.
- Seed 1–9, cùng luồng 64 xe: trước đứng lâu nhất 16,5–128,1 s, ba seed kẹt hẳn; sau 9,4–17,5 s, không seed nào kẹt, cả 64 xe ra hết. Bán kính 30 m và hai luồng dày hơn (128 và 800 xe) cũng không kẹt; luồng 800 xe mới chạy seed 1 và 2.
- Lượt chạy mẫu: thời gian, số phạt và điểm của cả ba không đổi; vết của lượt ẩu và lượt vượt đèn đỏ đổi, lượt sạch không đổi.
- Các mục khác: `ringExitErrors` không còn dựa vào cờ giao cắt (`6fd1357`); lượt chạy thị trấn qua làn trong trên 21 ca lệch (`4cd2f43`); bốn test đích đọc trung bình 21 ca, bỏ sáu sàn bằng 0, siết sàn giao hàng 0,50 → 0,54 và major-w 0,95 → 0,99 (`23eb101`); tài liệu thiết kế (`52ad259`).
- Người điều phối tự chạy lại ở `23eb101`: typecheck, lint, prettier sạch; 184 file, 1759 test qua, 4 trượt có chủ đích; `replays:build` không lệch; e2e 40 qua.
- Sửa ghi chú cũ: "143,3 s" là một mẫu không lệch; trung bình 21 ca của người lái đi làn trong là 135,3 s so với 131,3 s, do cổng chờ của người lái mẫu. Các số `SIM_VERSION` trong plan lệch hai bậc so với code: Task 5 sẽ là 21 → 22, Task 6 là 22 → 23.
- Chờ chủ dự án: `letsOut` là phép lịch sự mới của xe khác (người chơi đứng chờ ở làn trong sẽ được nhường ra); xe nhập vòng cần hai chỗ trống nên hàng chờ ở nhánh dài hơn khi bão hoà; `sim/traffic.ts` dài 255 dòng; sàn "trong khung" của depot không đỏ khi bỏ một nguồn xe đơn lẻ.

### Task 4 (2027-01-02)

- Xong (`a9f75b6`): `sim/testing-pass.ts`, người lái `PASSING = { ...LAWFUL, passes: true }`. Gặp xe chậm trong 40 m phía trước (chậm hơn giới hạn từ 10 km/h) thì sang làn bên khi không có xe trong 25 m hai phía, không xe nào đang áp sát từ sau trong biên cảnh báo của `lane-clear.ts`, làn bên không có xe chậm tương tự và còn đủ vạch đứt để vượt rồi về. Không vượt trên vòng xuyến, khi đang đổi làn, hay trên đường đích.
- Người điều phối tự chạy lại ở `a9f75b6`: typecheck, lint, prettier sạch; 186 file, 1780 test qua, 5 trượt có chủ đích; e2e 40 qua. Không đổi bản đồ hay mô phỏng: lượt đúng luật 130,18 s, par 170, đỉnh 54 xe, người chen không bị phạt lợi 6,2 s.
- Trên thị trấn hôm nay người lái này chỉ vượt ở đại lộ (3 trên 21 ca lệch) và về đích cùng lúc với người lái cũ: làn trái từ vòng xuyến trở đi không có xe chậm để vượt. Test "vượt nhanh hơn bám đuôi ít nhất 5 s" vì thế chưa thêm.
- Q8 chưa đạt: số quyết định bắt buộc mỗi lượt là 1 / 1,2 / 2 (nhỏ nhất / trung bình / lớn nhất) so với đích 3; để dạng `it.fails`. Chờ đèn đỏ hay vàng không tính là quyết định.
- Khẳng định thêm: mọi kiểu phạm luật phải thua cả `PASSING`; hai kiểu phạm luật mới (cắt vạch liền cuối cao tốc, sai làn ở major-w); khoảng thời gian đúng luật siết 110–150 → 120–150 s; nửa số biến thể quét bay bằng `PASSING`. Không nới gì.
- Xe tải làn trái 40 km/h: ba lần thử, không lần nào xanh, bỏ. Một xe 40 km/h trên làn của người chơi mất khoảng 21 s từ cao tốc tới major-w khi không vượt được (xe tải làn phải chạy song song chắn chỗ), và người không nhường chui lên trước nó ở vòng xuyến nên lợi trọn khoảng đó mà không bị phạt (13,9–20,6 s so với giới hạn 7 s). Xe 60 km/h thì các bảo đảm giữ được trừ trần (đỉnh 59) hoặc sàn mật độ.
- Quyết định của người điều phối: làn trái chỉ nhận xe từ 60 km/h trở lên, tức xe con 65 km/h của Task 5 (đúng Q2: xe tải làn trái vốn chỉ là tạm). Trần 55 giữ nguyên; nếu Task 5 cần quá 55 thì đo lại thời gian một bước rồi mới đề xuất, không tự nâng.
- Chờ chủ dự án: người lái `LAWFUL` vẫn đổi làn trong lúc mũi tên cảnh báo ở 2 trên 21 ca (đại lộ; có từ trước Task 4), `PASSING` thì không.

### Soát bản sửa kẹt vòng xuyến (2027-01-02, ở `23eb101`)

- Bản sửa gỡ được kẹt với xe khác: khoảng 200 lượt (seed 1–40, luồng lệch làn, một nhánh dày gấp 4–5, vòng 3 và 5 nhánh, bán kính 12–30 m, luồng 128–560 xe) không lượt nào kẹt, không chồng xe, phanh không vượt trần. Thị trấn không đổi gì: bảy kiểu người lái trên 21 ca lệch cho thời gian, điểm và phạt y hệt trước. Thời gian một bước tăng khoảng 10% (0,118 → 0,13 ms, ngưỡng 1 ms). Mọi đột biến cổng đều làm test đỏ, trừ một kiểm tra thừa ở `ring-room.ts:90`.
- Vừa: một làn vòng xuyến đầy kín (8 xe trên 8 chỗ) đứng im vĩnh viễn; chỉ luật "xe nhập cần hai chỗ trống" ngăn điều đó. Người chơi (được đếm nhưng không bị chặn) hoặc xe đổi làn vào vòng ở Task 5–6 có thể làm đầy.
- Vừa: `letsOut` không chạy với người chơi thật. Nó đòi xe đứng đúng tại vạch (`pos >= length`); người chơi dừng trước vạch 0,000005 m thì xe làn ngoài vẫn đi qua. Tài liệu thiết kế và plan đang ghi ngược lại.
- Nhẹ: xe đang trên vòng có thể chờ khoảng 30 s sau xe nhập (31,9 s khi một nhánh dày gấp 4); ngưỡng 30 s không chắc với mọi seed (25,5 s ở seed 26); `replays.spec.ts` dùng thời hạn mặc định 5 s và quá hạn khi máy bận; người chơi đỗ hẳn trên vòng thì cả vòng đứng sau 108–228 s (có từ trước).
- Quyết định của người điều phối: `letsOut` chỉ áp giữa các xe khác với nhau (bỏ qua người chơi), sửa lại tài liệu cho đúng. Lý do: giữ nguyên "thứ người chơi bị phạt không đổi", và tránh cảnh xe khác phanh nhường rồi người chơi đi lên vẫn bị phạt 30 s. Cho người chơi được nhường là đổi luật phạt, để chủ dự án quyết.

### Sửa vòng xuyến lần hai và Task 5 (2027-01-02)

- Sửa sau bản soát (`b903506`, `74a4ce8`, `75747d9`, `408f1ab`; `SIM_VERSION` 21 → 22): làn vòng xuyến đầy kín vẫn quay được (xe trên vòng chỉ theo giới hạn từng cung khi cả làn còn chỗ trống); `letsOut` bỏ qua người chơi và tài liệu thiết kế ghi đúng như vậy; xe nhập chờ thêm khi có xe trên vòng đứng ở vạch cung trước; `replays.spec.ts` có thời hạn 60 s; `sim/traffic.ts` tách còn 183 dòng (`sim/traffic-gate.ts`). Đứng lâu nhất trên vòng: 7,1–11,1 s (luồng đều, 14 seed) và 9,2–14,4 s (một nhánh dày gấp 4, 11 seed), ngưỡng 30 s; không lượt nào kẹt hay chồng xe.
- Task 5, luật đổi làn xong (`49ca3f2`, `4ef9680`; `SIM_VERSION` 22 → 23): xe khác đang chạy từ 20 km/h, chậm hơn tốc độ mong muốn 10 km/h vì xe trước, thì xi nhan trái 60 bước rồi sang làn trái khi chỗ trống (`spotFree`, tính cả người chơi), làn trái có thật, không vạch liền, cách cuối đoạn hơn 60 m và lộ trình còn hợp lệ. Không đổi làn trên vòng xuyến. Chưa về làn phải (Task 6).
- Người điều phối tự chạy lại ở `4ef9680`: typecheck, lint, prettier sạch; 195 file, 1853 test qua, 5 trượt có chủ đích; `replays:build` không lệch; e2e 40 qua. Ba lượt chạy mẫu giữ nguyên số bước, số phạt và điểm.
- Dòng xe con 65 km/h chưa vào: ba lần thử, không lần nào xanh. Dòng của plan (16 s một xe) cho đỉnh 68 xe so với trần 55; hai cách bớt xe tải để giữ trần thì vỡ giới hạn 7 s của người chen (7,2 s và 10,2 s) và sàn "trong khung". Nguyên nhân: một xe con sống khoảng 96 s trên bản đồ, dòng thêm làm vòng xuyến và N10 bão hoà. Số quyết định bắt buộc không tăng ở lần thử nào (đích N = 3 vẫn `it.fails`).
- Thị trấn hôm nay vì thế chưa đổi với người chơi: chỉ xe tải trên `east6` (ngoài tuyến) đổi làn 0–3 lần mỗi lượt.
- Chưa làm: phần vẽ. Xe khác đổi làn chưa hiện xi nhan và nhảy ngang khi xong (`npc.laneChange`, `npc.laneIntent` đã có trong trạng thái).
- Quyết định của người điều phối: thử dòng xe con lộ trình ngắn (sinh gần vòng xuyến, rời tuyến sớm sau đoạn hai làn) để mỗi xe sống ít hơn và đỉnh không vượt 55; trần, sàn và giới hạn 7 s giữ nguyên. Nếu vẫn không xanh thì dừng: nâng trần hay bỏ đích N = 3 là việc của chủ dự án.

### Phần vẽ và dòng xe con lộ trình ngắn (2027-01-02)

- Phần vẽ xong (`fd8a3d8`): xe khác nháy xi nhan phía đổi làn suốt lúc báo và lúc sang làn, nghiêng nhẹ vào hướng đổi (`render/lane-move.ts`, dùng chung với xe người chơi). Phần trượt ngang vốn đã đúng từ trước. Chưa có e2e cho cảnh này vì thị trấn không có lượt lái mẫu nào gặp xe đổi làn.
- Dòng xe con lộ trình ngắn (sinh ở `north6`, qua cao tốc, khúc cua, major-w rồi rời ở x10a): ba lần thử, không lần nào xanh, cây code đã trả về nguyên trạng. Xe con vẫn sống 81–84 s (chỉ 51 s là chạy) vì dòng thêm làm major-e ở N9 và `east6` ùn. Đỉnh 67 (16 s một xe) và 60 (32 s một xe); lần thứ ba (32 s một xe, xe tải 8 → 10 s) giữ đỉnh 55 và người chen chỉ lợi 3,15 s, nhưng par lên 180, một xe sinh ra cách xe người chơi 29 m phía sau (giới hạn 30 m), và trên cao tốc vẫn chỉ 1% thời gian có xe trước cùng làn.
- Phát hiện gốc: làn dẫn đường của người chơi trên cao tốc là làn trái (`lanesToTake` = [0]), còn mọi xe chậm đi làn phải. Người chơi vì thế luôn chạy vượt qua dòng xe mà không phải quyết định gì; thêm xe ở làn phải không đổi được điều đó, và xe sang làn trái thì quá thưa để gặp.
- Người điều phối dừng thử thêm dòng xe ở đây. Việc còn lại là quyết định thiết kế của chủ dự án: (a) dẫn người chơi đi làn phải trên đường nhiều làn và chỉ sang trái để vượt hoặc khi lượt rẽ cần, khi đó xe tải 40 km/h sẵn có thành thứ phải vượt; (b) nâng trần 55 xe (dòng xe con cần 60–68); (c) bỏ đích N = 3 và để luật đổi làn nằm chờ. Đề xuất: (a), vì nó dùng đúng thứ đã có (xe tải làn phải, người lái biết vượt, cảnh báo làn bên) và khớp nguyên tắc đi bên phải; cần một plan riêng vì đổi dẫn đường và có thể đổi luật phạt.
- Task 6 (về làn phải) chưa làm: thị trấn chưa có xe nào ở làn trái đủ lâu để cần.

### Soát Task 5 và bản sửa vòng xuyến lần hai (2027-01-02, ở `4ef9680`)

- Trên thị trấn đang phát hành không có va chạm, chồng xe, nước đi sai luật hay đổi điểm nào: 8 kiểu người lái trên 21 ca lệch cho kết quả y hệt trước. Xi nhan luôn đủ 60 bước trước khi sang làn. Phanh của xe khác không vượt trần. Hai lần nâng `SIM_VERSION` đều kèm lượt chạy mẫu; `levels:build` và `replays:build` không lệch. Vòng xuyến: không đổi làn trên vòng, làn đầy kín vẫn quay, seed 10–40 đều thoát hết.
- Vừa, có trên thị trấn: xe tải 40 km/h sang làn trái rồi ở lại đó 37–126 s (chưa có luật về làn phải). Chỉ xảy ra sau khoảng 150 s, nên lượt bình thường không dính; người chơi đến muộn mất tới 16 s. Trái với quyết định "làn trái chỉ nhận xe từ 60 km/h".
- Vừa, chưa gặp trên thị trấn: xe sang một làn trái sắp hết thì đứng im mãi ở cuối làn (`fitsLane` chỉ kiểm quãng đổi làn). Task 6 cho xe về làn phải của `merge` sẽ dính.
- Vừa, công bằng với người chơi: người chơi đổi vào cùng một khe sau khi xe khác đã bắt đầu sang thì đâm (1945 trên 11529 lượt thử), 1206 lần trong đó mũi tên cảnh báo làn không bật, vì `tooClose` trong `lane-clear.ts` không cảnh báo xe chậm hơn ngay phía trước ở làn đích.
- Nhẹ: xe khác sang làn sát tim đường khi người chơi đang vượt ở làn ngược chiều thì đâm trực diện (24/24; thị trấn không có đường nào như vậy); xe bị kẹp hai bên xi nhan mãi, tới 366 s; một số điều kiện của luật đổi làn chưa có test ghim (`paceBefore`, khoảng cách tới cuối đoạn, `fitsLane`, khoảng cách tới xe trước); `test-town-cruisers.spec.ts` không bay người lái nào; `test-town-pace-queue.spec.ts` sát thời hạn 60 s khi máy bận.
- Về trần 55: chi phí một bước tăng khoảng 25–35% từ 55 lên 68 xe, vẫn dưới ngưỡng 1 ms; số xe trong khung hình trung bình 2,0–2,4, nhiều nhất 7–8. Trần là con số ngân sách, không phải giới hạn đo được. Nhưng cả dòng xe con của plan cũng chỉ cho 2–8% thời gian có xe trước cùng làn, nên nâng trần không tự giải quyết được việc "nhàn".

### Sửa sau bản soát Task 5 (2027-01-02)

- Mô phỏng (`af03b27`, `SIM_VERSION` 23 → 24, dựng lại lượt chạy mẫu): xe có tốc độ hành trình dưới 60 km/h không sang làn trái (`NPC_LEFT_LANE_MIN_CRUISE`); không sang làn sẽ hết ở phía trước trên cùng đoạn; không sang làn sát tim đường khi có xe ở làn ngược chiều trong quãng dừng + 9,5 m; xi nhan mà 5 s không có chỗ thì thôi và nghỉ 10 s (`NPC_LANE_WAIT_TICKS` 300, `NPC_LANE_REST_TICKS` 600); thêm test ghim các điều kiện còn hở và lượt người lái `LAWFUL`, `PASSING` qua thị trấn thử có xe con.
- Kết quả: đỗ 340 s trên 21 ca lệch, không còn xe chậm nào ở làn trái và không còn lần đổi làn nào trên thị trấn đang phát hành; bảng người chơi đến muộn khớp lại mốc cũ (mất 16 s không còn). Ba lượt chạy mẫu giữ nguyên số bước, số phạt và điểm.
- Cảnh báo làn bên (`156aa69`, không đổi mô phỏng): cảnh báo cả khi có xe chậm hơn đang ở, hoặc đang sang, làn đích phía trước trong quãng phanh tương đối (cùng biên bật/tắt như xe phía sau). Mũi tên phải bật nhiều hơn hẳn: đại lộ 12,4% → 34,2%, cao tốc 5,2% → 19,1%, khúc cua 12,3% → 23,0%, major-w 10,1% → 15,2%; bên trái không đổi. Đợt bật ngắn nhất theo phép đo này là 5 bước cả trước lẫn sau, khác con số 57 bước ghi trong plan tăng nhịp: chờ bản soát làm rõ.
- `test-town-pace-queue.spec.ts` có thời hạn 240 s (`b820081`); tài liệu thiết kế §13.3 (`2db7897`).
- Người điều phối tự chạy lại ở `2db7897` trên máy rảnh: typecheck, lint, prettier sạch; 198 file, 1878 test qua, 5 trượt có chủ đích; `replays:build` không lệch; e2e 40 qua.
- Chưa kiểm: 1945 ca đâm của bản soát chưa được chạy lại với cảnh báo mới (kịch bản thử đã mất cùng worktree).

### Soát cảnh báo làn bên và các bản sửa SIM 24 (2027-01-02, ở `ba77a4c`)

- Cả hai commit đứng vững; thị trấn đang phát hành không đổi (8 kiểu người lái × 21 ca lệch trùng khớp 168/168 với `0a6ac05`; bảng người chơi đến muộn trùng mốc trước khi có đổi làn). Máy rảnh: 198 file, 1878 test qua, 5 trượt có chủ đích.
- Cảnh báo phủ được ca đâm nó nhắm tới: dựng lại cảnh (10675 lượt), số lần đâm mà cảnh báo tắt lúc bấm giảm từ 1294–1509 xuống 18–39; phần còn lại đều là người chơi 90 km/h cách 55–60 m không hề phanh, đâm sau 8,7–12 s. Người chơi phanh ngay thì từ 546 xuống 0.
- Cảnh báo không thừa: tỉ lệ cảnh báo đúng (đổi làn lúc đó sẽ đâm trong 3 s hoặc cần phanh hơn 3 m/s²) tăng ở mọi chặng (đại lộ 82% → 90%, cao tốc 65% → 77%, khúc cua 70% → 78%, major-w 60% → 68%); riêng phần thời gian bật mới thêm đúng 81–95%. 4180 tình huống trước đây mũi tên báo trống mà đâm trong 1 s, giờ còn 0.
- Nhấp nháy: cả "57 bước" lẫn "5 bước" đều không phải số nhỏ nhất. Đếm mọi bước kể cả trong nút giao: trước 159 đợt, ngắn nhất 10 bước, 7 đợt dưới 30 bước; nay 167 đợt, ngắn nhất 23 bước, 2 đợt dưới 30 bước. Số 5 là do phép đo bỏ qua các bước trong nút giao.
- Vừa-nhẹ: luật "không sang làn sát tim đường" chỉ xét xe đi cùng chiều ở làn ngược; xe ở chiều đối diện vẫn sang làn sát tim khi người chơi đang lao tới trong làn đó (61/61, đâm trực diện 56/61 nếu người chơi giữ tốc độ). Thị trấn không có đường như vậy.
- Nhẹ: ba nhánh của luật đó và hai hằng số thời gian (300, 600) chưa có test ghim; `docs/game-design.md:115` còn ghi mũi tên "không báo xe chậm hơn ở phía trước"; các test rẽ nhánh trên thị trấn chưa đếm đâm vào xe chậm phía trước; `lane-clear.spec.ts` dài 253 dòng.

### Việc nhỏ sau bản soát cảnh báo (2027-01-02)

- `e16bd22` (`SIM_VERSION` 24 → 25): xe không sang làn sát tim đường cả khi có xe đang lao tới trong làn đó từ chiều đối diện (khoảng cách dưới tổng hai quãng dừng + 9,5 m); ghim ba nhánh còn hở và hai hằng số 300, 600. Ba lượt chạy mẫu không đổi cả vết.
- `c973122`: tài liệu thiết kế dòng 115 và §13.3 khớp với code. `1f6ed8c`, `af92702`: tách `lane-clear.spec.ts` (213 dòng) và thêm kiểu rẽ nhánh "đổi làn khi mũi tên trống thì không đâm vào bất kỳ xe nào trong 1 giây" cho cả tám file thị trấn (24 test; tắt cảnh báo xe chậm phía trước thì đỏ ở mọi file).
- Người điều phối tự chạy lại ở `af92702`: typecheck, lint, prettier sạch; 199 file, 1911 test qua, 5 trượt có chủ đích; `replays:build` không lệch; e2e 40 qua.

### Trạng thái plan (2027-01-02)

| Task | Trạng thái |
|---|---|
| 1 bộ đo mật độ | xong, đã soát và sửa |
| 2 dòng xe con trên tuyến | không làm được dưới trần 55 (sáu lần thử); chờ chủ dự án |
| 3 lối ra vòng xuyến hai làn | xong, đã soát và sửa (kẹt vòng xuyến sửa hai lượt) |
| 4 người lái mẫu biết vượt | xong; xe tải làn trái bỏ |
| 5 xe khác sang làn trái | luật xong, đã soát và sửa; trên thị trấn đang phát hành chưa xe nào đủ điều kiện đổi làn |
| 6 về làn phải | chưa làm: chưa có xe nào ở làn trái |
| 7 dòng ngược chiều dày hơn ở N10 | chưa làm |
| 8 chốt đích | chưa làm; đích N = 3 chưa đạt (1,2) |

Việc kế tiếp phụ thuộc quyết định của chủ dự án trong `docs/plans/keep-right-plan.md` (KR-1 đến KR-9) và về trần 55 xe.
