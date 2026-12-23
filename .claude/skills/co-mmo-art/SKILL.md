---
name: co-mmo-art
description: Use for any co-MMO change that paints, prompts for, cuts, places or shows art or sound: buildings, walks, held items, scenery, the Art tab, the style or the camera.
---

# Art in co-MMO

Rules from the Owner, all binding:

- **No art drawn in code.** No canvas shapes, Phaser graphics or tinted
  stand-ins. Every picture comes from the image model chosen in God's View,
  from a description. The only exceptions are the building doorway sketch,
  which steers the model and is never shown to players, and the building
  kit, whose shapes code builds and the image model paints (the Owner,
  2026-10-18). The wish guard refuses drawing code.
- **No left/right mirroring of characters.** Each direction of anything
  that walks is painted on its own across the four isometric ways
  (`front-left`, `front-right`, `back-left`, `back-right`). Buildings may be
  mirrored.
- **Size consistency & height tiers.** Players and humanoids always stand at
  the same canonical height (`CHARACTER_HEIGHT = 168 px`). Creatures are
  normalized to one of five canonical height tiers relative to players:
  `tiny` (`64 px`), `small` (`112 px`), `medium` (`168 px`), `high` (`224 px`),
  or `colossal` (`320 px`).
- **Model- and API-agnostic pipeline.** Prompts, reference sheets,
  post-processing (chroma-keying, island segmentation, baseline and height
  normalization), and style checks must remain AI model and API agnostic so
  that visual, geometric, and anatomical coherence is preserved regardless of
  which model generated the image or video (`docs/art-pipeline.md`).
- **Reviewable before paying & free-first tools.** Anything that costs money
  shows the exact prompt and references in the Art tab and waits for approval;
  paid calls go through the paint queue and `budget.ts`. For building and world
  art generation, prefer free IDE subagents/tools with `--dry-run` and
  `--process-only` before calling external billable APIs. Never consume `.env`
  API keys without explicit user consent.
- Character looks have empty hands; weapons and off-hand items are separate
  held items placed by the hand finder.

Where things are:

- The style is `FLAT_ISOMETRIC` (Style Bible v3) in
  `packages/server/src/assets/style-profile.ts`. `assets/style.ts` gives prompt
  builders its words. Never write style or framing sentences anywhere else;
  add a field to the profile instead.
- Buildings: `BUILDING_STYLES` in `packages/shared/src/buildings.ts`. In
  diamond isometric projection (`ISOMETRIC`), a building is never one flat 2D
  exterior billboard picture (`docs/buildings-and-walls.md`); it stands as a
  kit house (`KitHouse`) composed from its look's reusable 2D pieces, or as
  tall vertical cutaway walls (`rockWalls`),
  while open outdoor terraces (`storey.open`) use low `WALL_RISE` parapets on
  exposed rims and downward cliff skirts (`skirt`) in the style's above-ground
  masonry texture (`world-scene/walls.ts`, `world-scene/below.ts`).
  `building-art.ts` paints interior/surface textures (`floor`, `wall`, `door`
  — 100% full-bleed seamless tiles with zero magenta) and `furniture`.
- Kit buildings: `packages/shared/src/building-kit/` builds a house from a
  `BuildingSpec` (bays, storeys, doors, windows, stairs) into exact parts,
  and `shapeChecks` measures every joint. `server/src/assets/building-kit/`
  draws each view (outside and each storey's cutaway) into unlit colour,
  normal and glow maps and runs the picture checks on it. Never accept a
  building the checks refuse; fix the kit or the layout instead. The kit's
  own texture sheets (one per look, `sheet.ts`; a look's words in
  `KIT_LOOKS`, the style's in the profile's `kitTextures`) give the baked
  pieces their first colours; keep the sheet layout, today's paintings are
  read against it.
- 2D pieces: the game ships 2D. `server/src/assets/building-pieces/` bakes
  each look's houses into reusable pieces (`npm run bake-pieces` after any
  kit change), composes houses from them, and paints a look over them on
  the Building pieces page (guides cut to the house; rooftop extras only at
  roof-line peaks; checks refuse moved outlines, painted light and colour
  drift). The 3D kit loads only while baking or with the Owner's 3D kit
  houses switch on; never import it from client code.
  Every building style, a wished one too, has a `kit` look unless it is in
  `WALLED_STYLES` (caves, Old Bramble's tree); `kit-houses.test.ts` checks it
  (`docs/buildings-and-walls.md`, Wished buildings).
- Scenery: the biome kit (`assets/kit.ts`, `assets/wild-kit.ts`).
- Ground and water tiles follow `docs/ground-and-water.md`: ground is a calm
  stage of three to six big faceted patches in close shades, never a carpet
  of fine detail; water is open water only (no shore), clearly lighter or
  darker than its biome's ground. Water tiles set `water: true` so they get
  the profile's `water` words. `npm run surfaces` measures every biome's pair
  for free; a kit tile painted too busy is painted once more, told why.
- Grounds, water and floors go through the quality loop
  (`docs/ground-and-water.md`, The quality loop), in order: (1) agree the
  target look first (water: the first Pillars of Eternity's mill race at
  night; other games' screenshots never go in the repo or to the model);
  (2) write the words and read the whole prompt from the review; (3) try it
  for free first (a scene fill or prototype on the laptop) when the look is
  new; (4) paint with **Paint three, pick the best** and show the Owner the
  exact prompt and cost on a decision card first; (5) the free checks and
  the land-quality gate must pass; (6) the Owner picks and gives a verdict
  in the Studio, one word on why; (7) when the Inspector's "What your
  verdicts say about the limits" suggests a limit, propose it to the Owner,
  never raise one to get a picture through. A repaint that fixes a listed
  break takes it off `KNOWN_BREAKS` in `land-quality.test.ts`.
- Moving water, lava and fire (the Owner, 2026-12-02): the game slides and
  fades painted pictures for big surfaces, and fire gets short painted frame
  strips; video stays on hold. The ground never moves. Rules in
  `docs/ground-and-water.md`, Moving pictures.
- Things that stand on tiles (set pieces, props with a footprint, furniture)
  are painted, in an isometric style, standing on exactly their footprint
  (`artFootprint` in shared, `footprintWords` in `assets/style.ts`) and sized
  to its diamond (`isoSpan`); their manifest entry says `view: 'isometric'`
  and the game stands them on those tiles (`client/src/tile-stand.ts`), in
  upright strips when wider than a tile. Trees and rocks stand on one tile.
- Walks and animations: `walk-video.ts`, `walk-frames.ts`, `walk-painter.ts`,
  and `docs/art-pipeline.md`. Walkers are painted in the isometric camera's
  four ways (`ISO_WAYS`: `front-left`, `front-right`, `back-left`,
  `back-right`), all four together on one turnaround sheet from the approved
  picture (`waysSheetPrompt`, cut apart by `waysFromSheet` in clockwise
  turntable order: Col 0 `front-left`, Col 1 `front-right`, Col 2 `back-right`,
  Col 3 `back-left`), so their details match; never a mirror. One way can be
  painted again on its own from the others. Start-up paints nothing; a walk
  clip is made only when the Owner asks in the Art tab. Name a way by the
  picture's corner: "turned to the left" is read as the figure's own left.
  Top-down walks (front, back, left, right) were retired with the camera
  (the Owner, 2026-11-03): `Facing` is only the four `ISO_WAYS`, nothing
  top-down is painted, shown, served or looked at by the hand finder, and
  old top-down files stay on disk untouched. A walker with no isometric
  picture for the way it faces glides in its own picture, turned to that
  side, until its ways are painted; that is the one place a walker is ever
  mirrored. The hand finder asks a look's own picture, which faces us, its
  own question (`look`).
- Sound: `shared/src/sounds.ts` (descriptions), `sound-maker.ts`.
- The camera: every tile-to-screen sum goes through `PROJECTION` (`ISOMETRIC`)
  in `packages/client/src/projection.ts`; do not write `x * TILE_PIXELS` in
  the scene. Everyone plays through `ISOMETRIC`: the painted ground tiles
  turned into diamonds, kit houses and tall cutaway walls in place of flat
  building pictures.

Changing a prompt changes what is paid for. Show that prompts you did not
mean to change stay byte for byte the same (snapshot them before and after),
and never make paid calls from tests: keep API keys unset.
