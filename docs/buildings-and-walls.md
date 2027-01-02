# Isometric Buildings & Walls Architecture Guide

This document defines the architectural standards, visual rules, rendering mechanics, and asset generation formulas for buildings and walls in **co-MMO**.

All future world building, building kit extensions, and AI asset generations **must follow these rules** to prevent recurring bugs such as flat floor-curb walls, clashing 2D billboard facades, and magenta cutout fringes.

---

## 1. Visual Philosophy: The Isometric Cutaway

co-MMO uses a 2.5D diamond isometric camera projection (`ISOMETRIC`, 45° angle, diamond ground tile grid). 

1. **Seamless Integration:** All architecture must blend naturally with the surrounding diamond ground and road tiles.
2. **True Vertical Depth:** Buildings must look like solid 3D structures with imposing vertical height, not flat rugs or low curbs.
3. **Cutaway Interiors (The Sanctum Arcanum Standard):**
   - When viewed from afar, kit buildings display their roof and full exterior shell.
   - When a player approaches or enters, the roof disappears (or cuts away), leaving **tall vertical walls** standing around the furnished interior floor.
   - In diamond isometric view, **one free-standing 2D painted exterior picture ("billboard facade") is strictly forbidden.** Kit houses are flat pictures too, but put together from a look's reusable pieces cut from the kit's exact shapes (see Houses from 2D pieces), so every wall, roof and cutaway lines up with the tiles.

---

## 2. The Three Common Mistakes & How to Avoid Them

### Mistake 1: The "Flat Curb / Knee-High Wall" Trap
- **The Problem:** In isometric view, rendering walls only as flat diamond tiles on the ground layer (or with a tiny multiplier like $0.4 \times 64 = 25.6\text{px}$) produces walls that look like floor curbs, doormats, or knee-high curbs that players can seemingly step over. Players are always **`168px` tall (`CHARACTER_HEIGHT`)** and creatures range from `64px` (`tiny`) to `320px` (`colossal`); walls lower than a storey destroy spatial immersion.
- **The Rule:** Walls in isometric view must have genuine vertical rise (`ground.height = 80px` per diamond tile):
  - **Cathedrals & Monumental Buildings (3 storeys):** `wallMultiplier = 3.0` $\rightarrow$ **$240\text{px}$ rise** (`ground.height * 3.0`).
  - **Standard Buildings (Taverns, Scriptoriums, 2-storey houses):** `wallMultiplier = 2.0` $\rightarrow$ **$160\text{px}$ rise** (`ground.height * 2.0`, matching the `168px` canonical player height).
  - **Cottages & Single-Storey Enclosures:** Minimum `wallMultiplier = 1.0\text{--}1.5` $\rightarrow$ **$80\text{--}120\text{px}$ rise**.
  - **NEVER** leave a building without vertical wall face extrusion (`rockWalls`).

### Mistake 2: The "Billboard Facade" Trap
- **The Problem:** Pasting a flat 2D painted exterior illustration over a building footprint severely clashes with diamond isometric projection. It creates an awkward cardboard cutout that cannot properly occlude isometric entities or blend with 45° ground paths.
- **The Rule:** co-MMO runs exclusively in diamond isometric projection (`ISOMETRIC`). A building is never one painted exterior picture. Buildings stand exclusively as kit houses (`KitHouse`, composed from their look's 2D pieces) or tall cutaway isometric wall structures (`rockWalls`).

### Mistake 3: The "Chroma-Key Magenta" Asset Generation Trap
- **The Problem:** Beastfolk and character sprites use a solid pure magenta (`#FF00FF`) background for chroma-keying video and walk frames (`docs/art-pipeline.md`). Prompting the image generator with *"on neutral magenta background"* for **wall or floor textures** causes the AI model to generate a cutout sprite surrounded by magenta padding, resulting in bright pink outlines and transparent holes along building edges!
- **The Rule:** **Architectural textures (`*-wall.png`, `*-floor.png`) MUST BE 100% FULL-BLEED, RECTANGULAR, SEAMLESS TEXTURES.** They must fill the entire canvas corner-to-corner with zero alpha, zero transparency, and zero magenta background.

---

## 3. Rendering Pipeline in `world-scene/` & `textures.ts`

Vertical wall extrusion and cutaway rendering are handled by `rockWalls()` in [`packages/client/src/world-scene/walls.ts`](file:///home/egoforia/dev/co-mmo/packages/client/src/world-scene/walls.ts), region/floor assembly in [`packages/client/src/world-scene/regions.ts`](file:///home/egoforia/dev/co-mmo/packages/client/src/world-scene/regions.ts), depth helpers in [`packages/client/src/world-scene/depth.ts`](file:///home/egoforia/dev/co-mmo/packages/client/src/world-scene/depth.ts), and `registerWallFace()` / `registerDiamondTileset()` in [`packages/client/src/textures.ts`](file:///home/egoforia/dev/co-mmo/packages/client/src/textures.ts):

### 1. Single Wall Asset Rule (`<style>-wall.png`)
- Every building style uses **1 seamless $128\times 128$ texture (`<style>-wall.png`)** for both the top coping cap and vertical wall faces (no separate `*-wall-face.png` assets).
- `registerWallFace()` tiles the texture vertically per storey (`storeys = Math.max(1, Math.round(rise / (height * 2)))`) so multi-storey walls keep uniform stone/timber courses without stretching.
- East-facing wall segments receive a subtle cool-grey tint (`EAST_WALL_TINT = 0xd4d4dc`, stored in `baseTint`) so $90^\circ$ corners read clearly in 3D space.

### 2. Fixed 1/8-Tile ($0.125\times$) Wall Thickness (`20×10px` Sub-Diamonds)
- Full ground tiles are $160\times 80\text{px}$ diamonds (`PROJECTION.ground`).
- Wall top coping caps are rendered on an $8W \times 8H$ eighth-tile diamond grid (`eighthGround = { width: 20, height: 10 }`) via `registerDiamondTileset(scene, tilesetKey, 20, 10)`.
- Edge walls similarly use a fixed 1/8-tile width ($0.125$ tiles), with collision spanning `WALL_HALF_THICKNESS = 0.0625` on either side of the edge line, and top coping caps rendered via `registerWallCopingCap`.
- The inner $7/8$ of each building wall tile exposes the room's floor tile seamlessly (`floorRows` maps `Tile.Wall` to `Tile.Floor` on the base layer), giving walls a consistent, realistic fixed thickness and opening up interior floor space.

### 3. Asymmetric Cutaway & 4-Direction Corridor Rule
- **Closed Exterior Shell (`v.outside`, `cutaway = false`):**
  - When the player is outside and far from a building (`v.open === false`), all 4 perimeter walls stand at full storey height (`storeyRise`: $160\text{px}$ for standard buildings, $240\text{px}$ for cathedrals), stacked across closed storeys and capped by a roof layer.
- **Interior Cutaway (`v.inside`, `cutaway = true`):**
  - When the player approaches (`v.open === true`), `v.outside` fades out (`alpha = 0`) and `v.inside` fades in (`alpha = 1`).
  - **Far Back Walls (North / West perimeter & Far North/West corridor flanks):** Any wall tile with no indoor floor to its North/West and indoor floor to its South/East (`isFull(x, y) === true`) stands at **Full Storey Height (`storeyRise`)**.
  - **Near Camera-Facing Walls (South / East perimeter, interior dividers, & Near South/East corridor flanks):** Any wall tile with indoor floor to its North/West (`isFull(x, y) === false`) cuts low to **Knee-High Cutaway (`WALL_RISE = 0.25`, `~20px`)** so the player, furniture, and narrow corridors in all 4 isometric directions (`Top-Right`, `Bottom-Left`, `Top-Left`, `Bottom-Right`) are never occluded.
  - **Open Outdoor Terraces (`openTerrace = true`):** Open outdoor terraces or balconies (`storey.open === true`) behave like cutaways using thin edge walls along their perimeter lines rather than full-tile `Tile.Wall` blocks, keeping 100% of the terrace footprint walkable `Tile.Floor`:
    - **Farthest Walls (North / West perimeter):** Stand at **Full Storey Height (`storeyRise`, $160\text{px}$, `height: 'full'`)** with coping stone caps, enclosing the back of the terrace.
    - **Near Camera-Facing Walls (South / East perimeter):** Stand as **Knee-High Parapets (`WALL_RISE = 0.25`, `~20px`, `height: 'low'`)** with coping stone caps so players and scenery on the terrace are never occluded.
    - **Suppression & Openings:** Parapets suppress where connecting to adjacent open floor on the same level, stairway crossings are cleared via `takeDownWall`, and low edge walls covered by an upper storey on `floor + 1` are suppressed so multi-storey cliff faces join into a seamless sheer wall without mid-cliff horizontal curbs.
- **KitHouse Compatibility (`standHouse`):**
  - Fallback `floor` and `rockWalls` objects are tagged with `.setData('shell', true)`. When a `KitHouse` (`outside.png` + `storey-1.png`) finishes loading, `standHouse()` hides and removes all `shell` objects so fallback walls never cover the `KitHouse` cutaway.

### 4. Multi-Floor Vertical Stacking (`floorLift` & `floorDepthOffset`)
- Upper storeys (`floor > 0`) are vertically elevated on screen by `floorLift(floor) = floor * Math.round(ground.height * 2.0)` ($160\text{px}$ per storey) and sorted above lower storeys via `floorDepthOffset(floor) = floor * 50_000`.
- **Vertical Cliff Skirts (`skirt` & `cliffDrops`):** Elevated storeys (`floor > 0`) hang vertical cliff/support walls (`skirt`) down from `floorLift(f)` along their outer South and East ledges to the next storey below (or `0` on open ground). Above-ground Frostpeak cliff skirts (`floor > 0`) use `frostpeak-eyrie-wall` (carved pale Zephyr marble), while subterranean caverns (`floor < 0`) use `frostpeak-sunken-drafts-wall`.
- When standing on an upper floor (`mine > 0`), lower storeys (`0 .. mine - 1`, including surrounding ground and vertical cliff walls) remain visible and dimmed underneath via `setDepthShade()`.
- From upstairs, enclosed floors beneath you stand on **closed, full-height walls** (`showFloorsBelow` in `world-scene/below.ts`): the ground floor of a building you are directly over (`covered`), and each enclosed lower storey (`!s.open`). Open outdoor terraces (`s.open === true`) are supported from underneath by their vertical cliff skirts and never have closed full-height room walls erected above their floor. Over a building, its ground-floor cutaway (kit house strips, furniture, labels) is hidden, so no one sees into the rooms under their feet, while standalone ground-floor buildings elsewhere in the region remain closed (`v.outside`) unless `mine === 0`. A kit house under you shows its own painted outside cut at your floor (`standHouseBottom` in `kit-house-view.ts`), so its storeys look the same from upstairs as from outside; lower storeys inside it are pictured by the house rather than by style walls. Only your own floor is a cutaway.
- An upper floor that is one room over the whole of a kit house (`fillsHouse`) stands in the house's own cutaway of that storey (`storey-2.png`, `storey-3.png`...), like its ground floor (`world-scene/kit-floors.ts`). The picture loads once someone comes near the house and is cut off below its near walls. Inside such a house every floor stands at the height of the house's own storeys (`floorTop` in `building-kit/storey-tops.ts`: 313 px each, where the land's floors rise 160; the bell tower's lie at its painted string courses): use `liftAt(map, x, y, floor)` (`world-scene/floor-height.ts`), never `floorLift`, for anything placed on a floor of a land. Until then, and on floors of another shape (terraces, setbacks, rooms with walls of their own), the floor is drawn from the style's floor and wall tiles.

### 5. Draw Order (`depth.ts`)
- Phaser draws lower depths first. Anything upright sorts at its feet, `PROJECTION.depth(x, y) = (x + y) * 40`, which is **negative north-west of the world origin** (Frostpeak, Whispering Woods, Mushroom Hollow). Never give a world layer a small fixed depth like `-1`: it ends up in front of everyone standing where `x + y < 0`.
- Floor-0 ground chunks sit at `GROUND_DEPTH = -500_000`, under everything as long as `x + y > -12_500` tiles.
- Flat room layers sort just under their own north corner, the lowest `x + y` they cover: `roomFloorDepth(left, top, floor)` (corner − 0.5), then `wallCapDepth(..., full)` (low caps − 0.4, tall caps − 0.3). Anything standing in the room is drawn over them.
- `packages/client/test/depth-sorting.test.ts` checks these rules for every launch region.

---

## 4. Asset Specifications & AI Prompting (`FLAT_ISOMETRIC`)

All architectural textures adhere strictly to **Style Bible v3** (`FLAT_ISOMETRIC` in [`packages/server/src/assets/style-profile.ts`](file:///home/egoforia/dev/co-mmo/packages/server/src/assets/style-profile.ts)):
- **Style:** Stylised low-poly / flat-faceted planar aesthetic built from clean geometric planes with crisp edges (`FLAT_ISOMETRIC.interior.pixelArt === false`; never pixel art).
- **Lighting:** **Unlit flat shading (`NO LIGHTING AT ALL`).** Every material facet uses a flat base color with thin seam boundaries—no baked cast shadows, no specular highlights, no gradients, and no ambient glow (the game's dynamic lighting pipeline lights all surfaces at runtime).
- **Palette:** Muted warm pastel palette aligned with the biome (e.g., Sanctum: cream marble, gold filigree, white limestone, polished dark oak).
- **Single Source of Style Words:** Never hardcode ad-hoc style or framing sentences outside [`style-profile.ts`](file:///home/egoforia/dev/co-mmo/packages/server/src/assets/style-profile.ts) (`FLAT_ISOMETRIC.interior.style`, `FLAT_ISOMETRIC.interior.tileFraming`, and `FLAT_ISOMETRIC.kitTextures`).

### Texture Specifications
| Asset | File Name Format | Canvas Dimensions | Type | Mode |
| :--- | :--- | :---: | :--- | :--- |
| **Wall Texture** | `<style>-wall.png` | 128×128 px | Seamless square-on flat-faceted masonry | 100% opaque RGB/RGBA (NO magenta) |
| **Floor Texture** | `<style>-floor.png` | 128×128 px | Seamless square-on flat-faceted flooring | 100% opaque RGB/RGBA (NO magenta) |
| **Door Texture** | `<style>-door.png` | 128×128 px | Seamless square-on threshold / archway | 100% opaque RGB/RGBA (NO magenta) |

### Prompt Construction (`building-art.ts` & `style-profile.ts`)
Prompt builders combine `FLAT_ISOMETRIC.interior.style` and `FLAT_ISOMETRIC.interior.tileFraming` with the building style's material description in `BUILDING_STYLES` ([`packages/shared/src/buildings.ts`](file:///home/egoforia/dev/co-mmo/packages/shared/src/buildings.ts)):

```text
<FLAT_ISOMETRIC.interior.style>
<FLAT_ISOMETRIC.interior.tileFraming>
Subject: inside <building style name>, <wall / floor / door material description>.
Colours: match the reference painting of the same building from outside.
```

---

## 5. Building Kit Grid & Doorway Alignment

Building Kit structures (`packages/shared/src/building-kit/`) operate on a **$2\times 2$ tile bay grid** ($W$ and $D$ are measured in 2-tile bays).

### Bay Alignment Rules
1. **Odd Bay Widths:**
   - To center the doorway on a whole bay, the building width in tiles must be $2 \times (\text{odd number of bays})$.
   - Examples:
     - $18\text{ tiles} = 9\text{ bays}$ (Door bay index $4$, centered at tile $left + 9$).
     - $14\text{ tiles} = 7\text{ bays}$ (Door bay index $3$, centered at tile $left + 7$).
     - $10\text{ tiles} = 5\text{ bays}$ (Door bay index $2$, centered at tile $left + 5$).
2. **Door Position Formula:**
   ```ts
   const door = { x: left + Math.floor(width / 2), y: bottom };
   ```
   This ensures the doorway aligns with both the game's tile path grid and the Building Kit's bay opening.

### Multi-Storey Spec Validation
When extending `KitShape` with `numStoreys`:
- In `packages/shared/src/building-kit/houses.ts`, when clearing openings for towers (`TOWER_ENDS`), openings **must be cleared across all storeys** ($0$ to $N-1$).
- If an opening remains under a tower on any upper floor, `shapeChecks()` will fail with:
  `fits: tower: no window buried in it`.

---

## 6. Developer Checklist for New Buildings & Biomes

Before merging or committing new buildings or biomes, verify:
- [ ] **No Flat Billboards:** In diamond isometric mode, the building does not display one free-standing 2D exterior picture; a kit house is composed from its look's pieces.
- [ ] **Pieces Baked:** After a kit shape or look change, `npm run bake-pieces` has been run and `assets/building-pieces/` committed (`kit-houses.test.ts` fails for a standing house with no pieces). After a change to a look's paint or to a tile piece's shape, `npm run bake-tiles` too.
- [ ] **Sufficient Height:** The wall height multiplier in `world-scene/regions.ts` (`rockWalls` in `world-scene/walls.ts`) is $\ge 2.0$ ($128\text{px}$) for multi-storey buildings and $\ge 1.0$ ($64\text{px}$) for cottages.
- [ ] **Full-Bleed Textures:** `*-wall.png` and `*-floor.png` have 0 magenta pixels and fill the entire 128×128 image rectangle.
- [ ] **Bay Grid Alignment:** Floor width in tiles is an even number resulting in an odd number of bays (e.g. 10, 14, 18).
- [ ] **Kit Look:** The style has a `kit` look from `building-kit/looks.ts` (add a new look there when none fits), unless it is one of `WALLED_STYLES` in `buildings.ts`. `kit-houses.test.ts` fails for any other style without one, or for a building whose floor or doorway is off the bays.
- [ ] **Cliff-to-Building Ground Buffer:** Elevated storeys/terraces (`floor > 0`) maintain at least a 2-tile ground buffer from adjacent ground-floor buildings on the south/east so vertical cliff skirts land cleanly on ground tiles rather than colliding with roofs.
- [ ] **Above-Ground vs. Subterranean Wall Textures:** Above-ground buildings and cliff skirts never use subterranean cavern textures (such as `frostpeak-sunken-drafts-wall`).
- [ ] **Tests Pass:** `npm test` and `npm run typecheck` pass with 0 errors.
- [ ] **Visual Playtest:** An in-game screenshot confirms that characters and furniture are visually enclosed by tall, opaque isometric walls.

---

## 6. Isometric Stairs & Vertical Traversal Architecture

Stairs connect floors across multi-storey kit houses, open terraces, cliff skirts, and subterranean dungeons. All future stair assets and generation pipelines **must strictly follow these standardization rules** so players immediately identify vertical traversal routes anywhere in the world:

### 1. Geometric Footprint & Bounding Box Standards
- **Ascending Flights (`up`)**:
  - Canvas: Standardized $256 \times 256\text{px}$ RGBA PNG.
  - Active bounding box: Width $220\text{--}256\text{px}$, height $240\text{--}256\text{px}$ to clear a full vertical storey rise (`floorLift = 96px` / `WALL_RISE = 96px`).
  - Screen Anchor: Fixed at $(0.5, 0.92)$ origin (`PROJECTION.stand`).
- **Descending Stairwells (`down`)**:
  - Canvas: Standardized $256 \times 256\text{px}$ RGBA PNG.
  - Active bounding box: Full width $256\text{px}$, height strictly between $170\text{px}$ and $195\text{px}$. This maintains the exact $2:1$ isometric diamond floor rim ($256 \times 128\text{px}$) plus a $45\text{--}65\text{px}$ parapet curbing.
  - Central Well Gradient: The interior descending pit must step into an abyss gradient ($>80\%$ dark shadow, $\text{RGB} < 25, 25, 25$) so it reads immediately as a descent rather than a flat floor rug.

### 2. The Four Cardinal Headings
Every stairway supports 4 cardinal headings resolved via `stairHeading(s)` in `packages/shared/src/floors.ts`:
1. **`north`**: Climbs backward into the distance; riser faces face the player directly.
2. **`south`**: Climbs forward toward the camera; horizontal tread lips require sharp specular highlights to separate steps from flat platforms.
3. **`east`**: Climbs diagonally rightward along the isometric axis; lateral balustrade visible along the lower rim.
4. **`west`**: Climbs diagonally leftward along the isometric axis; lateral balustrade visible along the lower rim.

### 3. Readability & Minimum Luminance Threshold ($L \ge 110$)
- In dark biomes (Murkmire Swamp, Whispering Woods, Ember Wastes), stairs must never drop below the perceptual contrast threshold against floor tiles.
- **Rule:** Average solid pixel luminance must be **$L \ge 110$** ($L = 0.299R + 0.587G + 0.114B$).
- **Threshold Signifier:** Every stair entrance must incorporate a distinct, high-contrast entry landing threshold (e.g. inlaid brass border, carved runic curb, or pale timber runner).
- **Step Lip Highlights:** Tread leading edges require a 1px specular highlight ($L_{edge} \ge L_{step} + 40$).

### 4. Engine & UI Affordances
- **Interactive Mouse Affordance**: Stair sprites in `packages/client/src/world-scene/regions.ts` must be interactive (`setInteractive({ useHandCursor: true })`) with hover tint feedback (`setTint(0xfff8d0)`).
- **Directional Floating Labels**:
  - Ascending (`up`): Golden Amber badge (`#ffd359`, stroke `#2e1e04`, background `#1e1505ee`).
  - Descending (`down`): Cool Cyan badge (`#8ee8f5`, stroke `#062533`, background `#041620ee`).
- **Stairs on the mini map**: In `packages/client/src/mini-map-pixels.ts`, the tiles of stairs and ladders are gold where they go up and pale blue where they go down, the colours of their labels in the world.

### 5. Automated Verification
- `packages/client/test/biome-stairs.test.ts` programmatically validates all 80 directional biome stairs and 8 generic stairs for file existence, manifest registration, $256 \times 256$ dimensions, and the $L \ge 110$ luminance standard.

## Walls on one side of a tile

The world editor's Wall tool (`wall` edit kind) stands walls on the line
between two tiles instead of filling a tile (`RegionMap.edgeWalls`, shared
`edge-walls.ts`). Each is one upright face of its look's single seamless
`<style>-wall.png`, made by `registerWallFace` like a building's walls: a
storey high (`ground.height * 2`, 160 px) or half that, the east-facing ones
tinted `EAST_WALL_TINT`, sorted at the middle of their edge. They are
painted, never drawn: a look whose wall is not painted borrows the fallback
look's. One standing in front of the player turns see-through. Select picks
one (pointer near its side of the tile) and the `wall-look` edit changes its
look and height, or its whole run's.

## One wall tile in its own look

A walled building or storey (a cave, a tomb, a tree house, a galleon, any
floor off the ground) may give single wall tiles a look of their own:
`wallLooks` ("x,y" → a key of `BUILDING_STYLES`) on the `Building` or
`Storey`, read through shared `wall-looks.ts`. One with none draws exactly
as before. `rockWalls` asks each wall tile's own look (`lookAt`) and
registers that look's faces once, so the upright faces of that tile are its
look's seamless `<style>-wall.png`; the thin rim on top keeps the building's
own tiles. Kit houses build their walls as whole bays, one look per house:
their wall tiles (and their storeys') are refused in plain words, and the
world editor sends you to Look and size instead. Picked wall tiles can only
change look: they are part of their building, so Move, Copy and Take away
are not offered.

## Wished buildings

An Engine wish for a building adds a style to `BUILDING_STYLES` and places
it, behind `modOn(engineModId(<issue>))` like any wish. It stands as a kit
house: give the style a `kit` look (an existing one, or a new `KitLook` in
`building-kit/looks.ts` with its own words) and, for a hall, a `kitShape`;
give it a floor from `KIT_HOUSE_FLOORS` or any width of an odd number of
bays. Only the caves and Old Bramble's hollow tree (`WALLED_STYLES`) stand as
tall walls; a wish never adds to that list. A house in an existing look
shares that look's pieces, baked again for its shape; a new look is baked
and then painted by the Owner on the Building pieces page.

## Houses from 2D pieces

The game ships no 3D building code (the Owner's choice on 2026-12-19). The
building kit is a tool for making art:

- **Bake** (free, `npm run bake-pieces` or Art Studio > Place > Building
  pieces > Bake). The piece baker (`server/src/assets/building-pieces/`) draws
  every kit house of a look with the 3D kit and cuts each view (outside and
  each storey's cutaway) into cells of a bay grid. Each different piece is
  kept once, in colour, normal and glow sheets, with `pieces.json` saying
  which piece stands where in each house. Shipped in
  `assets/building-pieces/<look>/`; an Owner's own bake in
  `<artDir>/building-pieces/<look>/` wins over it.
- **Compose** (server, plain 2D). `PieceHouses` adds each view's pieces
  into the three pictures the game stands, exactly as it stood the kit's own
  drawings; cutaways, upstairs views and sorting are unchanged.
- **Paint** (paid, on the Owner's click). On the Building pieces page the
  Owner paints a look one view at a time over a guide: the house's pieces on
  magenta, cut to the house, in the colours painted so far. Every painting
  is checked (outline at least 97%, magenta left inside, one side lit, too
  bright or dark, too warm or cold) and kept; the Owner ticks which ones
  the pieces take their colours from. A piece takes the place in the first
  ticked painting it shows in that is painted most like its other places,
  and magenta fringe keeps the kit's colour. The page lists the houses to
  paint, in order, until every piece is covered. Ground-floor cutaways often
  take a few tries (the model raises the cut walls or paints a room of its
  own); the checks refuse those.
- **Buildings drawn tile by tile follow.** Their pieces (`tiles.json` and its
  sheets) are made from the paint on the look's houses. "Use the ticked
  paintings" makes them again in the new paint, for free, in about half a
  minute (`assets/tile-pieces/repaint.ts`), beside the Owner's own copy of the
  look. Those win over the shipped ones while both hold the same pieces in the
  same places; after a game update that changes the pieces, the shipped ones
  are back until the Owner uses the paintings again. The page shows each look's
  tile pieces folded under its house pieces.
- **Rooftop extras.** An outside painting may add a weathervane, finial or
  chimney pot at the roof line's high points (gable tops, chimneys, tower
  tops). Only pixels in that band, just above the roof, are kept, per piece
  they stand on, and a house draws them only in its own band and on empty
  pixels, so they never cover a house or repeat along a ridge. The band is
  not marked in the guide: a marked band was painted over.
- **Shipped painted looks.** The first six looks ship painted (2026-12-22):
  `pieces.png` holds the painted colours, `pieces-kit.png` the kit's own
  colours (what a guide and "use none" start from), and `extras.json` with
  `pieces-extras.png` the rooftop extras. A bake that gives the same pieces
  in the same places keeps the painted colours and renews only
  `pieces-kit.png`; a bake with new pieces brings back the kit's colours, and
  the look is painted again. The paintings themselves stay with the Owner
  (`<artDir>/piece-paintings/`); a look the Owner paints anew takes its
  colours from their own ticked paintings only.
- **The old bell tower** (`old-bell-tower`, 2026-12-30). The Sanctum's old bell
  tower was one painted picture; it now stands as a kit house of three storeys
  (`shared/src/world/bell-tower.ts`) that keeps that picture's shape and paint.
  Its spec has `form: 'bell-tower'`, a shape of its own
  (`building-kit/bell-tower.ts`) with outlines traced on the picture
  (`bell-tower-trace.ts`): whole stone walls, a pointed doorway, a buttress and
  a broken belfry with its bell. Every face takes its colours from the place it
  was painted in the picture (the `picture` mapping), kept with its layers as
  `assets/kit-sheets/old-bell-tower/picture*.png` and made for free by
  `packages/server/src/tools/bell-tower-pictures.ts`. It needs no paid painting.
  After changing its outlines, run `npm run bake-pieces -- --look old-bell-tower`.
  Its opened belfry leaves the bell out: that hangs there as furniture
  (`sanctum-bell-tower-furniture-bell`), so people can walk behind it, cut
  for free from the same picture by `packages/server/src/tools/bell-tower-bell.ts`.
  To do the same with another piece of scenery, follow
  [scenery-to-building.md](scenery-to-building.md).
- **Watch for:** the model may furnish a cutaway (tables, beds, rugs). Those
  pass the checks but repeat across every floor piece, so do not tick them.
- **3D kit houses switch** (God's View settings, off by default). On, the
  server lazy-loads the 3D kit and draws houses with no pieces as before.
  `scripts/bundle-budget.mjs` fails a client build that carries the 3D kit.

## Buildings drawn tile by tile

A building drawn with the world editor's Building tool (`docs/world-editor.md`)
is never baked as a house. It is plain data (`TileBuilding`: tiles, doorways,
windows, pillars, roof, chimneys, domes and towers per storey), laid from one
fixed set of 462 **tile pieces** per look, so any shape costs nothing and shows
at once. The code map is in `docs/architecture.md`; the rules for art are:

- **One tile is half a bay.** A doorway takes two tiles and a window one. A
  piece is one tile long and pinned to a corner of the grid; only towers (2 or
  4 tiles) and domes (3 to 6) are wider.
- **Laid far to near.** Every piece sorts by where it stands, among walkers and
  everything else, so wings, courtyards and overhangs need no special cases. A
  tower or dome sorts by the middle of its square, and what would show inside
  it is left out.
- **Same cutaway rules as houses.** The storey you are on opens, its far walls
  whole and its near ones low; towers follow the wall they stand on.
- **New shapes of piece** go in `building-kit/tile-kit/` (3D, used only while
  baking), get a name in `tile-buildings/pieces.ts` and a place in
  `layout.ts`. Then run `npm run bake-tiles` and commit the sheets;
  `tile-piece-bake.test.ts` fails when a look's sheet is behind its shapes, or
  when laid pieces do not make the true picture of the building.
- **Look at them** with `npm run shots -- --only tile-house-towers` and the
  other `tile-house-*` and `editor-building-*` shots.

## Mountains

A mountain (`raiseMountain` in `packages/shared/src/floors/mountains.ts`) turns
a mass of boulders into stepped rock: Frostpeak's Crag Ridge, east of the
Eyrie (`home-lands/frostpeak-crag-ridge.ts`), is the first.

- **Tiers.** Floor 1 is the whole footprint, each next floor stands on the one
  below. Every tier is an open storey made of rectangles, with no parapets:
  its south and east rims drop in standing rock cliffs (the cliff skirts, in
  the plan's `art.face`) to the tier below or the ground.
- **Solid rock.** A tier is solid where the next one stands on it, so nobody
  walks into a cliff and under the floor above; a low rock lip shows where it
  starts when the tiers above are cut away.
- **Under it** the ground is solid but drawn as ground, and the boulders are
  cleared for three tiles round its foot.
- **Tunnels** cross it at ground level, walled in tall rock edge walls where
  the mountain is beside them; where one comes out of a south or east cliff,
  no cliff hangs over it, so the opening shows.
- **Ramps** one tile long climb from the ground to floor 1, from tier to tier, and back down. Lay
  them climbing north or west: those rise away from the camera and show their
  whole slope. Leave the tiles beside them open, as they are stepped onto from any
  side.
- **Tops.** The top of each tier above your floor is a step lighter than the
  one below it, and lower ground a step darker, so far edges, which have no
  cliff facing the camera, still show.
- **Light.** The mountain's tiers and ramps stand under the sky, so they keep
  the hour's light. Other floors above ground are lit as rooms.
- **Cutaway.** When any tier above your floor would cover you on the screen
  (you are in a tunnel, or behind the mountain), every tier of it above your
  floor goes at once, and the tunnels' walls show. In front of its cliffs and
  along its sides it stays.
- Look at it with `npm run shots -- --only frostpeak-mountain`.

## Checking buildings in the Art tab

Art > Buildings lists every building in every land: whether it stands as a
kit house or as tall walls (and why), the kit house's views as the game
shows them, and each piece of furniture with its footprint. On the ground
floor the Owner can change a footprint; it is saved as a world edit
(`footprint`), so the picture stays where it is and only the tiles it
blocks change. A footprint cannot grow into a wall or another piece.
