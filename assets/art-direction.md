# Art direction

The brief for every hand-drawn asset in `assets/` (vehicles, people, props, HUD icons). Road signs in `assets/signs/` are fetched
official artwork and keep their own colours; nothing here applies to them. Reference assets: `vehicles/car-player.svg`,
`vehicles/car-npc.svg`.

## The frame

- The game draws about **5.5 px per metre** at 1280×800 (`camera.ts`: 600 px for 110 m) and never less than 5 px/m. A car is
  about 25 × 10 px, a pedestrian 3 px. Judge every asset at that size first, then at 2× and 8×.
- Straight top-down, orthographic. No perspective, no visible sides, no horizon.
- Backgrounds it must read on: `asphalt`, `kerbLane`, `ground`, next to a `line` marking.

## Look

- **Flat.** One fill per shape. No gradients, soft shadows, glows, highlights, textures or transparency.
- **Outline:** one closed silhouette per asset, stroked in `glass`, **12 cm** wide, round joins, drawn inside the viewBox
  (the path sits 6 cm in from the edge). Inner details have no stroke. Assets under 1 m (people, cones) use 6 cm.
- **Shape language:** rounded rectangles and single curves. Corner radii: 15–25 cm on square ends, 40–60 cm on a rounded
  nose. No detail smaller than 10 cm; anything under 20 cm disappears at 1× and is there only for the 8× view.
- **Tones:** at most **two per colour**, the base and one second tone, darker or lighter (roof and bonnet panels). Glass and outline share `glass`.
  An asset uses at most four colours.
- **Silhouette first.** Two assets of different kinds must differ in outline, not only in colour: a bus is long and
  square at both ends, a motorbike is a thin body with a round rider, a pedestrian is a circle with shoulders.

## Showing the front

Direction has to read at 20–25 px long, where only three things survive:

1. **Nose and tail differ.** The nose is rounded and narrower (large radii), the tail is square (small radii).
2. **The windscreen is the largest dark shape and sits in the front half**: about 70 cm deep, its front edge curved
   towards the nose, starting 1.0–1.6 m behind it. The rear window is clearly shallower (about 40 cm).
3. **A plain bonnet** in the base colour between nose and windscreen, with one second-tone panel on it.

Wing mirrors (small nubs at the base of the windscreen) stick out **beyond** the body width and help from 2× up.
Two vehicles of the same kind differ by where the cabin sits: the player's saloon has a long bonnet and a boot, the NPC
hatchback a short bonnet, a long roof and its rear window at the tail.

## Lamps (Đèn)

**No lamp is drawn in the SVG**: no headlights, indicator lenses, tail lamps or brake bar. With its lamps off a vehicle
is plain body. Lamps are drawn by code (PixiJS), only while on, as two layers:

- a **lit shape** on the body, visible from about 2× up;
- a **halo**: a sprite with a radial gradient, `blendMode: "add"`, alpha **0.65**, centred on the lamp point. At game
  scale (about 5.5 px/m) the halo is the only part that can be seen, so it carries the signal.

Halo gradient (radius 0 → 0.25 → 1): amber `rgba(255,244,214,1)` → `rgba(255,167,38,0.85)` → transparent;
red `rgba(255,226,220,1)` → `rgba(255,59,48,0.85)` → transparent. Lit shapes: amber `#ffc24a`, red `#ff5a4a`.

| Lamp            | Halo diameter | When               | Lit shape on `car-player` (cm, left side; mirror with x → 214 − x)                |
| --------------- | ------------- | ------------------ | --------------------------------------------------------------------------------- |
| Front indicator | 1.8 m         | signal on, pulsing | wedge along the nose corner: `M24 78 C27 46 44 22 73 14 C58 30 49 52 46 78 Z`     |
| Rear indicator  | 1.56 m        | signal on, pulsing | outer tail corner: `M22 408 H38 V436 H36 C27 436 22 430 22 420 Z`                 |
| Brake           | 1.56 m        | braking, steady    | two 34 × 18 rounded rectangles (radius 5) at x 40 and x 140, y 418; no centre bar |

The indicator pulses softly instead of switching: over one blink period of the simulation (`BLINK_TICKS` on, then off),
alpha is `sin(π · t)^0.6` during the on half (t from 0 to 1) and 0 during the off half. The rhythm stays the sim's.

**Lamp points belong to the asset.** Each vehicle's manifest entry may carry a `lamps` block with the halo centres in
the SVG's own centimetres; the build checks they lie inside the viewBox and copies them to `asset-ids.ts`:

```json
"lamps": {
  "indicators": { "frontLeft": [38, 44], "frontRight": [176, 44], "rearLeft": [30, 422], "rearRight": [184, 422] },
  "brakes": [[57, 430], [157, 430]]
}
```

The speed label, lane arrows and guide line stay code-drawn too.

A bus, lorry or motorbike sets its own points (a motorbike may have one brake point). Lit shapes follow each body's
corners; until a second vehicle needs different ones they are written in the render code next to the car's.

## Palette

Colours come from `src/game/render/palette.ts`; write them as hex in the SVG.

| Role                         | Key                 | Hex                  |
| ---------------------------- | ------------------- | -------------------- |
| Outline, glass, tyres        | `glass`             | `#1b2430`            |
| Player's vehicle             | `player`            | `#ffffff`            |
| Other vehicles               | `npc`               | `#7d8ca3`            |
| Pedestrians                  | `walker`            | `#ffb86b`            |
| Posts, poles, dark metal     | `post`              | `#14171c`            |
| Pale props (kerbs, concrete) | `kerbstone`         | `#9aa0a8`            |
| Planting                     | `median`            | `#6f8f72`            |
| Delivery point, positive     | `goal`              | `#3ddc84`            |
| Warning accents              | `halt`, `indicator` | `#ff5a4d`, `#ffa726` |

Proposed new keys (not in `palette.ts` yet; add them when the assets are wired in):

| Key           | Hex       | Use                                                                                               |
| ------------- | --------- | ------------------------------------------------------------------------------------------------- |
| `playerShade` | `#d9dee6` | roof and bonnet panel of the player's vehicle                                                     |
| `npcShade`    | `#a9b5c8` | roof and bonnet panel of other vehicles (lighter than `npc`, so the car stands out on `kerbLane`) |

A new asset family that needs another colour proposes a key here first, with its shade. NPC colour variants are new keys
(`npcRed`, …) each with one shade, and must stay darker than `player` so the white car remains the brightest thing on the road.

## Sizes

`widthM` and `lengthM` in the manifest are the size of the **whole drawing** (the viewBox), mirrors included. The body
is narrower than `widthM`: a car's body is 1.9 m wide and 4.5 m long (the simulation's collision length), drawn from
x = 12 to x = 202 in a 214-wide viewBox.

| Family                  | Folder      | Body (m)       | viewBox        | `widthM` × `lengthM` | Anchor       |
| ----------------------- | ----------- | -------------- | -------------- | -------------------- | ------------ |
| Car                     | `vehicles/` | 1.9 × 4.5      | `0 0 214 450`  | 2.14 × 4.5           | `[0.5, 0]`   |
| Motorbike               | `vehicles/` | 0.8 × 2.0      | `0 0 80 200`   | 0.8 × 2.0            | `[0.5, 0]`   |
| Bus                     | `vehicles/` | 2.5 × 11.0     | `0 0 274 1100` | 2.74 × 11.0          | `[0.5, 0]`   |
| Lorry                   | `vehicles/` | 2.4 × 7.5      | `0 0 264 750`  | 2.64 × 7.5           | `[0.5, 0]`   |
| Pedestrian              | `people/`   | 0.6 × 0.5      | `0 0 60 50`    | 0.6 × 0.5            | `[0.5, 0.5]` |
| Tree, signal pole, cone | `props/`    | real footprint | 1 unit = 1 cm  | real footprint       | `[0.5, 0.5]` |
| HUD icon                | `ui/`       | —              | `0 0 32 32`    | 0.32 × 0.32          | `[0.5, 0.5]` |

Vehicles are anchored at the **middle of the nose** because the simulation's position is the front of the vehicle
(`vehicles-view.ts` draws the body from the origin backwards). Everything else rotates about its centre.

## HUD icons

Shown in the DOM as plain images (`<img>` from `public/assets/ui/`), so their metres are nominal and their colours are final.

- **32-unit grid**, filled shapes, the same flat look and palette as the world. Halves of a unit are allowed.
- **Offence tiles** (`penalty-*`, `bonus-*`): a rounded square of `asphalt` (30 units, radius 4) with a 2-unit `glass` outline,
  holding a miniature top-down scene built from the game's own parts: the player's white car (10 × 18 units, nose up,
  windscreen in the front half), white road markings, the blue guide line for "the way you should go", an amber indicator
  arrow for a lamp that is on. A lamp that is off is a `glass` arrow with a pale outline, never grey on grey.
- **Signal lamps** have their own shape (a traffic-signal head with one lit lamp) and no tile.
- **End states** (`delivered`, `crashed`, `voided`, `timed-out`) have no tile; they sit on the result sheet's header.
- **Glyphs** (`star-*`, `signal-*`, `chevron`, `key-*`): one shape each; a state that CSS used to tint is a second file
  (`signal-left.svg` off, `signal-left-on.svg` lit).
- **Turn arrows** (`turn-*`): the arrow of a direction sign, `line` white with no outline, drawn for the blue plate of the
  next-turn hint. The shaft is 5 units wide and enters from the bottom edge, the way the car arrives.
- Offences that a road sign already stands for use the official sign from `signs/` and have no icon here: speed limit
  (`p-127-*`), no entry (`p-102`), no stopping (`p-130`).
- Every scene must read at 28 px. No `transform`: a rotated part is drawn with its coordinates already rotated.

## SVG conventions (the build enforces these)

- File name `kebab-case.svg`, in its family's folder, with one entry in `assets/manifest.json`:
  `{ "id", "file", "widthM", "lengthM", "anchor": [x, y], "status": "draft" | "approved" }`. `anchor` is 0–1 of the
  width and height. A new asset starts as `draft`.
- Root: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 W H">`, nothing else. **1 unit = 1 cm**; W/H must match
  `widthM/lengthM` within 1%.
- A vehicle's nose points **up** (y = 0).
- Elements: `svg`, `g`, `path`, `rect`, `circle`, `ellipse`, `polygon`, `polyline`, `line`. Nothing else.
- Attributes: the element's geometry (`d`, `x`, `y`, `width`, `height`, `rx`, `ry`, `cx`, `cy`, `r`, `points`, `x1`…`y2`)
  and `fill`, `stroke`, `stroke-width`, `stroke-linecap`, `stroke-linejoin`, `stroke-miterlimit`, `fill-rule`.
  `fill` and `stroke` are a hex colour or `none`.
- Not allowed: `style`, `class`, `id`, `transform`, `opacity`, `filter`, `mask`, `clipPath`, `image`, `text`, `use`,
  `script`, `foreignObject`, gradients, event attributes, any `href` or URL, a doctype.
- Write coordinates as whole centimetres. Draw mirrored parts twice instead of using `transform`.
- `bun run assets:build` checks all of this, optimises into `public/assets/` and regenerates
  `src/game/assets/asset-ids.ts`. Never edit those outputs by hand.
- The build writes `width` and `height` equal to the viewBox size on the root of every built file: without them Firefox
  draws the drawing into a fraction of its texture. A source file never carries them.

## Road signs (third-party)

`assets/signs/*.svg` are the official drawings from Wikimedia Commons, kept byte-identical to the download; never edit
them. `bun run signs:fetch` downloads them and runs on **node**, not bun: Wikimedia answers bun's requests for uncached
originals with HTTP 429.

- The build normalises them before the usual checks (`scripts/asset-normalise.ts`): `style` becomes attributes, every
  `transform` is baked into path coordinates (shapes become paths), editor data, ids and the size in millimetres are
  removed. The result must pass the same strict checks as a hand-drawn asset; a construct that cannot be normalised
  fails the build.
- They keep their own colours and their own viewBox (millimetres, not centimetres). Only the aspect is checked.
- `widthM`/`lengthM` are the **real** size (0.702 m for a round sign: D = 700 mm plus the file's 1 mm margin), anchor
  `[0.5, 0.5]`. The game draws signs several times larger than life (`docs/game-design.md` section 6); that scale
  belongs to the render code, not to the manifest.
- Ids are `sign-<code>`, e.g. `sign-p-127-50`.

## Before committing an asset

Put it on `asphalt`, `kerbLane` and `ground` at 1×, 2× and 8×, rotated 0°, 30° and 90°, next to a 3.5 m lane with a
white line; screenshot the page and look at the 1× row. If the front cannot be told from the back there, change the
silhouette, not the detail.
