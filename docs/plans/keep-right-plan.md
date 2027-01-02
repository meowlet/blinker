# Plan: đi làn phải trên đường nhiều làn

> Làm theo kiểu subagent như `core-gameplay-plan.md`: mỗi task một agent làm, một agent khác soát (chỉ đọc), sửa xong mới sang task kế. Các bước dùng ô `- [ ]`. **Chưa task nào được bắt đầu trước khi chủ dự án duyệt bảng quyết định bên dưới.** Plan này chỉ đo và bày phương án; nó không quyết thay chủ dự án.

**Mục tiêu:** bớt "nhàn" từ vòng xuyến trở đi bằng cách cho làn phải một lý do để đi, để dòng xe tải 40 km/h sẵn có thành thứ người chơi phải xử lý.

**Kết luận đo được, nói thẳng:** chỉ đổi dẫn đường sang "đi làn phải" thì **không đổi được gì đáng kể**. Người cứ nằm làn trái như hôm nay vẫn về nhanh hơn người đi làn phải có vượt ở cả 21/21 ca lệch (2,1 / 8,2 / 21,8 s: nhỏ nhất / trung bình / lớn nhất), không bị phạt, và luật Việt Nam không cho phạt người đó. Số quyết định bắt buộc không tăng ở phương án nào (1,1–1,5 so với đích 3). Thứ "đi làn phải" mua được là **có xe phía trước trong làn mình** (cao tốc 0% → 35–57%, khúc cua 0% → 37–96%) và hai lần đổi làn bắt buộc nếu mặt đường đòi làn phải.

**Cách làm đề xuất:** để **mũi tên làn trên mặt đường** đòi làn phải ở cuối khúc cua (dữ liệu màn, không đổi `sim`), thêm gợi ý làn trên HUD, không thêm mức phạt. Chi tiết ở "Đề xuất".

**Công nghệ:** như hiện có; không thêm package. `SIM_VERSION` giữ 23 trong mọi task của plan này.

**Bản thiết kế:** `docs/game-design.md` (mục 5 mức phạt, 6 hiển thị, 9 luật, 13.3 thị trấn thử). Nguồn gốc: `docs/plans/npc-lane-change-plan.md` (đoạn "Phát hiện gốc"), `docs/plans/game-pace-plan.md` (các lượt soát). Task nào đổi bản thiết kế thì sửa tại chỗ, đúng mục, bằng skill `game-docs`.

## Quyết định cần duyệt trước khi làm

| Mã | Context | Note |
|---|---|---|
| KR-1 | Có phạt người chơi nằm làn trái khi làn phải trống không | Luật không cấm (xem "Luật"): chỉ xe **chạy chậm hơn** mới phải về bên phải. Đề xuất: **không phạt**. Duyệt? |
| KR-2 | Chọn phương án nào trong (a)–(e) ở mục "Phương án" | Đề xuất (d) + (a): mũi tên làn ở cuối khúc cua và gợi ý làn trên HUD. Chọn khác thì Task 3–5 đổi theo |
| KR-3 | Mũi tên làn cuối khúc cua (`bend`): làn trái hiện được rẽ phải, rẽ trái, quay đầu; làn phải chỉ rẽ phải | Đổi làn trái thành chỉ rẽ trái và quay đầu. Khi đó tuyến của người chơi cần làn phải ở N9 rồi làn trái ở N10. Duyệt? |
| KR-4 | Nhịp dòng xe tải làn phải: 8 s một xe (hôm nay) hay 12 s | 8 s: nhiều xe phía trước hơn nhưng lượt đúng luật chậm 5,6–7,9 s và vỡ bốn bảo đảm. 12 s: thời gian như hôm nay, còn trống 8 chỗ dưới trần 55, nhưng sàn "trong khung" của cao tốc tụt 0,86 → 0,81. Bảng so ở mục "Phương án (d)". Chọn một |
| KR-5 | Các ngưỡng test phải đổi nếu KR-3 được duyệt | Với 8 s: mốc giao 170 → 190 s; khoảng 120–140 s và độ lệch 12 s của `test-town-meetings-sweep`; giới hạn 7 s và "bị phạt ở ít nhất 4 ca" của `test-town-yield`. Với 12 s: sàn 0,85 của cao tốc; "ít nhất 4 ca"; khoảng 120–140 s cho người lái không vượt (đo 142,3). Plan không tự nới: duyệt từng số |
| KR-6 | Đích "ít nhất 3 quyết định bắt buộc mỗi lượt" (Q8 của plan đổi làn) | Không phương án nào đo được vượt 1,5. Ba lựa chọn: giữ dạng `it.fails`; bỏ đích cho thị trấn này; thay bằng thước khác (ví dụ số lần đổi làn tuyến đòi: 5 → 7). Chọn một |
| KR-7 | Gợi ý làn trên HUD (chưa có; hôm nay HUD không nói nên đi làn nào, "làn dẫn đường bên trái" chỉ là của người lái mẫu trong test) | Thêm một dòng hình các làn, làn cần đi sáng lên, trong 150 m trước lối rẽ. Rủi ro: thêm một thứ để nhìn cạnh biển rẽ. Duyệt, hoặc chỉ dựa vào mũi tên mặt đường? |
| KR-8 | Mức phạt sai làn `WRONG_LANE` (+3 s) khi KR-3 có hiệu lực với xe tải 8 s | Người rẽ phải từ làn trái ở N9 được 130,3 điểm, tốt hơn người đi đúng làn (132,9 có vượt; 135,2 không vượt): phạm luật thắng người lái mẫu, trái quy tắc cân bằng. Với 12 s chưa đo. Tăng mức phạt hay chọn 12 s? |
| KR-9 | Dòng xe nhanh ở làn trái (phương án c) | Vào qua vòng xuyến: đỉnh 61 xe (trần 55). Sinh thẳng trên cao tốc: đỉnh 54 nhưng một xe đứng 42,2 s (ngưỡng 40) và chỉ tạo 2 lần "chọn khe" trong 21 lượt. Đề xuất: hoãn tới sau Task 6 của plan đổi làn. Duyệt hoãn, hay nâng trần? |

## Ràng buộc chung

- `src/game/sim/` thuần, số nguyên, tái lập từng bit. Plan này không đổi hành vi `sim`: `SIM_VERSION` giữ 23. Task nào lỡ phải đổi `sim` thì dừng và báo.
- Bản đồ sửa ở `src/game/levels/src/`, dựng bằng `bun run levels:build` rồi `bun run replays:build` trong cùng commit; không sửa tay JSON.
- Không nới ngưỡng test nào ngoài những số chủ dự án duyệt ở KR-5 và KR-8. Đích chưa đạt để dạng `it.fails`.
- Mọi khẳng định "đúng luật" chạy trên cả `LAWFUL` và `PASSING`.
- File dưới khoảng 250 dòng: `sim/testing-pilot.ts` (239) không nhận thêm code.
- Test viết trước, thấy đỏ rồi mới viết code. Commit một dòng, theo đường dẫn. Phần React gọi skill `vercel-react-best-practices`, HUD gọi `game-ui-ux`; xong phần người chơi thấy được thì `web-game-playtest`; e2e gọi `playwright-best-practices`.
- Không bịa số: số trong plan lấy từ các lần đo ở mục "Số đo"; số mới ghi vào "Tiến độ".

## Luật

Đọc ngày 2027-01-02. Ba văn bản đầu đọc từ bản gốc (PDF có chữ ký); đoạn trích Nghị định 168 lấy từ bản quét có nhận dạng chữ, đã sửa dấu lỗi rõ ràng, không đổi từ nào.

| Văn bản | Nguồn đã đọc |
|---|---|
| Luật Trật tự, an toàn giao thông đường bộ 36/2024/QH15, bản hợp nhất 55/VBHN-VPQH ngày 23/3/2026 | `https://datafiles.chinhphu.vn/cpp/files/vbpq/2026/3/55-vbhn-vpqh.pdf` |
| Nghị định 168/2024/NĐ-CP (xử phạt), bản ký, đăng trên cổng một tỉnh | `https://storage-vnportal.vnpt.vn/gov-tha/6443/FileQuanTriTinTuc/NĐ So 168_2024 XU PHAT VPHC GTĐB638714994106201900.pdf` |
| Nghị định 238/2026/NĐ-CP ngày 26/6/2026 (sửa Nghị định 168, hiệu lực 15/8/2026), Công báo số 391 | `https://congbaocdn.chinhphu.vn/180507251028987904/2026/7/13/469913-1783914973_v1_1783915444_signed.pdf` |

Luật, trích nguyên văn:

- Điều 10 khoản 1: "Người tham gia giao thông đường bộ phải đi bên phải theo chiều đi của mình, đi đúng làn đường, phần đường quy định, chấp hành báo hiệu đường bộ và các quy tắc giao thông đường bộ khác."
- Điều 13 khoản 1: "Phương tiện tham gia giao thông đường bộ di chuyển với tốc độ thấp hơn phải đi về bên phải theo chiều đi của mình."
- Điều 13 khoản 2: "Trên đường có nhiều làn đường cho xe đi cùng chiều được phân biệt bằng vạch kẻ phân làn đường, người điều khiển phương tiện tham gia giao thông đường bộ phải cho xe đi trong một làn đường và chỉ được chuyển làn đường ở những nơi cho phép; mỗi lần chuyển làn đường chỉ được phép chuyển sang một làn đường liền kề; khi chuyển làn đường phải có tín hiệu báo trước; phải quan sát bảo đảm khoảng cách an toàn với xe phía trước, phía sau và hai bên mới được chuyển làn."
- Điều 13 khoản 3: "Trên một chiều đường có vạch kẻ phân làn đường, xe thô sơ phải đi trên làn đường bên phải trong cùng, xe cơ giới, xe máy chuyên dùng đi trên làn đường bên trái."
- Điều 14 khoản 1, đoạn 2: "Trên đường có từ hai làn đường dành cho xe cơ giới cùng chiều trở lên được phân biệt bằng vạch kẻ đường, xe đi phía sau di chuyển lên trước xe phía trước thì áp dụng quy tắc sử dụng làn đường quy định tại Điều 13 của Luật này."
- Điều 15 khoản 2 (phần về làn): trước khi chuyển hướng phải "...chuyển dần sang làn gần nhất với hướng rẽ."

Nghị định 168/2024, Điều 6 (ô tô):

| Điểm | Mức phạt (đồng) | Nội dung |
|---|---|---|
| khoản 2 điểm a | 600.000–800.000 | "Chuyển làn đường không đúng nơi cho phép hoặc không có tín hiệu báo trước hoặc chuyển làn đường không đúng quy định "mỗi lần chuyển làn đường chỉ được phép chuyển sang một làn đường liền kề"..." Nghị định 238/2026 Điều 19 khoản 2 thêm: "hoặc chuyển làn đường không bảo đảm khoảng cách an toàn với xe phía trước, xe phía sau, xe hai bên" |
| khoản 3 điểm p | 800.000–1.000.000 | "Điều khiển xe chạy tốc độ thấp hơn các xe khác đi cùng chiều mà không đi về làn đường bên phải chiều đi của mình, trừ trường hợp các xe khác đi cùng chiều chạy quá tốc độ quy định." |
| khoản 5 điểm b | 4.000.000–6.000.000, trừ 2 điểm | "Điều khiển xe không đi bên phải theo chiều đi của mình; đi không đúng phần đường hoặc làn đường quy định (làn cùng chiều hoặc làn ngược chiều)..." |

Đọc ra cho game:

- **Không có điều nào buộc ô tô chạy đúng giới hạn phải về làn phải khi làn phải trống.** Nghĩa vụ về bên phải (Điều 13 khoản 1) và mức phạt của nó (khoản 3 điểm p) chỉ áp cho xe **chậm hơn** xe cùng chiều, và mức phạt mất hiệu lực khi các xe kia chạy quá tốc độ. Người chơi chạy đúng giới hạn thì chỉ có thể "chậm hơn" xe đang quá tốc độ, tức không bị bắt lỗi. Phương án (b) như đề bài nêu ("phạt khi nằm làn trái mà làn phải trống N giây") **không có cơ sở luật**, và trái quyết định đã chốt "không phạt điều luật không cấm".
- Thứ luật có phạt: chạy chậm hơn xe cùng chiều mà không về làn phải. Game chỉ dùng được khi có xe khác nhanh hơn người chơi ở làn trái, tức cần phương án (c) trước.
- Đi làn phải để rẽ phải thì luật đỡ thẳng: Điều 15 khoản 2 và mũi tên làn (đi sai là "không đúng làn đường quy định", game đã có `WRONG_LANE`).
- Đi lên trước xe khác bằng làn nào trên đường hai làn cùng chiều cũng không phải "vượt xe" (đã ghi ở plan đổi làn, Q1).

## Số đo

Đo bằng probe, không đổi `src/`: `/tmp/claude-1000/s/210277610991/scratchpad/keep-right/` (`lib.ts`, `one.ts`, `levels.ts`, `peak.ts`, `dens.ts`; kết quả ở `out/` và `bold/`). Mỗi dòng là 21 lượt, dòng xe lệch từ −10 tới +10 s, ở `8784aaf` (`SIM_VERSION` 23). Ba số cách nhau bằng dấu gạch chéo là nhỏ nhất / trung bình / lớn nhất.

Người lái trong probe (dựng bằng `jumpsQueueOn` đổi theo vị trí xe, không sửa người lái mẫu):

| Tên | Cách lái |
|---|---|
| Trái, bám | `LAWFUL` hôm nay: sang làn trái ngay đầu cao tốc và ở đó tới N10 |
| Trái, vượt | `PASSING` hôm nay |
| Phải muộn | làn phải ngoài cùng còn hợp lệ trên từng đoạn; chỉ sang trái 100 m trước vạch liền khi lối rẽ của **đoạn đó** cần; vào `major-w` ở làn phải rồi mới sang trái |
| Phải sớm | như trên, nhưng sang trái ngay trên khúc cua (từ mét 49) để vào `major-w` sẵn ở làn trái |

Mỗi kiểu "phải" đo hai lần: có vượt (`PASSING`) và không bao giờ vượt (`LAWFUL`).

### Thị trấn hôm nay, chỉ đổi cách lái

| Số đo | Trái (hôm nay) | Phải muộn, vượt | Phải muộn, không vượt | Phải sớm, vượt | Phải sớm, không vượt |
|---|---|---|---|---|---|
| Thời gian lượt (s) | 129,2 / 131,3 / 135,3 | 133,1 / 139,5 / 154,6 | 135,0 / 143,3 / 154,6 | 132,3 / 138,7 / 149,9 | 135,7 / 142,4 / 149,9 |
| Chậm hơn "trái" (s) | — | 2,1 / 8,2 / 21,8 | 2,1 / 12,0 / 21,8 | 2,2 / 7,4 / 17,1 | 2,2 / 11,1 / 19,3 |
| Độ lệch chuẩn / khoảng (s) | 1,9 / 6,1 | 5,8 / 21,5 | 5,1 / 19,6 | 4,8 / 17,5 | 4,1 / 14,2 |
| Quyết định bắt buộc mỗi lượt | 1,0 / 1,2 / 2,0 | 1,0 / 1,4 / 3,0 | 0 / 0,6 / 3,0 | 1,0 / 1,2 / 2,0 | 0 / 0,4 / 2,0 |
| Lần vượt trên cao tốc mỗi lượt | 0 | 0 / 0,2 / 1 | 0 | 0 / 0,2 / 1 | 0 |
| Lần vượt trên đại lộ mỗi lượt | 0 (đã ở làn trái) | 0 / 0,9 / 1 | 0 | 0 / 0,9 / 1 | 0 |
| Không nhường: lợi không phạt lớn nhất (s) | 6,22 (so với bám), 3,42 (so với vượt) | 13,53 (2 ca trên 7 s) | 12,23 (4 ca) | 13,00 (2 ca) | 11,97 (4 ca) |
| Không nhường: số ca bị phạt trên 21 | 4 (bám), 3 (vượt) | 0 | 0 | 2 | 2 |
| Đổi làn lúc mũi tên đang cảnh báo | 2 (bám), 0 (vượt) | 0 | 2 | 0 | 0 |

Phần thời gian có xe phía trước trong 40 m, cùng làn (% nhỏ nhất / trung bình / lớn nhất):

| Chặng | Trái, vượt | Phải muộn, vượt | Phải muộn, không vượt | Phải sớm, vượt | Phải sớm, không vượt |
|---|---|---|---|---|---|
| depot | 58 / 58 / 58 | như trái | như trái | như trái | như trái |
| avenue | 10 / 18 / 66 | 10 / 18 / 64 | 55 / 60 / 76 | 10 / 18 / 64 | 55 / 60 / 76 |
| merge | 0 / 16 / 90 | 0 / 15 / 83 | 0 / 24 / 86 | 0 / 15 / 83 | 0 / 24 / 86 |
| ring | 0 / 7 / 25 | 0 / 7 / 25 | 0 / 7 / 23 | 0 / 7 / 25 | 0 / 7 / 23 |
| highway | 0 / 0 / 0 | 0 / 35 / 73 | 0 / 52 / 85 | 0 / 35 / 73 | 0 / 52 / 85 |
| bend | 0 / 0 / 0 | 13 / 87 / 97 | 0 / 92 / 96 | 0 / 37 / 44 | 0 / 42 / 44 |
| major-w | 0 / 0 / 0 | 15 / 26 / 90 | 0 / 25 / 90 | 0 / 0 / 0 | 0 / 0 / 0 |
| delivery | 0 / 0 / 6 | 0 / 1 / 13 | 0 / 1 / 13 | 0 / 0 / 0 | 0 / 0 / 0 |

Đọc bảng:

- **Người nằm làn trái vẫn nhanh nhất, ở cả 21/21 ca, không bị phạt.** Không có gì bắt làn trái trả giá thì "đi làn phải" chỉ là lời khuyên làm người nghe theo chậm đi 7–12 s.
- **Không quyết định thì mất ít**: người đi làn phải không bao giờ vượt chậm hơn người có vượt 3,8 s (phải muộn) và 3,7 s (phải sớm) trung bình, nhiều nhất 12,9 s, và chỉ chậm hơn ở 9/21 ca. Lý do: người lái biết vượt chỉ vượt được 0,2 lần mỗi lượt trên cao tốc. Nó cần khoảng 237 m vạch đứt còn lại để vượt một xe tải 40 km/h (tính từ `roadToGain` trong `sim/testing-pass.ts`), mà cao tốc chỉ có 326 m ở 80 km/h và 356 m vạch đứt; trên khúc cua 50 km/h thì không vượt nổi xe 40 km/h. Gặp xe tải sau khoảng mét 120 là bám nó tới N9.
- Người lái vượt bạo hơn (chạy trong worktree riêng, khoảng trống hai bên 25 → 12 m, chỗ lùi về 30 → 12 m): 132,3 / 136,0 / 141,6 s, vượt 0,5 lần mỗi lượt trên cao tốc, quyết định bắt buộc 1,1–1,2. Vẫn chậm hơn "trái" 4,7 s trung bình.
- **Quyết định bắt buộc không tăng** (đích 3). Thước đo này chỉ tính "bị giữ chân mà làn bên có xe" và "chờ nhường"; làn trái trống thì không bao giờ phải chọn khe.
- Xe tải 8 s một xe cách nhau 89 m: vượt xong một xe là gặp xe kế, nên "vượt" thực tế là sang trái một lần rồi ở đó, đúng thứ người lái hôm nay làm ngay đầu cao tốc.
- Đỉnh số xe không đổi (dòng xe giữ nguyên): 53 khi xe người chơi đỗ ở lề (11 độ lệch, cách đo của `traffic-town.spec.ts`; `game-design.md` ghi 54), 48 trong lúc chạy.

### Nếu người lái mẫu chuyển sang "đi làn phải" mà không đổi gì khác

Bảo đảm sẽ đỏ (`LAWFUL` = không vượt, `PASSING` = có vượt):

| Spec | Khẳng định | Hôm nay | Sau khi đổi |
|---|---|---|---|
| `test-town-pace.spec.ts` | mốc giao = lượt đúng luật + 28 + 10, làm tròn lên 10 | 130,2 → 170 | 145,8 hoặc 145,9 → **190** |
| `test-town-meetings-sweep.spec.ts` | 120–140 s ở mọi ca, lệch nhau dưới 12 s | 129,2–135,3; 6,1 | tới **154,6** (muộn) / **149,9** (sớm); lệch **19,6 / 14,2** |
| `test-town-yield.spec.ts` | người không nhường lợi không quá 7 s khi không bị phạt | 6,22 | **12,23 / 11,97** |
| `test-town-yield.spec.ts` | bị phạt ở ít nhất 4 trên 21 ca | 4 | **0 / 2** |
| `test-town-density.spec.ts` | ba đích `it.fails` "xe phía trước ≥ 40%" ở highway, bend, major-w | 0 / 0 / 0 | highway 52%, bend 92% (muộn) / 42% (sớm) **đạt, phải gỡ `fails`**; major-w 25% / 0% chưa đạt |
| `sim/replays/replays.spec.ts` | ba lượt mẫu | — | phải dựng lại (người lái đổi), `SIM_VERSION` không đổi |

Không đỏ: `test-town-passing.spec.ts` (người vượt không về sau người bám quá 1 s; không đổi làn lúc cảnh báo). Chưa chạy: tám file quét 500 lượt, `test-town-combos`, `test-town-run`, `test-town-pace-shifts`, "vượt một xe tải ở mọi ca".

### Người nằm làn trái có bị "phạt oan" không, nếu có luật phạt kiểu (b)

Đếm số đoạn người lái **hôm nay** ở làn trái trong khi làn phải trống (không xe từ 25 m phía sau tới 4 giây chạy phía trước), không đang đổi làn, lối rẽ chưa cần làn trái:

| Chặng | Đoạn ≥ 3 s mỗi lượt | ≥ 5 s | ≥ 8 s | Dài nhất |
|---|---|---|---|---|
| highway | 0,90 | 0,57 | 0,29 | 11,2 s |
| bend | 0,29 | 0 | 0 | 3,5 s |
| delivery (trước chỗ quay đầu) | 1,00 | 1,00 | 0 | 7,3 s |

Với N = 5 s, người lái đúng luật hôm nay dính ở 57% số lượt trên cao tốc và 100% trên đường giao hàng, trong khi luật không coi đó là lỗi.

## Phương án

### (a) Chỉ dẫn đường, không phạt

- Đổi: hàm chọn làn dùng chung cho HUD và người lái mẫu (tách từ `lanesToTake` trong `sim/testing-route.ts`), một dòng gợi ý làn trên HUD (`hud.ts`, `features/play/`), người lái mẫu, ba replay, mốc giao.
- Số: cột "phải muộn" / "phải sớm" ở trên. Lượt đúng luật chậm 7–12 s, mốc giao 190 s, năm bảo đảm đổi.
- Rủi ro: người chơi nhận ra bỏ lời khuyên thì nhanh hơn 8 s mà không sao: gợi ý thành thứ dạy sai cách chơi tốt nhất. Thêm một thứ để nhìn trên HUD.
- Trần 55 xe: không đụng. Task 6 của plan đổi làn (xe khác về làn phải): không liên quan.
- Biến thể "thưởng thay vì phạt" (theo dòng "khuyến nghị thì thưởng" của bản thiết kế): phần thưởng phải lớn hơn 2,1–21,8 s tuỳ ca mới bù được, tức lớn và chênh nhau nhiều giữa các lượt. Chưa đo, không đề xuất.

### (b) Phạt khi nằm làn trái mà làn phải trống N giây

- **Luật không đỡ** (mục "Luật"). Chỉ phạt được "chạy chậm hơn xe cùng chiều mà không về làn phải" (khoản 3 điểm p).
- Nếu vẫn làm như đề bài: phạt oan người đúng luật ở 57–100% số lượt (bảng trên); kẽ hở mới: lách sang phải nửa giây để xoá đồng hồ rồi về trái.
- Biến thể đúng luật (b′): người chơi ở làn trái, chậm hơn giới hạn, có xe khác bị giữ chân phía sau N giây, làn phải trống. Cần xe nhanh ở làn trái (phương án c) thì mới có lúc xảy ra; người chạy đúng giới hạn không bao giờ dính. Đổi `sim/rules.ts`, mã phạt mới, `SIM_VERSION` 24, replay, mỗi mức phạt hai test. Chưa đo được vì chưa có (c).

### (c) Xe nhanh ở làn trái phía sau người chơi

- Đo với dòng xe 80 km/h làn trái, 12 s một xe, xe tải thưa 12 s:

| Số đo | Sinh thẳng ở đầu cao tốc | Vào qua `east6` và làn trong vòng xuyến |
|---|---|---|
| Đỉnh số xe (5 độ lệch, xe người chơi đỗ) | 54 | **61** (trần 55) |
| Đứng lâu nhất | **42,2 s** (ngưỡng 40 của `traffic-town.spec.ts`) | 38,0 s |
| Người nằm làn trái | 129,1 / 131,6 / 136,3 s: không đổi | chưa đo |
| Người đi làn phải có vượt (phải sớm) | 131,8 / 135,7 / 143,9 s | chưa đo |
| Quyết định bắt buộc | 1,0 / 1,3 / 3,0; "chọn khe trên cao tốc" 2 lần trong 21 lượt | chưa đo |

- **Người nằm làn trái không bị ảnh hưởng**: xe khác không bao giờ vượt quá giới hạn, không húc, không ép; người chơi chạy 80 thì xe 80 phía sau chỉ bám theo. (c) chỉ tạo việc cho người đi làn phải, và tạo rất ít.
- Rủi ro: xe sinh ở mét 5 của cao tốc có thể hiện ra trong khung hình (`test-town-view.spec.ts` chưa chạy với biến thể này); thêm dòng qua vòng xuyến vượt trần như ba lần thử trước.
- Task 6 của plan đổi làn: có nó thì xe nhanh về làn phải khi trống 240 bước (89 m ở 80 km/h), đúng bằng khoảng cách hai xe tải 8 s, nên chúng sẽ gần như ở lì làn trái; với xe tải 12 s (133 m) chúng sẽ đảo làn. Cần đo sau Task 6.

### (d) Đổi màn: lối rẽ kế tiếp cần làn nào, đoạn hai làn kết thúc ở đâu

Đổi mũi tên cuối khúc cua (KR-3): làn trái chỉ rẽ trái và quay đầu. Không cần đổi người lái mẫu: `lanesToTake` tự cho `highway` → [1], `bend` → [1], `major-w` → [0]. `validateLevel` qua với bản đồ thử.

| Số đo | Hôm nay | Mũi tên mới, xe tải 8 s | Mũi tên mới, xe tải 12 s |
|---|---|---|---|
| Người lái mẫu không vượt (s) | 129,2 / 131,3 / 135,3 | 130,5 / 139,2 / 153,7 | 128,5 / 134,0 / 142,3 |
| Người lái mẫu có vượt (s) | 129,2 / 131,3 / 135,3 | 130,5 / 136,9 / 152,7 | 128,5 / 131,6 / 136,3 |
| Nằm làn trái trên cao tốc, nhập phải giữa khúc cua (s) | — | 128,5 / 131,7 / 136,7 | 128,4 / 131,2 / 136,4 |
| Nằm làn trái, rẽ phải sai làn ở N9 (+3 s) | — | thời gian 131,3; **điểm 130,3** so với 132,9 (vượt) và 135,2 (không vượt) | chưa đo |
| Độ lệch chuẩn / khoảng của người không vượt (s) | 1,9 / 6,1 | 6,1 / 23,2 | 4,7 / 13,8 |
| Lượt không lệch → mốc giao | 130,2 → 170 | 143,1 → **190** | 128,8 → 170 |
| Xe phía trước cùng làn: highway / bend / major-w (5 ca, `measure`) | 0 / 0 / 0 % | **57 / 96 / 36 %** | 31 / 77 / 20 % |
| "Trong khung" của highway (sàn 0,85) | 0,86 | 0,94 | **0,81** |
| Quãng lặng dài nhất (5 ca) | 16,5 s | 16,5 s | 23,1 s |
| Quyết định bắt buộc (người có vượt) | 1,0 / 1,2 / 2,0 | 1,0 / 1,4 / 3,0 | 1,0 / 1,3 / 3,0 |
| Số lần đổi làn mỗi lượt (người nằm trái rồi nhập phải) | 5 | 7 | 7 |
| Không nhường: lợi không phạt lớn nhất / số ca bị phạt | 6,22 s / 4 | **13,52 s / 0** | 0,23 s / **0** |
| Đỉnh số xe (xe người chơi đỗ) | 53 | 53 | 47 |

- Được: hai trong ba đích "xe phía trước ≥ 40%" đạt với xe tải 8 s; tuyến đòi hai lần đổi làn thật (phải ở khúc cua giữa dòng xe tải, trái trong 71 m vạch đứt của `major-w`), đúng Điều 15 khoản 2; không đổi `sim`.
- Mất: với 8 s, người nằm làn trái rồi nhập phải vẫn nhanh hơn người lái mẫu 5,2–7,5 s trung bình, và người rẽ sai làn chịu +3 s vẫn hơn người lái mẫu (KR-8). Với 12 s, ba cách lái về gần bằng nhau (131,2–131,6 s): làn trái **hết lợi**, nhưng đường thưa hơn và một sàn mật độ đỏ.
- Trần 55: 12 s trả lại 8 chỗ, đủ cho một dòng xe con thưa về sau. Task 6 của plan đổi làn không bị ảnh hưởng.
- Biến thể chưa đo: kéo dài cao tốc; cho làn trái kết thúc trước khúc cua (`laneEnd` mới chỉ dùng cho làn phải ở `merge`, chưa thử với làn 0).

### (e) Giữ nguyên

- Không tốn gì. Đích N = 3 và ba đích "xe phía trước" tiếp tục `it.fails`; lời phàn nàn "nhàn" vẫn còn từ vòng xuyến trở đi.

## Đề xuất

1. **KR-1: không phạt** việc nằm làn trái. Luật không cấm.
2. **Làm (d) với mũi tên làn ở cuối khúc cua**, rồi **(a) gợi ý làn trên HUD** để người chơi biết trước tuyến cần làn nào. Đây là cách duy nhất đo được cho làn phải một lý do mà không cần mức phạt mới, không đổi `sim`, không đụng trần.
3. **Nhịp xe tải (KR-4): nghiêng về 12 s**, vì chỉ ở đó làn trái hết lợi và mốc giao giữ 170 s; đổi lại phải chấp nhận cao tốc thưa hơn (sàn 0,85 → 0,81 cần duyệt). Nếu chủ dự án ưu tiên "có xe phía trước" thì chọn 8 s và duyệt KR-5, KR-8. Task 3 đo thêm 10 s trước khi chốt.
4. **Nói rõ giới hạn:** đề xuất này không đưa số quyết định bắt buộc lên 3. Muốn có "chọn khe" thì làn trái phải có xe, tức phương án (c), đang bị trần 55 chặn. Hoãn (c) và (b′) tới sau Task 6 của plan đổi làn, bằng một plan riêng.

```
hôm nay:   vòng xuyến ─► cao tốc [làn trái, trống] ─► khúc cua [làn trái] ─► N9 ─► major-w [làn trái] ─► N10 rẽ trái
đề xuất:   vòng xuyến ─► cao tốc [phải, sau xe tải; trái để vượt] ─► khúc cua [PHẢI: mũi tên] ─► N9 rẽ phải
                                                                     ─► major-w [đổi sang TRÁI trong 71 m] ─► N10 rẽ trái
```

## Trọng tâm soát

- Người chơi ở làn trái cuối khúc cua không thấy mũi tên kịp: mũi tên mặt đường và gợi ý HUD phải hiện trước vạch liền (mét 149) đủ để xi nhan 1 s và đổi làn 1 s ở 50 km/h (khoảng 28 m).
- `major-w` chỉ có 71 m vạch đứt để từ làn phải sang làn trái giữa các xe rẽ trái: lượt lái ẩu đúng luật (500 lượt) không được kẹt cuối làn hay dính `WRONG_LANE`.
- Rẽ phải sai làn ở N9 phải thua cả `LAWFUL` lẫn `PASSING` ở mọi ca lệch, không chỉ ở lượt lưu sẵn.
- Xe khác đi thẳng hoặc rẽ trái ở N9 từ làn trái của khúc cua: lộ trình của mọi dòng xe còn hợp lệ sau khi đổi mũi tên (`spawnErrors`, `strays`).
- Gợi ý làn khi xe đã lệch tuyến, trong vòng xuyến, và trên đường một làn: không hiện gì sai.
- Người lái mẫu che lỗi: mọi số "đúng luật" đọc trên cả hai người lái và trên 21 ca lệch.

---

### Task 1: bộ đo làn thành spec

**File:** tạo `src/game/levels/testing-lanes-town.ts`, `src/game/levels/test-town-lanes.spec.ts`; sửa `src/game/sim/testing-gate.ts` (`Habits`), `src/game/sim/testing-route.ts` (chọn làn theo thói quen mới). Không đổi bản đồ, không đổi `sim` thật.

**Giao diện:**
```ts
// testing-gate.ts
export type Habits = { /* như cũ */ keepsLeftUntilM?: number };
// testing-route.ts
export function lanesFor(level: Level, segmentId: number, pos: number, habits: Pick<Habits, "keepsLeftUntilM">): number[];
// testing-lanes-town.ts
export type LeftSpell = { leg: Leg; ticks: number };
export type LaneRun = { flight: Flight; changes: number; leftShare: Record<Leg, number>; leftWhileRightFree: LeftSpell[] };
export function laneRun(level: Level, habits: Habits): LaneRun;
```
- `keepsLeftUntilM`: trên đoạn nhiều làn của tuyến, ở làn 0 cho tới khi còn chừng ấy mét trước vạch liền dẫn tới làn lối rẽ cần; không đặt thì như `lanesToTake`. `testing-pilot.ts` chỉ đổi lời gọi `lanesToTake` thành `lanesFor` (không thêm logic).
- `leftWhileRightFree`: chặng và độ dài (bước) từng đoạn xe ở làn không phải ngoài cùng bên phải trong khi làn phải không có xe từ 25 m sau tới 240 bước chạy phía trước (ít nhất 40 m), không đổi làn, lối rẽ ở cuối đoạn đường chưa cần làn đó (còn hơn 100 m tới vạch liền).

- [ ] `test-town-lanes.spec.ts`, 21 ca lệch, số hôm nay làm sàn: `"is driven by the pilot that sits left no more than 1 s slower than by the model pilot"` (hôm nay hai người là một: chênh 0); `"changes lane 5 times on a lawful run"`; `"sits left with the right lane free for 5 s or more on the highway in 12 or more of the 21 runs"` (đo 12 trên 21 lượt, tức 0,57 lần mỗi lượt; khẳng định `≥ 12` vì với `> 0` đột biến 25 m → 250 m vẫn xanh, còn 2 lượt; để Task 3 lật lại).
- [ ] Test thường, không phải `it.fails`: `"gains nothing by sitting left over the model pilot that passes, on average over the 21 runs"` (`mean(left) ≥ mean(PASSING) − seconds(1)`). Trên thị trấn hôm nay nó đúng sẵn (ba người lái về cùng lúc, 131,3 s), nên không để dạng `it.fails` được; nó chỉ có nghĩa từ Task 3.
- [ ] Test đối chứng: đường trống (`traffic: []`) thì ba người lái về cùng lúc trong 1 s.
- [ ] `bun run typecheck`, `lint`, `test`. Commit `test(levels): measure what sitting in the left lane gains in the test town`.

**Cửa soát:** agent soát chạy lại probe `one.ts base today-pass` và so ba số (129,2 / 131,3 / 135,3; 5 lần đổi làn; 0,57); đột biến 25 m → 250 m phải làm test thứ ba đỏ.

### Task 2: ghi luật vào bản thiết kế

**File:** `docs/game-design.md` mục 9 (thêm đoạn "Đã kiểm tra (2027-01-02) — sử dụng làn đường") và mục 5 (một dòng dưới bảng: nằm làn trái khi làn phải trống không phạt; đi lên trước bằng làn phải không phạt). Skill `game-docs`: sửa tại chỗ, không đổi cấu trúc.

- [ ] Chép bảng nguồn và các đoạn trích ở mục "Luật" của plan này; đánh dấu các điểm ở "Chưa xác minh".
- [ ] So từng chữ các đoạn trích Nghị định 168 với một bản chữ sạch (bản đang có là bản quét); không tìm được thì ghi rõ "trích từ bản quét".
- [ ] Commit `docs(design): record what the law says about lane use`.

**Cửa soát:** agent soát mở lại ba đường dẫn, so điều, khoản, điểm.

### Task 3: mũi tên làn ở cuối khúc cua (chỉ dữ liệu; cần KR-3, KR-4, KR-5, KR-8)

**File:** sửa `src/game/levels/src/test-town.ts` (`bend.laneArrows.forward` → `[["uturn", "left"], ["right"]]`), `src/game/levels/src/test-town-traffic.ts` (nhịp xe tải theo KR-4), `test-town.level.json` và `src/game/sim/replays/*` (dựng lại), `test-town-lanes.spec.ts`, `test-town-density.spec.ts`, `test-town-pace.spec.ts`, `test-town-meetings-sweep.spec.ts`, `test-town-yield.spec.ts`, `test-town-combos.spec.ts`, `sim/traffic-town.spec.ts` (số xe mỗi nguồn), `docs/game-design.md` mục 13.3 (trạm 8–10) và đoạn ghi số đo mới ở mục 11.

- [ ] Đo trước, không commit: nhịp xe tải 8, 10, 12 s với mũi tên mới, mỗi nhịp 21 ca cho `LAWFUL`, `PASSING`, `keepsLeftUntilM: 60`, và người rẽ sai làn (`jumpsQueueOn` ở `bend` = 0). Ghi bảng vào "Tiến độ". Chốt nhịp theo KR-4.
- [ ] `test-town-combos.spec.ts`: thêm kiểu phạm luật `"turns right at the end of the bend from the left lane"` (`WRONG_LANE`), trên 21 ca, phải thua cả `LAWFUL` và `PASSING`. Nếu đỏ với mức +3 s thì dừng, báo KR-8; không tự đổi `PENALTY_SECONDS`.
- [ ] `test-town-lanes.spec.ts`: lật test thứ ba thành `"never sits left with the right lane free for 5 s or more on the bend"` cho người lái mẫu; gỡ `fails` của đích nếu đạt; thêm `"changes lane 7 times on a lawful run"`.
- [ ] `test-town-density.spec.ts`: gỡ `fails` cho chặng nào đạt 0,4 trên 21 ca; chặng đạt thì thêm sàn bằng số đo làm tròn xuống 0,05.
- [ ] Mốc giao theo công thức của `test-town-pace.spec.ts`; các ngưỡng khác chỉ đổi đúng số đã duyệt ở KR-5.
- [ ] `bun run levels:build`, `bun run replays:build` (không tăng `SIM_VERSION`: chỉ dữ liệu màn đổi), đọc diff ba lượt mẫu và ghi thời gian, điểm trước và sau.
- [ ] Tám file quét (500 lượt, nửa `PASSING`): 0 đâm, 0 phạt. `test-town-view.spec.ts`, `traffic-town.spec.ts` xanh.
- [ ] Đủ bốn lệnh (`typecheck`, `lint`, `test`, `PLAYWRIGHT_CHANNEL=chrome bun run test:e2e`); `web-game-playtest`: lái tay từ vòng xuyến tới N10, chụp khúc cua và `major-w`. Commit `feat(levels): make the end of the bend ask for the right lane`.

**Cửa soát:** agent soát dựng lại bản đồ và replay, không được lệch; đột biến trả mũi tên cũ phải làm test "7 lần đổi làn" và test sai làn đỏ; đếm lại ngưỡng đã đổi so với danh sách KR-5, thừa một số là trả về.

### Task 4: gợi ý làn trên HUD (cần KR-7)

**File:** tạo `src/game/guide-lanes.ts` (+ `guide-lanes.spec.ts`), `src/features/play/lane-hint.tsx`; sửa `src/game/sim/testing-route.ts` (`lanesToTake` gọi hàm chung), `src/game/hud.ts` (+ spec), `src/features/play/hud.tsx` hoặc `turn-hint.tsx`, `src/features/play/format.ts` (chữ cho trình đọc màn hình), `src/styles/` (file của HUD), `e2e/turn-hint.e2e.ts` hoặc file e2e mới, `docs/game-design.md` mục 6.

**Giao diện:**
```ts
// guide-lanes.ts (thuần, không import testing*)
export function guideLanes(level: Level, guide: readonly number[], segmentId: number): number[]; // làn hợp lệ cho lối rẽ kế của tuyến, đã xét đoạn sau
export type LaneHint = { lanes: number; take: readonly number[]; at: number } | null;
export function laneHint(level: Level, guide: readonly number[], driver: Pick<Car, "place">, reachM: number): LaneHint;
// hud.ts
export type HudValues = { /* như cũ */ laneHint: LaneHint };
```
- `laneHint` trả `null` khi: đường dưới hai làn, trên vòng xuyến, lệch tuyến, hoặc còn xa lối rẽ hơn `HINT_FROM_M` (150 m). `at` là làn xe đang ở.
- `hudOf` chỉ đổi giá trị khi `take` hoặc `at` đổi (không báo React mỗi khung hình).

- [ ] `guide-lanes.spec.ts`: với thị trấn sau Task 3, `highway` → [1], `bend` → [1], `major-w` → [0], `avenue` → [0], `delivery` → [0, 1]; đường một làn và vòng xuyến → `laneHint` là `null`; lệch tuyến → `null`; `lanesToTake` cũ và `guideLanes` cho cùng kết quả trên mọi đoạn của tuyến.
- [ ] `hud.spec.ts`: `sameHud` đổi khi `laneHint.take` đổi, không đổi khi chỉ `pos` đổi.
- [ ] Thành phần `LaneHint`: một hàng ô làn, ô thuộc `take` sáng, ô xe đang ở có viền; chữ ẩn cho trình đọc màn hình ("Đi làn phải" / "Đi làn trái" / "Làn nào cũng được"). Skill `game-ui-ux`, `vercel-react-best-practices`.
- [ ] E2E (skill `playwright-best-practices`): lái tới `major-w` ở làn phải, đọc `data-take="0"` và `data-at="1"`; bấm A (đã xi nhan), đọc `data-at="0"`.
- [ ] Mục 6 bản thiết kế: một gạch đầu dòng về gợi ý làn. Đủ bốn lệnh, `web-game-playtest`, `next-dev-loop`. Commit `feat(hud): show which lane the next turn needs`.

**Cửa soát:** agent soát kiểm `guide-lanes.ts` không import `testing*` (lint), React không render lại mỗi khung hình (đếm lời gọi `onHud` trong 5 s chạy thẳng), ảnh chụp 1280×800 và 800×560 không che biển rẽ hay cụm tốc độ.

### Task 5: chốt

**File:** `test-town-lanes.spec.ts`, `test-town-density.spec.ts`, `test-town-passing.spec.ts` (đích N theo KR-6), `docs/game-design.md` (mục 11: đoạn ghi số đo; 13.3), `docs/plans/npc-lane-change-plan.md` (một dòng trỏ sang plan này), `CLAUDE.md` nếu cấu trúc đổi, file này.

- [ ] Đo lại toàn bộ bảng "Số đo" trên cây code mới, ghi cạnh số cũ.
- [ ] Áp KR-6 cho test `"forces at least 3 decisions..."`; không tự hạ ngưỡng.
- [ ] Một agent soát đọc toàn bộ diff (chỉ đọc), chạy lại 500 lượt lái ẩu và bảng phạm luật, lái tay hết tuyến một lần và ghi ba chỗ còn nhàn nhất.
- [ ] Commit `docs: record the test town after it asks for the right lane`.

## Ngoài phạm vi

- Mức phạt mới cho việc dùng làn (b, b′); dòng xe nhanh ở làn trái (c); nâng trần 55 xe. Mỗi thứ cần plan và quyết định riêng sau Task 6 của `npc-lane-change-plan.md`.
- Đổi hành vi `sim` (`SIM_VERSION` 24), đổi `PENALTY_SECONDS` ngoài quyết định KR-8.
- Kéo dài cao tốc, làn trái kết thúc, màn chơi khác.
- Sửa người lái mẫu cho vượt bạo hơn (chỉ đo trong probe).
- Xe khác về làn phải (Task 6 của plan đổi làn).

## Chưa xác minh

Luật:
- Có văn bản sửa Luật sau bản hợp nhất 55/VBHN-VPQH hay không (một lần tìm không thấy; chưa phải xác nhận); có nghị định nào khác sửa Nghị định 168 ngoài 238/2026 hay không.
- Chưa có bản hợp nhất chính thức của Nghị định 168 và 238; câu chữ sau sửa đổi là ghép từ hai văn bản.
- Nghĩa chính thức của "làn đường quy định" ở khoản 5 điểm b: plan đọc là làn do biển, vạch, mũi tên hoặc làn dành riêng ấn định, không phải nghĩa vụ chung "đi làn phải"; chưa tìm được hướng dẫn của cơ quan nhà nước. Kết luận "chạy đúng giới hạn ở làn trái không phạm luật" là cách đọc của plan.
- Đoạn trích Nghị định 168 lấy từ bản quét nhận dạng chữ, chưa so với bản chữ sạch.
- QCVN 41:2024/BGTVT và Thông tư 38/2024 (bản hợp nhất 74/2026/VBHN-TT-BXD): chưa đọc văn bản gốc; chưa thấy quy định tốc độ theo làn.

Số đo:
- Mọi lượt đo là máy lái; chưa có người chơi thử. Người thật có thể vượt nhiều hơn người lái mẫu (nó cần khoảng 237 m), nên số "0,2 lần vượt" là cận dưới; bản bạo hơn cho 0,5.
- Thước "quyết định bắt buộc" của probe chép lại `levels/testing-passing.ts` với làn nhà đổi theo cách lái; cột "trái, bám" cho 1,4 vì đếm trên `LAWFUL`, số 1,2 của repo đếm trên `PASSING`. Việc nhập vào giữa dòng xe tải ở khúc cua không được thước này tính là quyết định.
- Vì sao người không nhường không còn bị phạt ca nào khi đi làn phải (0 trên 21): chưa tìm nguyên nhân.
- Bảng (d) cột mật độ và quãng lặng đo trên 5 ca lệch (−10, −5, 0, 5, 10), không phải 21. Đỉnh số xe của các biến thể đo trên 5 độ lệch, của thị trấn hôm nay trên 11.
- Chưa chạy với biến thể nào: tám file quét 500 lượt, `test-town-combos`, `test-town-run`, `test-town-view`, `test-town-pace-shifts`, `test-town-lights*`, e2e, thời gian một bước.
- Người rẽ sai làn với xe tải 12 s; nhịp xe tải 10 s; người không nhường so với người nằm làn trái.
- Dòng xe nhanh qua vòng xuyến chỉ đo đỉnh số xe, chưa bay lượt nào.
- `laneEnd` cho làn trái, cao tốc dài hơn, phần thưởng cho đi làn phải: chưa thử.
- Gợi ý làn trên HUD có làm rối màn hình không: chưa có bản vẽ, chưa chụp.
- Máy đo đang tải nặng (load 30 trên 12 lõi); không ảnh hưởng kết quả (mô phỏng tái lập từng bit) nhưng chưa đo thời gian một bước.

## Tiến độ

| Task | Nội dung | Trạng thái | Commit |
|---|---|---|---|
| 1 | Bộ đo làn thành spec | xong | `0960fe1` |
| 2 | Ghi luật về sử dụng làn vào bản thiết kế | xong | `83a844c` |
| 3 | Mũi tên làn ở cuối khúc cua, nhịp xe tải, dựng lại màn và replay | dừng trước khi commit, chờ chủ dự án | |
| 4 | Gợi ý làn trên HUD | chưa làm | |
| 5 | Chốt đích, soát toàn bộ | chưa làm | |

### Chủ dự án duyệt (2027-01-02)

Chủ dự án trả lời "duyệt hết" trước bảng các việc chờ quyết. Người điều phối hiểu là duyệt theo mục "Đề xuất" của plan này; chỗ plan để ngỏ lựa chọn thì ghi rõ cách hiểu bên dưới để chủ dự án sửa nếu khác ý.

| Mã | Context | Note |
|---|---|---|
| KR-1 | Phạt người chơi nằm làn trái | Duyệt: không phạt |
| KR-2 | Chọn phương án | Duyệt: (d) rồi (a) |
| KR-3 | Mũi tên làn cuối khúc cua: làn trái chỉ rẽ trái và quay đầu | Duyệt |
| KR-4 | Nhịp xe tải làn phải | Duyệt theo đề xuất: nghiêng về 12 s, Task 3 đo 8, 10, 12 s rồi chốt; chọn 8 s thì phải hỏi lại |
| KR-5 | Ngưỡng test đổi theo KR-3 | Duyệt bộ số của 12 s: sàn "trong khung" của cao tốc 0,85 → 0,81; "bị phạt ở ít nhất 4 ca"; khoảng 120–140 s của người lái không vượt (đo 142,3). Task 3 ghi từng số trước và sau; số nào ngoài danh sách này thì dừng và báo |
| KR-6 | Đích "ít nhất 3 quyết định mỗi lượt" | Plan không đề xuất; cách hiểu của người điều phối: giữ dạng `it.fails` (ít đổi nhất) |
| KR-7 | Gợi ý làn trên HUD | Duyệt |
| KR-8 | Mức phạt sai làn +3 s | Cách hiểu: không đổi mức phạt, theo nhánh 12 s; nếu với 12 s người rẽ sai làn vẫn thắng người lái mẫu thì dừng và báo |
| KR-9 | Dòng xe nhanh ở làn trái | Duyệt hoãn; trần 55 giữ nguyên |

Skill đã dùng khi viết plan: `writing-plans`, `game-docs` (chỉ để biết cách các task sau sửa `game-design.md`: sửa tại chỗ, không đổi cấu trúc).

### Task 1–2 xong, Task 3 dừng (2027-01-02)

- Task 1 (`0960fe1`): `test-town-lanes.spec.ts` (6 test, 21 ca lệch), `Habits.keepsLeftUntilM`, `lanesFor`. Số khớp phép đo của plan: 129,2 / 131,3 / 135,3 s; 12 trên 21 lượt nằm làn trái ít nhất 5 s trên cao tốc khi làn phải trống. Ba chỗ lệch so với chữ của plan đã sửa tại chỗ (`380c294`).
- Task 2 (`83a844c`): `docs/game-design.md` §9 và §5. Trích Nghị định 168 ghi "trích từ bản quét" vì không lấy được bản chữ sạch.
- Người điều phối chạy lại ở `380c294` trong worktree sạch: typecheck, lint, prettier sạch; 211 file, 2011 test qua, 5 trượt có chủ đích; `replays:build` không lệch.
- Task 3 đo 8 / 10 / 12 s với mũi tên mới rồi dừng, không commit gì. Chọn 12 s theo KR-4 (10 s: mốc giao lên 190, độ lệch 17,1 s, lợi không bị phạt 10,52 s, 28 test đỏ so với 17). Hai điều kiện dừng đều chạm ở 12 s:
  - KR-8: người nằm làn trái rồi rẽ phải sai làn (+3 s) đạt trung bình 129,9 so với 130,0 của người lái đúng luật, thắng ở 5/21 ca (tới 10,17 s); thua người lái biết vượt (127,6). Người nằm làn trái không phạm luật thắng người đúng luật ở 13/21 ca.
  - KR-5: sàn "trong khung" của cao tốc đo 0,795 (đã duyệt 0,81, vốn là số của 5 ca); "bị phạt ở ít nhất 4 ca" thành 0 ca; khoảng 120–140 s khớp (142,3) nhưng "không ca nào lệch quá 12" trượt ở 13,8 s. Ngoài danh sách: dao động theo pha đèn 18,85 s (giới hạn 8); đứng 15 s đầu mất 64,9 s (giới hạn 35); hai ca "không nhường, +4 km/h" không còn bị phạt `NO_YIELD`; "vượt xe tải ở làn phải ở mọi ca" hụt ca −2; xe con không còn sang làn trái trên cao tốc.
- Được gì ở 12 s: có xe phía trước ở làn mình 28% cao tốc, 74% khúc cua, 20% major-w (hôm nay 0 / 0 / 0).
- Số liệu: `/tmp/claude-1000/s/210277610991/scratchpad/kr-impl/`.
