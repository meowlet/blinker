# Biển báo tải từ Wikimedia Commons: ghi chú kiểm tra

Tải ngày 2026-12-31 bằng `scripts/fetch-signs.ts` theo `codes.json`. File giữ nguyên từng byte như trên Commons (sha1 khớp với sha1 API trả về), chưa làm sạch, chưa tối ưu.

## Không có gì nguy hiểm

Cả 8 file: không có `script`, `foreignObject`, `image`, `use`, `a`, thuộc tính sự kiện `on*`, `href`/`xlink:href`, `url(...)`, `<style>`, `class`, doctype, entity hay `<?xml-stylesheet?>`. URL trong file chỉ gồm khai báo `xmlns:*`, một `rdf:resource` trong `metadata` và địa chỉ Inkscape trong comment đầu file; không cái nào được tải khi vẽ.

## Từng biển

| Mã    | Biển                        | File           | viewBox (width × height)                       | Byte | So với QCVN 41:2024                                                                                                               |
| ----- | --------------------------- | -------------- | ---------------------------------------------- | ---- | --------------------------------------------------------------------------------------------------------------------------------- |
| P.102 | Cấm đi ngược chiều          | `p-102.svg`    | `0 0 702 702` (702 mm × 702 mm)                | 2298 | Tên và mã khớp Điều 22. Tròn đỏ D = 700, vạch trắng ngang 490 × 100: **chưa so được** kích thước vạch trắng                       |
| P.127 | Tốc độ tối đa cho phép, 30  | `p-127-30.svg` | `0 0 701.99998 702` (702 mm × 702 mm)          | 5672 | Tên và mã khớp Điều 22. D = 700, viền đỏ 100: khớp Bảng 1. Kiểu chữ số: **chưa so được**                                          |
| P.127 | 40                          | `p-127-40.svg` | như trên                                       | 5029 | như trên                                                                                                                          |
| P.127 | 50                          | `p-127-50.svg` | như trên                                       | 5876 | như trên                                                                                                                          |
| P.127 | 60                          | `p-127-60.svg` | như trên                                       | 5588 | như trên; số 6 là số 9 xoay 180°                                                                                                  |
| P.127 | 80                          | `p-127-80.svg` | như trên                                       | 6809 | như trên                                                                                                                          |
| P.130 | Cấm dừng xe và đỗ xe        | `p-130.svg`    | `0 0 702 702` (702 mm × 702 mm)                | 3118 | Tên và mã khớp Điều 22. D = 700, viền đỏ 100, hai vạch đỏ chéo rộng 50: khớp Bảng 1. Nền xanh: **chưa so được**                   |
| W.208 | Giao nhau với đường ưu tiên | `w-208.svg`    | `0 0 650.76001 573.22198` (cùng số, đơn vị mm) | 2374 | Tên khớp Điều 29, đỉnh hướng xuống: khớp Điều 29. Cạnh 700, viền đỏ 50, bán kính lượn 35: khớp Bảng 1. Nền vàng: **chưa so được** |

Nguồn đã đọc thật: Điều 12 (Bảng 1, hệ số 1), Điều 22, Điều 25, Điều 29 của QCVN 41:2024/BGTVT qua bản chép trên hethongphapluat.com; danh sách biển trên Wikipedia tiếng Việt; trang file và category trên Commons. **Không đọc được Phụ lục B, C** (hình vẽ mẫu từng biển), nên hình vẽ bên trong (kiểu chữ số, vạch trắng P.102, màu nền P.130 và W.208) chỉ khớp với Wikipedia và Commons, chưa đối chiếu với văn bản. Màu trong file: đỏ `#f00a0a`, xanh `#0046aa`, vàng `#ffd70f`, đen `#000000`, trắng `#ffffff`.

## Xem hình

Vẽ bằng Chrome ở 512 px và tờ gộp 48 px (cỡ trong game): cả 8 biển hiện đúng, không thiếu nét. Ở 48 px số 30, 40, 50, 60, 80 đều đọc được và phân biệt được; P.130 và W.208 rõ. Các file không có viền trắng ngoài cùng, mép đỏ chạm sát viewBox (dư 1 đơn vị mỗi bên ở biển tròn).

## Thứ bước dựng sẽ từ chối

Chạy `checkSvg` của `scripts/asset-checks.ts` (chỉ đọc) trên từng file: 29 tới 59 lỗi mỗi file, cùng một nhóm nguyên nhân.

| Thứ                                                                                                      | File           | Ghi chú                                                                                                                                                                                                     |
| -------------------------------------------------------------------------------------------------------- | -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Thuộc tính `style` (màu nằm trong `style`, không có `fill`/`stroke` rời)                                 | cả 8           | Phải chuyển thành thuộc tính; bỏ `opacity:1`, `paint-order`, `stroke-dasharray`…                                                                                                                            |
| `transform`                                                                                              | cả 8           | Lớp ngoài luôn có `translate`. Biển tốc độ có `matrix` lật gương (tỉ lệ âm) và `scale(-1,1)`; `p-127-60` có `rotate(180, …)`; `p-130` có `rotate(-45)` và `matrix`. Phải nhập vào tọa độ, không thể chỉ xóa |
| `metadata` (RDF, `cc:`, `dc:`), `sodipodi:namedview`, `defs` rỗng                                        | cả 8           | Xóa được                                                                                                                                                                                                    |
| Thuộc tính `inkscape:*`, `sodipodi:*`, `xmlns:*`, `id`, `version`, `width`/`height` theo mm trên `<svg>` | cả 8           | Xóa được                                                                                                                                                                                                    |
| `aria-label` và `font-family: Giaothong1` trong `style` của `<g>`                                        | 5 biển tốc độ  | Không có `<text>`: chữ số đã là `path` và `rect`; font không được dùng khi vẽ. `aria-label` là nhãn cũ còn sót (ví dụ "20", "90" trong biển 60); `p-127-50` và `p-127-80` còn `<g>` rỗng                    |
| `rect` bo tròn (`rx`, `ry`) trắng đè lên đen để tạo lỗ số 0, 8                                           | 30, 40, 50, 80 | Được phép; lỗ là hình trắng đè, không phải lỗ thật                                                                                                                                                          |
| `path` chỉ có nét (`fill:none`, nét 70, `stroke-linejoin: round`)                                        | `w-208`        | Viền đỏ là nét vẽ, không phải hình tô                                                                                                                                                                       |
| viewBox `701.99998`                                                                                      | 5 biển tốc độ  | Lệch 0,00003% so với vuông                                                                                                                                                                                  |

Không file nào có `text`, `font`, `clipPath`, `mask`, `filter`, gradient, `use`, `image`.
