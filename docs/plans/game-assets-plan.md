# Game assets: kế hoạch thực hiện

> **Cho agent thực hiện:** làm theo mục Workflow của `CLAUDE.md`. Mỗi bước có ô `- [ ]` để đánh dấu. Task 1 và 2 làm tuần tự; từ Task 3 trở đi mỗi task một agent, chạy song song, rồi một agent khác soát (chỉ đọc).

**Mục tiêu:** thay các hình vẽ tạm bằng code trong `src/game/render/` bằng bộ asset vector thống nhất (xe, người, vật cạnh đường, icon HUD) và biển báo Việt Nam thật lấy từ Wikimedia Commons, đưa vào game từng nhóm một mà không lúc nào game mất hình.

**Kiến trúc:** asset là file SVG trong `assets/`, có một manifest ghi kích thước và tâm xoay. Một script dựng kiểm tra và tối ưu chúng thành `public/assets/`. `render` nạp qua một bảng tra duy nhất; asset nào chưa có thì bảng tra trả về hình vẽ tạm hiện tại, nên mỗi nhóm asset vào game độc lập.

**Công nghệ:** SVG viết tay (không dùng công cụ sinh ảnh), PixiJS 8 (`Assets`, `Graphics.svg`, `GraphicsContext`), Bun script, Vitest, Playwright. Dependency mới cần duyệt: `svgo` (devDependency, tối ưu SVG).

**Spec:** `docs/game-design.md` mục 6 (hiển thị) và mục 9 (biển báo và luật).

**Ngoài phạm vi:** âm thanh, hoạt hình nhân vật theo khung, ảnh raster, đổi luật chơi, đêm và mưa, sprite atlas (chỉ làm khi đo thấy chậm).

## Ràng buộc chung

- `render` chỉ vẽ, không quyết định. Không file nào trong `src/game/sim/` đổi vì plan này.
- Biển báo: quy chuẩn đang áp dụng là **QCVN 41:2024/BGTVT**; lưu **mã biển** trong dữ liệu. Nguồn: Wikimedia Commons, file tên `Vietnam road sign <mã>.svg`. Ghi nguồn và giấy phép từng file **hoãn tới trước khi release** (quyết định 2026-12-31, xem mục "Trước khi release").
- Biển vẽ phẳng cạnh đường, to hơn thật khoảng 3 lần, luôn thẳng đứng theo màn hình; chỉ hiện mặt biển dành cho hướng của người chơi (mục 6).
- Xe dài 4,5 m (`CAR_LENGTH`), làn rộng `LANE_WIDTH_M`; tỉ lệ thế giới `WORLD_PER_M = 10`.
- Màu lấy từ `src/game/render/palette.ts`; màu mới thêm vào đó, không viết số màu rời trong SVG của mình (biển báo giữ màu gốc).
- PixiJS chỉ nằm sau `create-game.ts`; mọi thứ tạo ra được giải phóng trong `destroy()`.
- File dưới khoảng 250 dòng, không comment, không `any`, commit một dòng Conventional Commits.
- Không gửi tên, email hay thông tin dự án trong header khi tải từ Wikimedia; dùng User-Agent chung.

## Kết quả research skill (2026-12-31)

Tìm bằng `bunx skills find` với các từ khóa `svg`, `game assets`, `vector illustration`, `sprite`, `svg icon`.

| Skill | Nguồn | Lượt cài | Dùng cho | Đề xuất |
|---|---|---|---|---|
| `create-game-assets` | `gamedev-skills/awesome-gamedev-agent-skills` (19,7 nghìn sao; cùng repo với 13 skill game đang cài) | 40,9 nghìn | Quy trình: brief hướng mỹ thuật, manifest asset, duyệt một mẫu trước, làm theo họ, ghi nguồn và giấy phép. Nói rõ với SVG thì bỏ qua công cụ raster | **Cài** |
| `pixijs` (đã có) | `.claude/skills/pixijs` | — | Nạp SVG: `references/assets.md`, `references/scene-graphics.md` | Dùng |
| `game-visuals`, `game-ui-ux` (đã có) | cùng repo | — | Hướng nhìn, độ dễ đọc của HUD | Dùng |
| `vector-illustration`, `illustration-plan` | `syi0808/svg-skills` (12 sao) | 152 | Viết SVG minh họa chỉnh sửa được | Không cài: quá ít người dùng, chưa kiểm chứng |
| `svg` | `buruviqis88/agent-skills-kit` | 7 nghìn | SVG chung | Không cài: không tìm thấy repo nguồn trên GitHub |
| `svg-icon-generator` | `jeremylongshore/tons-of-skills-marketplace` | 1,4 nghìn | Icon SVG | Không cài: `game-ui-ux` đủ cho vài icon HUD |
| `layer-game-assets`, `scenario-game-assets`, `spritecook-generate-sprites` | dịch vụ sinh ảnh | — | Sinh ảnh raster qua dịch vụ trả phí | Không hợp: cần vector, không cần dịch vụ ngoài |

Không có skill nào chuyên "asset vector cho game" đủ tin cậy ngoài `create-game-assets`. Quy tắc viết SVG (lưới, tâm xoay, số điểm) vì thế được ghi thẳng trong Task 1 của plan này.

## Kiểm tra nguồn biển báo (2026-12-31)

- Commons có 502 file khớp tên "Vietnam road sign".
- `Vietnam road sign P102.svg` và `Vietnam road sign W208.svg` tồn tại, ghi giấy phép "Public domain", tác giả "Government of Vietnam".
- Có nhiều bản theo quy chuẩn cũ nằm lẫn, tên dạng `Vietnam road sign P.134 (QCVN 41-2016-BGTVT).svg`, và có cả file `.png`. Script phải chọn đúng tên không kèm hậu tố quy chuẩn cũ và chỉ lấy `.svg`.
- Script `tai_bien_bao_vn.py` nhắc trong mục 9 **không có trong repo**; Task 2 viết lại bằng TypeScript.

## Đã quyết (2026-12-31)

1. Cài skill `create-game-assets` (đã cài, commit ở bản `1963ef1`; nằm trong `.agents/skills/`, `.claude/skills/create-game-assets` là liên kết tới đó) và thêm devDependency `svgo` (Task 1 cài).
2. Hướng mỹ thuật: phẳng, nhìn thẳng từ trên xuống, viền tối mảnh, không đổ bóng mềm. Task 1 làm một xe mẫu để duyệt trước khi vẽ hàng loạt.
3. Ghi nguồn và giấy phép từng file: hoãn tới trước khi release.
4. Biển đợt đầu: người dùng trả lời "ok" mà không chọn; tạm lấy phương án hẹp, chỉ bốn loại game đang vẽ (bảng ở Task 2). Mở rộng cho 5 màn của chương 1 khi các màn đó có plan.
5. Bắt đầu sau khi Task 10 của `core-gameplay-plan.md` và các bản sửa sau soát đã xong.

## Cấu trúc file

```
assets/
├── manifest.json            # mọi asset: id, file, rộng/dài theo mét, tâm xoay, trạng thái
├── art-direction.md         # brief: hình khối, viền, bảng màu, tỉ lệ
├── vehicles/*.svg           # xe con, xe buýt, xe tải, xe máy
├── people/*.svg             # người đi bộ
├── props/*.svg              # cột đèn, cây, nhà, điểm giao hàng
├── ui/*.svg                 # icon HUD
└── signs/*.svg + codes.json # biển tải về theo danh sách mã
scripts/
├── fetch-signs.ts           # tải biển theo danh sách mã
└── build-assets.ts          # kiểm tra + svgo → public/assets/, sinh src/game/render/asset-ids.ts
src/game/render/
├── assets.ts                # nạp và tra asset; trả hình tạm khi asset chưa có
└── asset-ids.ts             # sinh tự động: kiểu AssetId
```

```
assets/*.svg + manifest.json ──build-assets──► public/assets/*.svg + asset-ids.ts
                                                        │
create-game ──loadAssets()──► AssetBook ──get(id)──► view (xe, biển, người…)
                                              └── chưa có ──► hình vẽ tạm hiện tại
```

---

### Task 1: Nền tảng asset và một xe mẫu

**Skill:** `create-game-assets`, `game-visuals`, `pixijs` (mở `assets.md`, `scene-graphics.md`), `web-game-playtest`.

**Files:**
- Tạo: `assets/manifest.json`, `assets/art-direction.md`, `assets/vehicles/car-player.svg`, `scripts/build-assets.ts`, `scripts/build-assets.spec.ts`, `src/game/render/assets.ts`, `src/game/render/assets.spec.ts`, `src/game/render/asset-ids.ts` (sinh ra)
- Sửa: `package.json` (script `assets:build`), `src/game/create-game.ts`, `src/game/render/vehicles-view.ts`, `.github/workflows/ci.yml` (bước "asset đã dựng khớp nguồn", giống bước của level)

**Interfaces (các task sau dựa vào):**
- Một dòng manifest: `{ id: string, file: string, widthM: number, lengthM: number, anchor: [number, number], status: "draft" | "approved" }`.
- `loadAssets(): Promise<AssetBook>`; `AssetBook.get(id: AssetId): GraphicsContext | null` (null = chưa có, view vẽ hình tạm); `AssetBook.destroy()`.
- Quy ước SVG: `viewBox` theo đơn vị 1 = 1 cm, mũi xe hướng lên, tâm xoay ghi trong manifest; chỉ dùng `path`, `rect`, `circle`, `polygon`, tô màu phẳng; không `filter`, `mask`, `image`, `text`, `style`, script hay liên kết ngoài.

- [ ] Viết test đỏ cho `build-assets`: từ chối SVG có `script`, `image`, `filter`, liên kết ngoài; từ chối id trùng, file thiếu, `viewBox` lệch tỉ lệ `widthM`/`lengthM` quá 1%.
- [ ] Viết test đỏ cho `assets.ts`: id có trong manifest trả `GraphicsContext`, id chưa dựng trả `null`, `destroy()` giải phóng hết.
- [ ] Viết `art-direction.md` và vẽ `car-player.svg` (4,5 m × 1,8 m), dựng, cho `vehicles-view.ts` dùng nó cho xe người chơi; đèn xi nhan và đèn phanh vẫn vẽ bằng code chồng lên.
- [ ] Chụp màn hình ở 1280×800 và 800×500, kiểm tra xe đọc được khi xoay và khi đứng cạnh vạch; **dừng lại chờ duyệt hướng mỹ thuật**.
- [ ] `typecheck`, `lint`, `test`, e2e; commit `feat(render): add the asset pipeline and the player car`.

### Task 2: Biển báo từ Wikimedia Commons

**Skill:** `create-game-assets`, `pixijs`, `web-security-review` (SVG tải từ ngoài), `web-game-playtest`.

**Files:**
- Tạo: `scripts/fetch-signs.ts`, `scripts/fetch-signs.spec.ts`, `assets/signs/codes.json`, `assets/signs/*.svg`
- Sửa: `assets/manifest.json`, `src/game/render/signs-view.ts`, `docs/game-design.md` mục 9 (bỏ dòng về `tai_bien_bao_vn.py`, ghi kết quả so hình)

Danh sách đợt đầu, theo những gì `signs-view.ts` đang vẽ:

| Mã | Biển | Ghi chú |
|---|---|---|
| P.127 | Tốc độ tối đa cho phép | Mỗi mức tốc độ là một file riêng; cần xác nhận tên file trên Commons cho 30, 40, 50, 60 |
| P.102 | Cấm đi ngược chiều | Đã thấy `Vietnam road sign P102.svg` |
| W.208 | Giao nhau với đường ưu tiên | Đã thấy `Vietnam road sign W208.svg` |
| P.130 | Cấm dừng xe và đỗ xe | Cần xác nhận tên file |

Mã và tên biển trong bảng là theo hiểu biết của tôi về QCVN 41, **chưa đối chiếu với văn bản**; bước đầu của task là đối chiếu.

- [ ] Viết test đỏ cho phần thuần của script: chọn đúng file giữa các bản trùng mã (bỏ bản có hậu tố quy chuẩn cũ, bỏ `.png`).
- [ ] Viết `fetch-signs.ts`: đọc `codes.json`, hỏi API của Commons (`imageinfo`), tải SVG. Mã không tìm thấy thì báo lỗi rõ, không tải bừa.
- [ ] Chạy thật, rồi **so từng hình với QCVN 41:2024/BGTVT** và ghi kết quả vào mục 9 của bản thiết kế; biển nào lệch mẫu hoặc không có thì giữ hình tạm và ghi lại.
- [ ] Đưa SVG qua `build-assets` (cùng bộ lọc `script`/liên kết ngoài); nếu SVG gốc dùng thứ bị cấm (ví dụ `text`, `clipPath`), ghi rõ và xử lý từng file, không nới bộ lọc chung.
- [ ] `signs-view.ts` lấy mặt biển từ `AssetBook`; số trên biển tốc độ đến từ file của đúng mức đó, không vẽ `BitmapText` đè lên.
- [ ] Chụp màn hình từng biển trong game, kiểm tra đọc được ở cỡ thật; `typecheck`, `lint`, `test`, e2e; commit `feat(render): use the real road signs`.

### Task 3–6: Vẽ asset theo nhóm (song song, mỗi task một agent)

Mỗi agent chỉ tạo file trong thư mục của mình và thêm dòng của mình vào `manifest.json`; đọc `assets/art-direction.md` và xe mẫu đã duyệt trước khi vẽ. Skill: `create-game-assets`, `game-visuals`.

| Task | Thư mục | Asset | Kích thước thật |
|---|---|---|---|
| 3 | `assets/vehicles/` | xe con NPC (3 màu), xe buýt, xe tải, xe máy | theo `art-direction.md`; xe con 4,5 × 1,8 m |
| 4 | `assets/people/` | người đi bộ nhìn từ trên (2 dáng bước, 3 màu áo) | khoảng 0,5 × 0,5 m |
| 5 | `assets/props/` | cột đèn tín hiệu, cây, khối nhà, điểm giao hàng, cọc tiêu | theo từng thứ |
| 6 | `assets/ui/` | icon HUD: xi nhan trái/phải, hàng hóa, sao, tạm dừng, phím | lưới 24 × 24 |

Mỗi task:
- [ ] Vẽ SVG theo quy ước của Task 1; `bun run assets:build` phải qua.
- [ ] Dựng một tờ xem trước (một trang HTML tĩnh trong scratchpad, không commit) đặt asset trên nền màu `asphalt`, `ground` ở đúng tỉ lệ game; chụp và tự xem.
- [ ] Commit `feat(assets): add <nhóm>`; asset để `status: "draft"`.

Agent soát (chỉ đọc) so cả bốn nhóm với nhau: cùng độ dày viền, cùng bảng màu, cùng tỉ lệ, phân biệt được nhau ở cỡ nhỏ nhất.

### Task 7–9: Đưa vào game dần (tuần tự, mỗi task một view)

Skill: `pixijs`, `web-game-playtest`; Task 9 thêm `game-ui-ux`.

| Task | File sửa | Thay gì |
|---|---|---|
| 7 | `src/game/render/vehicles-view.ts` | Xe NPC theo loại trong `level.traffic` (nếu level chưa ghi loại xe thì chọn theo `spawn` cho ổn định, không đổi schema) |
| 8 | `src/game/render/walkers-view.ts`, `signs-view.ts`, `world-view.ts` | Người đi bộ, cột đèn, vật cạnh đường, điểm giao hàng |
| 9 | `src/features/play/hud.tsx`, `result-panel.tsx`, `src/styles/hud.css` | Icon HUD (nhúng SVG trong DOM, không qua PixiJS) |

Mỗi task:
- [ ] Viết e2e hoặc test đỏ trước khi đổi (ví dụ: số sprite xe bằng số xe trong state; không còn hình tạm cho id đã `approved`).
- [ ] Đổi view sang `AssetBook`, giữ nhánh hình tạm cho id trả `null`.
- [ ] Đo thời gian một khung trước và sau; nếu khung vượt 4 ms thì dừng và đề xuất `cacheAsTexture` hoặc atlas thay vì tự thêm.
- [ ] Chụp màn hình ở hai cỡ, xem lại; đổi `status` thành `approved`; commit `feat(render): draw <nhóm> from assets`.

### Task 10: Dọn

- [ ] Xóa các hình tạm không còn ai dùng trong `signs-view.ts`, `vehicles-view.ts`, `walkers-view.ts` và màu thừa trong `palette.ts`.
- [ ] Cập nhật `CLAUDE.md` (cấu trúc thư mục, lệnh `assets:build`, skill `create-game-assets`) và `docs/game-design.md` mục 6.
- [ ] `typecheck`, `lint`, `test`, e2e; commit `chore(render): remove the placeholder shapes`.

## Trước khi release

Hoãn theo quyết định ngày 2026-12-31; phải làm xong trước khi phát hành công khai:

- [ ] Ghi nguồn và giấy phép từng file biển báo (URL trang file trên Commons, tác giả, giấy phép, ngày tải) vào `assets/signs/SOURCES.md`; bỏ file nào giấy phép không cho dùng.
- [ ] Thêm `source` và `license` vào manifest cho mọi asset và cho `build-assets` từ chối asset thiếu hai trường đó.

## Trọng tâm soát

- SVG tải từ ngoài chứa `script`, `foreignObject`, liên kết ngoài hoặc font nhúng: phải bị chặn ở bước dựng, không bao giờ tới `public/`.
- Một asset thiếu hoặc hỏng lúc nạp: game vẫn chạy với hình tạm, không màn hình trắng.
- Biển sai mẫu hoặc sai quy chuẩn: game dạy sai luật; mỗi biển phải có dòng đối chiếu trong mục 9.
- Asset lệch tâm xoay: xe trượt khỏi làn khi rẽ dù sim đúng; kiểm tra bằng ảnh chụp ở khúc cua và vòng xuyến.
- StrictMode mount hai lần: asset không nạp hai lần, không rò `GraphicsContext` sau `destroy()`.

## Tiến độ (cập nhật 2027-01-01)

| Task | Trạng thái | Commit |
|---|---|---|
| 1 Pipeline, xe mẫu | xong | `bdd0f06`, `bca6061`, `aef2d80`, `7e2eca3` |
| 2 Biển báo: tải và dựng | xong | `39486fb`, `74acdd1` |
| 3–6 Xe, người, vật cạnh đường, icon | xong | `e4ccc49` |
| 7 Xe vào game, đèn phát sáng | xong, đã soát và sửa | `6aa17e2`, `625819f`, `a27f03f`, `ec876be` |
| 8 Biển báo, người, cột đèn, điểm giao, cây và nhà vào game | xong, đã soát và sửa | `2980807`, `f7957c5`, `7383eee`, `05226b5`, `b6b78e7`, `f008c30`, `5ede620` |
| 9 Icon HUD | thay bằng `hud-plates-plan.md` (đang làm) | `c8e7816` |
| 10 Dọn hình tạm, CI | xong | `daa8d35`, `d91166b`, `5965e31`, `fc6d377`, `85d259b`; `584ea63` đã hoàn lại bằng `1144a22` |

Điều cần biết:

- SVG được rasterise một lần thành texture có mipmap (`render/asset-book.ts`); thiếu texture thì vẽ hình tạm, game không dừng.
- Xe khác chọn hình theo `kind` trong dữ liệu màn (`car` → 4 màu xe con theo `spawn`, `lorry` → `truck-short`, `bus` → `bus-short`). Xe buýt 11 m, xe tải 7,5 m, xe máy, cọc và trụ biển chưa ai vẽ nhưng vẫn giữ trong `assets/` (agent đã xoá, tôi hoàn lại: art đã được duyệt và xe máy cần cho plan sau). Thùng xe tải sơn xanh cùng màu cabin để nổi trên nền đường (chờ duyệt).
- Đèn phanh của xe khác suy từ việc tốc độ giảm (chỉ để nhìn), tắt sau 2 s đứng yên. Xi nhan của xe khác vẽ từ lối ra `sim` đã chọn, từ 30 m trước nút (`render/npc-signal.ts`).
- Thân xe hướng theo điểm trên đường cách mũi 3 m về phía sau (`render/body-aim.ts`); ở cua tay áo đuôi còn lệch khoảng 1,1–1,25 m.
- Cột đèn và biển tự lùi dọc nhánh của mình để không đứng trên mặt đường và gần vạch dừng của mình hơn vạch khác (`render/sign-spots.ts`). Thị trấn hiện không còn nút năm nhánh nên không còn ngoại lệ 65%; mọi cột ≤ 60%.
- Asset không trả lời sau 5 s thì dùng hình tạm.
- Xe nghiêng tối đa 4° khi chuyển làn (xoay quanh mũi) và co 3% khi phanh gấp; tắt khi `prefers-reduced-motion`.
- Cây và nhà rải bằng hàm cố định theo bản đồ, chỉ ở phần vẽ: cách mọi mặt đường ít nhất 2 m, cách biển và cột đèn ít nhất 5 m. Bản đồ chưa có dữ liệu vị trí cho chúng.
- Người đi bộ vẽ rộng 1,9 m (lớn hơn thật, như biển báo).

Còn yếu: nhà trông như khối nâu chung chung; quầng xi nhan vàng mờ trên xe trắng. Đã đo (bản soát): 20 lần chơi lại bộ nhớ texture giữ 3,12 MB, khung hình p95 0,8 ms với 8 xe, 7 draw call.


Task 10 (2027-01-01): hình tạm được giữ lại vì đó là nhánh chạy khi asset không nạp được, mỗi cái có test. CI dựng lại asset và báo lỗi khi khác bản đã commit. Còn lại cho giao diện: biển bên lề phải trượt xuống dưới cụm tốc độ khoảng một giây mỗi lần xe đi qua; minimap che biển ở góc trên trái trên đoạn thẳng.