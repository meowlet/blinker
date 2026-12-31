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
- **Tones:** at most **two per colour**, the base and one shade (roof and bonnet panels). Glass and outline share `glass`.
  An asset uses at most four colours.
- **Silhouette first.** Two assets of different kinds must differ in outline, not only in colour: a bus is long and
  square at both ends, a motorbike is a thin body with a round rider, a pedestrian is a circle with shoulders.

## Showing the front

Direction has to read at 20–25 px long, where only three things survive:

1. **Nose and tail differ.** The nose is rounded and narrower (large radii), the tail is square (small radii).
2. **The windscreen is the largest dark shape and sits in the front half**: about 75 cm deep, its front edge curved
   towards the nose, starting 1.2–1.6 m behind it. The rear window is half as deep or less.
3. **A plain bonnet** in the base colour between nose and windscreen, with one shade panel on it.

Wing mirrors (small nubs at the base of the windscreen) help from 2× up. Do not rely on lamps, grilles or wheels.

## Code-drawn parts

Indicators, the indicator arrow and brake lights stay in code (`vehicles-view.ts`) because they blink and switch with the
state. Leave these zones in plain base colour, with no glass or shade panel in them:

- indicators: the four corners, 80 cm along the length and 40 cm in from each side;
- brake lights: the last 15 cm of the tail, across the width.

Do not draw headlights or tail lamps. The speed label, lane arrows and guide line are code-drawn too.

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

| Key           | Hex       | Use                                           |
| ------------- | --------- | --------------------------------------------- |
| `playerShade` | `#d9dee6` | roof and bonnet panel of the player's vehicle |
| `npcShade`    | `#66748b` | roof and bonnet panel of other vehicles       |

A new asset family that needs another colour proposes a key here first, with its shade. NPC colour variants are new keys
(`npcRed`, …) each with one shade, and must stay darker than `player` so the white car remains the brightest thing on the road.

## Sizes

| Family                  | Folder      | Width × length (m) | viewBox        | Anchor       |
| ----------------------- | ----------- | ------------------ | -------------- | ------------ |
| Car                     | `vehicles/` | 1.8 × 4.5          | `0 0 180 450`  | `[0.5, 0]`   |
| Motorbike               | `vehicles/` | 0.8 × 2.0          | `0 0 80 200`   | `[0.5, 0]`   |
| Bus                     | `vehicles/` | 2.5 × 11.0         | `0 0 250 1100` | `[0.5, 0]`   |
| Lorry                   | `vehicles/` | 2.4 × 7.5          | `0 0 240 750`  | `[0.5, 0]`   |
| Pedestrian              | `people/`   | 0.6 × 0.5          | `0 0 60 50`    | `[0.5, 0.5]` |
| Tree, signal pole, cone | `props/`    | real footprint     | 1 unit = 1 cm  | `[0.5, 0.5]` |
| HUD icon                | `ui/`       | 0.24 × 0.24        | `0 0 24 24`    | `[0.5, 0.5]` |

Vehicles are anchored at the **middle of the nose** because the simulation's position is the front of the vehicle
(`vehicles-view.ts` draws the body from the origin backwards). Everything else rotates about its centre. HUD icons are
shown in the DOM, so their metres are nominal; they use a 24-unit grid, a 2-unit stroke and no outline rule.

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

## Before committing an asset

Put it on `asphalt`, `kerbLane` and `ground` at 1×, 2× and 8×, rotated 0°, 30° and 90°, next to a 3.5 m lane with a
white line; screenshot the page and look at the 1× row. If the front cannot be told from the back there, change the
silhouette, not the detail.
