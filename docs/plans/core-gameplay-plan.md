# Core gameplay: kế hoạch thực hiện

> **Cho agent thực hiện:** làm lần lượt từng task theo mục Workflow của `CLAUDE.md` (test trước, commit sau mỗi task, không để trạng thái đỏ). Mỗi bước có ô `- [ ]` để đánh dấu.

**Mục tiêu:** chơi được trọn một đơn giao hàng trên thị trấn thử 11 trạm trong trình duyệt, với mọi cơ chế cốt lõi, điểm và replay chạy lại ra đúng kết quả.

**Kiến trúc:** `sim` là một máy trạng thái thuần số nguyên: xe chạy theo làn trên một đồ thị đường, không có tọa độ. Màn chơi được **dựng sẵn** từ một file nguồn gọn thành JSON toàn số nguyên; lúc chạy chỉ đọc JSON đó. `render` nội suy hình từ `shape` trong JSON; `input` đổi phím thành sự kiện gắn số bước.

**Công nghệ:** TypeScript 7, PixiJS 8, Next.js 16, Vitest, Playwright, zod (đã có). Không thêm dependency.

**Spec:** `docs/game-design.md` (mục 13 thay cho các chỗ khác nhau ở mục 4, 5, 12) và `docs/plans/v1-plan.md` mục 4.

**Ngoài phạm vi:** server chấm điểm, leaderboard, đăng nhập, chương và nhiều màn, biển SVG thật, còi, âm thanh, điện thoại, mưa (chỉ có thông số `grip`).

## Tiến độ (cập nhật 2026-12-31)

Nhánh `feat/core-gameplay`, push lên `origin` sau mỗi task. Cách làm đã chọn: **subagent**. Mỗi task một agent làm, rồi một agent khác soát (chỉ đọc), rồi sửa theo kết quả soát; xong mới sang task kế.

| Task | Trạng thái | Commit |
|---|---|---|
| 1 | xong, đã soát | `7feba3d`, `67021ca` |
| 2 | xong, đã soát hai vòng, đã sửa | `19309e8`, `7820862`, `4d2abe9`, `ff35727` |
| 3 | xong, đã soát, đã sửa | `80713dd`, `5fecb47` |
| 4 | xong, đã soát, đã sửa | `62902cd`, `563c2a8` |
| 5 | xong, đã soát, đã sửa | `86f3860`, `20171c1`, `7a86e0d`, `ec741b8` |
| 6 | xong, đã soát, đã sửa | `b769596`, `e82fd16`, `aad58cb` |
| 7 | xong, đã soát, đã sửa | `12e8205`, `c343800` |
| 8 | xong, đã soát, đã sửa | `39e1a94`, `5b4059b`, `7120bf2`, `b8dc84d` |
| 9 | xong, đã soát, đã sửa | `0b3320e`, `59141fa`, `05da73e`, `63f2024`, `6f2ea70` |
| 10 | xong, đã soát, đã sửa | `1688b07`, `67962b1`, `488302b`, `00756f4`, `7523e95`, `354c6fd`, `156b357` |
| 8–10, lượt sửa gộp sau ba vòng soát | xong (typecheck, lint sạch; 92 file / 996 test; e2e 14 qua) | `9f7a391`, `12be8f9`, `329acca`, `7652c51`, `dbc49a3`, `648e705`, `f095958`, `595dd77`, `d881786`, `5d56538`, `703062a`, `c047fd6`, `40af6ba` |
| 11 | xong, đã soát, đã sửa | `5735b7c`, `4f10cad` |
| 12 | xong, đã soát, đã sửa | `9ab29b8`, `40f2db3` |
| 13 | xong, đã soát, đã sửa; đèn đã sáng, xe khác đã có chỗ vẽ, chưa vẽ người đi bộ | `ebb7abd`, `09024ee`, `79eb76c` |
| 14 | xong, đã soát, đã sửa | `99fa026`, `7c4e2b2` |
| 15 | xong, đã soát, đã sửa (typecheck, lint sạch; 107 file / 1111 test; e2e 20 qua) | `8731979`, `b09e06c`, `5834459`, `e10186a`, `46c13a1`, `7b1ce1b`; sửa sau soát: `3392928`, `d6e9939`, `b606701`, `207f8bc`, `3897ac5`, `a998f1e`, `a9b872b`, `f61b4f0` |

### Task 9–10 và lượt sửa gộp: điều cần biết

Đã đổi so với mô tả task:

- `sim/crossings.ts` (pha `clear | waiting | crossing`), `sim/kerb.ts`, `sim/spawns.ts`, `levels/checks/{crossings,kerbs,lights}.ts`, `render/{walkers-view,walker-look,sign-places}.ts`; trình dựng ném đúng lỗi của `validateLevel`.
- Giao hàng: tốc độ 0, không đang chuyển làn, ở làn lề của đoạn đích, `goal.from <= pos <= goal.to`. Thứ tự kết thúc: hủy đơn → va chạm → đã giao → hết giờ. Trên lề tốc độ bị chặn ở 20 km/h.
- Nút N10 đổi giờ đèn: xanh 3 s, vàng 3 s (chu kỳ vẫn 1440 bước). Bản đồ bị từ chối nếu đèn vàng ngắn hơn quãng cần để xe không kịp dừng đi qua vạch (166 bước ở 50 km/h).
- Lượt chạy đúng luật trên thị trấn thử: 18555 bước (309,25 s), 0 lỗi, thưởng −4 s, tổng 305,25 s, 3 sao. Mọi kiểu phạm luật đã thử đều cho tổng xấu hơn (326–456 s).
- `SIM_VERSION` vẫn là 1 dù luật đã đổi; bắt đầu đếm ở Task 15.

**Cần duyệt (khác plan hoặc tự quyết):**

- `SPEEDING` lặp lại mỗi `SPEEDING_REPEAT_TICKS = 300` bước khi vẫn còn quá tốc độ. Không lặp thì chạy quá 30–40 km/h cho tổng tốt hơn chạy đúng luật.
- `NO_YIELD` ở vạch sang đường: miễn khi xe không thể dừng kịp (xét ở tốc độ không quá giới hạn cộng biên); chỉ xét lúc đi vào vạch; va chạm khi đi vào lúc có người đang sang.
- Luật nhường đường ở vạch sang đường chưa đối chiếu văn bản luật (mục 9 của bản thiết kế) nhưng đã thành lỗi phạt.
- Lối rẽ trái và quay đầu nhường lối đi thẳng, rẽ phải từ nhánh khác (39 trên 104 lối nối của thị trấn có `yieldTo`).
- Xe khác: chỉ qua đèn vàng khi không dừng kịp và tới vạch trước khi đèn đỏ; nhường xe đứng đầu ở vạch đèn không đỏ (`standsFirst`, chỉ ở nút có đèn); xe mới bị giữ lại khi có xe phía sau quá gần (khoảng 79 m ở 60 km/h).
- Biển nhường đường chỉ vẽ ở nhánh không đèn có lối đi thẳng hoặc rẽ phải phải nhường (thị trấn: đoạn 10, 13, 15, 17, 18). Người đi bộ vẽ bán kính 0,95 m, lớn hơn thật.

**Còn tồn, xem khi chơi thử:**

- Vào vòng xuyến ở 20 km/h sát xe đang trong vòng vẫn va chạm theo hình học, không có `NO_YIELD`.
- Rời lề cách cuối lề cấm dừng dưới khoảng 0,2 m vẫn bị `BAD_STOP`; hủy rời lề sau nửa đường mà không nhích xe thì bị `BAD_STOP` lần hai.
- Xe người chơi đỗ ở vạch đèn xanh giữ chân xe ngược chiều rẽ trái suốt pha xanh đó.
- Khe nhường `NPC_YIELD_GAP_TICKS = 300` có thể làm xe nhường chờ rất lâu khi dòng xe dày; không có pha đỏ toàn bộ.
- Nhường ở vạch sang đường gần như không lợi về điểm; tốc độ trên lề là trượt dần về 20 km/h.
- `scoreRun` vẫn cho tổng với lượt không giao được: route nộp điểm chỉ được xếp hạng lượt `delivered`.
- Hình xe đang xoay quanh mũi xe; bảng kết quả làm tròn tới phần mười trong khi đồng hồ làm tròn xuống.

### Task 15: điều cần biết

- Replay mẫu sinh bằng `bun run replays:build` (`scripts/build-replays.ts`, lái bằng pilot), lưu ở `src/game/sim/replays/`. Mỗi `*.expected.json` là `{ end, trace, score }`: trạng thái cuối, mã băm FNV-1a của trạng thái ở mọi bước (`replays/trace.ts`), và kết quả `scoreRun`. `replays.spec.ts` đỏ nghĩa là hành vi `sim` đổi: tăng `SIM_VERSION` và dựng lại replay trong cùng commit. CI dựng lại và báo lỗi nếu khác.
- Hai replay mẫu chỉ bắt được thay đổi ở những gì hai lượt đó chạm tới; các luật khác do unit spec giữ.
- `SIM_VERSION` là 2 (lần ghim đầu là 1, lên 2 khi đổi mức phạt đèn đỏ).
- `readReplay(value, maxEvents?)` kiểm tra hình dạng, từ chối theo độ dài trước khi đọc từng dòng, ném `ReplayError`. `runReplay(level, replay, watch?)` có thêm hàm theo dõi từng bước. Replay chưa mang mã phiên bản bản đồ: route nộp điểm sẽ cần.
- `/dev/parity` chạy lại hai replay mẫu trong trình duyệt và so `{ end, trace, score }` với file đã lưu; bản production trả 404 trừ khi build với `NEXT_PUBLIC_DEV_PAGES=1`.
- Lịch xe thị trấn thử đã canh lại (không đổi hình đường). Lượt đúng luật: dừng cho người sang đường, gặp xe buýt và đổi làn, đứng sau xe quay đầu ở đèn N4, nhường ở vòng xuyến, bám xe tải, nhường 9,9 s ở N9, chờ 14,4 s đèn đỏ N10. Thời gian chạy 333,25 s, 0 lỗi, thưởng −4 s, tổng 329,25 s, 3 sao.
- `checks/lights.ts` từ chối nút có chu kỳ đèn không ngắn hơn mức phạt đèn đỏ (thay cho kiểm tra cũ "pha đỏ dài hơn mức phạt").

**Cần duyệt (tôi tự quyết để không dừng việc):**

- `RED_LIGHT` tăng từ 20 lên 30 s. Lý do: với 20 s và chu kỳ 24 s ở N10, vượt một đèn đỏ trên bản đồ không xe cho 300,77 s, tốt hơn chạy đúng luật 305,25 s. Bản thiết kế đã sửa theo.
- Mốc giờ thị trấn thử từ 330 lên 360 s: đủ để lỡ thêm một pha N10 (333,25 + 24 = 357,25 s) mà vẫn 3 sao.
- Xe tải chạy 40 km/h thay vì 30 như plan.
- Replay phạm luật vượt đèn đỏ ở N10, không phải ở trạm 4 như plan ghi.
- Chưa có người chơi thử cả thị trấn; các câu hỏi về cảm giác ở mục 11 của bản thiết kế còn mở.

### Sau Task 15: phần vẽ (ngoài plan, theo yêu cầu khi chơi thử)

- Đường vẽ lại: dải phân cách có bó vỉa và mũi bo tròn, miệng nút bo cong, bầu quay đầu, đảo vòng xuyến, mũi tên gọn trong làn (`799d5a8` … `02d2778`). Bỏ vạch mép sát lề (chỉ còn ở đoạn giới hạn từ 80 km/h); vạch dừng chỉ vẽ ở nút có đèn, bỏ vạch nhường đường đứt (`24b16f8`).
- Camera: khoảng 11,5 px/m tới 52 km/h, nới dần theo tốc độ để luôn thấy quãng dừng cộng 2 s chạy; biển và cột đèn giữ 14–20 px trên màn hình (`7035f00`). Bản thiết kế mục 6 còn ghi nhìn trước 5 s, camera cho khoảng 4 s.
- Cần dữ liệu bản đồ mới làm tiếp được: dải phân cách rộng hơn 2 m, vị trí dừng trước vạch sang đường, cửa vòng xuyến loe, góc nút 45°.

**Ghi cho Task 15:** replay mẫu lấy từ `fly(town, (s) => pilot(town, s, LAWFUL)).events` qua `encodeReplay`; bản phạm luật `{ lights: false, signals: false, overKmh: 20 }`; trong lượt đúng luật không xe nào của thị trấn gặp vạch sang đường và nhiều điểm xung đột không có xe tranh, nên cần canh lại giờ xe; chưa có cách đưa replay vào trang.

Thứ tự làm đã đổi để chơi thử được sớm: sau Task 6 làm Task 11, 12, 13, rồi quay lại Task 7–10 (và bổ sung phần vẽ đèn, xe khác, người đi bộ vào Task 13), sau đó Task 14, 15.

Khác với phần mô tả task bên dưới, cần biết trước khi làm tiếp:

- Trình dựng có thêm file ngoài danh sách: `build/{geometry,arc,paths,placement,lights,check,testing}.ts`, `levels/layout.ts` (`LANE_WIDTH_MM`, `MEDIAN_WIDTH_MM`: render cần), `levels/checks/` (các luật của `validateLevel`).
- Hình của một đoạn (`shape`) là tim đường theo chiều đi; làn `l` lệch sang phải `(có dải phân cách ? 1 m : 0) + (l + 0,5) × 3,5 m`.
- `id` của đoạn, nút và lối nối bằng chỉ số trong mảng; `yieldTo` và `conflicts` chứa id lối nối trong cùng nút.
- Đường một làn vào vòng xuyến ở làn ngoài (làn 1).
- `centreSolidM` có điểm cuối vượt quá đoạn thì được cắt về cuối đoạn (không ném lỗi), để nguồn viết được "liền tới cuối"; điểm đầu ngoài đoạn vẫn ném lỗi.
- Task 3 đã làm luôn hai luật của Task 10: `tick >= parTicks * 4` → `timedOut`, và `step` trả lại đúng đối tượng cũ khi lượt đã kết thúc. Vì vậy `runReplay` trả về trạng thái `timedOut` thay vì ném lỗi sau `parTicks * 4` bước.
- `initialState` đặt xe trên lề tại `level.start`; test dùng `startInLane` trong `sim/testing.ts` để đặt xe vào làn.
- `step` không đọc `event.tick`: nó áp mọi sự kiện được đưa vào, theo thứ tự; người gọi chỉ đưa sự kiện của bước đó.
- Cuối đoạn hiện là vật cản (`roomAhead` trong `path.ts`); `capBeforeObstacle` trong `speed.ts` là chỗ chặn tốc độ dùng chung. Xe trên lối nối đứng yên cho tới Task 6.
- Schema: `grip` 100–1000, `parTicks` dương. `runReplay` từ chối danh sách sự kiện dài hơn `parTicks * 4 * 9 * 2`.
- Lỗi phạt ghi `tick` là số bước đang chạy (`state.tick` trước khi cộng 1). `checkRules` trong `rules.ts` nhận xe sau khi tiến và trả về `{ car, codes }`.
- `SPEEDING`: giới hạn lấy tại đầu xe sau khi tiến; bộ đếm giữ nguyên khi đổi giới hạn mà vẫn quá, và không đếm cũng không về 0 khi xe ở trên lối nối.
- **Khác luật trong plan, cần duyệt:** được bắt đầu chuyển làn khi đứng yên nếu làn đang đi hết ở phía trước (có `laneEnds` phía trước, hoặc xe đang ở trên lề). Không có ngoại lệ này thì xe dừng sát chỗ hết làn sẽ kẹt tới hết giờ. Hệ quả: xe rời lề được từ lúc đứng yên.
- Cuối khoảng `kerb` là vật cản như chỗ hết làn; các khoảng `kerb` chạm hoặc chồng nhau tính là một lề. Không tấp vào lề được nếu lề không phủ tới `pos + speed * 90`.
- Chuyển làn: bước nhấn phím là bước 1 trên 90. Khi hủy, hai làn đổi chỗ: `place.lane` là làn đang rời, `laneChange.to` là làn đang tới, xe ở cách `to` một phần `ticksLeft / 90`. `laneChange` có thêm `solidCrossed`. Chuyển làn vẫn tiến theo bước khi xe đứng yên.
- `solid[].boundary` b là vạch giữa làn b-1 và làn b (0 là vạch tim). `SOLID_LINE` xét cả vị trí lúc nhấn phím.
- `applyEvents` trả về `{ held, presses }`; `signalPenalty(car, side)` trong `rules.ts` là hàm xét xi nhan dùng lại cho Task 6. `signalTicks` về 0 mỗi lần bật hoặc đổi bên.
- **Khác luật trong plan, cần duyệt:** `CARGO_CURVE` có biên: ngưỡng là `floor(safeMkmh * grip / 1000) + SPEEDING_MARGIN`. Không có biên thì đi thẳng qua ngã tư ở 51–54 km/h trên đường 50 bị phạt.
- **Khác luật trong plan, cần duyệt:** `CARGO_CURVE` tính một lỗi cho mỗi quãng chạy quá ngưỡng liên tục (không phải mỗi lối nối hoặc mỗi khoảng). Lỗi mới chỉ tính sau khi xe đã về không quá ngưỡng, hoặc đã ra khỏi mọi khúc cua và lối nối. Theo plan thì một lần qua vòng xuyến ở 26 km/h tốn 5 lỗi.
- Từ `exit === null`, `exitLeft` chọn lối quay đầu nếu đó là lối duy nhất.
- Nút giao: `travel` trong `path.ts` trả về `{ car, events, voided }`; mỗi lần qua vạch dừng là một `JunctionEvent` kiểu `"enter"`. Xe chỉ qua vạch khi đi quá `length`; đứng đúng tại vạch thì chưa qua. Chọn lối ra nằm ở `exits.ts`.
- `roomAhead(level, car, reach)` nhìn trước theo quãng đường `max(speed, stopDistance + 1)`, qua cả lối nối, theo làn sẽ tới và lối ra mặc định của đoạn kế.
- Xi nhan còn bật suốt lối nối, tắt khi sang đoạn mới. Xe trên lề tới cuối đoạn thì cuối đoạn là vật cản. Ở làn `-1`, lượt bị hủy khi qua vạch hoặc khi đứng ở cuối đoạn mà không đang chuyển làn.
- `car.curveFault` là boolean: đang quá ngưỡng khúc cua và đã bị tính lỗi.
- **Khác luật trong plan, cần duyệt:** phép thử "dừng kịp" khi đèn vàng có thêm thời gian phản xạ: `stopDistance + speed * YELLOW_REACTION_TICKS (45) <= length - pos`. Không có thì ở 5–24 km/h xe ở đúng ngưỡng không dừng nổi bằng phanh thường mà vẫn bị phạt.
- Đèn: `watchYellow` chạy đầu `step` trên xe trước khi tiến; cờ đặt ở bước vàng đầu tiên (hoặc bước đầu tiên xe ở trên đoạn nếu đèn đã vàng), giữ qua đỏ, về `null` khi xanh hoặc khi vào lối nối. Qua vạch được xét theo màu đèn tại `state.tick`. `judgeCrossing(level, event, tick)`.
- Render (Task 13): thứ tự vẽ là mặt đường, vạch dẫn, vạch kẻ, mũi tên lối ra, xe, biển. Tỉ lệ tối thiểu 5 px mỗi mét. `WorldView.drawLights(tick)` tô đèn theo `lightAt`. Xe khác được nội suy, ghép theo `spawn`. Biển được suy ra từ dữ liệu màn (giới hạn, cấm vào, nhường đường, cấm dừng). `Hud` và `hudOf` ở `src/game/hud.ts`; nối DOM với recorder ở `src/game/input/keyboard.ts` (bỏ qua phím khi đang gõ trong ô nhập).
- Xe khác và va chạm (Task 8), khác với mô tả task:
  - File thêm: `sim/traffic.ts`, `sim/collision.ts`, `sim/gates.ts` (`mustYield(level, junction, connector, others, self, gapTicks = YIELD_GAP_TICKS)`), `levels/checks/spawns.ts`.
  - State: mọi xe có `via` (lối nối vừa rời, để đuôi còn trong nút vẫn được tính); xe khác có `couldStopOnYellow`; `RunState.waiting` giữ xe tới giờ xuất hiện nhưng chỗ còn bị chiếm.
  - Thứ tự trong `step`: người chơi đi trước, rồi từng xe khác theo thứ tự mảng. Trạng thái: voided → crashed → timedOut.
  - Va chạm chặt (chạm cản không tính). Hai lối nối khác nhau trong một nút: thử hình học bằng 4 điểm dọc `shape`, ngưỡng `CAR_CLEARANCE_MM = 2200`; sim vì thế đọc `shape`.
  - Xe khác: phanh không quá `BRAKE_MAX * grip / 1000` mỗi bước; cổng đóng muộn mà không kịp dừng thì đi luôn; quyết định đèn vàng chốt lúc đèn chuyển vàng; khe nhường riêng `NPC_YIELD_GAP_TICKS = 300`; bỏ qua giới hạn tốc độ và tốc độ cua; không đổi làn.
  - **Cần duyệt:** trình dựng cho lối rẽ trái và quay đầu ở nút thường nhường lối đi thẳng/rẽ phải từ nhánh khác (39 trên 104 lối nối của thị trấn thử có thêm `yieldTo`). Plan chỉ đặt nhường ở nút ưu tiên và vòng xuyến. Người chơi rẽ trái cắt mặt xe ngược chiều sẽ bị `NO_YIELD` (Task 9).
  - Để lại: cả hai làn bị chiếm suốt 90 bước đổi làn (va chạm oan khi về làn sau khi vượt); nút không đèn không biển (N1, N12) ai tới trước đi trước; xe khác chờ vô hạn sau người chơi đứng yên; rẽ trái ở đèn xanh 4 giây thoát chậm khi rất đông; `SIM_VERSION` vẫn là 1.
- Giao diện (Task 14): `GameEvents` là `onHud`, `onEnd(end: RunEnd)` với `RunEnd = { result, replay, penalties, bonuses }`, `onPause(paused)`, `onRestart()`. `Hud` có thêm `penaltyCount`, `bonusCount`, `lastBonus`. Tab ẩn hoặc cửa sổ mất focus thì tự tạm dừng (và thả phím); Esc tạm dừng thì giữ nguyên phím đang đè. Game nuốt phím Tab khi đang chơi. `.stage` có `data-ready="true"` khi game đã gắn xong; e2e chờ dấu này. Lượt không giao được hàng hiện "Không tính điểm" thay cho tổng. File thêm ngoài danh sách: `keys-legend.tsx`, `format.ts`, `result.css`.
- `bun run test:e2e` cần `PLAYWRIGHT_CHANNEL=chrome` trên máy này cho tới khi chạy `bunx playwright install chromium` (Playwright 1.66.1 cần bản 1260, máy có 1255).
- Thị trấn thử: 36 đoạn (4 cung vòng, id 32–35), 20 nút, 104 lối nối, tuyến 3438 m theo lối nối hợp lệ; N4 có 2 nhóm đèn (8/3/11 giây), N10 có 4 nhóm (4/2/18 giây). Lối ra tại N10 từ `major-w`: quay đầu, `delivery`, `x10c`, `x10a` (thẳng), `x10b`. Một kịch bản lái đúng luật đi trọn tuyến trong 271,6 giây khi chưa có đèn và xe khác.
- `loadLevel` kiểm bằng zod mỗi lần gọi: gọi một lần rồi giữ kết quả.
- Recorder (Task 12) có thêm `reset()`: khi chơi lại thì gọi `reset()` trên cùng recorder, không tạo mới; nó giữ các phím đang đè và phát lại `press` ở `drain` đầu tiên. Chỉ gọi `drain(state.tick)` một lần mỗi bước, ngay trước `step`, và chỉ khi lượt còn `running`. `.oxlintrc.json` cấm `src/game/input/` import React, Next, PixiJS.

Việc để lại cho task sau:

- **Task 3, 7:** `brakeDistance` là công thức liên tục. Chạy từng bước thì xe lố khoảng `speed / 2` đơn vị (0,12 m ở 50 km/h) nếu cộng vị trí trước khi giảm tốc. Chốt thứ tự trong `step` (giảm tốc rồi mới tiến) và có test xe không vượt vật cản.
- Quy tắc cạnh nhấn (đã làm ở Task 5): một lần nhấn là sự kiện `press` của lệnh chưa được giữ tại thời điểm đó trong danh sách sự kiện, kể cả khi lệnh được thả ngay trong cùng bước.
- **Task 6:** `settleAtEnd` đang chạy mỗi bước khi `pos >= length`; chuyển nó tới lúc xe chọn lối nối. Chuyển làn xong sát nút thì xi nhan tắt, người chơi phải bật lại trước khi rẽ. Xe trên lề tới cuối đoạn không có lối nối.
- **Task 6, 8:** luật nào dựa vào `place.lane` (hủy lượt ở làn `-1`, va chạm) phải chạy sau `settleAtEnd` hoặc xét cả hai làn khi đang chuyển.
- **Task 7, 9:** xét đèn và nhường đường trên `events` kiểu `"enter"` của `travel`. Đèn đỏ chặn xe khác là thêm một điều kiện "đóng" trong `roomFrom`.
- **Mưa (plan sau):** khi `grip` thấp, đi thẳng qua ngã tư đúng giới hạn vẫn bị `CARGO_CURVE` (35 + 4 < 50). Lúc đó cho lối nối `straight` ở nút thường một `safeMkmh` không bao giờ chạm.
- **Server (plan sau):** route nhận replay phải kiểm dạng của cả đối tượng `Replay` trước khi gọi `runReplay`.
- **Mỗi task từ 5 tới 10:** luật nào đọc dữ liệu nào của màn thì thêm kiểm tra cho dữ liệu đó vào `levels/checks/`. Hiện chưa kiểm: `curves` chồng nhau hoặc `safeMkmh <= 0` (Task 6), `safeMkmh` của lối nối (Task 6), `kerb` chồng nhau khác `noStopping` (Task 10), nhiều `laneEnds` cùng làn (Task 5), `mkmh` của xe khác (Task 8), `period`/`wait`/`cross` của vạch đi bộ (Task 9).
- **Task 8:** ở làn `-1`, giới hạn tốc độ phải lấy từ đoạn `oppositeId` tại `length - pos`.
- **Chơi thử (cần quyết):** nhấp ga rồi phanh quanh ngưỡng `SPEEDING` cho trung bình 56,4 km/h trên đường 50 mà không bị phạt (chạy đều hợp lệ tối đa 54). Muốn đóng thì đổi luật: bộ đếm giảm dần thay vì về 0.
- **Task 8:** "hai xe cùng ở trên hai lối nối xung đột là va chạm" còn thô, nay `conflicts` rộng hơn (dưới 2 m). Cần xét thêm vị trí trên lối nối, và hai xe nối đuôi trên cùng một lối nối phải xét như cùng làn.
- **Task 8, 9:** xe rẽ trái trên đường ưu tiên không có `yieldTo` với xe đi thẳng ngược chiều.
- **Cần quyết (mức phạt đèn):** với `YELLOW_LIGHT` 10 giây và `RED_LIGHT` 20 giây, vượt đèn có lợi hơn dừng. Ở 50 km/h: vượt vàng lợi 4,6 giây (đèn 8/3/11) và 11,6 giây (đèn N10 4/2/18); vượt đỏ ở N10 lợi 1,5 giây, vì dừng rồi tăng tốc lại tốn thêm khoảng 5 giây (9,4 giây từ 90 km/h). Đề xuất: `RED_LIGHT` 30 giây với kiểm tra `red <= RED_LIGHT - 10`, `YELLOW_LIGHT` khoảng 25 giây. Đổi thì sửa cả `docs/game-design.md` và test điểm ở Task 4.
- **Task 8:** xe khác dừng trước đèn không xanh: thêm `tick` và cờ "dừng trước đèn" vào `roomFrom`/`roomAhead` (xe người chơi thì không). Không nút nào có bước toàn đỏ: xe qua vạch ở bước vàng cuối vẫn còn trên lối nối khi nhánh cắt ngang xanh.
- **Vẽ đèn:** mỗi cột đèn gọi `lightAt(junction, phase.segmentId, state.tick)`; `createWorldView(...).lightPosts` đã có sẵn các bóng đèn để đổi `tint`.
- **U-turn (trình dựng):** hình lối nối quay đầu gãy khúc ở đỉnh (các mẩu 0,23 m lệch nhau 32°), nên xe quay khoảng 17° mỗi bước ở 30 km/h. Muốn mượt thì đổi đường cong quay đầu trong `levels/build`.
- **Cần quyết (thiết kế thị trấn):** người lái đúng luật không gặp trạm "làn hết" trên `merge`: theo mũi tên làn của `avenue`, chỉ làn 0 được rẽ trái và nó vào làn 0 của `merge`; làn 1 (làn hết ở 200 m) chỉ tới được từ lối sai. Chọn một: cho làn 1 của `avenue` cũng rẽ trái; cho làn 0 của `merge` hết thay vì làn 1; hoặc chấp nhận.
- **Task 15:** ba trong bốn loại xe khác không gặp người chơi vì lệch giờ (xe buýt tới N4 lúc 76 giây khi người chơi ở làn 0; xe tải rời `highway` lúc 41 giây, người chơi vào lúc 136 giây; xe ngược chiều hết lúc 134 giây). Gợi ý: xe tải xuất hiện ở giây 125–130, xe ngược chiều ở 140/150/165. Chỉnh lại sau khi có đèn.
- **Task 13:** `merge` chiều đi giữ `lanes: 2` suốt đoạn, có `laneEnds` ở 200 m: hình vẽ phải thu làn. Vạch đi bộ có hai bản, mỗi chiều của `depot` một bản. Phải `preventDefault` cho Space và phím mũi tên; R và Esc xử lý ngoài `KEYMAP`.
- **Task 13:** quãng đường trên cung vòng xuyến đo theo mép trong, nên xe ở làn ngoài trông nhanh hơn thật (khoảng 17% ở bán kính 30 m). Chấp nhận, xem lại khi chơi thử.

## Ràng buộc chung

- `src/game/sim/` chỉ dùng số nguyên. Không `Math.sin/cos/atan2/hypot/pow`, không `**`, không `Date`, `performance`, `Math.random`. Được dùng `Math.sqrt`, `Math.floor`, `Math.round`, `Math.trunc`, `Math.min`, `Math.max`, `Math.abs`.
- `step` tiến đúng 1 bước, 60 bước mỗi giây, không nhận thời gian.
- Đầu vào của `sim` chỉ là `press`/`release` của một lệnh tại một bước.
- `sim` và `loop` không import PixiJS, React, Next, Supabase. `levels/build/` chỉ chạy lúc dựng màn và trong test, không được import từ code chạy trong trình duyệt hay server.
- Mọi luật có một test phạm và một test không phạm.
- File dưới khoảng 250 dòng. Không `any`, không `!`, không comment kể chuyện.
- Commit một dòng kiểu Conventional Commits, không trailer.
- Các con số trong `tuning.ts` là số tạm, đổi được mà không đổi cấu trúc.

## Điểm cần reviewer để ý

Năm tình huống spec không nói nhưng người chơi sẽ gặp. Mỗi cái có test ở task ghi kèm.

1. Cùng một lệnh nhấn hai lần liền (phím lặp), thả khi chưa nhấn, nhấn và thả trong cùng một bước: lần thừa bị bỏ qua, không lỗi (Task 3).
2. Replay có bước lùi, lệnh lạ, hoặc sự kiện sau khi lượt đã kết thúc: `runReplay` ném `ReplayError`, không chạy tiếp (Task 3).
3. Người chơi đứng yên mãi: lượt kết thúc với `status: "timedOut"` khi `tick` đạt `level.parTicks * 4` (Task 10).
4. Đang chuyển làn thì hết đoạn đường: không bắt đầu được nếu `pos + speed * 90 > length`; nếu vẫn chạm cuối đoạn thì xe ở làn đích khi còn không quá 45 bước, ngược lại ở làn cũ (Task 5).
5. Tab mất focus khi đang giữ phím: mọi lệnh đang giữ được thả ở bước hiện tại (Task 12).

## Cấu trúc file

```
src/game/sim/
  units.ts          hằng đơn vị và hàm đổi
  tuning.ts         số cân chỉnh, bảng phạt
  level.ts          kiểu Level, Segment, Junction, Connector…
  commands.ts       Command, InputEvent, Replay, SIM_VERSION
  run-state.ts      RunState, initialState
  step.ts           step(): gọi các phần dưới theo thứ tự cố định
  speed.ts          ga, phanh, chạy đều, chặn tốc độ trước vật cản
  path.ts           tiến dọc đoạn và lối nối, chọn lối ra
  lane-change.ts    xi nhan, chuyển làn, lề
  lights.ts         màu đèn theo bước
  rules.ts          phát hiện lỗi và thưởng
  traffic.ts        xe khác
  crossings.ts      người đi bộ
  collision.ts      va chạm
  score.ts          kết quả, sao
  replay.ts         runReplay
  replays/          replay mẫu và trạng thái cuối mong đợi (*.json)
src/game/levels/
  build/            dựng màn từ nguồn (được dùng lượng giác): source.ts, roads.ts, junctions.ts, roundabout.ts, build.ts
  src/test-town.ts  nguồn của thị trấn thử
  src/fixtures.ts   nguồn các màn nhỏ cho test
  test-town.level.json   đã dựng, commit
  schema.ts         zod + validateLevel
  index.ts          loadLevel(id)
src/game/input/     keymap.ts, recorder.ts
src/game/render/    geometry.ts, camera.ts, world-view.ts, vehicles-view.ts, guide-view.ts
src/features/play/  game-stage.tsx, hud.tsx, result-panel.tsx
scripts/build-levels.ts
```

Xóa khi tới Task 13: `src/game/sim/state.ts`, `state.spec.ts`, `src/game/render/blinker-view.ts`.

---

### Task 1: Đơn vị, số cân chỉnh, kiểu màn chơi

**Files:** tạo `src/game/sim/units.ts`, `tuning.ts`, `level.ts`, `units.spec.ts`.

**Produces:**

```ts
// units.ts — 1 km/h = 1000 mkmh; vị trí cộng thẳng tốc độ mỗi bước
export const TICKS_PER_SECOND = 60;
export const MKMH_PER_KMH = 1000;
export const POS_PER_METRE = 216_000;
export function kmh(value: number): number;      // → mkmh
export function metres(value: number): number;   // → đơn vị vị trí
export function seconds(value: number): number;  // → số bước
export function brakeDistance(speed: number, decel: number): number; // Math.floor(speed*speed / (2*decel))
export function speedToStopWithin(distance: number, decel: number): number; // Math.floor(Math.sqrt(2*decel*distance)), 0 khi distance <= 0

// tuning.ts (mkmh mỗi bước; 60 = 1 m/s²)
ACCEL = 120; BRAKE_MIN = 120; BRAKE_MAX = 360; BRAKE_RAMP_TICKS = 60;
EMERGENCY_BRAKE = 540; AUTO_STOP_DECEL = 240; MAX_SPEED = kmh(90);
CRUISE_STEP = kmh(10); CRUISE_SNAP = 2_500; STOP_BELOW = kmh(5);
LANE_CHANGE_TICKS = 90; SIGNAL_MIN_TICKS = 60;
SPEEDING_MARGIN = kmh(4); SPEEDING_TICKS = 72;
CAR_LENGTH = metres(4.5); YIELD_GAP_TICKS = 120;
PENALTY_SECONDS: Record<PenaltyCode, number> = {
  NO_SIGNAL: 3, LATE_SIGNAL: 3, WRONG_SIGNAL: 3, SIGNAL_NO_TURN: 3, WRONG_LANE: 3,
  SOLID_LINE: 5, SPEEDING: 5, CARGO_CURVE: 5, CARGO_EMERGENCY: 3,
  YELLOW_LIGHT: 10, RED_LIGHT: 20, NO_ENTRY: 10, BAD_STOP: 10, NO_YIELD: 10 };
BONUS_SECONDS = { ROUNDABOUT_SIGNAL: 2 };
```

```ts
// level.ts
export type Turn = "left" | "straight" | "right" | "uturn";
export type Range = { from: number; to: number };
export type Segment = {
  id: number; length: number; lanes: number; from: number; to: number; // junction id
  oppositeId: number | null; median: boolean; noEntry: boolean; ring: boolean; // ring = cung của vòng xuyến
  limits: { from: number; mkmh: number }[];
  solid: (Range & { boundary: number })[];   // boundary b ngăn làn b-1 và b; 0 = vạch tim đường
  laneEnds: { lane: number; at: number }[];
  curves: (Range & { safeMkmh: number })[];
  kerb: (Range & { noStopping: boolean })[];
  shape: [number, number][];                 // milimét, chỉ render dùng
};
export type Connector = {
  id: number; from: number; fromLane: number; to: number; toLane: number;
  length: number; turn: Turn; legal: boolean; safeMkmh: number;
  yieldTo: number[]; conflicts: number[]; shape: [number, number][];
};
export type LightPhase = { segmentId: number; offset: number; green: number; yellow: number; red: number }; // số bước, theo thứ tự xanh→vàng→đỏ; offset = bước mà pha xanh của đoạn này bắt đầu
export type Junction = {
  id: number; roundabout: boolean; connectors: Connector[];
  exits: { from: number; to: number[]; straight: number | null }[]; // lối ra của từng đoạn vào, trái → phải; straight = chỉ số trong `to` của lối mặc định (lệch hướng ít nhất trong các lối `straight`), null nếu không có
  lights: { offset: number; phases: LightPhase[] } | null;
};
export type Crossing = Range & { segmentId: number; period: number; offset: number; wait: number; cross: number };
export type TrafficSpawn = { tick: number; segmentId: number; lane: number; pos: number; mkmh: number; exits: number[] };
export type Level = {
  id: string; version: number; parTicks: number; grip: number; // 1000 = khô
  segments: Segment[]; junctions: Junction[]; crossings: Crossing[]; traffic: TrafficSpawn[];
  start: { segmentId: number; pos: number };  // đứng yên trên lề
  goal: Range & { segmentId: number };        // vùng lề để giao
  guide: number[];                            // id các đoạn của tuyến nên đi
};
```

- [ ] **Bước 1: viết test** `units.spec.ts`

```ts
expect(kmh(50)).toBe(50_000);
expect(metres(1)).toBe(216_000);
expect(metres(4.5)).toBe(972_000);
expect(seconds(1.5)).toBe(90);
expect(brakeDistance(kmh(50), 240)).toBe(5_208_333);       // ≈ 24,1 m
expect(speedToStopWithin(5_208_333, 240)).toBe(49_999);
expect(speedToStopWithin(0, 240)).toBe(0);
// 50 km/h trong 60 bước đi đúng 50_000 * 60 đơn vị = 13,888… m
expect((kmh(50) * 60) / POS_PER_METRE).toBeCloseTo(13.889, 3);
```

- [ ] **Bước 2:** `bun run test src/game/sim/units.spec.ts` → đỏ (chưa có file).
- [ ] **Bước 3:** viết ba file theo khối Produces.
- [ ] **Bước 4:** chạy lại → xanh; `bun run lint` sạch.
- [ ] **Bước 5:** `git commit -m "feat(sim): add integer units, tuning and level types"`

### Task 2: Trình dựng màn

Màn được tả bằng nút, đường và cách điều khiển nút; trình dựng sinh ra đoạn có hướng, lối nối, xung đột và độ dài số nguyên.

**Files:** tạo `src/game/levels/build/{source,roads,junctions,roundabout,build}.ts`, `src/game/levels/src/fixtures.ts`, `src/game/levels/schema.ts`, `src/game/levels/build/build.spec.ts`.

**Consumes:** kiểu ở Task 1.

**Produces:**

```ts
// source.ts — mét, y hướng lên
export type NodeSource = { id: string; at: [number, number];
  control: "none" | "lights" | "priority" | "roundabout" | "turnaround";
  radiusM?: number;                      // roundabout
  priorityRoad?: [string, string];       // hai đường được ưu tiên tại nút "priority"
  lightSeconds?: { green: number; yellow: number } };   // đỏ do trình dựng tính
export type RoadSource = { id: string; from: string; to: string;
  lanes: [number, number];               // [chiều from→to, chiều ngược lại]; 0 = một chiều
  median?: boolean; limitKmh: number; noEntryFrom?: "from" | "to";
  arc?: { radiusM: number; side: "left" | "right"; safeKmh: number };
  laneEnd?: { direction: "forward" | "backward"; lane: number; atM: number };
  centreSolidM?: [number, number][];     // các khoảng vạch tim liền, tính từ `from`
  lineSolidBeforeJunctionM?: number;     // mặc định 30
  laneArrows?: Partial<Record<"forward" | "backward", Turn[][]>>; // theo làn, từ trái
  kerbM?: { direction: "forward" | "backward"; from: number; to: number; noStopping?: boolean }[] };
export type LevelSource = { id: string; parSeconds: number; grip?: number;
  nodes: NodeSource[]; roads: RoadSource[];
  crossings: { road: string; atM: number; widthM: number; periodS: number; offsetS: number; waitS: number; crossS: number }[];
  traffic: { atSecond: number; road: string; direction: "forward" | "backward"; lane: number; atM: number; kmh: number; exits: number[] }[];
  start: { road: string; direction: "forward" | "backward"; atM: number };
  goal: { road: string; direction: "forward" | "backward"; fromM: number; toM: number };
  guide: string[] };                     // id đường theo thứ tự
// build.ts
export function buildLevel(source: LevelSource): Level;
// schema.ts
export const levelSchema: z.ZodType<Level>;
export function validateLevel(level: Level): string[];  // rỗng = hợp lệ
// fixtures.ts
export function straightRoad(o?: { lengthM?: number; lanes?: number; limitKmh?: number; median?: boolean }): LevelSource;
export function crossroads(o?: { lights?: boolean }): LevelSource;   // 4 nhánh 300 m, 2 làn mỗi chiều, xe đi từ nam lên
export function teeJunction(): LevelSource;                          // xe đi vào từ chân chữ T
export function roundabout(): LevelSource;                           // 4 nhánh, bán kính 20 m, 2 làn
```

Quy tắc dựng (trình dựng quyết định, sim không biết). Mọi khoảng cách `…M` trong nguồn đo dọc theo đoạn, tính từ đầu đoạn (sau vạch dừng), không phải từ tâm nút. Nguồn sai (id lạ, khoảng ngược, vị trí ngoài đoạn, làn không có) thì trình dựng ném lỗi.

- Mỗi chiều của một đường là một `Segment`. Đoạn kết thúc ở vạch dừng, cách tâm nút 12 m (vòng xuyến: tại mép vòng).
- Lối nối là cung Bézier bậc hai giữa cuối làn vào và đầu làn ra; `length` = độ dài đường gấp khúc 16 đoạn, làm tròn về số nguyên.
- Mỗi cặp (làn vào, lối ra) có một lối nối. `legal` theo `laneArrows`; không có `laneArrows` thì mọi lối nối đều hợp lệ.
- `turn` theo góc lệch giữa hướng vào và hướng ra: dưới 30° là `straight`, trên 150° là `uturn`, còn lại `left` hoặc `right`.
- `exits` xếp theo góc, từ trái sang phải; `uturn` (nếu đường có hai chiều và không phải vòng xuyến) nằm ngoài cùng bên trái.
- `safeMkmh` của lối nối: `straight` = giới hạn của đoạn vào; `left`/`right` = 30 km/h; `uturn` = 15 km/h.
- `conflicts`: hai lối nối có đường gấp khúc cách nhau dưới 2 m ở điểm gần nhất, hoặc cùng đích làn. Hai lối nối đi từ cùng một làn của cùng một đoạn không bao giờ xung đột. `yieldTo`: tại nút `priority`, lối nối từ đường phụ nhường mọi lối nối xung đột từ đường ưu tiên; tại vòng xuyến, lối vào nhường lối nối chạy trên vòng.
- Vòng xuyến = các `Segment` cung tròn giữa hai nhánh liên tiếp (ngược chiều kim đồng hồ), 2 làn, `curves` phủ cả cung với `safeMkmh` = 25 km/h, cộng một nút nhỏ ở mỗi nhánh. Tại nút nhỏ, từ cung vòng: lối ra `straight` là chạy tiếp trên vòng, `right` là rời vòng. Rời vòng chỉ có lối nối từ làn ngoài (làn 1). Lối nối từ nhánh vào vòng có `turn: "straight"`, để xe mặc định đi vào vòng. Mọi lối nối ở nút nhỏ có `safeMkmh` = 25 km/h. Mọi nút nhỏ có `roundabout: true`.
- `turnaround`: nút một nhánh, chỉ có lối nối `uturn`.
- Đèn: các nhánh chia nhóm theo thứ tự khai báo. Một nhánh vào nhóm đầu tiên mà mọi nhánh trong đó lệch nó hơn 150° (đối diện); không có thì mở nhóm mới. Với N nhóm, nhóm thứ k có `offset = k * (green + yellow)` và `red = (N - 1) * (green + yellow)`. Mặc định 8 giây xanh, 3 giây vàng.
- `validateLevel` báo lỗi khi: độ dài lệch hình quá 0,5 m; có (làn, lối ra) thiếu lối nối ngoài vòng xuyến; từ một đoạn nào đó không tới được `goal`; pha đỏ dài hơn `PENALTY_SECONDS.RED_LIGHT` giây; có số không nguyên; đoạn và đoạn `oppositeId` của nó khác độ dài; `exits` của một xe khác trỏ tới lối ra không tồn tại; id, làn hoặc khoảng trỏ ra ngoài dữ liệu; các nhánh của một nút có chu kỳ đèn khác nhau; hai lối nối xung đột từ hai nhánh không đối diện cùng không đỏ ở một bước; `start` hoặc `goal` không nằm trên lề; hai đoạn liên tiếp của `guide` không có lối nối; từ `start` không tới được `goal` chỉ bằng lối nối `legal` và đoạn không `noEntry`.

- [ ] **Bước 1: viết test** `build.spec.ts`

```ts
const cross = buildLevel(crossroads({ lights: true }));
expect(validateLevel(cross)).toEqual([]);
expect(cross.segments).toHaveLength(8);
const fromSouth = cross.junctions[0].exits.find((e) => e.from === cross.start.segmentId);
expect(fromSouth?.to).toHaveLength(4);                       // quay đầu, trái, thẳng, phải
const turns = connectorsFrom(cross, cross.start.segmentId, 0).map((c) => c.turn);
expect(turns).toEqual(["uturn", "left", "straight", "right"]);
expect(everyNumberIsInteger(cross)).toBe(true);
expect(JSON.stringify(buildLevel(crossroads()))).toBe(JSON.stringify(buildLevel(crossroads()))); // dựng hai lần giống nhau

const ring = buildLevel(roundabout());
expect(ring.junctions.filter((j) => j.roundabout)).toHaveLength(4);
expect(leaveRingConnectors(ring).every((c) => c.fromLane === 1)).toBe(true);

const tee = buildLevel(teeJunction());
expect(exitsFromStart(tee).map((e) => e.turn)).toEqual(["uturn", "left", "right"]);
```

- [ ] **Bước 2:** chạy → đỏ.
- [ ] **Bước 3:** viết trình dựng. `roads.ts` lo đoạn và vạch, `junctions.ts` lo lối nối, xung đột và đèn, `roundabout.ts` lo vòng xuyến, `build.ts` ghép và đánh id theo thứ tự khai báo.
- [ ] **Bước 4:** chạy → xanh.
- [ ] **Bước 5:** `git commit -m "feat(levels): build integer level data from a road source"`

### Task 3: Trạng thái lượt chơi, tốc độ, replay

**Files:** tạo `src/game/sim/commands.ts`, `run-state.ts`, `speed.ts`, `path.ts`, `step.ts`, `replay.ts`, `speed.spec.ts`, `replay.spec.ts`.

**Produces:**

```ts
// commands.ts
export const SIM_VERSION = 1;
export const COMMANDS = ["throttle", "brake", "emergencyBrake", "signalLeft", "signalRight",
  "laneLeft", "laneRight", "exitLeft", "exitRight"] as const;
export type Command = (typeof COMMANDS)[number];
export type InputEvent = { tick: number; command: Command; kind: "press" | "release" };
export type Replay = { levelId: string; simVersion: number; seed: number; events: [number, number, 0 | 1][] }; // [bước, chỉ số lệnh, 1 = nhấn]
// run-state.ts
export type Place = { kind: "segment"; id: number; lane: number; pos: number } | { kind: "connector"; id: number; junctionId: number; pos: number };
export type Vehicle = { place: Place; speed: number };
export type Car = Vehicle & { signal: "off" | "left" | "right"; signalTicks: number;
  laneChange: { to: number; ticksLeft: number } | null; exit: number | null;
  brakeTicks: number; speedingTicks: number };
export type RunState = { tick: number; status: "running" | "delivered" | "crashed" | "voided" | "timedOut";
  car: Car; npcs: (Vehicle & { spawn: number; exitIndex: number })[]; held: Command[];
  penalties: { code: PenaltyCode; tick: number }[]; bonuses: { code: BonusCode; tick: number }[] };
export function initialState(level: Level): RunState;
// step.ts
export function step(level: Level, state: RunState, events: readonly InputEvent[]): RunState;
// replay.ts
export class ReplayError extends Error {}
export function encodeReplay(levelId: string, events: readonly InputEvent[]): Replay;
export function runReplay(level: Level, replay: Replay): RunState;  // chạy tới khi status khác "running"
```

Làn: 0 là làn sát tim đường, tăng dần sang phải; `-1` là làn ngược chiều; `segment.lanes` là lề. Vị trí là đầu xe; xe chiếm `[pos - CAR_LENGTH, pos]`.

Thứ tự trong một bước, cố định: nhận sự kiện → xi nhan và chuyển làn → tốc độ → tiến → xe khác → người đi bộ → luật → va chạm → kết thúc → `tick + 1`.

Tốc độ mỗi bước:

- Giữ `emergencyBrake`: giảm `EMERGENCY_BRAKE * grip / 1000`.
- Giữ `brake`: giảm `(BRAKE_MIN + (BRAKE_MAX - BRAKE_MIN) * min(brakeTicks, 60) / 60) * grip / 1000`, lấy phần nguyên; `brakeTicks` tăng 1, về 0 khi thả.
- Giữ `throttle` (và không phanh): tăng `ACCEL`, tối đa `MAX_SPEED`.
- Không giữ gì: nếu `speed < STOP_BELOW` thì về 0; nếu lệch bội số gần nhất của `CRUISE_STEP` không quá `CRUISE_SNAP` thì bằng bội số đó; ngoài ra giữ nguyên.

- [ ] **Bước 1: viết test** (màn: `buildLevel(straightRoad({ lengthM: 2000, limitKmh: 90 }))`, xe đặt sẵn ở làn 0; hàm phụ `drive(level, script)` trong `src/game/sim/testing.ts` chạy `step` theo danh sách `[bước, lệnh, "press" | "release"]` và trả về trạng thái sau N bước)

```ts
// speed.spec.ts
expect(after(60, hold("throttle")).car.speed).toBe(7_200);                 // 60 * 120
expect(after(2000, hold("throttle")).car.speed).toBe(kmh(90));
const cruise = drive(level, [[0, "throttle", "press"], [400, "throttle", "release"]], 500);
expect(cruise.car.speed).toBe(kmh(50));                                     // 48_000 hút về 50
const noSnap = drive(level, [[0, "throttle", "press"], [380, "throttle", "release"]], 500);
expect(noSnap.car.speed).toBe(45_600);                                      // lệch 4,4 km/h, không hút
expect(drive(level, [[0, "throttle", "press"], [30, "throttle", "release"]], 40).car.speed).toBe(0); // dưới 5 km/h
expect(stoppingTicks(kmh(50), "brake")).toBeGreaterThan(stoppingTicks(kmh(50), "emergencyBrake"));
expect(stoppingDistance({ grip: 700 })).toBeGreaterThan(stoppingDistance({ grip: 1000 }));
// replay.spec.ts
expect(runReplay(level, encodeReplay(level.id, events))).toEqual(playDirectly(level, events));
expect(() => runReplay(level, { ...replay, events: [[10, 0, 1], [5, 0, 0]] })).toThrow(ReplayError);   // bước lùi
expect(() => runReplay(level, { ...replay, events: [[1, 99, 1]] })).toThrow(ReplayError);              // lệnh lạ
expect(() => runReplay(level, { ...replay, simVersion: 999 })).toThrow(ReplayError);
expect(pressTwice("throttle")).toEqual(pressOnce("throttle"));              // phím lặp
expect(releaseWithoutPress("brake").car.speed).toBe(0);
expect(pressAndReleaseSameTick("throttle").held).toEqual([]);
```

- [ ] **Bước 2:** chạy → đỏ.
- [ ] **Bước 3:** viết code. `step` trả về đối tượng mới, không sửa đối số. `runReplay` dừng với `ReplayError` nếu còn sự kiện sau khi lượt kết thúc, hoặc sau `level.parTicks * 4` bước.
- [ ] **Bước 4:** chạy → xanh.
- [ ] **Bước 5:** `git commit -m "feat(sim): add run state, speed control and replay"`

### Task 4: Giới hạn tốc độ, lỗi phạt, điểm

**Files:** tạo `src/game/sim/rules.ts`, `score.ts`, `rules-speed.spec.ts`, `score.spec.ts`; sửa `step.ts`.

**Produces:**

```ts
export function limitAt(segment: Segment, pos: number): number;   // mkmh
export type RunResult = { status: RunState["status"]; ticks: number; timeMs: number; penaltyMs: number; bonusMs: number; totalMs: number; stars: 0 | 1 | 2 | 3 };
export function scoreRun(level: Level, state: RunState): RunResult;
```

- `SPEEDING`: `speed > limit + SPEEDING_MARGIN` liên tục quá `SPEEDING_TICKS` bước → một lỗi. Chỉ tính lại sau khi tốc độ đã về không quá `limit + SPEEDING_MARGIN`.
- `timeMs = Math.round(ticks * 1000 / 60)`; `totalMs = timeMs + penaltyMs - bonusMs`.
- Sao: 0 nếu `status` khác `"delivered"`; 1 khi giao được; 2 khi `ticks <= parTicks`; 3 khi thêm `penalties.length === 0`.

- [ ] **Bước 1: viết test**

```ts
// đường giới hạn 50, sau 500 m xuống 40
expect(cruiseAt(kmh(54)).penalties).toEqual([]);                            // trong biên 4 km/h
expect(cruiseAt(kmh(60), { ticks: 72 }).penalties).toEqual([]);             // chưa quá 1,2 giây
expect(codes(cruiseAt(kmh(60), { ticks: 73 }))).toEqual(["SPEEDING"]);
expect(codes(cruiseAt(kmh(60), { ticks: 600 }))).toEqual(["SPEEDING"]);     // không cộng dồn
expect(codes(passLimitChangeAt(kmh(50)))).toEqual(["SPEEDING"]);            // giữ 50 khi vào vùng 40
expect(scoreRun(level, delivered({ ticks: 600, penalties: ["RED_LIGHT"] })).totalMs).toBe(30_000);
expect(scoreRun(level, delivered({ ticks: 601 })).timeMs).toBe(10_017);
expect(scoreRun(level, crashed()).stars).toBe(0);
```

- [ ] **Bước 2 → 4:** đỏ, viết, xanh.
- [ ] **Bước 5:** `git commit -m "feat(sim): add speed limits, penalties and scoring"`

### Task 5: Xi nhan và chuyển làn

**Files:** tạo `src/game/sim/lane-change.ts`, `lane-change.spec.ts`; sửa `rules.ts`, `step.ts`.

- `signalLeft`/`signalRight` khi nhấn: bật bên đó; nhấn lại cùng bên thì tắt; nhấn bên kia thì đổi bên. `signalTicks` đếm số bước đã bật.
- `laneLeft`/`laneRight` khi nhấn, lúc không đang chuyển làn: bắt đầu chuyển sang làn kề, mất `LANE_CHANGE_TICKS`. Bị bỏ qua nếu `speed === 0`, nếu làn đích không tồn tại (kể cả `-1` khi `median` hoặc đường một chiều, và lề khi `kerb` không phủ vị trí đó), hoặc nếu `pos + speed * LANE_CHANGE_TICKS > length`.
- Đang chuyển mà nhấn phím ngược lại: quay về làn cũ, mất số bước đã đi. Chuyển xong: `signal` tự tắt.
- Trong lúc chuyển, xe chiếm cả hai làn.
- Lúc bắt đầu chuyển: xi nhan tắt → `NO_SIGNAL`; sai bên → `WRONG_SIGNAL`; đúng bên nhưng `signalTicks < SIGNAL_MIN_TICKS` → `LATE_SIGNAL`. Chỉ một trong ba.
- `SOLID_LINE`: trong lúc chuyển có bước nào `pos` nằm trong một khoảng `solid` của vạch ngăn hai làn đó. Một lỗi mỗi lần chuyển, kể cả lần bị hủy.
- Làn hết: `laneEnds` là vật cản ở `at`. Tốc độ sau bước tính ga, phanh bị chặn ở `speedToStopWithin(at - pos, AUTO_STOP_DECEL * grip / 1000)` và xe không vượt qua `at`.

- [ ] **Bước 1: viết test** (đường 2 làn, 50 km/h, vạch liền 30 m cuối)

```ts
expect(codes(change({ signalTicksBefore: 60 }))).toEqual([]);
expect(codes(change({ signalTicksBefore: 59 }))).toEqual(["LATE_SIGNAL"]);
expect(codes(change({ signal: "off" }))).toEqual(["NO_SIGNAL"]);
expect(codes(change({ signal: "left", press: "laneRight" }))).toEqual(["WRONG_SIGNAL"]);
expect(change({ signalTicksBefore: 60 }).car).toMatchObject({ signal: "off", laneChange: null });
expect(laneAfter(89)).toBe(0); expect(laneAfter(90)).toBe(1);
expect(cancelAfter(30)).toMatchObject({ lane: 0, ticksUsed: 60 });
expect(changeWhileStopped().car.laneChange).toBeNull();
expect(codes(changeOver({ solidFromM: 100, startAtM: 95 }))).toEqual(["SOLID_LINE"]);
expect(changeTooCloseToEnd().car.laneChange).toBeNull();                    // pos + speed*90 > length
expect(reachEndMidChange({ ticksLeft: 45 }).lane).toBe(1);
expect(reachEndMidChange({ ticksLeft: 46 }).lane).toBe(0);
expect(driveIntoLaneEnd().car).toMatchObject({ speed: 0 });                 // dừng trước `at`
expect(driveIntoLaneEnd().car.place.pos).toBeLessThanOrEqual(laneEndAt);
```

- [ ] **Bước 2 → 4:** đỏ, viết, xanh.
- [ ] **Bước 5:** `git commit -m "feat(sim): add indicators and lane changes"`

### Task 6: Nút giao và lối ra

**Files:** sửa `path.ts`, `rules.ts`, `step.ts`; tạo `junction.spec.ts`.

- Vào một đoạn mới: `car.exit` = `straight` của mục `exits` ứng với đoạn đó tại nút phía trước (có thể là `null`).
- `exitLeft`/`exitRight` khi nhấn, lúc đang ở trên đoạn: dịch `exit` một nấc, không vượt ra ngoài danh sách; từ `null`, `exitLeft` chọn lối ngoài cùng bên trái không phải `uturn`, `exitRight` chọn lối ngoài cùng bên phải.
- Tới cuối đoạn: `exit === null` → cuối đoạn là vật cản (xe tự dừng trước vạch). Có lối nối cho (làn, lối ra) → vào lối nối đó. Không có (vòng xuyến, làn trong) → dùng lối ra `straight`.
- Ở làn `-1` khi tới cuối đoạn → `status: "voided"`.
- Vào lối nối: `legal === false` → `WRONG_LANE`. `turn` cần xi nhan (`left` và `uturn` cần trái, `right` cần phải) thì xét như chuyển làn: `NO_SIGNAL`, `WRONG_SIGNAL` hoặc `LATE_SIGNAL`. `turn === "straight"` mà xi nhan đang bật → `SIGNAL_NO_TURN`. Ở nút `roundabout` không có lỗi xi nhan nào; đủ xi nhan thì thêm thưởng `ROUNDABOUT_SIGNAL` (trái lúc vào vòng, phải lúc rời vòng). Vào vòng là lối nối đi từ một đoạn không phải cung vòng; rời vòng là lối nối `right` đi từ một cung vòng. Cung vòng là đoạn có `ring: true`.
- Ra khỏi lối nối: `signal` tắt, xe sang đoạn `to`, làn `toLane`. Đoạn có `noEntry` → `NO_ENTRY`.
- `CARGO_CURVE`: tốc độ lớn hơn `safeMkmh * grip / 1000` khi đang trên lối nối, hoặc trong một khoảng `curves` của đoạn. Một lỗi mỗi lối nối hoặc mỗi khoảng.
- Giữ `emergencyBrake` khi `speed > 0` → `CARGO_EMERGENCY`, một lỗi mỗi lần nhấn.

- [ ] **Bước 1: viết test** (màn `crossroads()` có `laneArrows`: làn 0 `["uturn","left"]`, làn 1 `["straight","right"]`; `teeJunction()`; `roundabout()`)

```ts
expect(startOf(cross).car.exit).toBe(2);                                    // thẳng
expect(press("exitLeft").car.exit).toBe(1); expect(press("exitLeft", 5).car.exit).toBe(0);
expect(codes(turn({ lane: 0, exit: "left", signal: "left", ticks: 60, kmh: 25 }))).toEqual([]);
expect(codes(turn({ lane: 1, exit: "left", signal: "left", ticks: 60, kmh: 25 }))).toEqual(["WRONG_LANE"]);
expect(codes(turn({ lane: 0, exit: "left", signal: "off", kmh: 25 }))).toEqual(["NO_SIGNAL"]);
expect(codes(turn({ lane: 0, exit: "left", signal: "right", ticks: 60, kmh: 25 }))).toEqual(["WRONG_SIGNAL"]);
expect(codes(turn({ lane: 1, exit: "straight", signal: "right", ticks: 60 }))).toEqual(["SIGNAL_NO_TURN"]);
expect(codes(turn({ lane: 0, exit: "left", signal: "left", ticks: 60, kmh: 40 }))).toEqual(["CARGO_CURVE"]);
expect(turn({ lane: 0, exit: "left", signal: "left", ticks: 60, kmh: 25 }).car.signal).toBe("off");
expect(approachTee({ exit: null }).car).toMatchObject({ speed: 0 });         // dừng trước vạch
expect(approachTee({ exit: null }).car.place.kind).toBe("segment");
expect(reachEndInOncomingLane().status).toBe("voided");
expect(codes(enterNoEntryRoad())).toEqual(["NO_ENTRY"]);
expect(leaveRingFrom({ lane: 0 }).car.place).toMatchObject({ kind: "segment", id: nextRingSegment }); // lỡ lối
expect(bonuses(leaveRingFrom({ lane: 1, signal: "right", ticks: 60 }))).toEqual(["ROUNDABOUT_SIGNAL"]);
expect(codes(leaveRingFrom({ lane: 1, signal: "off" }))).toEqual([]);
expect(codes(emergencyStopFrom(kmh(50)))).toEqual(["CARGO_EMERGENCY"]);
```

- [ ] **Bước 2 → 4:** đỏ, viết, xanh.
- [ ] **Bước 5:** `git commit -m "feat(sim): add junctions, exit choice and turn rules"`

### Task 7: Đèn tín hiệu

**Files:** tạo `src/game/sim/lights.ts`, `lights.spec.ts`; sửa `run-state.ts` (thêm `car.couldStopOnYellow: boolean | null`), `rules.ts`.

**Produces:** `export function lightAt(junction: Junction, segmentId: number, tick: number): "green" | "yellow" | "red" | null;` (`null` khi nút không có đèn). Vị trí trong chu kỳ: `(tick - lights.offset - phase.offset) mod (green + yellow + red)`, luôn không âm.

- Ở bước đèn của đoạn xe đang đi chuyển sang vàng: `couldStopOnYellow = brakeDistance(speed, AUTO_STOP_DECEL * grip / 1000) <= length - pos`. Về `null` khi sang đoạn khác hoặc đèn xanh lại.
- Qua vạch dừng (vào lối nối) khi vàng và `couldStopOnYellow === true` → `YELLOW_LIGHT`. Khi đỏ → `RED_LIGHT`.

- [ ] **Bước 1: viết test** (`crossroads({ lights: true })`, xanh 8, vàng 3, đỏ 11 giây)

```ts
expect(lightAt(junction, south, 0)).toBe("green");
expect(lightAt(junction, south, seconds(8))).toBe("yellow");
expect(lightAt(junction, south, seconds(11))).toBe("red");
expect(lightAt(junction, east, 0)).toBe("red");
expect(lightAt(junction, south, seconds(22))).toBe("green");                // hết chu kỳ
expect(codes(crossOn("green"))).toEqual([]);
expect(codes(crossOn("red"))).toEqual(["RED_LIGHT"]);
expect(codes(crossOnYellow({ distanceAtOnsetM: 40, kmh: 50 }))).toEqual(["YELLOW_LIGHT"]); // 24 m là đủ dừng
expect(codes(crossOnYellow({ distanceAtOnsetM: 15, kmh: 50 }))).toEqual([]);               // không kịp dừng
expect(waitForGreenThenCross().penalties).toEqual([]);
expect(score(crossOn("red")).totalMs).toBeGreaterThan(score(waitForGreenThenCross()).totalMs); // phạt lớn hơn thời gian lợi
```

- [ ] **Bước 2 → 4:** đỏ, viết, xanh.
- [ ] **Bước 5:** `git commit -m "feat(sim): add traffic lights"`

### Task 8: Xe khác, va chạm, vượt xe

**Files:** tạo `src/game/sim/traffic.ts`, `collision.ts`, `traffic.spec.ts`, `collision.spec.ts`; sửa `step.ts`.

- Xe khác xuất hiện đúng `spawn.tick`, chạy theo `exits` (chỉ số lối ra ở từng nút gặp), biến mất khi hết `exits` và tới cuối đoạn.
- Tốc độ của chúng: tăng `ACCEL` tới `mkmh`, bị chặn bởi `speedToStopWithin` trước vật cản gần nhất: đèn không xanh, người đi bộ, đuôi xe phía trước cùng làn trừ 5 m (kể cả xe người chơi), và lối nối đang phải nhường.
- Phải nhường: lối nối có `yieldTo` và có xe nào đang ở trên một lối nối trong `yieldTo`, hoặc sẽ tới đầu lối nối đó trong `YIELD_GAP_TICKS` bước ở tốc độ hiện tại.
- Va chạm (`status: "crashed"`): hai xe cùng đoạn, cùng làn (tính cả làn đang chuyển sang) mà khoảng chiếm chỗ chồng nhau; xe người chơi ở làn `-1` chồng với xe trên đoạn `oppositeId` tại `length - pos`; hoặc hai xe cùng lúc ở trên hai lối nối xung đột nhau.
- Chỉ va chạm có xe người chơi mới được xét.

- [ ] **Bước 1: viết test**

```ts
expect(npcBehindPlayerStopped().status).toBe("running");                    // xe sau tự dừng
expect(gapM(npcBehindPlayerStopped())).toBeGreaterThanOrEqual(5);
expect(playerRunsIntoSlowNpc().status).toBe("crashed");                     // xe người chơi không tự phanh
expect(npcAtRedLight().npcs[0].speed).toBe(0);
expect(overtake({ oncomingAtM: 600 }).status).toBe("running");              // vượt xong, về làn
expect(overtake({ oncomingAtM: 120 }).status).toBe("crashed");
expect(codes(overtake({ centreSolid: true, oncomingAtM: 600 }))).toEqual(["SOLID_LINE"]);
expect(laneLeftOnMedianRoad().car.laneChange).toBeNull();
expect(crossWhileNpcOnConflictingConnector().status).toBe("crashed");
expect(changeLaneIntoOccupiedLane().status).toBe("crashed");
```

- [ ] **Bước 2 → 4:** đỏ, viết, xanh.
- [ ] **Bước 5:** `git commit -m "feat(sim): add traffic, collisions and overtaking"`

### Task 9: Nhường đường và người đi bộ

**Files:** tạo `src/game/sim/crossings.ts`, `yield.spec.ts`; sửa `rules.ts`.

**Produces:** `export function crossingPhase(crossing: Crossing, tick: number): "clear" | "waiting" | "crossing";` (trong mỗi `period`: từ `offset` là `waiting` trong `wait` bước, rồi `crossing` trong `cross` bước).

- Xe người chơi vào một lối nối có `yieldTo` khi điều kiện "phải nhường" ở Task 8 đang đúng → `NO_YIELD`.
- Đầu xe vào vùng vạch đi bộ khi `waiting` → `NO_YIELD` (một lỗi mỗi lần qua). Khi `crossing` → `status: "crashed"`.

- [ ] **Bước 1: viết test**

```ts
expect(codes(enterRing({ npcOnRingTicksAway: 60 }))).toEqual(["NO_YIELD"]);
expect(codes(enterRing({ npcOnRingTicksAway: 300 }))).toEqual([]);
expect(codes(enterMajorRoad({ npcTicksAway: 100 }))).toEqual(["NO_YIELD"]);
expect(codes(passCrossing("clear"))).toEqual([]);
expect(codes(passCrossing("waiting"))).toEqual(["NO_YIELD"]);
expect(passCrossing("crossing").status).toBe("crashed");
expect(stopBeforeCrossingThenGo().penalties).toEqual([]);
```

- [ ] **Bước 2 → 4:** đỏ, viết, xanh.
- [ ] **Bước 5:** `git commit -m "feat(sim): add yielding and pedestrian crossings"`

### Task 10: Lề đường, giao hàng, kết thúc lượt

**Files:** sửa `lane-change.ts`, `rules.ts`, `step.ts`, `run-state.ts`; tạo `delivery.spec.ts`.

- `initialState`: xe đứng yên trên lề (`lane === segment.lanes`) tại `level.start`.
- Trên lề, tốc độ tối đa 20 km/h. Rời lề là `laneLeft` (cần xi nhan trái); tấp lề là `laneRight` từ làn ngoài cùng (cần xi nhan phải), chỉ khi `kerb` phủ vị trí đó.
- Đứng yên trên lề trong một khoảng `kerb` có `noStopping` → `BAD_STOP`, một lỗi mỗi lần dừng.
- Đứng yên trên lề của đoạn `goal.segmentId` với `pos` trong `[from, to]` → `status: "delivered"`.
- `tick >= level.parTicks * 4` → `status: "timedOut"`.
- Sau khi `status` khác `"running"`, `step` trả lại đúng trạng thái đó.

- [ ] **Bước 1: viết test**

```ts
expect(initialState(level).car).toMatchObject({ speed: 0, place: { lane: 2 } });
expect(codes(pullOut({ signal: "left", ticks: 60 }))).toEqual([]);
expect(codes(pullOut({ signal: "off" }))).toEqual(["NO_SIGNAL"]);
expect(stopOnKerb({ atM: goalM }).status).toBe("delivered");
expect(stopInLane({ atM: goalM }).status).toBe("running");                  // dừng giữa đường không tính
expect(codes(stopOnKerb({ atM: noStoppingM }))).toEqual(["BAD_STOP"]);
expect(pullOverWhereNoKerb().car.laneChange).toBeNull();
expect(idle(level.parTicks * 4).status).toBe("timedOut");
expect(step(level, delivered, [])).toBe(delivered);
```

- [ ] **Bước 2 → 4:** đỏ, viết, xanh.
- [ ] **Bước 5:** `git commit -m "feat(sim): add kerb stops, delivery and run end"`

### Task 11: Thị trấn thử

**Files:** tạo `src/game/levels/src/test-town.ts`, `scripts/build-levels.ts`, `src/game/levels/test-town.level.json` (sinh ra), `src/game/levels/index.ts`, `src/game/levels/test-town.spec.ts`; sửa `package.json` (script `levels:build`: `bun scripts/build-levels.ts`), `.prettierignore` và `.oxlintrc.json` (bỏ qua `*.level.json`), `.github/workflows/ci.yml` (bước "màn đã dựng khớp nguồn": chạy `levels:build` rồi `git diff --exit-code`).

**Produces:** `export function loadLevel(id: "test-town"): Level;` (đọc JSON đã dựng, kiểm bằng `levelSchema`).

Nút (mét, y hướng lên):

| Nút | Tọa độ | Điều khiển | Ghi chú |
|---|---|---|---|
| `S0` | (0, -300) | turnaround | sau kho |
| `N2` | (0, 0) | none | ngã ba: nam, tây, đông |
| `W2` | (-80, 0) | turnaround | cuối đường cấm (dời từ (-150, 0) để không cắt ngang `delivery`) |
| `N4` | (700, 0) | lights 8/3 | ngã tư, 2 nhóm, đỏ 11 giây |
| `E4` | (850, 0), `S4` (700, -150) | turnaround | lối sai |
| `N6` | (700, 500) | roundabout, bán kính 30 | 4 nhánh |
| `E6` | (870, 500), `N6x` (700, 670) | turnaround | lối sai |
| `C8` | (250, 500) | none | đầu khúc cua |
| `N9` | (200, 250) | priority, đường ưu tiên `major-e`–`major-w` | ngã ba |
| `E9` | (350, 250) | turnaround | lối sai, nơi xe cắt ngang xuất phát |
| `N10` | (-100, 250) | lights 4/2 | ngã năm, 4 nhóm, đỏ 18 giây |
| `X10a` (-250, 250), `X10b` (-206, 356), `X10c` (-206, 144) | | turnaround | ba lối sai |
| `N11` | (-100, -200) | turnaround | chỗ quay đầu qua dải phân cách |

Đường:

| Đường | Từ → tới | Làn | Giới hạn | Chi tiết |
|---|---|---|---|---|
| `depot` | S0 → N2 | 1 + 1 | 40 | lề chiều đi 0–60 m; vạch đi bộ ở 180 m, rộng 4 m, chu kỳ 20 s, chờ 3 s, qua 6 s |
| `no-entry` | N2 → W2 | 1 + 1 | 40 | `noEntryFrom: "from"` |
| `avenue` | N2 → N4 | 2 + 2, có dải phân cách | 50 | mũi tên làn chiều đi: `[["uturn","left"],["straight","right"]]`; xe buýt 25 km/h ở làn 1 từ giây 0, tại 150 m |
| `east4`, `south4` | N4 → E4, N4 → S4 | 1 + 1 | 50 | lối sai |
| `merge` | N4 → N6 | 2 + 1 | 50 | chiều đi: làn 1 hết ở 200 m |
| `east6`, `north6` | N6 → E6, N6 → N6x | 1 + 1 | 50 | lối sai |
| `highway` | N6 → C8 | 1 + 1 | 60 | vạch tim liền từ 250 m tới cuối; xe tải 30 km/h tại 60 m từ giây 0; xe ngược chiều 60 km/h xuất phát từ C8 ở giây 60, 75, 110 |
| `bend` | C8 → N9 | 1 + 1 | 40 | cung bán kính 50 m rẽ trái, an toàn 30 km/h, rồi đi thẳng tới N9 |
| `major-e` | N9 → E9 | 1 + 1 | 50 | xe cắt ngang 50 km/h từ E9 mỗi 12 giây, từ giây 90 tới 200 |
| `major-w` | N9 → N10 | 1 + 1 | 50 | |
| `x10a`, `x10b`, `x10c` | N10 → X10a, X10b, X10c | 1 + 1 | 40 | lối sai |
| `delivery` | N10 → N11 | 2 + 2, có dải phân cách | 40 | lề chiều về (N11 → N10): 0–80 m cấm dừng đỗ, 80–200 m được dừng; `goal` = chiều về, 100–140 m |

Thời điểm và vị trí xuất hiện của xe khác là số tạm: Task 15 chỉnh sao cho một lượt lái đúng luật gặp đủ xe buýt, xe tải, xe ngược chiều và xe cắt ngang.

`start`: `depot`, chiều đi, 20 m. `guide`: `depot, avenue, merge, highway, bend, major-w, delivery`. `parSeconds`: 330.

- [ ] **Bước 1: viết test** `test-town.spec.ts`

```ts
const town = loadLevel("test-town");
expect(validateLevel(town)).toEqual([]);
expect(town).toEqual(buildLevel(testTownSource));                           // JSON đã commit khớp nguồn
expect(routeLengthM(town, town.guide)).toBeGreaterThan(2_900);
expect(routeLengthM(town, town.guide)).toBeLessThan(3_600);
expect(exitsAt(town, "N10", "major-w")).toHaveLength(5);                     // 4 lối ra + quay đầu
expect(town.junctions.filter((j) => j.roundabout)).toHaveLength(4);
expect(reachesGoalFromEverySegment(town)).toBe(true);                       // lối sai nào cũng quay lại được
```

- [ ] **Bước 2:** chạy → đỏ.
- [ ] **Bước 3:** viết nguồn theo hai bảng trên, chạy `bun run levels:build`, sửa cho tới khi `validateLevel` rỗng.
- [ ] **Bước 4:** chạy → xanh.
- [ ] **Bước 5:** `git commit -m "feat(levels): add the test town"`

### Task 12: Bàn phím

**Files:** tạo `src/game/input/keymap.ts`, `recorder.ts`, `recorder.spec.ts`.

**Produces:**

```ts
export const KEYMAP: Record<string, Command> = { KeyW: "throttle", KeyS: "brake", Space: "emergencyBrake",
  KeyQ: "signalLeft", KeyE: "signalRight", KeyA: "laneLeft", KeyD: "laneRight",
  ArrowLeft: "exitLeft", ArrowRight: "exitRight" };       // theo KeyboardEvent.code
export type Recorder = { keyDown(code: string): void; keyUp(code: string): void; releaseAll(): void;
  drain(tick: number): InputEvent[];                      // sự kiện chờ, gắn với bước sắp chạy
  recorded(): readonly InputEvent[] };
export function createRecorder(): Recorder;
```

`recorder.ts` không đụng DOM: `create-game.ts` nối nó với `keydown`, `keyup`, `blur` và `visibilitychange`.

- [ ] **Bước 1: viết test**

```ts
r.keyDown("KeyW"); expect(r.drain(7)).toEqual([{ tick: 7, command: "throttle", kind: "press" }]);
r.keyDown("KeyW"); expect(r.drain(8)).toEqual([]);                          // phím lặp
r.keyDown("KeyZ"); expect(r.drain(9)).toEqual([]);                          // phím không dùng
r.keyDown("KeyS"); r.releaseAll();
expect(r.drain(10).filter((e) => e.kind === "release").map((e) => e.command)).toEqual(["throttle", "brake"]);
expect(r.recorded()).toHaveLength(4);
```

- [ ] **Bước 2 → 4:** đỏ, viết, xanh.
- [ ] **Bước 5:** `git commit -m "feat(input): map keys to commands and record them per tick"`

### Task 13: Vẽ thế giới

Đọc skill `pixijs` trước (application, scene-graphics, scene-container, scene-text, ticker, performance).

**Files:** tạo `src/game/render/geometry.ts`, `camera.ts`, `world-view.ts`, `vehicles-view.ts`, `guide-view.ts`, `geometry.spec.ts`; sửa `src/game/create-game.ts`; xóa `src/game/sim/state.ts`, `state.spec.ts`, `src/game/render/blinker-view.ts`.

**Produces:**

```ts
// geometry.ts — số thực, mét
export function pointAt(shape: readonly [number, number][], distanceM: number): { x: number; y: number; heading: number };
export function carPose(level: Level, car: Car): { x: number; y: number; heading: number }; // có nội suy lệch làn khi đang chuyển
// create-game.ts
export type GameEvents = { onHud(hud: Hud): void; onEnd(result: RunResult, replay: Replay): void };
export type Hud = { kmh: number; limitKmh: number; seconds: number; penaltySeconds: number; lastPenalty: PenaltyCode | null; signal: Car["signal"] };
export async function createGame(host: HTMLElement, level: Level, events: GameEvents): Promise<Game>; // Game = { restart(): void; destroy(): void }
```

- `world-view`: vẽ một lần lúc dựng: mặt đường, vạch làn (đứt, liền), vạch dừng, lề, vạch đi bộ, vùng giao hàng. Biển là hình vẽ đơn giản có chữ (giới hạn tốc độ, cấm vào, nhường đường, cấm dừng đỗ), luôn thẳng đứng theo màn hình.
- `vehicles-view`: xe người chơi, đèn xi nhan nhấp nháy, xe khác, người đi bộ, đèn tín hiệu theo `lightAt`, nhãn tốc độ cạnh xe bằng `BitmapText`.
- `guide-view`: vạch dẫn dọc `level.guide`; mũi tên vàng ở lối ra đang chọn, các lối khác mờ.
- `camera`: xe ở 1/4 màn hình tính từ đáy, hướng xe luôn lên trên; góc quay bám theo `heading` với hằng thời gian 0,5 giây; tỉ lệ sao cho thấy 110 m phía trước.
- `onHud` chỉ được gọi khi một giá trị hiển thị đổi (tốc độ làm tròn về km/h, giây làm tròn xuống).
- Phím R gọi `restart()`. Esc dừng và chạy lại ticker.

- [ ] **Bước 1: viết test** `geometry.spec.ts`

```ts
const line: [number, number][] = [[0, 0], [0, 100_000]];
expect(pointAt(line, 25)).toMatchObject({ x: 0, y: 25 });
expect(pointAt(line, 25).heading).toBeCloseTo(Math.PI / 2);
expect(pointAt(line, 500)).toMatchObject({ x: 0, y: 100 });                 // kẹp ở cuối
```

- [ ] **Bước 2 → 4:** đỏ, viết, xanh.
- [ ] **Bước 5:** `bun run typecheck && bun run lint && bun run test`, rồi `bun run dev` và nhìn tận mắt: đường, xe, vạch dẫn hiện đúng; xe chạy khi giữ W.
- [ ] **Bước 6:** `git commit -m "feat(render): draw the level, vehicles and guide with a following camera"`

### Task 14: Màn hình chơi và kết quả

Đọc skill `game-ui-ux` và `web-game-playtest` trước.

**Files:** sửa `src/features/play/game-stage.tsx`, `src/styles/stage.css`, `e2e/smoke.e2e.ts`; tạo `src/features/play/hud.tsx`, `result-panel.tsx`, `penalty-text.ts`, `src/styles/hud.css`, `e2e/delivery.e2e.ts`.

- HUD (DOM): đồng hồ, tổng giây phạt, và dòng báo lỗi vừa mắc trong 3 giây (tên lỗi tiếng Việt lấy từ `penalty-text.ts`).
- Bảng kết quả khi lượt kết thúc: trạng thái, thời gian, từng lỗi kèm số giây, tổng, số sao, nút "Chơi lại" (cũng là phím R). `data-testid`: `hud-speed`, `hud-time`, `hud-penalty`, `result-status`, `result-total`.
- Mỗi lượt kết thúc: replay được lưu vào `window.__lastReplay` để lấy ra khi cần (bản dev).

- [ ] **Bước 1: viết test** `e2e/delivery.e2e.ts`

```ts
await page.goto("/");
await expect(page.getByTestId("hud-speed")).toHaveText("0");
await page.keyboard.down("KeyW");
await expect(page.getByTestId("hud-speed")).not.toHaveText("0");            // trước → nhấn → sau
await page.keyboard.up("KeyW");
await page.keyboard.press("KeyR");
await expect(page.getByTestId("hud-speed")).toHaveText("0");                // chơi lại về đầu
// chạy thẳng không xi nhan ra khỏi lề → có giây phạt
await page.keyboard.down("KeyW"); await page.keyboard.press("KeyA");
await expect(page.getByTestId("hud-penalty")).toHaveText("3");
expect(errors).toEqual([]);
```

- [ ] **Bước 2:** `bun run test:e2e` → đỏ.
- [ ] **Bước 3:** viết giao diện; sửa `smoke.e2e.ts` cho khớp màn hình mới.
- [ ] **Bước 4:** `bun run test:e2e` → xanh trên Chromium và Firefox.
- [ ] **Bước 5:** `git commit -m "feat(play): add the hud and the result panel"`

### Task 15: Replay mẫu và kiểm tra chéo engine

**Files:** tạo `src/game/sim/replays/test-town-clean.json`, `test-town-clean.expected.json`, `test-town-reckless.json`, `src/game/sim/replays/replays.spec.ts`, `src/app/dev/parity/page.tsx`, `src/features/dev/parity-check.tsx`, `e2e/parity.e2e.ts`; sửa `CLAUDE.md` (mục structure, lệnh `levels:build`, `SIM_VERSION` đã có).

- `test-town-clean.json`: một lượt giao tới nơi, không lỗi nào. Viết bằng kịch bản `[bước, lệnh, kiểu]`, chạy `drive` và chỉnh dần cho tới khi đạt; hoặc lấy từ `window.__lastReplay` sau một lượt chơi tay sạch.
- `test-town-reckless.json`: cùng tuyến nhưng vượt đèn đỏ ở trạm 4, không xi nhan, chạy quá tốc độ.
- `test-town-clean.expected.json`: `JSON.stringify` của trạng thái cuối.
- Trang `/dev/parity`: chạy `runReplay` với replay sạch trong trình duyệt, ghi `JSON.stringify` của trạng thái cuối vào `<pre data-testid="final-state">`.

- [ ] **Bước 1: viết test**

```ts
// replays.spec.ts
const end = runReplay(town, clean);
expect(end.status).toBe("delivered");
expect(end.penalties).toEqual([]);
expect(scoreRun(town, end).stars).toBe(3);
expect(JSON.stringify(end)).toBe(JSON.stringify(expected));                 // đổi hành vi sim → đỏ → tăng SIM_VERSION
const wild = runReplay(town, reckless);
expect(wild.status).toBe("delivered");
expect(scoreRun(town, wild).totalMs).toBeGreaterThan(scoreRun(town, end).totalMs); // chạy ẩu không có lợi
// parity.e2e.ts (chạy trên mọi project của Playwright)
await page.goto("/dev/parity");
await expect(page.getByTestId("final-state")).toHaveText(JSON.stringify(expected));
```

- [ ] **Bước 2:** chạy → đỏ.
- [ ] **Bước 3:** viết hai replay, sinh file `expected`, viết trang parity.
- [ ] **Bước 4:** `bun run test` và `bun run test:e2e` → xanh trên Node, Chromium, Firefox.
- [ ] **Bước 5:** chơi tay một lượt trọn thị trấn theo skill `web-game-playtest`; ghi lại chỗ nào khó chịu vào mục 11 của `docs/game-design.md`.
- [ ] **Bước 6:** `git commit -m "test(sim): pin sample replays and check them in every engine"`

## Sau plan này

Các câu hỏi chơi thử ở mục 11 của thiết kế trả lời được sau Task 15. Bước 4 và 5 của `v1-plan.md` (chương 1, server và leaderboard) cần plan riêng.

### Chạy thử các bước CI ở cỡ máy runner (2027-01-02)

CI chưa từng chạy trên nhánh này (workflow chỉ chạy khi push lên `main` hoặc có PR). Một agent chạy lại từng bước ở 4 CPU (`taskset -c 0-3`):

- Qua hết các bước chạy được: cài đặt, typecheck, lint, prettier; bộ test 202 file, 1958 qua, 5 trượt có chủ đích trong 329 s (2 CPU: 657 s, vẫn qua); `levels:build`, `replays:build`, `assets:build` không lệch; e2e 42 qua với 2 worker.
- Sửa ba chỗ, không đụng điều kiện kiểm nào: `022bce7` thời hạn e2e đối chiếu lượt chạy mẫu (Firefox cần 16–17 s so với hạn 15 s khi máy bận), `ed40113` thời hạn e2e cảnh báo làn 180 s → 300 s, `932a27d` thời hạn job CI 20 → 40 phút.
- Chưa kiểm được nếu không có một lượt CI thật: WebKit (21 test), bước `supabase db start` + `db:types`, bước cài trình duyệt Playwright, build khi không có `.env.local`, tổng thời gian job.
- Để chủ dự án quyết: bộ test có thể mất 7–11 phút trên runner; các lựa chọn là tách workflow thành hai job song song, chia Vitest thành hai phần, hoặc đưa các họ test quét thị trấn sang job chạy đêm.
- Người điều phối chạy lại ở `932a27d`: typecheck, lint, prettier sạch; e2e 42 qua (bộ test không đổi so với `13d48fe`).

### Mô phỏng nhanh hơn, hành vi không đổi (2027-01-02)

- `1b2d5d5` (`SIM_VERSION` giữ 25): xe khác tìm xe phía trước trong danh sách các xe ở nút giao phía trước thay vì quét mọi xe (`sim/traffic.ts`, `sim/npc-lanes.ts`). Danh sách giữ thứ tự chỉ số tăng dần nên phép tính và thứ tự xét không đổi.
- Số đo của agent: mỗi bước 77,9 → 44,5 µs (thị trấn đứng yên), lượt lái đúng luật 59,9 → 39,0 µs; `bun run test` khoảng 145–153 s → 112 s, ở 4 CPU 325,5 → 251,1 s.
- Bằng chứng không đổi hành vi: 193 lượt (3 lượt chạy mẫu, 8 kiểu người lái × 21 ca lệch, người chơi đứng yên × 21 ca, thị trấn có xe con), 1.772.178 bước, băm trạng thái sau mỗi bước trùng khớp hết; kiểm chéo tạm thời 82.696.283 lần tra, 0 lệch.
- Còn hở: dòng "xếp lại xe vừa di chuyển trong cùng bước" chưa có test ghim (bỏ dòng đó thì vết không đổi trên 193 lượt; chỉ phép kiểm chéo bắt được, và nó không nằm trong repo).
- Người điều phối tự chạy lại ở `1b2d5d5`: typecheck, lint, prettier sạch; 205 file, 1971 test qua, 5 trượt có chủ đích, 106 s; `replays:build` không lệch; e2e 44 qua.
- Bước kế nếu muốn nhanh nữa (cần plan, đụng 4 file): `shut` chiếm 18–22% lượt chạy; ước lượng chưa đo thêm 8–10% thời gian bộ test.

### Ghim và soát bản tăng tốc (2027-01-02)

- `734589f`: `moveTraffic` nhận tham số tuỳ chọn thứ năm để người gọi xem từng lần tra xe phía trước (`step` không truyền; vết 193 lượt vẫn trùng `base.txt`, giá mỗi bước không đổi). `06cd745`: 15 test ở `sim/traffic-lookup*.spec.ts` so từng lần tra với quét toàn bộ — cả lượt lái đúng luật (7.811 bước, 340.269 lần tra), 30 s thị trấn có xe con, 10 ca dựng tay, 3 ca dự phòng.
- Đột biến: bỏ xếp lại sau khi di chuyển, chỉ xếp theo nút giao phía trước, không xếp xe trong nút giao, bỏ các điều kiện dự phòng, không xếp xe người chơi, danh sách rỗng khi đổi làn — đều đỏ. Thứ tự danh sách không ghim vì không ảnh hưởng kết quả.
- Soát: không tìm thấy trạng thái nào danh sách bỏ sót xe phía trước (vòng xuyến 32.452 lần tra, 0 lệch). Rác mỗi bước giảm từ khoảng 275 kB xuống 147 kB.
- Còn lại: `traffic.ts` 249 dòng, sát giới hạn; phần chèn có sắp xếp trong `listed` là việc thừa.
- Người điều phối tự chạy lại ở `06cd745`: typecheck, lint, prettier sạch; 208 file, 1986 test qua, 5 trượt có chủ đích, 108 s; `replays:build` không lệch; e2e 44 qua.

### Dọn phần danh sách tra xe phía trước (2027-01-02)

- `c98643a`: danh sách xe theo nút giao chuyển sang `sim/traffic-near.ts` (69 dòng); `traffic.ts` 249 → 202 dòng. `f4fe128`: thêm vào cuối danh sách thay vì chèn có sắp xếp (thứ tự chỉ chọn tốc độ của xe thắng khi cách đều, giá trị mà `gapAhead` bỏ đi; vết 193 lượt trùng khớp kể cả khi đảo ngược danh sách). `9a85466`: 12 test trực tiếp ở `sim/traffic-near.spec.ts`.
- Người điều phối tự chạy lại ở `9a85466`: typecheck, lint, prettier sạch; 209 file, 1998 test qua, 5 trượt có chủ đích, 105 s; `replays:build` không lệch; e2e 44 qua. `SIM_VERSION` 25.

### Chủ dự án duyệt (2027-01-02)

"Duyệt hết" trước bảng các việc chờ quyết. Phần thuộc plan này, theo cách hiểu của người điều phối: mở PR nháp để có một lượt CI thật; thời gian CI thì tách workflow thành hai job song song sau khi có số đo thật (không bỏ test nào); lỗ cảnh báo 10–16 m ở lối ra làn trong của vòng xuyến được sửa. Plan "đi làn phải" và âm thanh: xem quyết định ghi ở hai plan đó.

### Lượt CI thật đầu tiên (2027-01-02, PR nháp số 1, lượt 53243352997)

- Tổng 12 phút 52 giây (thời hạn job 40 phút). Bộ test 5 phút 5 giây; bước kiểu dữ liệu Supabase 1 phút, qua; cài trình duyệt 35 giây; e2e 5 phút 41 giây.
- Qua: cài đặt, typecheck, lint, prettier, bộ test, màn / lượt chạy mẫu / asset / kiểu dữ liệu không lệch. WebKit chạy được.
- e2e: 61 qua, 1 chập chờn (WebKit, `delivery.e2e.ts:85`, qua khi thử lại), 4 trượt — cả bốn là test âm thanh trên Firefox (`sound-board.e2e.ts:83`, `:112`, `:125`, `sound-gate.e2e.ts:8`): sau khi bấm phím trạng thái vẫn là "bấm phím bất kỳ để bật", tức `AudioContext` của Firefox không chạy trên máy không có thiết bị âm thanh. Chromium và WebKit qua. Đã giao agent âm thanh tìm nguyên nhân và sửa.
- Với 13 phút một lượt, chưa cần tách workflow thành hai job.

### Chơi thử trên trình duyệt (2027-01-02, ở `50f1d96`, Chrome 159 và Firefox 162)

Agent chỉ đọc, skill `web-game-playtest`. Lượt đúng luật về đích ở cả hai trình duyệt (0 phạt, 126,2 s, 3 sao); không lỗi console. Ảnh và kịch bản: `/tmp/claude-1000/s/210277610991/scratchpad/playtest/`.

- Nặng: trên Firefox mọi hình SVG bị bóp dẹt (xe rộng khoảng 5 px) vì file dựng trong `public/assets/` có `viewBox` mà thiếu `width`/`height`. Đã giao sửa ở bước dựng asset kèm test.
- Vượt đèn đỏ +30 s nhưng chỉ hiện thông báo "Không xi nhan +3": hai lỗi cùng bước thì chỉ lỗi sau có thông báo.
- Lối ra làn trong vòng xuyến: phạt +30 s vì xe ngoài màn hình phía sau (16,2 m), mũi tên phải đang trống; khó gặp (901 lượt thử không dính, phải đứng 9,6 s ở lối ra).
- Phút đầu: giữ W thì xe dừng ở cuối chỗ đỗ, không có chỉ dẫn xi nhan rồi nhập làn; đồng hồ chạy từ lúc tải trang.
- Mũi tên phải báo trống khi còn xe bên cạnh ở chỗ vạch liền bắt đầu; thưởng xi nhan vòng xuyến trả cả lúc vào và lúc ra (−4 s, bản thiết kế ghi −2 s); biển rẽ ghi "Lối ra 3 · NGAY" 5,9 s từ lúc còn qua lối ra 2; lúc quay đầu màn hình gần như trống; màn dọc 390×844 bảng phím che HUD; người đi bộ khoảng 12 px.
- Mũi tên cảnh báo mới: ba đợt bật trong lượt đúng luật (2,9 / 3,8 / 4,9 s), không nhấp nháy, xe gây cảnh báo luôn trên màn hình nhưng ở hai đợt cách khoảng 300 px phía trước.
- Chưa kết luận: nhịp khung hình (máy bận lúc đo); xe khác đổi làn (không xảy ra); mất tiêu điểm và ẩn tab thật; WebKit.

### Sửa hình bị bóp dẹt trên Firefox (2027-01-02)

- Nguyên nhân đã đo: SVG dựng trong `public/assets/` có `viewBox` mà không có `width`/`height`; Firefox vẽ SVG không kích thước vào chỉ một phần khung (xe 214×450: phần có mực rộng 52 px thay vì 214). Bộ nạp và kích thước theo mét không sai.
- `8e1ed8e`: bước dựng asset ghi `width`/`height` bằng `viewBox` lên mọi SVG (`scripts/asset-dimensions.ts`), 67 file dựng lại, 10 test đơn vị. `ea9ed63`: e2e `sprite-shape.e2e.ts` đo tỉ lệ thân xe người chơi trên ảnh chụp (bản trước sửa: Firefox trượt 3/3; sau sửa 20/20 ở hai trình duyệt).
- Chrome không trùng từng điểm ảnh nhưng nhìn như cũ (168–436 điểm ảnh lệch tối đa 5/255 ở mép hình).
- Ghi nhận, không sửa: "WebGL context was lost" trên Firefox là PixiJS tự huỷ một context thử lúc khởi tạo; 10 cảnh báo phông `.woff2` nạp trước mà chưa dùng đến từ cấu hình phông ở `layout.tsx`.
- Người điều phối: xem ảnh trước/sau của Firefox ở vòng xuyến (xe và biển hết dẹt); chạy lại ở `ea9ed63` trong worktree sạch: typecheck, lint, prettier sạch; 212 file, 2024 test qua, 5 trượt có chủ đích; `assets:build` và `replays:build` không lệch. e2e là số của agent (58 qua), người điều phối chưa tự chạy ở commit này.
