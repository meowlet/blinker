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
| Nhấn nhanh S 2 lần | Phanh khẩn cấp |
| Q / E | Bật, tắt xi nhan trái / phải |
| A / D | Sang làn trái / phải |
| ← / → | Dịch lựa chọn sang lối ra bên trái / phải |
| Space | Còi |
| R | Chơi lại |
| Esc | Tạm dừng |

Chi tiết:

- Giữ W tăng 12 km/h mỗi giây: từ 0 lên 50 km/h mất 4,2 giây (trước 2027-01-01: 7,2 km/h mỗi giây, 6,9 giây).
- Giữ S: phanh bắt đầu ở 10,8 km/h mỗi giây và mạnh dần tới 21,6 km/h mỗi giây sau 2/3 giây. Quãng dừng: 12,0 m ở 40 km/h, 18,2 m ở 50 km/h, 25,7 m ở 60 km/h (trước: 13,6 m, 20,3 m, 28,3 m). Phanh khẩn cấp giữ nguyên.
- Khi thả W hoặc S: tốc độ lệch không quá **4 km/h** so với bội số của 10 thì xe về số đó (2027-01-01, trước là 2,5 km/h; chờ chủ dự án duyệt). Nhờ vậy thả ga ở bất kỳ đâu tới giới hạn + 4 km/h là xe về đúng giới hạn, không còn tốc độ lơ lửng 52,5–54 km/h. Lệch hơn 4 km/h (ví dụ 54,1–55,9 trên đường 50) thì xe giữ nguyên tốc độ đó và bị tính quá tốc độ.
- Xe về số đó **từ từ, mỗi tick tối đa 0,1 km/h** (2027-01-01, chờ duyệt; trước đó nhảy ngay trong một tick, nên nhấp nhả ga tăng tốc nhanh gấp rưỡi giữ ga). Xe **không bao giờ tự tăng tốc vượt mức được phép tại chỗ xe đang đứng** (giới hạn của đoạn đường và tốc độ an toàn của cua, của nhánh rẽ): trong vòng xuyến an toàn 25 km/h, thả ga ở 26–29 km/h thì xe về 25 chứ không lên 30; ở chỗ quay đầu an toàn 15 km/h, 16–19 km/h về 15. Dưới 10 km/h xe không tự tăng tốc: nhả phanh ở 6–9,9 km/h thì xe giữ nguyên tốc độ đó. Dưới 5 km/h xe dừng hẳn như cũ.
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

### Vòng xuyến (chưa làm)

1. Q trước khi vào, S để nhường xe đang trong vòng.
2. Vào rồi thì xe tự chạy vòng, lỡ lối thì chạy thêm vòng nữa.
3. Qua lối ngay trước lối cần ra thì bấm E.
4. Nhiều làn: D để sang làn ngoài. → để ra khỏi vòng.

### Trường hợp khác (chưa làm)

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
| Đè vạch liền | +5 giây |
| Quá tốc độ (hơn 4 km/h, kéo dài hơn 1,2 giây) | +5 giây |
| Vào cua quá nhanh (trên 38 km/h) | +5 giây, đây là luật của game |
| Vượt đèn vàng khi còn kịp dừng | +30 giây (2027-01-01, trước là +10; chờ chủ dự án duyệt): bằng mức vượt đèn đỏ, vì +10 giây rẻ hơn thời gian chờ đỏ 19,5 giây ở trạm 10 |
| Vượt đèn đỏ | +30 giây |
| Va chạm | Hủy lượt |

Dự kiến thêm: đi vào đường cấm và dừng đỗ sai (+10 giây), ngược chiều (hủy lượt), không nhường đường.

**Quy tắc cân bằng:** mức phạt phải lớn hơn thời gian lợi được. Mỗi màn cần một test cho lối chơi cố tình phạm luật, đảm bảo điểm tệ hơn chạy đúng luật.

Vòng xuyến: xi nhan đủ khi vào và ra thì thưởng, không xi nhan thì chỉ nhắc.

## 6. Hiển thị

- Xe ở khoảng 1/4 đến 1/5 tính từ đáy màn hình. Thấy trước khoảng 5 giây: 50 km/h cần 70 m, 80 km/h cần 110 m.
- Camera xoay theo xe khi rẽ, khoảng nửa giây. Sau này có tùy chọn giữ cố định hướng bắc.
- Biển vẽ phẳng cạnh đường, to hơn thật khoảng 3 lần, luôn thẳng đứng theo màn hình. Đến gần thì phóng to ở góc phải.
- Chỉ hiện mặt biển dành cho hướng của người chơi.
- Lối đang chọn hiện mũi tên vàng trên mặt đường, lối khác mờ.
- Tốc độ hiện trên biển vàng ở giữa đáy màn hình.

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
- [ ] Đèn vàng: khi nào được đi tiếp.
- [ ] Nhường đường khi rẽ trái, trong vòng xuyến và cho người đi bộ.
- [ ] Giờ và đoạn đường cấm bóp còi.

Đã kiểm tra (2027-01-01) — tốc độ tối đa, dùng cho giới hạn của thị trấn thử:

- Văn bản: **Thông tư 38/2024/TT-BGTVT**, hiệu lực từ 2025-01-01, thay Thông tư 31/2019/TT-BGTVT. Đọc qua bản đăng trên luatvietnam.vn; **chưa đọc bản gốc trên cổng văn bản nhà nước**. Thông tư 09/2025/TT-BXD có sửa thông tư này (theo kết quả tìm kiếm chỉ đổi tên bộ, chưa so từng chữ); bản hợp nhất 74/2026/VBHN-TT-BXD chưa đối chiếu.
- Điều 6, Bảng 1 — trong khu đông dân cư, xe cơ giới (trừ xe ở Điều 7, 8): **60 km/h** trên đường đôi và đường một chiều có từ hai làn xe cơ giới trở lên; **50 km/h** trên đường hai chiều và đường một chiều có một làn xe cơ giới.
- Điều 6, Bảng 2 — ngoài khu đông dân cư, đường đôi / đường hai chiều: ô tô con, ô tô tới 28 chỗ (trừ xe buýt), xe tải tới 3,5 tấn **90 / 80 km/h**; ô tô trên 28 chỗ, xe tải trên 3,5 tấn 80 / 70; xe buýt, đầu kéo sơ mi rơ moóc, mô tô, ô tô chuyên dùng 70 / 60; ô tô kéo rơ moóc, xe bồn, xe trộn 60 / 50.
- Điều 7: xe máy chuyên dùng, xe gắn máy 40 km/h.
- Áp vào thị trấn thử (xe giao hàng là ô tô tải nhẹ): đại lộ và đường giao hàng có dải phân cách, trong khu dân cư → 60 km/h; quốc lộ hai chiều ngoài khu dân cư → 80 km/h; các đường hai chiều còn lại trong khu dân cư giữ 50 km/h hoặc thấp hơn theo biển.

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
- Đường vắng: lượt đúng luật do máy lái mất **126,7 giây**, không lỗi. Có xe khác: **152,5 giây**, không lỗi, ba sao (152,4 giây trước khi nới mức hút tốc độ lên 4 km/h).
- Hạn giao **190 giây** = lượt đúng luật có xe (152,4) + chu kỳ đèn dài nhất (26) + 10, làm tròn lên bội số của 10.
- Đèn ở trạm 4: xanh 6 giây, vàng 3,5 giây. Đèn ở trạm 10: xanh 3 giây, vàng 3,5 giây, chu kỳ 26 giây. Vàng dài 3,5 giây vì lối vào 60 km/h cần 186 tick để dừng kịp.
- Vạch đi bộ ở trạm 1 cách đầu đường 75 m; lượt đúng luật đứng chờ người đi bộ ở đó khoảng 2,6 giây.
- Ở trạm 10 mỗi pha xanh chỉ kịp cho một hoặc hai xe qua. Vì thế lịch xe hiện **không còn xe cắt ngang đúng lúc người chơi tới trạm 9**: nếu có, lượt đúng luật lỡ thêm một chu kỳ (178,4 giây). Tình huống nhường ở trạm 9 chờ lịch xe mới.

## 12. Ghi chú về bản thử

`prototype/index.html` là một file duy nhất, mở bằng trình duyệt là chạy. **File này chưa có trong repo** (2026-12-31): cần chép vào `prototype/` trước Bước 1. Có chế độ **Xem mẫu** và **Tự lái**.

- Các số đang dùng: giới hạn 50 rồi 40 km/h, vạch dừng cách tâm giao lộ 12 m, vạch liền bắt đầu cách tâm 50 m, làn rộng 3,5 m.
- Đèn hướng người chơi: xanh tới giây 8, vàng tới 11, đỏ tới 22, sau đó xanh. Chu kỳ 40 giây.
- Lượt mẫu: 37,5 giây, không lỗi. Đã thử tự động trên Chrome.
- Va chạm tính gần đúng bằng các hình tròn.
- Còi chỉ phát tiếng, chưa ảnh hưởng tới xe khác.
- Dùng để tham khảo hành vi và con số. Không chép nguyên vào repo.

## 13. Cập nhật sau buổi brainstorm 2026-12-31

Mục này **thay cho** các chỗ khác nhau ở mục 4, 5 và 12. Dòng ghi "đề xuất" là ý của Claude, chưa được duyệt riêng.

### 13.1. Bối cảnh và điểm

- Game là **giao hàng**: nhận hàng ở kho, lái tới điểm giao, tấp lề để giao.
- Không dựng từ bản thử `prototype/index.html`. Các con số ở mục 12 chỉ còn là tham khảo.
- Điểm leaderboard vẫn là một con số tính bằng giây, thấp hơn là tốt hơn (đề xuất):

| Yếu tố | Tính |
|---|---|
| Thời gian giao | Số bước từ lúc xuất phát tới lúc dừng ở điểm giao, đổi ra giây |
| Vi phạm luật | Cộng giây phạt theo bảng mục 5 |
| Hàng bị xô | Cộng giây phạt khi vào cua nhanh hơn tốc độ an toàn (+5) hoặc dùng phanh khẩn cấp (+3). Thay cho lỗi "vào cua quá nhanh (trên 38 km/h)" |
| Xi nhan đủ ở vòng xuyến | Trừ 2 giây mỗi lần (vào, ra) |
| Va chạm, đi ngược chiều | Hủy đơn |

- Nhường người đi bộ là luật, nên không nhường thì phạt (+10), không phải thưởng.
- Sao (đề xuất): 1 sao là giao tới nơi; 2 sao là kịp hạn giao; 3 sao là kịp hạn và không có giây phạt nào.
- Tiền không vào điểm. Màn kết quả có thể ghi mức phạt ngoài đời của từng lỗi, sau khi tra văn bản.

### 13.2. Điều khiển (đề xuất)

| Thay đổi | Lý do |
|---|---|
| Phanh khẩn cấp là phím **Space**, bỏ "nhấn nhanh S 2 lần" | Nhấp S hai lần để giảm nhẹ tốc độ sẽ bị hiểu nhầm thành phanh gấp |
| Còi chuyển sang **H**, chưa làm trong core | Còi chưa ảnh hưởng gì tới xe khác |
| Xi nhan **tự tắt sau khi chuyển làn xong**, giống sau khi rẽ | Quên tắt là việc vặt, không dạy điều luật nào |
| Vòng xuyến không có phím riêng | Vòng xuyến là một vòng đường có các nút nhỏ; → là "ra ở nút kế tiếp", D là sang làn ngoài, như mọi nơi khác |

Chỗ thiết kế cũ chưa nói, nay chốt (đề xuất):

- Lối ra bên trái hướng đi thẳng và quay đầu cần xi nhan trái; bên phải cần xi nhan phải; đi thẳng không xi nhan.
- Lối ra đổi được cho tới khi xe qua vạch dừng.
- Xe **không tự phanh** khi gặp xe chậm phía trước. Giữ khoảng cách là việc của người chơi.
- Không bắt đầu chuyển làn được nếu đoạn đường còn lại không đủ cho 1 giây (thời gian chuyển làn) ở tốc độ hiện tại.
- Tay trái lái xe (W, S, A, D, Q, E, Space), tay phải chọn đường (←, →).

Giữ nguyên, chờ chơi thử: A/D tách khỏi ← →, thả W thì chạy đều. Thời gian sang làn đã rút từ 1,5 còn 1 giây (2027-01-01).

### 13.3. Thị trấn thử

Một bản đồ để dựng và kiểm core gameplay: vòng khép kín khoảng 1,2 km (trước 2027-01-01: 3,1 km), từ kho tới điểm giao qua 11 trạm.

| Trạm | Đoạn đường | Tình huống | Lỗi kiểm được |
|---|---|---|---|
| 1 | Rời lề ở kho, đường dân cư 40 km/h, vạch đi bộ | Xuất phát, giữ tốc độ, nhường người đi bộ | Quá tốc độ, không nhường |
| 2 | Ngã ba không có đường thẳng; một nhánh là đường cấm | Bắt buộc chọn lối ra | Vào đường cấm |
| 3 | Đại lộ 2 làn mỗi chiều, 60 km/h, xe buýt chạy chậm | Xi nhan, chuyển làn, hủy chuyển làn | Không xi nhan, xi nhan trễ, xi nhan sai bên |
| 4 | Ngã tư đèn, mũi tên làn, vạch liền; phải rẽ trái | Vào đúng làn sớm, dừng đèn | Sai làn, đè vạch liền, đèn vàng, đèn đỏ |
| 5 | Hai làn nhập còn một | Nhập làn trước khi hết | Bị dừng cuối làn |
| 6 | Vòng xuyến 2 làn, 4 lối; ra lối thứ ba | Nhường xe trong vòng, đổi làn, ra đúng lối | Lỡ lối, không nhường |
| 7 | Quốc lộ 1 làn mỗi chiều, 80 km/h, xe tải chậm, vạch đứt rồi vạch liền | Vượt bằng làn ngược chiều | Vượt ở vạch liền, va xe ngược chiều |
| 8 | Khúc cua có biển giảm tốc | Giảm tốc trước cua | Hàng xô |
| 9 | Ngã ba không đèn, biển nhường đường | Nhường xe trên đường ưu tiên | Không nhường |
| 10 | Ngã năm có đèn | Chọn đúng một trong bốn lối ra | Xi nhan một bên, đi bên kia |
| 11 | Đường có dải phân cách, 60 km/h, điểm giao bên kia; đoạn đầu cấm dừng đỗ | Quay đầu, tấp lề đúng chỗ | Dừng đỗ sai |

- **Chọn sai lối ra thì đi tiếp được** (đề xuất): mỗi lối sai là một đường cụt dài 150 m, cuối đường có chỗ quay đầu để trở lại đúng nút đó. Sai thì chỉ mất thời gian.
- Có vạch dẫn đường kiểu GPS cho tuyến nên đi.
- Người và xe khác: xe chậm cùng chiều, xe ngược chiều, xe cắt ngang, người đi bộ. Tất cả chạy theo kịch bản của màn, giống nhau ở mọi lượt.
- Để ngoài: cao tốc, đêm, đường sắt, cấm theo giờ. **Mưa** vẫn ở chương 5, nhưng độ bám đường và tầm nhìn là thông số của màn ngay từ core.
- Cần thêm vào danh sách kiểm tra luật ở mục 9: nghĩa vụ giảm tốc độ và tăng khoảng cách khi trời mưa.
