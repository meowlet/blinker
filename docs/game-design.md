# Blinker: thiết kế game

Game lái xe đúng luật giao thông Việt Nam. Tài liệu này giữ **luật chơi, điều khiển, mức phạt, hiển thị, màn chơi và nguồn biển báo**.
Kỹ thuật và thứ tự làm nằm ở [plans/v1-plan.md](plans/v1-plan.md).

Nguồn: bản bàn giao `PLAN.md` ngày 2026-12-31. Số mục giữ nguyên theo bản đó (thiếu 2, 8 và 10 vì ba mục ấy đã chuyển sang kế hoạch).

## 1. Tóm tắt

Game web 2D, nhìn thẳng từ trên xuống. Người chơi lái ô tô tới đích nhanh nhất mà ít phạm luật nhất.

- **Điểm = thời gian chạy + giây phạt.** Thấp hơn là tốt hơn. Va chạm thì hủy lượt.
- Có màn chơi theo chương và thử thách mỗi ngày, đều có leaderboard.
- Làm cho **máy tính trước**, điện thoại để sau.
- Ưu tiên chi phí thấp nhất: Next.js trên Vercel và Supabase, bắt đầu bằng gói miễn phí (chi tiết ở kế hoạch).

## 3. Quyết định đã chốt

| Việc | Chốt | Lý do ngắn |
|---|---|---|
| Góc nhìn | Thẳng từ trên xuống, xe luôn hướng lên trên | Người dùng chọn. Không dùng camera nghiêng |
| Tốc độ | Giữ W tăng, giữ S phanh, **thả ra là chạy đều** | Rảnh tay để đọc biển |
| Xi nhan | Phím riêng Q / E | Vòng xuyến cần xi nhan trái lúc vào, phải lúc ra |
| Chuyển làn và rẽ | Tách riêng: A / D và ← / → | Mỗi phím một nghĩa |
| Rẽ | Chọn **lối ra**, không chọn hướng | Dùng được cho ngã năm, vòng xuyến, đường tách nhánh |
| Phạm luật | Game không chặn, chỉ phạt | Được phép sai rồi chịu hậu quả |
| Phạt và thưởng | **Luật thì phạt, khuyến nghị thì thưởng** | Không phạt điều luật không cấm |
| Chương đèo | Bỏ, thay bằng "Đêm và mưa" | Xe tự bám cua nên lái đèo không đủ hay |

## 4. Điều khiển

| Phím | Tác dụng |
|---|---|
| Giữ W | Tăng tốc |
| Giữ S | Phanh, càng lâu càng mạnh |
| Space | Phanh khẩn cấp (chở hàng thì +3 giây) |
| Q / E | Bật, tắt xi nhan trái / phải |
| A / D | Sang làn trái / phải |
| ← / → | Dịch lựa chọn sang lối ra bên trái / phải |
| R | Chơi lại |
| Esc | Tạm dừng |

Chi tiết:

- Giữ W tăng 12 km/h mỗi giây: từ 0 lên 50 km/h mất 4,2 giây (trước 2027-01-01: 7,2 km/h mỗi giây, 6,9 giây).
- Giữ S: phanh bắt đầu ở 10,8 km/h mỗi giây và mạnh dần tới 21,6 km/h mỗi giây sau 2/3 giây. Quãng dừng: 12,0 m ở 40 km/h, 18,2 m ở 50 km/h, 25,7 m ở 60 km/h (trước: 13,6 m, 20,3 m, 28,3 m). Phanh khẩn cấp (Space) giữ nguyên.
- Khi thả W hoặc S: tốc độ lệch không quá **4 km/h** so với bội số của 10 thì xe về số đó (2027-01-01, trước là 2,5 km/h; chờ chủ dự án duyệt). Nhờ vậy thả ga ở bất kỳ đâu tới giới hạn + 4 km/h là xe về đúng giới hạn, không còn tốc độ lơ lửng 52,5–54 km/h. Lệch hơn 4 km/h (ví dụ 54,1–55,9 trên đường 50) thì xe giữ nguyên tốc độ đó và bị tính quá tốc độ.
- Xe về số đó **từ từ, mỗi tick tối đa 0,1 km/h** (2027-01-01, chờ duyệt; trước đó nhảy ngay trong một tick, nên nhấp nhả ga tăng tốc nhanh gấp rưỡi giữ ga). Xe **không bao giờ tự tăng tốc vượt mức được phép tại chỗ xe đang đứng** (giới hạn của đoạn đường và tốc độ an toàn của cua, của nhánh rẽ): trong vòng xuyến an toàn 30 km/h, thả ga ở 26–34 km/h thì xe về 30; ở chỗ quay đầu an toàn 15 km/h, 16–19 km/h về 15 chứ không lên 20. Dưới 10 km/h xe không tự tăng tốc: nhả phanh ở 6–9,9 km/h thì xe giữ nguyên tốc độ đó. Dưới 5 km/h xe dừng hẳn như cũ.
- Khi đèn vừa vàng, "còn kịp dừng" được tính theo tốc độ xe sẽ tự về nếu cao hơn tốc độ hiện tại (27 km/h tính như 30), để xe đang trôi không bị từ "kịp dừng" thành "không kịp".
- Hàng xô trong cua (2027-01-01, chờ chủ dự án duyệt): chỉ tính lỗi khi xe vượt tốc độ an toàn của cua **24 tick liên tục** (0,4 giây). Lỡ ga sớm một nhịp khi ra khỏi cua không còn bị +5 giây ngay. Vượt liên tục thì cứ **120 tick** (2 giây) tính thêm một lỗi (2027-01-01, chờ duyệt; trước đó cả đoạn chỉ tính một lỗi, nên một lần +5 giây mua được cả vòng xuyến ở 54 km/h, lợi 9,8 giây).
- Dưới 5 km/h thì dừng hẳn.
- Chuyển làn mất 1 giây (trước 2027-01-01: 1,5 giây), bấm phím ngược lại để hủy. Xe đứng yên thì không sang làn được.
- Phím chuyển làn được nhớ 0,5 giây (2027-01-01): bấm lúc chưa chuyển được (chưa đủ chỗ phía trước, hoặc làn lề sẽ mở trong vòng 0,5 giây nữa) thì xe tự chuyển ngay khi được phép; quá 0,5 giây thì bỏ. Bấm lần hai cùng hướng khi đang chuyển làn là sang tiếp một làn nữa ngay khi xong làn đầu, xi nhan giữ nguyên tới hết làn thứ hai. Trong lúc xe đang chuyển làn, 0,5 giây của lần bấm thứ hai đứng yên, nên lần bấm đó có thể có tác dụng tới 1 giây sau khi bấm. Nếu đúng lúc xong làn đầu mà chưa sang tiếp được thì lần bấm thứ hai bị bỏ luôn (không chờ thêm, để không tự sinh lỗi xi nhan). Lệnh nhớ không bao giờ đưa xe sang làn ngược chiều: muốn lấn làn ngược chiều phải bấm riêng một lần khi xe đã nằm gọn trong làn.
- Lệnh đang nhớ bị bỏ khi: bấm hướng ngược lại, xe vào nút giao, xe dừng hẳn, hoặc lần chuyển làn đó sẽ đè vạch liền (lệnh nhớ không bao giờ tự gây lỗi đè vạch). Lỗi xi nhan xét lúc xe thật sự bắt đầu chuyển làn, không phải lúc bấm.
- Xi nhan phải bật ít nhất 1 giây trước khi chuyển làn hoặc rẽ. Con số này của game, không phải của luật.
- Mặc định đi thẳng. Lối ra chọn được từ xa. Rẽ xong xi nhan tự tắt, chuyển làn xong phải tự tắt.
- Quay đầu là lối ngoài cùng bên trái.
- Ngã ba không có đường thẳng: chưa chọn thì xe dừng trước vạch.

### Vòng xuyến (đã làm)

1. Q trước khi vào, S để nhường xe đang trong vòng (không nhường: +30 giây).
2. Vào rồi thì xe tự chạy vòng, lỡ lối thì chạy thêm vòng nữa.
3. Qua lối ngay trước lối cần ra thì bấm E.
4. Nhiều làn: ← → để chọn lối ra. Đường ra có từ hai làn thì ra được từ cả hai làn của vòng: làn ngoài vào làn phải, làn trong vào làn trái và phải nhường xe đi tiếp ở làn ngoài (không nhường: `NO_YIELD`, +30 giây). Đường ra một làn thì chỉ ra được từ làn ngoài: bấm D để sang làn ngoài trước, ở làn trong thì lỡ lối và chạy thêm vòng. (2027-01-01, chờ chủ dự án duyệt lại; luật về ra vòng xuyến từ làn trong chưa đối chiếu, xem mục 9.)
   Xe khác trong vòng xuyến đông (2027-01-02, `SIM_VERSION` 22, chờ duyệt): chỉ vào một cung khi làn của cung đó còn chỗ cho cả thân xe, nên không xe nào đứng chắn nút; khi cả làn vòng đã kín chỗ thì xe trên vòng vẫn nhích tiếp để cả làn cùng xoay; xe từ nhánh chỉ vào khi cả làn vòng còn trống ít nhất hai chỗ và không có xe trên vòng đang đứng ở vạch chờ vào cùng cung đó; xe khác đi tiếp ở làn ngoài dừng cho **xe khác** ở làn trong đang đứng chờ ở vạch để ra. Người chơi không được nhường kiểu này: đứng ở làn trong chờ ra thì xe làn ngoài vẫn đi qua, và luật phạt người chơi không đổi.

### Trường hợp khác (đã làm, trừ còi)

- Còi chưa có phím và chưa có luật.
- Vượt trên đường hai chiều: A từ làn trái để lấn sang ô ngược chiều, D để về. Vạch liền thì phạt.
- Tấp lề: D từ làn phải.
- Làn sắp hết: không tự nhập làn, xe dừng ở cuối làn.

## 5. Lỗi và mức phạt

Số đang dùng trong bản thử, đều là số tạm:

| Lỗi | Phạt |
|---|---|
| Chuyển làn hoặc rẽ không xi nhan | +3 giây |
| Xi nhan quá trễ (dưới 1 giây) | +3 giây |
| Xi nhan một bên, đi bên kia | +3 giây |
| Bật xi nhan nhưng đi thẳng | +3 giây |
| Đi sai làn khi vào giao lộ | +3 giây |
| Phanh khẩn cấp khi chở hàng | +3 giây |
| Đè vạch liền | +5 giây |
| Quá tốc độ (hơn 4 km/h, kéo dài hơn 1,2 giây) | +5 giây; còn vượt thì cứ 2 giây thêm +5 giây (2027-01-01, trước là 5 giây một lần; chờ duyệt) |
| Vào cua, lối rẽ quá tốc độ an toàn của nó (liên tục 0,4 giây) | +5 giây, còn vượt thì cứ 2 giây thêm +5 giây; đây là luật của game |
| Đi vào đường cấm | +10 giây |
| Đứng ở chỗ cấm dừng đỗ | +10 giây, **một lần cho mỗi lần vào vùng cấm**, và chỉ khi xe đã đứng yên đủ 1 giây (cộng dồn trong lần đó); ra khỏi vùng rồi vào lại mới tính lần nữa. Xe xuất phát trong vùng cấm thì chưa tính cho tới khi ra khỏi vùng một lần (2027-01-01, chờ duyệt; trước đó mỗi lần dừng là một lỗi) |
| Không nhường đường (xe có quyền đi trước, người đi bộ ở vạch) | +30 giây (2027-01-01, trước là +10; chờ duyệt): với +10 giây, chạy hơn giới hạn 4 km/h và không nhường ai vẫn lợi hơn chạy đúng luật |
| Vượt đèn vàng khi còn kịp dừng | +30 giây (2027-01-01, trước là +10; chờ duyệt): bằng mức vượt đèn đỏ |
| Vượt đèn đỏ | +30 giây |
| Va chạm | Hủy lượt |

Không phạt (2027-01-02, luật ở mục 9): nằm làn trái khi làn phải trống; đi lên trước xe khác bằng làn phải trên đường có từ hai làn cùng chiều.

Chỉ phải nhường xe ở làn được phép đi cắt đường mình (2027-01-01, `SIM_VERSION` 18, chờ duyệt): xe ở làn chỉ được rẽ phải thì không tính, với người chơi lẫn xe khác. Trước đó mọi xe trên đường ưu tiên đều chặn lối, kể cả xe không thể cắt ngang.

Dự kiến thêm: ngược chiều (hủy lượt).

**Quy tắc cân bằng:** mức phạt phải lớn hơn thời gian lợi được. Mỗi màn cần một test cho lối chơi cố tình phạm luật, đảm bảo điểm tệ hơn chạy đúng luật.

Vòng xuyến: xi nhan phải đủ 1 giây trước khi ra thì thưởng **−2 giây** (`ROUNDABOUT_SIGNAL`); không xi nhan khi vào hoặc ra thì phạt như mọi lối rẽ (+3 giây).

Tạt đầu (2027-01-01, `SIM_VERSION` 19, chờ duyệt): xe khác phanh tối đa 21,6 km/h mỗi giây, không còn dừng khựng. Đổi làn ngay trước một xe nhanh hơn mà không đủ chỗ thì bị đâm, hủy lượt; không có mức phạt riêng. Khoảng trống nhỏ nhất còn an toàn: 3 m khi xe sau 40 và mình 20 km/h, 6 m ở 60 / 30, 10,5 m ở 80 / 40, 3 m ở 80 / 60; chạy bằng tốc độ xe sau thì không bị đâm.

## 6. Hiển thị

- Xe ở khoảng 1/4 đến 1/5 tính từ đáy màn hình. Thấy trước khoảng 5 giây: 50 km/h cần 70 m, 80 km/h cần 110 m.
- Camera xoay theo xe khi rẽ, khoảng nửa giây. Sau này có tùy chọn giữ cố định hướng bắc.
- Biển vẽ phẳng cạnh đường, to hơn thật khoảng 3 lần, luôn thẳng đứng theo màn hình.
- Chỉ hiện mặt biển dành cho hướng của người chơi.
- Bản đồ nhỏ ở góc màn hình vẽ tuyến đường và vị trí xe.
- Biển lối rẽ kế tiếp cho biết hướng rẽ và lối ra thứ mấy; khi xe đã lệch tuyến thì ghi "Về tuyến". Dòng "Chọn" bên dưới vẽ phím cần bấm để chọn đúng lối ra đó.
- Mũi tên làn bên trái và bên phải (cạnh đồng hồ tốc độ) bị **gạch chéo đỏ** khi có xe đi ngang hoặc bám sát phía sau ở làn đó, kể cả xe còn trong nút giao: lúc đó đừng chuyển làn. Nó cũng gạch khi làn đó có xe chậm hơn ở phía trước (kể cả xe đang sang làn đó) trong quãng bạn cần để phanh về tốc độ của nó: mình 60 và xe trước 30 km/h thì đuôi xe trước cách dưới 25,6 m. Nó không báo xe ngược chiều. Mũi tên làn gạch chéo đã tính cả trường hợp bạn phanh thường (S) ngay khi chuyển làn; phanh gấp (Space) sau khi chuyển làn thì không được tính, va chạm khi đó là rủi ro của người chơi. Mốc bật cảnh báo: xe sau 40 và mình 20 km/h thì 13,9 m; 60 / 30 thì 25,6 m; 80 / 40 thì 41,2 m.
- Tốc độ hiện trên biển vàng ở giữa đáy màn hình.
- Xe, người đi bộ, biển báo, cột đèn, cây và nhà vẽ từ file SVG trong `assets/` (`bun run assets:build`). File nào không nạp được thì chỗ đó vẽ hình tạm đơn giản, game vẫn chạy.

## 7. Màn chơi

| Chương | Luật mới |
|---|---|
| 1. Khu dân cư | Đèn đỏ, tốc độ, xi nhan |
| 2. Nội đô | Cấm rẽ, một chiều, cấm dừng đỗ |
| 3. Giờ cao điểm | Phân làn, cấm theo giờ, vòng xuyến |
| 4. Quốc lộ | Cấm vượt, vạch liền và đứt, đường ưu tiên, khúc cua |
| 5. Đêm và mưa | Khó đọc biển, đường trơn, đường sắt |
| 6. Cao tốc | Nhập làn, giữ khoảng cách, lối ra |

- Mỗi chương 4–5 màn. Độ khó tăng bằng cách kết hợp luật và bớt trợ giúp dần.
- Dạy phím dần: màn 1 có W, S, ←, →. Màn 2 thêm Q, E. Màn 3 thêm A, D.
- Xếp hạng 1–3 sao. Một sao là qua màn.
- Thử thách ngày mở sau chương 1, mọi người chung map, đèn và giao thông.

**Phạm vi bản đầu tiên: chương 1 với 5 màn, cộng thử thách ngày.**

## 9. Biển báo và luật

- Quy chuẩn đang áp dụng: **QCVN 41:2024/BGTVT**, hiệu lực từ 2025-01-01.
- Dự thảo **QCVN 41:2026/BXD** đang được soạn để thay thế. Ngày 2026-12-30 chưa thấy tin đã ban hành. Nên lưu mã biển trong dữ liệu để dễ đổi.
- Nguồn SVG: Wikimedia Commons, file có tên `Vietnam road sign <mã>.svg`. Script tải `tai_bien_bao_vn.py` chưa chạy với mạng thật và có thể tải lẫn mẫu cũ.
- Đã so mã biển, **chưa so hình vẽ**. Không thấy R.412l (hết làn dành cho xe máy) trên trang Wikipedia đã đối chiếu.
- Xem giấy phép từng file trước khi dùng.

Cần kiểm tra bằng văn bản luật trước khi code thành lỗi phạt:

- [ ] Xi nhan khi qua vòng xuyến theo luật 2024. Nguồn đã đọc nói không bắt buộc, nhưng dựa trên luật 2008.
- [ ] Đèn vàng: khi nào được đi tiếp. (Game đang phạt +30 giây khi còn kịp dừng; chưa đối chiếu luật.)
- [ ] Nhường đường khi rẽ trái, trong vòng xuyến và cho người đi bộ. (Game đang phạt +30 giây; chưa đối chiếu luật.)
- [ ] Giờ và đoạn đường cấm bóp còi.

Đã kiểm tra (2027-01-01) — tốc độ tối đa, dùng cho giới hạn của thị trấn thử:

- Văn bản: **Thông tư 38/2024/TT-BGTVT**, hiệu lực từ 2025-01-01, thay Thông tư 31/2019/TT-BGTVT. Đọc qua bản đăng trên luatvietnam.vn; **chưa đọc bản gốc trên cổng văn bản nhà nước**. Thông tư 09/2025/TT-BXD có sửa thông tư này (theo kết quả tìm kiếm chỉ đổi tên bộ, chưa so từng chữ); bản hợp nhất 74/2026/VBHN-TT-BXD chưa đối chiếu.
- Điều 6, Bảng 1 — trong khu đông dân cư, xe cơ giới (trừ xe ở Điều 7, 8): **60 km/h** trên đường đôi và đường một chiều có từ hai làn xe cơ giới trở lên; **50 km/h** trên đường hai chiều và đường một chiều có một làn xe cơ giới.
- Điều 6, Bảng 2 — ngoài khu đông dân cư, đường đôi / đường hai chiều: ô tô con, ô tô tới 28 chỗ (trừ xe buýt), xe tải tới 3,5 tấn **90 / 80 km/h**; ô tô trên 28 chỗ, xe tải trên 3,5 tấn 80 / 70; xe buýt, đầu kéo sơ mi rơ moóc, mô tô, ô tô chuyên dùng 70 / 60; ô tô kéo rơ moóc, xe bồn, xe trộn 60 / 50.
- Điều 7: xe máy chuyên dùng, xe gắn máy 40 km/h.
- Áp vào thị trấn thử (xe giao hàng là ô tô tải nhẹ): đại lộ và đường giao hàng có dải phân cách, trong khu dân cư → 60 km/h; quốc lộ hai chiều ngoài khu dân cư → 80 km/h (50 km/h trên 60 m cuối và trong khúc cua, theo biển); các đường hai chiều còn lại trong khu dân cư giữ 50 km/h hoặc thấp hơn theo biển.

Đã kiểm tra (2027-01-02) — sử dụng làn đường:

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

Nghị định 168/2024, Điều 6 (ô tô). **Trích từ bản quét** có nhận dạng chữ, đã sửa dấu lỗi rõ ràng, không đổi từ nào; ngày 2027-01-02 chưa so được với một bản chữ sạch (hai trang thử mở đều không đọc được nội dung):

| Điểm | Mức phạt (đồng) | Nội dung |
|---|---|---|
| khoản 2 điểm a | 600.000–800.000 | "Chuyển làn đường không đúng nơi cho phép hoặc không có tín hiệu báo trước hoặc chuyển làn đường không đúng quy định "mỗi lần chuyển làn đường chỉ được phép chuyển sang một làn đường liền kề"..." Nghị định 238/2026 Điều 19 khoản 2 thêm: "hoặc chuyển làn đường không bảo đảm khoảng cách an toàn với xe phía trước, xe phía sau, xe hai bên" |
| khoản 3 điểm p | 800.000–1.000.000 | "Điều khiển xe chạy tốc độ thấp hơn các xe khác đi cùng chiều mà không đi về làn đường bên phải chiều đi của mình, trừ trường hợp các xe khác đi cùng chiều chạy quá tốc độ quy định." |
| khoản 5 điểm b | 4.000.000–6.000.000, trừ 2 điểm | "Điều khiển xe không đi bên phải theo chiều đi của mình; đi không đúng phần đường hoặc làn đường quy định (làn cùng chiều hoặc làn ngược chiều)..." |

Áp vào game:

- **Không có điều nào buộc ô tô chạy đúng giới hạn phải về làn phải khi làn phải trống.** Nghĩa vụ về bên phải (Điều 13 khoản 1) và mức phạt của nó (khoản 3 điểm p) chỉ áp cho xe chậm hơn xe cùng chiều, và mức phạt không áp khi các xe kia chạy quá tốc độ. Game vì thế không phạt việc nằm làn trái (mục 5).
- Đi lên trước xe khác bằng làn nào trên đường có từ hai làn cùng chiều cũng theo quy tắc sử dụng làn (Điều 14 khoản 1), không phải lỗi.
- Rẽ phải thì vào làn phải trước: Điều 15 khoản 2 và mũi tên làn; đi sai là "không đúng làn đường quy định", game đã có lỗi đi sai làn (+3 giây).

Chưa xác minh về sử dụng làn:

- [ ] Có văn bản sửa Luật sau bản hợp nhất 55/VBHN-VPQH hay không (một lần tìm không thấy); có nghị định nào khác sửa Nghị định 168 ngoài 238/2026 hay không.
- [ ] Chưa có bản hợp nhất chính thức của Nghị định 168 và 238; câu chữ sau sửa đổi là ghép từ hai văn bản.
- [ ] Nghĩa chính thức của "làn đường quy định" ở khoản 5 điểm b: ở đây đọc là làn do biển, vạch, mũi tên hoặc làn dành riêng ấn định, không phải nghĩa vụ chung "đi làn phải"; chưa tìm được hướng dẫn của cơ quan nhà nước. Kết luận "chạy đúng giới hạn ở làn trái không phạm luật" là cách đọc này.
- [ ] Ba đoạn trích Nghị định 168 ở trên chưa so với bản chữ sạch.
- [ ] QCVN 41:2024/BGTVT và Thông tư 38/2024 (bản hợp nhất 74/2026/VBHN-TT-BXD): chưa đọc văn bản gốc về làn; chưa thấy quy định tốc độ theo làn.

## 11. Câu hỏi còn mở

- Có hay nhầm A/D với ← → không? Nếu có thì cân nhắc gộp phím lại.
- ~~1,5 giây sang làn có chậm quá không?~~ Đã rút còn 1 giây (2027-01-01); 1 giây có vừa tay không thì chờ chơi thử.
- Thả W mà xe vẫn chạy đều có thuận tay không?
- Mức phạt đã đủ để chạy ẩu không có lợi chưa?
- ~~Tên game?~~ Đã chốt 2026-12-31: **Blinker**.

Ghi sau khi canh lại giờ xe của thị trấn thử (2026-12-31), **số của bản đồ cũ dài 3,1 km**; số hiện tại ở đoạn ghi 2027-01-01 bên dưới. Đây là kết quả chạy máy và một đoạn lái bằng script, **chưa có người chơi thử**, nên bốn câu hỏi về cảm giác phím ở trên vẫn mở.

- Hạn giao nới từ 330 lên **360 giây** (2027-01-01, chờ chủ dự án duyệt). Lượt đúng luật do máy lái nay nhường một xe cắt ngang ở trạm 9, vì thế lỡ một pha xanh ở trạm 10 (xanh 3 giây, chu kỳ 24 giây) và mất 333,25 giây. Hạn 360 giây là bội số của 10 nhỏ nhất còn giữ được ba sao khi lỡ thêm một pha nữa (357,25 giây).
- Vượt đèn đỏ tăng từ +20 lên **+30 giây** (2027-01-01, chờ chủ dự án duyệt). Với +20 giây, vượt một đèn đỏ để bắt kịp pha xanh trước ở trạm 10 có lợi khi đường vắng (300,77 so với 305,25 giây). Màn nào có chu kỳ đèn không ngắn hơn mức phạt này thì bị từ chối khi kiểm tra màn.
- Người đi bộ ở trạm 1 nay sang đường đúng lúc xe chạy 40 km/h tới nơi (giây 12 tới 21). Chạy thẳng vào là hủy đơn ở giây 16, trước khi người chơi kịp học gì khác: cần báo trước rõ hơn.
- Xe tải trên quốc lộ chạy 40 km/h (không còn 30), nếu không thì bám sau nó hết khúc cua là quá hạn giao.

Ghi sau khi rút ngắn thị trấn thử (2027-01-01, kết quả chạy máy, chờ chủ dự án duyệt). Các số 360 giây, 333,25 giây và "giây 12 tới 21" ở trên là của bản đồ cũ.

- Tuyến còn khoảng **1,2 km** (trước 3,1 km). Giới hạn: đại lộ 60, quốc lộ 80, đường giao hàng 60 km/h; các đường khác giữ nguyên.
- Các dòng dưới đây là số đo sau khi thêm dòng xe liên tục (2027-01-01, `SIM_VERSION` 12, chờ chủ dự án duyệt); chúng thay các số 126,7 / 152,5 giây của bản trước.
- Đường vắng: lượt đúng luật do máy lái mất **128,87 giây**, không lỗi. Có xe khác: **151,55 giây**, không lỗi, ba sao.
- Hạn giao **190 giây** = lượt đúng luật có xe (151,55) + chu kỳ đèn dài nhất (26,5) + 10, làm tròn lên bội số của 10.
- (Bản trước, đã thay; số hiện tại ở hai đoạn ghi bên dưới.) Đèn ở trạm 4: xanh 6 giây, vàng 3,5 giây, chu kỳ 19 giây. Đèn ở trạm 10: ba nhóm, đường ưu tiên xanh 10 giây, hai nhóm còn lại xanh 3 giây, vàng 3,5 giây, chu kỳ 26,5 giây. Vàng dài 3,5 giây vì lối vào 60 km/h cần 186 tick để dừng kịp.
- Vạch đi bộ ở trạm 1 cách đầu đường 122 m; xe xuất phát ở mét 62. (Bản trước: lượt đúng luật đứng chờ người đi bộ ở đó khoảng 4 giây; nay người đi bộ qua xong trước khi xe tới.)
- Dòng xe (bản trước): bảy nguồn ở đầu các đường cụt, mỗi nguồn 10 tới 30 giây một xe (lệch ngẫu nhiên theo hạt giống ±2 giây), tới giây 380; cùng lúc không quá 30 xe (đo được 28). Xe khác chạy đúng giới hạn, đúng tốc độ an toàn của khúc cua và lối rẽ, và không nhường xe đang đứng chờ đèn đỏ.
- Tốc độ an toàn của mọi khúc cua trên đường bằng giới hạn có biển: vòng xuyến 30 km/h, khúc cua ở trạm 8 nay là 50 km/h (bản trước 30). Trên quốc lộ, vùng 50 km/h bắt đầu 60 m trước trạm 8 (bản trước: vùng 30 km/h, 84 m). Giới hạn giảm quá sát khúc cua, không đủ quãng phanh cộng 2 giây chạy, thì bản đồ bị từ chối. Bản đồ nào có khúc cua an toàn thấp hơn giới hạn thì bị từ chối.
- Quốc lộ là vạch liền giữa hai chiều suốt tuyến: không vượt bằng làn ngược chiều. Vượt xe chậm bằng làn trái cùng chiều, ở đại lộ (xe buýt 25 km/h) và quốc lộ (xe tải 45 km/h).
- Lượt đúng luật nay gặp: người đi bộ qua vạch lúc xe vừa lăn bánh, xe buýt ở đại lộ (đổi làn để vượt), đèn đỏ ở trạm 4 khoảng 3,7 giây, xe tải ở làn phải quốc lộ, xe ngược chiều trên quốc lộ, xe nhánh bên chờ ở trạm 9, rẽ trái qua đường lớn ở trạm 10. Không nhường ở vòng xuyến thì bị `NO_YIELD`.

Ghi sau khi làm lại thị trấn thử cho nhịp chơi (2027-01-01, `SIM_VERSION` 18, kết quả chạy máy, chờ chủ dự án duyệt). Các số 151,55 / 128,87 / 190 giây và mô tả đèn ở trạm 10 phía trên là của bản trước.

- Tuyến dài khoảng **1,57 km**. Quốc lộ dài 386 m, **hai làn chiều đi**, 80 km/h trên 326 m đầu rồi 50 km/h; khúc cua bán kính 120 m, giới hạn và tốc độ an toàn 50 km/h (trước: bán kính 50 m, 30 km/h). Vòng xuyến vẫn 30 km/h.
- Lượt đúng luật do máy lái: có xe khác **137,0 giây** (điểm 133,0), đường vắng **132,1 giây**; tốc độ trung bình 38,8 km/h (trước 28), giữ 80 km/h khoảng 13 giây.
- Hạn giao **180 giây** = 137,0 + chu kỳ đèn 29 + 10, làm tròn lên bội số của 10.
- Chỉ còn **một đèn**, ở trạm 4: đại lộ xanh 18 giây, hướng còn lại xanh 4 giây, vàng 3,5 giây, chu kỳ 29 giây (phải ngắn hơn mức phạt 30 giây). Người chơi gặp đỏ nhiều nhất 7,5 giây.
- Trạm 9: đường của người chơi (khúc cua → đường lớn) là đường ưu tiên, xe từ nhánh bên phải chờ. Trạm 10 không còn đèn: đường lớn là đường ưu tiên, người chơi **rẽ trái qua dòng xe ngược chiều** để vào đường giao hàng; nút còn bốn nhánh.
- Xe tải 45 km/h, 8 giây một xe (bản `SIM_VERSION` 18: 7 giây), chạy làn phải từ vòng xuyến qua quốc lộ, khúc cua, đường lớn. Xe khác không đổi làn, nên làn trái luôn trống: vượt đúng luật không mất giây nào, bám sau xe tải và xe buýt thì chậm hơn 9,4 giây (146,4 so với 137,0).
- (Bản `SIM_VERSION` 18, đã thay.) Xe buýt 25 km/h xuất phát ngay trước xe người chơi (mét 78), dừng cho người đi bộ ở vạch; người chơi nhích theo sau nó rồi vượt ở đại lộ. Người đi bộ 30 giây một lượt (trước 20).
- Dòng xe: 8 nguồn, 263 xe tới giây 380, cùng lúc nhiều nhất 54 xe (test chặn ở 55), sau phút đầu không dưới 25 xe. Một bước mô phỏng trung bình 0,16 ms (Node).
- Khi cả dòng xe lệch ±10 giây và xe chạy chậm hơn tới 6 km/h: 132,7 tới 151,0 giây, độ lệch chuẩn 4,5 giây. Đứng yên 27 giây đầu thì về chậm 31,9 giây; đứng 5–10 giây không mất gì (đằng nào cũng chờ người đi bộ tới giây 13), đứng 15–20 giây mất 8,9 giây.
- Có xe khác thì lượt vượt đèn không gặp đèn đỏ nào khi còn xe xếp hàng trước mặt: lượt ẩu mẫu (`test-town-reckless`) chỉ còn lỗi xi nhan và quá tốc độ. Lỗi đèn được kiểm bằng cách dời pha đèn qua cả chu kỳ, trên đường có xe và đường vắng.

Ghi sau vòng soát thứ ba (2027-01-01, `SIM_VERSION` 19, kết quả chạy máy, chờ chủ dự án duyệt). Các số 137,0 / 132,1 / 180 giây, "đứng 27 giây", 263 xe và dòng về lượt ẩu mẫu ở đoạn trên là của bản `SIM_VERSION` 18.

- Mở màn: người đi bộ qua vạch từ giây −2 tới giây 4 rồi 30 giây một lượt (giây 25 tới 34), nên xe tới vạch ở giây 7 thì đường đã trống. Xe buýt xuất phát ở mét 130 của đường kho, trước mặt người chơi 68 m, và người chơi gặp nó ở làn phải đại lộ.
- Lượt đúng luật do máy lái: có xe khác **127,3 giây** (điểm 123,3), đường vắng 126,6 giây. Hạn giao **170 giây** = 127,3 + 29 + 10, làm tròn lên bội số của 10.
- Đèn trạm 4 bắt đầu ở giây 28 của chu kỳ: lượt đúng luật gặp đỏ và chờ khoảng 3,7 giây. Dời pha đèn mỗi 0,5 giây qua cả chu kỳ (58 pha): người vượt đèn bị phạt ở 14 pha khi có xe và 15 pha khi đường vắng, không pha nào có lợi; người đúng luật không bị phạt ở pha nào.
- Ba replay mẫu: `test-town-clean` (không lỗi), `test-town-reckless` (đèn đỏ, quá tốc độ, không xi nhan; điểm 238,4 giây) và `test-town-red` (chỉ vượt đèn đỏ: về sớm hơn 0,8 giây, điểm 152,5 so với 123,3).
- Đứng yên lúc đầu: 5 giây mất 4,8; 10 giây mất 9,0; 15, 20, 25 giây đều mất 31,5; 30 giây mất 31,6 (lỡ lượt người đi bộ giây 25–34 rồi lỡ một pha đèn). Bám sau xe buýt thay vì vượt: chậm hơn 7,8 giây.
- Dòng xe: 9 nguồn (thêm đường giao hàng, 20 giây một xe), 265 xe tới giây 380, cùng lúc nhiều nhất 55 xe. Mỗi xe có loại `car`, `lorry` hoặc `bus` trong dữ liệu màn.
- Cuối quốc lộ, cả hai làn chỉ có mũi tên đi thẳng: quay đầu ở đó là đi sai làn (+3 giây).
- 500 lượt đúng luật lái ẩu (xuất phát trễ, chạy chậm, phanh sớm): không lượt nào bị phạt hay va chạm.

Ghi sau vòng soát thứ tư (2027-01-01, `SIM_VERSION` 19 không đổi, chỉ đổi dữ liệu màn và máy lái thử; kết quả chạy máy, chờ chủ dự án duyệt). Các số 127,3 giây, đèn bắt đầu ở giây 28, chu kỳ 29 giây, xe buýt ở mét 130, xe tải 45 km/h, 265 xe và bảng "đứng yên lúc đầu" ở đoạn trên là của vòng thứ ba.

- Mở màn có xe ngay từ đầu: xe buýt xuất phát ở mét 104 của đường kho (trước mặt người chơi 42 m, trong khung hình), hai xe đi ngược chiều trên đường kho, một xe 20 km/h ở làn phải đại lộ, ba xe 30 km/h đi ngược chiều từ quốc lộ về vòng xuyến. Người đi bộ qua vạch từ giây −4 tới giây 2 rồi 30 giây một lượt.
- Đèn trạm 4: đại lộ xanh 18 giây, hướng còn lại xanh **3 giây** (trước 4), vàng 3,5 giây, chu kỳ **28 giây**; đại lộ đỏ 6,5 giây. Dời pha đèn mỗi 0,5 giây qua cả chu kỳ (56 pha): lượt đúng luật về trong 125,0 tới 132,2 giây (chênh 7,2 giây, độ lệch chuẩn 2,3), thời điểm qua trạm 4 chênh nhiều nhất 7,8 giây. Người vượt đèn bị phạt ở 12 pha khi có xe và 13 pha khi đường vắng, không pha nào có lợi.
- Lượt đúng luật do máy lái: **126,3 giây** (điểm 122,3). Hạn giao vẫn **170 giây** = 126,3 + 28 + 10, làm tròn lên bội số của 10. Dòng xe lệch từ −10 tới +10 giây: 126 tới 133 giây, không lượt nào bị phạt, lượt nào cũng vượt ít nhất một xe tải.
- Ba replay mẫu: `test-town-clean` (điểm 122,3), `test-town-reckless` (20 lỗi, điểm 229,7) và `test-town-red` (chỉ vượt đèn đỏ: về sớm hơn 1,0 giây, điểm 151,3).
- Đứng yên lúc đầu: 5 giây mất 4,2; 10 giây mất 9,3; 15 tới 30 giây đều mất 33,3. Bám sau xe chậm ở đại lộ thay vì vượt: chậm hơn 17,0 giây.
- Xe tải nay chạy **40 km/h** (trước 45), 8 giây một xe. Thêm nguồn xe đi ngược chiều trên quốc lộ (24 giây một xe, từ giây 44). Dòng xe: 10 nguồn, 268 xe tới giây 380; cùng lúc nhiều nhất 51 xe, và không quá 54 xe khi cả dòng xe lệch từ −10 tới +10 giây (test chặn ở 55).
- Lượt đúng luật không đi quá 15 giây mà không có xe nào trong 40 m để quan sát (khi dòng xe lệch ±10 giây: không quá 24 giây).
- 500 lượt đúng luật lái ẩu: không lượt nào bị phạt hay va chạm, đều ba sao, 134,2 tới 154,6 giây (trung vị 142,3).

Ghi sau vòng soát thứ năm (2027-01-01, `SIM_VERSION` 20, kết quả chạy máy, chờ chủ dự án duyệt). Các số 126,3 giây, bảng "đứng yên lúc đầu", số liệu ba replay và 500 lượt ở đoạn vòng thứ tư là của bản `SIM_VERSION` 19.

- **Luật nhường đường đọc theo xi nhan.** Xe khác bật xi nhan trong 30 m cuối trước nút (cùng một con số cho luật và cho phần vẽ). Xe đã vào 30 m đó mà lối nó chọn không cắt đường mình thì vào trước mặt nó không bị phạt `NO_YIELD`; ví dụ xe trong vòng xuyến đang xi nhan phải để ra ngay lối này. Xe còn ở xa hơn 30 m, xe đi tiếp trong vòng xuyến và xe đã ở trong nút thì vẫn phải nhường như cũ. Xe khác không bao giờ xi nhan một lối rồi đi lối khác.
- **Người lái mẫu là "người lái cẩn thận không bao giờ bị phạt", không phải thời gian đúng luật nhanh nhất.** Vẫn không phạt mà nhanh hơn nó: chạy quá 4 km/h ở mọi nơi (trung vị nhanh hơn 3,8 giây, nhiều nhất 11,1 giây), nhận khoảng trống 2,5–2,7 giây (nhanh hơn 3,7 giây ở vòng xuyến, 6,6 giây ở trạm 10). Mức dung sai 4 km/h không đổi. Người lái mẫu chỉ tin lối ra của xe khác khi xe đó đã trong 30 m cuối được nửa giây.
- Đèn trạm 4 bắt đầu ở giây 2,5 của chu kỳ: lượt đúng luật chờ đỏ thật rồi về trong **130,5 giây** (điểm 126,5). Hạn giao vẫn **170 giây** = 130,5 + 28 + 10, làm tròn lên bội số của 10. Dòng xe lệch từ −10 tới +10 giây: 129 tới 135 giây.
- Người đi bộ qua vạch từ giây −4 tới giây 2 rồi **20 giây một lượt** (trước 30), để đứng yên lúc đầu vẫn mất thời gian dù lượt đúng luật đã chờ đèn: đứng 5 hay 10 giây mất 12,8 giây; 15 tới 30 giây mất 30,6 giây. Bám sau xe chậm ở đại lộ thay vì vượt: chậm hơn 12,9 giây.
- Ba replay mẫu: `test-town-clean` (điểm 126,5), `test-town-reckless` (21 lỗi, điểm 234,3) và `test-town-red` (chỉ vượt đèn đỏ: về sớm hơn 4,1 giây, điểm 152,4). Lượt vượt đèn qua vạch 1,6 giây trước khi đèn xanh; lệnh dựng replay báo lỗi nếu khoảng đó dưới 1,5 giây.
- Không bao giờ nhường đường, dòng xe lệch từ −10 tới +10 giây (21 lượt): bị phạt `NO_YIELD` ở 4 lượt, mỗi lượt thiệt 24,4 tới 25,8 giây; 17 lượt còn lại không phạm luật (khoảng trống nó nhận vẫn hợp lệ), nhanh hơn người lái mẫu nhiều nhất 6,2 giây.
- 500 lượt đúng luật lái ẩu: không lượt nào bị phạt hay va chạm, đều ba sao, 139,2 tới 161,6 giây (trung vị 148,9).

### 13.3. Thị trấn thử

Một bản đồ để dựng và kiểm core gameplay: tuyến khoảng 1,57 km (bản đầu 3,1 km, bản trước 1,2 km), từ kho tới điểm giao qua 11 trạm.

| Trạm | Đoạn đường | Tình huống | Lỗi kiểm được |
|---|---|---|---|
| 1 | Rời lề ở kho, đường dân cư 40 km/h, vạch đi bộ | Xuất phát, giữ tốc độ, nhường người đi bộ | Quá tốc độ, không nhường |
| 2 | Ngã ba không có đường thẳng; một nhánh là đường cấm | Bắt buộc chọn lối ra | Vào đường cấm |
| 3 | Đại lộ 2 làn mỗi chiều, 60 km/h, xe buýt chạy chậm | Xi nhan, chuyển làn, hủy chuyển làn | Không xi nhan, xi nhan trễ, xi nhan sai bên |
| 4 | Ngã tư đèn, mũi tên làn, vạch liền; phải rẽ trái | Vào đúng làn sớm, dừng đèn | Sai làn, đè vạch liền, đèn vàng, đèn đỏ |
| 5 | Hai làn nhập còn một | Nhập làn trước khi hết | Bị dừng cuối làn |
| 6 | Vòng xuyến 2 làn, 4 lối, 30 km/h; ra lối thứ ba | Nhường xe trong vòng, đổi làn, ra đúng lối | Lỡ lối, không nhường |
| 7 | Quốc lộ 386 m, 2 làn chiều đi, 80 km/h, vạch liền giữa hai chiều, xe tải 45 km/h ở làn phải, xe ngược chiều | Vượt xe tải bằng làn trái, giảm xuống 50 km/h trước khúc cua | Quá tốc độ, không xi nhan khi đổi làn, đè vạch liền |
| 8 | Khúc cua 50 km/h bán kính 120 m, vùng 50 km/h bắt đầu 60 m trước cua | Giữ 50 km/h qua cua | Quá tốc độ, hàng xô |
| 9 | Ngã ba không đèn, đường của người chơi là đường ưu tiên, 2 làn rẽ phải | Rẽ phải đúng làn, xe nhánh bên chờ | Không xi nhan |
| 10 | Ngã tư không đèn, đường lớn là đường ưu tiên | Rẽ trái từ làn trái, nhường xe ngược chiều | Sai làn, không nhường |
| 11 | Đường có dải phân cách, 60 km/h, điểm giao bên kia; đoạn đầu cấm dừng đỗ | Quay đầu, tấp lề đúng chỗ | Dừng đỗ sai |

- **Chọn sai lối ra thì đi tiếp được**: mỗi lối sai là một đường cụt dài 60 tới 116 m, cuối đường có chỗ quay đầu để trở lại đúng nút đó. Sai thì chỉ mất thời gian.
- Dẫn đường bằng bản đồ nhỏ ở góc màn hình và biển báo lối rẽ kế tiếp (2027-01-01: bỏ vạch dẫn đường trên mặt đường).
- Người và xe khác: xe chậm cùng chiều, xe ngược chiều, xe cắt ngang, người đi bộ. Tất cả chạy theo kịch bản của màn, giống nhau ở mọi lượt.
- Xe khác đổi sang làn trái khi bị giữ chân (2027-01-02, `SIM_VERSION` 23, chờ duyệt): xe đang chạy từ 20 km/h trở lên, chậm hơn tốc độ nó muốn ít nhất 10 km/h vì xe dẫn cũng chậm như thế, thì bật xi nhan trái 60 tick rồi sang làn trái trong 60 tick nếu chỗ bên đó trống. Nó không đổi làn trong vòng xuyến, trong 60 m cuối đoạn đường, qua vạch liền, sang làn ngược chiều hay làn lề, hoặc khi từ làn trái không còn lối hợp lệ cho lộ trình của nó. Nó chừa cho người chơi ở phía sau trong làn đó quãng dừng của người chơi cộng 9,5 m (24,9 / 44,2 / 71,2 m khi người chơi chạy 40 / 60 / 80 km/h), và chừa quãng dừng của chính nó sau đuôi xe phía trước. Từ `SIM_VERSION` 24: xe có tốc độ chạy dưới 60 km/h không sang làn trái; xe không sang làn trái sẽ hết ở phía trước trên cùng đoạn đường, cũng không sang làn sát tim đường khi có xe đang vượt ở làn ngược chiều cạnh nó (cách dưới quãng dừng dài hơn của hai xe cộng 9,5 m), hoặc khi có xe từ chiều bên kia đang lấn sang chính làn đó chạy tới (`SIM_VERSION` 25; cách dưới tổng quãng dừng của hai xe cộng 9,5 m); bật xi nhan mà 5 giây sau vẫn chưa có chỗ thì tắt xi nhan và 10 giây sau mới thử lại. Chưa có nhánh về làn phải. Ở thị trấn thử hiện không xe nào đổi làn (đỗ 340 giây, 21 ca lệch dòng xe); dòng xe 65 km/h cho làn trái quốc lộ chưa thêm được vì vượt trần 55 xe. Mũi tên cảnh báo làn của người chơi nay cũng bật khi làn đích có xe chậm hơn ở phía trước (kể cả xe đang sang làn đó) trong quãng người chơi cần để giảm về tốc độ của nó.
- Để ngoài: cao tốc, đêm, đường sắt, cấm theo giờ. **Mưa** vẫn ở chương 5, nhưng độ bám đường và tầm nhìn là thông số của màn ngay từ core.
- Cần thêm vào danh sách kiểm tra luật ở mục 9: nghĩa vụ giảm tốc độ và tăng khoảng cách khi trời mưa.
