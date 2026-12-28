# Ground and water

How the ground and water a land is laid with are painted, and how to tell a
good one from a bad one. These rules are part of Style Bible v4 ("Twilight Mythic",
`docs/dark-fantasy-art-style-research.md`, section 4.6) and sit under its look
(`FLAT_ISOMETRIC` in `packages/server/src/assets/style-profile.ts`); its
`tile` and `water` words carry them into every prompt, and
`assets/surface-check.ts` measures them for free.

Every try so far, what went wrong and the plan for the next round:
`docs/ground-and-water-tries.md`. What good water looks like in games close
to ours, and the Owner's water target: `docs/art-research/water-benchmark.md`.

## Why: the Sanctum meadow

The first Sanctum meadow (`sanctum-meadow`) was a carpet of hundreds of tiny
leaves, each drawn with a near-black gap around it. In the game, shrunk onto a
diamond under a walking mushroom, it turned into dark green fizz: the
creature's outline and the yellow tile marker sank into it, it looked like a
photo next to the carved, flat-faceted characters, and with one even dark
green and no big shapes the repeat showed everywhere. Measured at game size it
had a spread of 20 and a grain of 11; calm tiles sit near 6 and 2.

Part of the cause was our own words: the old tile framing asked for "small
details spread evenly with no clumps, patches or single large feature", which
is a recipe for fine noise. The framing now asks for the opposite.

## Ground

Ground is the stage, not a subject. Characters, loot, the tile marker and
skill effects must read on it at a glance.

1. **Calm values.** Every shape within a few close shades of one mid-dark
   colour. No near-black gaps or outlines between shapes.
2. **One natural structure, or almost flat.** The grounds that work
   (Frostpeak cracks, desert ripples, the flat wet shore) use crisp flat
   colour shapes from one structure of the place, in very different sizes,
   or are nearly one colour. Never a lattice of same-sized pieces (faceted
   turf came out as cobbles in a grid) and never soft cloudy blur (it read
   as fog). The Sanctum meadow (try 7, approved 2026-12-02) is one dark
   field with six to eight ragged, wind-flattened swathes barely a shade
   apart.
3. **Its own style line, little detail, dark mood.** Ground gets its own
   base words (`groundBase`): no carved facets, bevel seams or mineral words,
   no tile counts. Ask for explicitly low detail and give the two colours as
   codes that sit close together, since the model cannot judge "low
   contrast". Leave small objects out of the ground: the cheap model paints
   any accent as a cute icon (shamrocks, cartoon bones); accents come from
   patches. Keep the dark-fantasy mood words (ancient, solemn, worn): bright
   fresh greens, petals and smooth swooshes read as cute. Water, building
   floors and walls stay faceted.
4. **Darkness in words, checked after painting.** The model follows a
   colour code's hue but not its darkness, so every plain ground names its
   main and second colours as codes (a test refuses one that does not), and
   its prompt says its darkness in words, worked out from the main code
   (`ground-darkness.ts`), in place of the biome's "light tint". A painting
   whose average lightness drifts more than 20 (0 to 255) from that code is
   painted once more, told "too light" or "too dark".
4. **Quieter than what stands on it.** Lower contrast and lower saturation
   than the characters and creatures of its biome.
5. **Dark, but not black.** Average lightness about 45 to 95 (0 to 255), never
   above 115 (`TILE_MAX_LIGHTNESS`): the game's lamps and sky light it, and
   pale ground drowns lamplight. Nothing near pure black, so night still shows
   its shapes.
6. **Repeats without showing it.** No landmark, centre point or strong
   diagonal; edges run on into copies of itself (the pipeline also joins the
   edges, `makeSeamless`). A grid or net pattern (lines that meet at the
   edges) shows the tile grid at once, so avoid regular lattices.
7. **Not blank either.** A tile with no shapes at all (spread under about 3)
   reads as an empty colour, not a place. Keep the few big patches.

A path (`path` in a biome's look) follows the same rules and differs from its
ground by value or hue enough to be followed by eye.

## Water

Water must read as "not walkable" at a glance, by day and by night.

**The target** (the Owner's choice, 2026-12-04) is the water of the first
Pillars of Eternity's mill race at night: a dark, cool teal body with a few
soft, long streaks of current; a shore that reads by colour as much as by
lightness; a banked edge with a dark waterline; foam only where something
churns it; warm lamps against cool water. Every water of ours is judged
against that shot first. Other games' screenshots never go in this repository
or to the image model; they stay on the Owner's computer.

1. **Readable.** Apart from the ground of its biome in lightness (at least 12,
   `WATER_MIN_STEP`) or in colour (at least 10 in CIELAB a*b*,
   `WATER_MIN_HUE_STEP`). The mill race is only 5 lighter than its dusky earth
   but 12 apart in colour, and reads at once. Lava reads by being far
   brighter than its basalt.
2. **Surface.** One deep, cool body colour with three to five long, soft
   streaks of slow current, all running the same way, each only a shade
   lighter. No ripple pattern, facets or small marks over the whole surface,
   no reflections of sky, trees or sun, no foam, no ripple rings, swirls or
   centre point. Lava and cloud seas are framed as water but keep the older
   words (`notWater` in the kit).
3. **Edges and shorelines.** A water tile is open water only, as if cut from the
   middle of a large lake: it never paints its own bank or shore. The model
   frames water as a pool anyway, so the kit keeps only the middle half
   (`centerCrop: 0.5`), which also doubles the size of its shapes. Today the
   shore is simply where a water diamond meets a ground diamond, so the shore
   is only as clear as rule 1 makes it.
4. **Repeats.** The same as ground: no landmark, no regular lattice, broad
   shapes. Water covers big areas, so it is held to the same busy limits.
5. **Day and night.** Paint it unlit like everything else; the game's sky and
   lamps colour it. Keep the main colour above near-black so it does not turn
   into a hole at night, and let the few accent glints (cyan wishstuff,
   bioluminescence, embers) be what catches the eye after dark.

## The checks

`assets/surface-check.ts` measures a texture at game size (one 128-pixel tile,
the middle half for water):

- **spread**: standard deviation of lightness, how strong its big
  light-and-dark shapes are. At most 14 (`SURFACE_MAX_SPREAD`).
- **grain**: average lightness step between neighbouring pixels, how much fine
  noise it has. At most 7 (`SURFACE_MAX_GRAIN`).
- **shore step**: water against its biome's ground, at least 12 apart in
  average lightness or at least 10 apart in colour (CIELAB a*b*, lightness
  left out). `npm run surfaces` prints both.

When a biome kit tile is painted (`paintKitAsset`, used by wished regions and
Art Studio repaints), a tile that is too pale or too busy is painted once more,
told why, as the pale check already did. `npm run surfaces` prints every
biome's ground and water against these numbers, for free; `-- --dir <dir>`
reads repainted pictures first.

On 2026-12-02 the shipped tiles measured:

| Biome | Ground | Water | Breaks |
| --- | --- | --- | --- |
| Sanctum | meadow: spread 20, grain 11 | pond: 5, 1 | ground busy; shore 6 apart |
| Verdant Meadows | 17, 5 | 8, 2 | ground contrast; shore 6 apart |
| Whispering Woods | moss: 6, 2 | pool: 2, 1 | shore 4 apart |
| Mushroom Hollow | 7, 4 | 7, 1 | none |
| Sunlit Shore | sand: 1, 0 | sea: 1, 1 | none (both nearly blank) |
| Frostpeak | 13, 4 | 26, 3 | water contrast (bright ice) |
| Ember Wastes | 11, 4 | lava: 25, 13 | lava busy; shore 2 apart |
| Mirage Desert | dunes: 3, 1 | oasis: 0, 0 | none (both nearly blank) |
| Murkmire Swamp | 15, 9 | 6, 1 | ground busy; shore 11 apart |
| Sky Ruins | 29, 11 | 6, 1 | ground busy (bright lattice) |

Repainted 2026-12-03 (third try each): Frostpeak water spread 2.8, 28 darker
than its ground; Ember Wastes lava spread 13.1, 56 lighter than its ground.
What it took: water words state their darkness like grounds do (the biome's
light tint painted Frostpeak's water 18 lighter than its code), water and
patch prompts lost the carved-facet style lines that painted shards and
plates, and lava crust is dull rust-red, never black, to keep its contrast
under the limit.

### Every water against the mill race (2026-12-04)

Re-scored with the colour step. The mill race's water, measured the same way
on the Owner's copy of the shot: lightness 55, spread 13, colour a* -5 b* -8
(a muted cool teal, chroma 9). The shot is lit and our pictures are painted
unlit and lit by the game, so the colour says more than the lightness.
"Off target" is the a*b* distance from the mill race's colour.

| Water | Shore (lightness / colour) | Lightness | Colour | Off target | Against the mill race |
| --- | --- | --- | --- | --- | --- |
| Sanctum pond | 14 / 17, reads | 49 | teal-blue, chroma 14 | 5 | close in colour; flatter (spread 5.5) |
| Verdant Meadows | 6 / 25, now reads by colour | 57 | blue, chroma 21 | 14 | too blue and twice as strong |
| Whispering Woods pool | 10 / 12, now reads by colour | 67 | teal, chroma 16 | 7 | right colour; lighter than its moss and nearly blank (spread 1.6) |
| Mushroom Hollow | 24 / 15, reads | 59 | violet, chroma 30 | 26 | off on purpose: an uncanny cave pool |
| Sunlit Shore sea | 23 / 21, reads | 100 | teal, chroma 27 | 18 | right hue, far too light and strong |
| Frostpeak | 27 / 1, reads by lightness only | 32 | grey slate, chroma 8 | 4 | close in colour, darker; the same colour as its ground |
| Mirage Desert oasis | 16 / 49, reads | 104 | jade, chroma 24 | 19 | too light and green |
| Murkmire Swamp | 19 / 10, reads | 38 | dull teal, chroma 7 | 4 | closest in colour, darker and flat |

What that asks for next, when repaints are approved: the sea and the oasis
are the furthest off (too light, too strong); Woods and Sanctum mostly need
the current streaks; Frostpeak could take a touch of teal so its shore reads
by colour too. Lava and the Sky Ruins cloud sea are not water and are not
scored.

## The quality loop

Quality here means four things, checked in this order: it **plays well**
(creatures, loot and the shore read at a glance), it **repeats well** (no grid,
seam or patch when laid tile after tile), it **belongs to the game** (the
Style Bible and the agreed target look), and it **feels like the land**. The
free checks measure the first two; the Owner's eye decides the last two; the
loop makes the checks learn from the Owner's eye:

1. **Target first.** Agree the look before painting: water's is the first
   Pillars of Eternity's mill race at night
   (`docs/art-research/water-benchmark.md`). Other games' screenshots stay on
   the Owner's computer: never in this repository, never sent to the model.
2. **Words.** Write the words and read the whole prompt in the paint review.
3. **Free try first.** A new look is tried for free (a scene fill, or a
   prototype on the laptop) before anything is paid for.
4. **Paint three.** Paint with *Paint three, pick the best*, after the Owner
   has seen the exact prompt and cost.
5. **Checks.** The free checks and the quality gate must pass.
6. **Pick and verdict.** The Owner picks the best of three in the Studio and
   gives a verdict with one word on why.
7. **Learn.** The verdicts suggest new limits; the Owner takes them or not.
   A limit is never loosened just to let a picture through.

### The quality gate

`assets/land-quality.ts` runs the free checks over every land at once;
`npm run surfaces` prints it and `test/land-quality.test.ts` holds every
land to it in CI. The breaks that were there when the gate came in are listed
there (`KNOWN_BREAKS`, today only the Verdant Meadows ground's contrast), and
that list may only shrink: a repaint that fixes one must take it off, and a
new picture that breaks a rule fails CI.

### The try log and verdicts

Every ground, water or building floor painted in the Art Studio is written
down (`art-studio/try-log.ts`, kept in the database): when, the model, the
cost, the words it was painted from, and what each free check measured. Under
the Inspector's Ground checks the Owner gives the picture shown now a
verdict, **Keep** (right for the game), **Close** (nearly: the words or
colours need a small change) or **Wrong** (the look itself is wrong), with one
word on why (flat, busy, cute, muddy…). A picture painted before the log began
is written down when it is first judged. The verdicts are what the limits are
tuned from.

### Pick of three

A ground, water or floor can be painted three times at once: **Paint three,
pick the best** in Create with AI (about three times the cost of one, shown
in the review). The three are painted one after another and written down as
one batch. Under the Ground checks they stand side by side with what each
fails; **Pick** puts the one picked back in the game if a later one shows,
gives it Keep, and marks the other two not picked. A pick is a comparison
the tuning report learns from: what the picked one has that the others lack.

### What the verdicts say about the limits

Under the verdict buttons, **What your verdicts say about the limits**
(`art-studio/quality-tune.ts`, `GET art/quality-tune`) sets every check's
limit against all verdicts so far. Kept and picked tries count as kept; Wrong
and passed over in a pick of three count as turned down; Close says nothing.
With at least 5 of each, it finds the limit that would have sorted them best
and suggests it when it agrees with clearly more verdicts (two more, and a
tenth of them). Nothing changes by itself: a suggested limit is the Owner's to
take, by changing it in `assets/surface-check.ts`. When no limit sorts them,
the look itself decides those pictures, not that check. (It lives in the
Studio rather than a terminal command because the built-in database can only
be opened by the game server.)

### Repeat checks and the Studio's Ground checks

`repeatStats` measures how a game copy lies when repeated tile after tile:

- **seam**: average lightness jump where the picture meets its own copy. At
  most 4 (`REPEAT_MAX_SEAM`); the woods cave floor shows 14.
- **edge**: how much darker or lighter its rim is than its middle. At most 5
  (`REPEAT_MAX_EDGE`).
- **blotch**: spread of the picture shrunk to 8 × 8, a big patch that shows
  again on every tile. At most 5.5 (`REPEAT_MAX_BLOTCH`); the Sunken Drafts
  floor cut from the middle of its painting measured 6, the liked grounds 0.3 to 4.

The Art Studio's Inspector shows every check for a selected ground, water or
building floor (`art-studio/ground-check.ts`, `GET art/ground-check`), each
with what it measured and what to change in its words when it fails, and the
same checks on the earlier version picked in the Versions dock. They are free.
Under them, the picture is laid tile after tile as the game lays it, beside its
land's other ground (a band) and water (a pool); See it repeated opens it large
with the players' zooms and its versions (`art-studio/repeat-preview.ts`).

### Ground words in the paint review

The paint review of a plain ground shows its own words as fields: its one
structure, its shapes (counted), two colour codes with colour pickers,
details and mood (`art-ui/ground-words.ts`). While the Owner types,
`groundWordWarnings` (`packages/shared/src/ground-words.ts`) lists what went
wrong for grounds before: facet, bevel, polished or isometric words, places
or pictures the model cannot see, three or more kinds of things lying on it,
no shape count, tile counts, codes missing, far apart or too pale, and a main
colour within 12 of the water beside it. Use these words saves them
(`POST art/ground-words`, kept in the database) in place of the recipe's for
every review and repaint of that ground, so the review shows the prompt they
make; Back to its usual words puts the recipe's back. Saving costs nothing.

## Ground patches (tried, not shipped)

The code can scatter painted patches over a land's ground (`BiomeLook.patches`,
`ground-cells.ts`), but no land uses them: the Owner turned them down on
2026-12-03 because none matched the game's art. Tried and dropped:

- Loose patches painted on a magenta sheet (`ground-patches.ts`): smooth
  blobs with rims that read as stickers, at a different scale from the ground.
- The land's ground picture edited with three worn places, keeping only the
  pixels that changed: the desert and shore came out closest, but the heath
  and moss became blurry smudges, on Gemini and on gpt-image-2 alike, and
  gpt-image-2 shifted the whole shore picture.

Break up the repeat in the ground picture itself (a picture spanning several
tiles, `span`) instead.

## Not built yet

- **Variants.** Each biome has one ground, one path and one water picture;
  painted patches were tried and dropped (above).
- **Shoreline pieces.** Painted edge strips where water meets ground (a dark
  wet rim, a few stones), placed by the game from the tile map.
- **Moving pictures.** Water and lava drift (see Moving pictures); fire is
  still a still picture.

## Moving pictures

Decided by the Owner on 2026-12-02: water and lava move by the game sliding
and fading their painted pictures, and fire gets a short painted frame strip.
Sliding and fading a painted picture counts as art from the image model: it
moves painted pixels and draws nothing new, like the weather layers
(`docs/art-pipeline.md`, Atmosphere). Video stays on hold.

**Built for water and lava** (`packages/client/src/world-scene/moving-water.ts`,
`packages/client/src/water-node.ts`). Each chunk lays its water as a layer of its
own just above the still ground, from a grid of the land's water picture painted
once. The graphics card sways it as it draws the tiles: every row of the picture
is bent sideways and every column up and down by two slow waves, at most 2.5
pixels, one sway every 6 seconds (lava 11). The wave lengths divide the tile,
so the bent picture still repeats seamlessly. Never repaint a picture on a canvas
to move it: doing so for water took a whole frame, 12 times a second, on the
Owner's laptop (2026-12-28). It holds still for players who ask for reduced
motion, without WebGL, and in automated browsers, so the
screenshot runner and robot playtests compare still pictures. To watch it in
a test browser, override `navigator.webdriver` before the page loads. A first
try slid the picture under a faint copy of itself; it read as a scrolling
picture, not water (Owner, 2026-12-03). Glint sprites and fire frame strips are not built yet.

| Way | What moves | Cost | For |
| --- | --- | --- | --- |
| The game moves painted pictures | The water tile drifts slowly under a second copy of itself; painted glint sprites fade in and out; lamp light flickers (as today) | Free | Water, lava, cloud sea, fire's light |
| Painted frame strips | The image model paints a short loop on one sheet, like a walk strip (fire 6 frames, lava bubbles 4) | About $0.04-0.12 a sheet, reviewed before paying | Fire, torches, braziers, small magic |

Rules for anything that moves:

1. **The ground never moves.** Only water, lava, fire and effects do.
2. **Big surfaces move slowly and a little.** Water drifts about one tile
   every 8 to 12 seconds; only glints blink. A fight on a lakeshore must not
   feel busy.
3. **Small hot things move fast.** Fire at 8 to 12 frames a second, its
   outline steady so it never pops.
4. **Loops close.** The last frame leads into the first; a drifting tile
   repeats seamlessly in space and time.
5. **Light and picture move together.** A torch's frames and its light's
   flicker share one beat.
6. **Never brighter than the still.** Motion adds no glow the still picture
   does not have.
7. **Cheap to draw.** One shared texture and timer per kind, never a sprite
   per tile; paused off screen. A reduced-motion setting stills it all.
8. **Watched before shown.** Every moving picture is reviewed in motion with a
   checklist (seams, popping, loop jump, outline wobble), as walks are.
