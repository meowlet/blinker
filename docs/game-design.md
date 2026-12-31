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

- Khi thả W hoặc S: tốc độ lệch không quá 2,5 km/h so với bội số của 10 thì hút về số đó. Không hút theo biển báo.
- Dưới 5 km/h thì dừng hẳn.
- Chuyển làn mất 1,5 giây, bấm phím ngược lại để hủy. Xe đứng yên thì không sang làn được.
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
| Vượt đèn vàng khi còn kịp dừng | +10 giây |
| Vượt đèn đỏ | +20 giây |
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
- Tốc độ hiện cạnh xe.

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

## 11. Câu hỏi còn mở

- Có hay nhầm A/D với ← → không? Nếu có thì cân nhắc gộp phím lại.
- 1,5 giây sang làn có chậm quá không?
- Thả W mà xe vẫn chạy đều có thuận tay không?
- Mức phạt đã đủ để chạy ẩu không có lợi chưa?
- ~~Tên game?~~ Đã chốt 2026-12-31: **Blinker**.

## 12. Ghi chú về bản thử

`prototype/index.html` là một file duy nhất, mở bằng trình duyệt là chạy. **File này chưa có trong repo** (2026-12-31): cần chép vào `prototype/` trước Bước 1. Có chế độ **Xem mẫu** và **Tự lái**.

- Các số đang dùng: giới hạn 50 rồi 40 km/h, vạch dừng cách tâm giao lộ 12 m, vạch liền bắt đầu cách tâm 50 m, làn rộng 3,5 m.
- Đèn hướng người chơi: xanh tới giây 8, vàng tới 11, đỏ tới 22, sau đó xanh. Chu kỳ 40 giây.
- Lượt mẫu: 37,5 giây, không lỗi. Đã thử tự động trên Chrome.
- Va chạm tính gần đúng bằng các hình tròn.
- Còi chỉ phát tiếng, chưa ảnh hưởng tới xe khác.
- Dùng để tham khảo hành vi và con số. Không chép nguyên vào repo.
