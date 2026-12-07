# Water benchmark: isometric and dark fantasy games

What good water looks like in games close to ours, and a scorecard to judge
our own water against it. Owner's ask, 2026-12-04: water should be judged
against a known target, not guessed. The rules are in
`docs/ground-and-water.md`, and the tries so far in
`docs/ground-and-water-tries.md`.

**Use this to judge, never to paint from.** These games' pictures belong to
their makers. Never send their screenshots to the image model as references,
and never commit them to this repo, because the repo is public. The
screenshots below are **shown by link** from each game's official Steam store
page. They are not copied here, and they are for the Owner and agents to look
at. Our own approved in-game shots are the painting references.

## 1. The games

"Documented" means the makers or their forums said it. "Observed" is what
anyone can see from the game's own shots and trailers. Treat that as our
reading, not fact.

| Game | Why it's close to us | How its water reads | Source |
| --- | --- | --- | --- |
| **Ultima Online** (1997, isometric MMO) | Tile-based isometric world, like ours | Documented: no tile blending. Every pair of different tiles had a hand-placed transition tile between them, so shores were their own pieces. Deep water used opaque tiles. | [Raph Koster on UO terrain](https://raphkoster.com/games/snippets/ultima-online-terrain), [UO water tiles, forum quote](https://www.servuo.dev/threads/translucent-water-the-first-to-implement-it-was-ea.1757/post-10675) |
| **Diablo II** (2000) | Isometric dark fantasy, built from tiles | Observed: deep water is dark and almost flat, and the shore and a few glints carry it. Art was modelled in 3D and rendered to 2D sprites (secondhand). | [r/gamedev thread](https://lr.eu.psf.lt/r/gamedev/comments/1kaw83e/how_was_this_made_is_this_parallax_mapping) |
| **Path of Exile** (2013, water redone in 3.0) | Isometric dark fantasy ARPG, very dark palette | Documented: the water is a flat plane shaded to look deep. Foam is added where objects meet the water, a side project smoothed complex coastlines, and foam fades out on sand. Later, water flows around objects. | [PoE water technology](https://th.pathofexile.com/forum/view-thread/390), [water tech preview](https://www.mmogah.com/news/poe/path-of-exile-preview-of-water-tech-improvements) |
| **Diablo IV** (2023) | Dark fantasy, angled top-down camera | Documented: the darkest and most grounded of the series, aiming for believable rather than realistic. Its tonal control follows the "old masters" (Rembrandt). Observed: lots of wet ground and dark still water. | [Blizzard quarterly update, March 2022](https://news.blizzard.com/en-us/article/23788294/diablo-iv-quarterly-updatemarch-2022), [Graphics of Diablo IV](https://news.blizzard.com/en-gb/article/23964183/iv), [ArtStation environment art](https://magazine.artstation.com/2023/07/blizzard-entertainment-diablo-iv-environment-art-blast/) |
| **Pillars of Eternity** (2015) | Isometric, painted backgrounds | Documented: backgrounds are rendered to 2D and finished in passes, with water animated on top. Pillars II made water planes from custom meshes. | [Update 79: graphics and rendering](https://eternity.obsidian.net/news/update--79-graphics-and-rendering-), [Pillars II environments](https://eternity.obsidian.net/eternity/news/pillars-of-eternity-ii-deadfire-update-30---from-blockout-to-completion-the-environments-of-pillars-ii) |
| **Bastion / Hades** (Supergiant) | Painted isometric, strong art direction | Documented (secondhand): 3D rendered to 2D sprites, and many effects pre-rendered. Observed: water is a flat graphic colour with a clear stylised edge line, never busy. | [Hades effects, 80.lv](https://80.lv/articles/a-behind-the-scenes-look-at-the-effects-in-hades), [r/gamedev on Hades](https://redlib.hbubli.cc/r/gamedev/comments/j7ve56/breakdown_of_the_effects_in_hades) |
| **Darkest Dungeon** | Dark fantasy mood, not isometric | Documented: pooling blacks echo the light mechanic, and the art should feel old and worn. A guide for mood, not for water technique. | [Game Developer: Road to the IGF](https://www.gamedeveloper.com/audio/road-to-the-igf-red-hook-studios-i-darkest-dungeon-i-) |
| **Disco Elysium** | Isometric, painted-over renders | Documented: renders painted over, and the world laid out in tiles. Useful for "painted look from a tile world". | [Tiling of the world](https://discoelysium.com/devblog/2016/08/18/tiling-of-the-world), [From render to paintover](https://discoelysium.com/devblog/2019/01/23/from-render-to-paintover) |
| Grim Dawn, Last Epoch, Darkhaven | Isometric dark fantasy ARPGs | No maker sources found on their water. To be looked at in their own shots. | [Darkhaven announcement](https://nichegamer.com/darkhaven-announced/) |

What the search could not find: no maker of these games has published a
step-by-step for painted water in an isometric tile game. The closest are
Ultima Online's transition tiles and Path of Exile's shore foam.

## 1b. Screenshots and my analysis

Picked from each game's official Steam store screenshots (checked
2026-12-04), only those that show water beside land. Where I give
lightness (0 to 255) and spread, I measured a box of open water in the
screenshot as shown at about 1200 pixels wide. These are rough numbers from
one picture, useful only to compare with ours (calm ≤ 14, and Frostpeak
water is 32 lightness and 2.8 spread).

### Disco Elysium: dark water among ice floes

![Disco Elysium, a pier over dark water with ice floes](https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/632470/ss_b1205caa224a0dea0d141c2d6f7db4240cd5dbb7.1920x1080.jpg)

*Disco Elysium, © ZA/UM. From its Steam store page.*

- **Body:** dark slate, almost one colour, painted with broad, calm brush
  strokes. No pattern over the surface.
- **Detail only where something touches the water:** short white foam
  scribbles around the ice floes and the pier legs, and nowhere else.
- **Edge:** every floe sits on a darker, blurred ring of water below it, so
  floes and water separate without an outline.
- **For us:** this is the closest to what we want. It's painted, dark and
  calm, and its detail goes only where something meets the water.

![Disco Elysium, a shore with a boat, a jetty and ice](https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/632470/ss_066e819168ec49dbee47fa128fb2ac756e89f569.1920x1080.jpg)

*Disco Elysium, © ZA/UM. From its Steam store page.*

- **Body:** deep water is a near-black olive, lightness about 33 and spread
  about 2.5. That's as calm as our Frostpeak water, and calmer than any
  other water we have.
- **Shallow to deep:** towards the beach and the jetty the water turns
  lighter and browner, and the sand shows through it. The shore is a
  gradient, not a line. This is exactly W4.
- **Motion:** one long, low wake behind the boat. The rest is still.
- **For us:** the best single picture for the shore pieces: a lighter
  shallow band, then dark deep water.

### Pillars of Eternity: a mill race at night

![Pillars of Eternity, a water mill beside a dark river](https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/291650/ss_fbc3b33088a2ec5e718271a122c370afee8eb4cf.1920x1080.jpg)

*Pillars of Eternity, © Obsidian Entertainment. From its Steam store page.*

- **Body:** dark teal, with soft long streaks of current. Spread about 15,
  just over our limit.
- **Reads by hue as much as by value:** the water is only a little
  lighter than the purple-brown night ground, but its teal sets it apart.
- **Edge:** a stone embankment with a dark band at the waterline. The
  water never meets the ground as a raw line.
- **Foam only at the wheel,** where something churns it.
- **For us:** a hue step can carry the shore when the lightness step is
  small. That helps Whispering Woods and Verdant Meadows, which fail on
  lightness.

### Pillars of Eternity II: temple pools and the open sea

![Pillars of Eternity II, glowing blue pools around a temple](https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/560130/ss_82e65ff52b2cca6e122126f46154ea93f2843f54.1920x1080.jpg)

*Pillars of Eternity II: Deadfire, © Obsidian Entertainment. From its Steam store page.*

- **Body:** saturated glowing blue, clearly lighter than the stone around
  it, with tiny white sparkles scattered over it.
- **Edge:** every pool has a carved stone rim, so the tile shape never
  shows.
- **For us:** magic water may glow (our cyan wishstuff), but always inside
  a rim. The saturation is too strong for our dark lands.

![Pillars of Eternity II, a ship on a sunlit sea](https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/560130/ss_4f8695a72b5e2855bef51ddcd3aa29b90d223226.1920x1080.jpg)

*Pillars of Eternity II: Deadfire, © Obsidian Entertainment. From its Steam store page.*

- **A counter-example.** Bright sun glitter and photographic waves
  everywhere. This works at sailing scale, but on walking-scale tiles it
  would be the "photo beside carved characters" problem our first meadow
  had.

### Hades: a river in Elysium

![Hades, a pale river beside green ground](https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1145360/ss_217b70678a2eea71a974fba1a4cd8baa660581bb.1920x1080.jpg)

*Hades, © Supergiant Games. From its Steam store page.*

- **Body:** flat pale cyan bands with a few flowing lines. It's brighter
  than the ground, because this river glows.
- **Edge:** a dark ink line along both banks. That's what makes it read
  at once.
- **For us:** our style isn't inked, so we can't borrow the line. A
  painted bank strip, a darker wet rim, plays the same part.

### Grim Dawn: a river far below

![Grim Dawn, a hilltop fight above a river in a valley](https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/219990/ss_43dccbbb39253442ef98d9a7ef444ceff81780e8.1920x1080.jpg)

*Grim Dawn, © Crate Entertainment. From its Steam store page.*

- **Flowing water reads by its foam:** white rapids where the river hits
  the rocks, and blue water fading into mist further away.
- **For us:** rivers and streams, if we get them, read by foam at the rocks
  in them, not by their surface.

### Last Epoch: jungle shallows

![Last Epoch, a jungle shore with clear shallow water](https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/899770/6a329eefc0bd1545843f235b4fac5564b7b6dba7/ss_6a329eefc0bd1545843f235b4fac5564b7b6dba7.1920x1080.jpg)

*Last Epoch, © Eleventh Hour Games. From its Steam store page.*

- **Body:** clear green shallow water with the riverbed and plants visible
  under it, and bright sun glints (spread about 28, busy).
- **Edge:** no hard line at all. Mud, ferns and shallow water mix over a
  wide band.
- **For us:** plants and stones breaking the waterline are what hide the
  tile edge. The glints are too bright and busy for our style.

### Diablo IV: a frozen marsh

![Diablo IV, a fight on wet half-frozen ground beside snow](https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/2344520/73d3413a15dcde01592a1e8e3c998ec128ef9676/ss_73d3413a15dcde01592a1e8e3c998ec128ef9676.1920x1080.jpg)

*Diablo IV, © Blizzard Entertainment. From its Steam store page.*

- **Not open water:** wet, half-frozen mud with glossy puddles, beside
  snow.
- **For us:** "wet ground" works as a step between land and water. In our
  flat painted style it would be darker, slightly bluer ground pieces along
  the shore, not reflections.

### Games with no water in their store shots

Diablo II: Resurrected, Path of Exile, Darkest Dungeon and Bastion show no
clear water in their official Steam screenshots. Ultima Online isn't on
Steam. Their written sources are in the table above.

### What the pictures add to the list below

- **Detail only at contact points.** Foam and glints sit where something
  touches the water: floes, pier legs, a mill wheel, rocks, a boat. The
  open water between is the calmest thing on screen.
- **A hue step can stand in for a lightness step** (Pillars mill).
- **Bright glitter is a counter-example** for walking-scale tiles
  (Deadfire's sea, Last Epoch).
- **Closest to us:** Disco Elysium and Pillars of Eternity. Both are
  painted, dark and calm.

### The Owner's choice (2026-12-04)

**The water target is one picture: the first Pillars of Eternity's "mill
race at night" screenshot** (`pillars-of-eternity-1.jpg` in the private
reference folder). The Owner: it has the best reference, and it is closest
to what they envision. Every water of ours is judged against it first. The
Pillars of Eternity II shots, the glowing temple pools and the sunlit sea,
are not the target. What it means for our water:

- **Dark, cool teal body** with soft long streaks of current. There is no
  pattern of facets or ripples over the whole surface, and it is a little
  livelier than Frostpeak's near-flat water (spread about 15 against 2.8).
- **The shore reads by colour as well as lightness.** The water's teal sets
  it apart from warm or grey ground, even where its lightness is close.
  Our shore check should look at the colour step too, not only lightness.
- **A built or banked edge with a dark waterline.** In Pillars that's a
  stone embankment. For us it's the shoreline pieces: a dark wet band along
  the edge, and stones or a bank where the land suits it.
- **Foam only where something churns the water:** the wheel, rocks, piers.
- **Moody night light.** The scene is lit by warm lamps against cool water,
  as our game's lamps and sky light the water.

Disco Elysium stays as the second reference, for deep water and for the
shallow-to-deep shore (W4).

## 2. What they share

1. **Water reads by its edge, not its surface.** Every one of them gives
   the shore its own treatment: Ultima Online's transition tiles, Path of
   Exile's foam and smoothed coasts, Supergiant's edge line. Our water has
   none. The shore is simply where a water diamond meets a ground diamond,
   in a zig-zag. **This is our biggest gap.**
2. **The surface is darker and calmer than the ground.** Deep water is
   close to one dark colour. The detail is a few highlights, never a pattern
   over the whole surface.
3. **Shallow water near the shore is lighter.** The colour steps from shore
   to deep, so the eye reads depth and the edge at once.
4. **What moves is small and local.** Glints, foam at the edge and objects
   in the water move. The body of the water moves very little, if at all.
5. **No tile edges show.** Not one of them lets the tile grid show in the
   water: either the shore pieces hide it, or the water is one big surface.
6. **Same hand as the land.** The water is painted with the same brush,
   palette and lighting as the ground beside it. It never looks like a
   photo or a different game.

## 3. Our water against the benchmark

Each line is something we can judge, and where possible, measure for free.

| # | Benchmark | How we judge it | Today |
| --- | --- | --- | --- |
| W1 | Reads as water at a glance, by day and night | Shore step: at least 12 apart in lightness (`WATER_MIN_STEP`). Owner glance test in the `frostpeak-water` shot and a night shot | Measured 2026-12-04 (`npm run surfaces`, with #366's Frostpeak water): Frostpeak 28 apart, Sanctum 15, Murkmire 18 ✓. Verdant Meadows 6, Whispering Woods 9 ✗ |
| W2 | The shore has its own edge | Is there a wet band, foam line or bank between water and ground? | ✗ none anywhere. The shore is the tile zig-zag |
| W3 | Calm, dark body | Spread ≤ 14 and grain ≤ 7. Darker than the ground in every dark land | All calm (spread ≤ 8) except lava (13, allowed for lava). But in four lands the water is **lighter** than its ground: Whispering Woods, Mushroom Hollow, Sunlit Shore and Mirage Desert. The reference games keep water darker than the land in dark places. For the bright shore and desert, lighter may be right, so that's the Owner's call ✗ |
| W4 | Shallow-to-deep step | Lighter near the shore than in the middle | ✗ not built. One picture everywhere |
| W5 | Few, local highlights | A handful of glints, and no pattern spread over the whole surface | Partly: some waters still ask for "faceted ripple planes" over the whole tile |
| W6 | Motion small and local | Watched in motion against the moving-pictures checklist | Sway in preview, waiting for the Owner's verdict |
| W7 | No tile grid shows | Seam ≤ 4, blotch ≤ 5.5, plus the repeat preview over a big lake | Each water tile repeats every tile. The 8×8 span is proposed |
| W8 | Same hand as the land | Side by side with the land's approved ground, in the game | Owner's call |

### Re-scored against the mill race (2026-12-04)

Measured with `npm run surfaces`, which now gives each picture's colour too
(CIELAB a: green to red, b: blue to yellow). The mill race's water, measured
the same way from its screenshot: lightness 59, spread about 15 to 17, colour
a −4 b −9 (cool, muted teal). Its grounds sit at lightness 42 to 83 and 11 to
13 apart from it in colour.

| Land | Water: lightness, spread, colour | Shore: lightness / colour apart | Against the mill race |
| --- | --- | --- | --- |
| Murkmire Swamp | 38, 6.1, a −6 b −4 | 18 / 4 ✓ | **Closest.** Dark, cool, muted, a little current |
| Sanctum | 49, 5.5, a −5 b −13 | 15 / 16 ✓ | **Close.** Dark cool blue. Could carry more current streaks |
| Frostpeak (#366) | 32, 2.8, a −1 b −8 | 28 / 2 ✓ | Dark and muted, but nearly flat and grey: a little more current |
| Verdant Meadows | 57, 7.7, a 0 b −20 | 7 / 24 ✓ by colour (was ✗) | Right darkness; bluer and more saturated than the target |
| Whispering Woods | 67, 1.6, a −10 b −13 | 10 / 12 ✓ by colour (was ✗) | Lighter than its moss, and flat. Needs darker water with current |
| Mushroom Hollow | 59, 6.8, a 13 b −27 | 23 / 16 ✓ | Too saturated violet-blue |
| Sky Ruins (cloud sea) | 45, 5.5, a 12 b −24 | 43 / 13 ✓ | Clouds, not water: the target doesn't apply |
| Sunlit Shore | 100, 0.9, a −15 b −23 | 23 / 22 ✓ | Bright, flat and saturated: furthest from the target |
| Mirage Desert | 104, 0.4, a −24 b −4 | 16 / 48 ✓ | Bright and flat. Bright lands may need their own target |
| Ember Wastes (lava) | 98, 13.1, a 40 b 47 | 56 / 57 ✓ | Lava, not judged against the water target |

With the colour step, every land's shore now passes the free check. The
gaps left are the surface (flat water in the Woods, Frostpeak, Shore and
Desert) and the colour (saturated water in Mushroom Hollow, Verdant Meadows
and the Shore). The new water words (below) address both on the next paint.

### Water words rewritten for the mill race (2026-12-04)

Prompt words only; nothing was painted. The shared water framing now asks for
long soft streaks of slow current drifting one way with wide calm stretches,
and "no glitter". Its avoid list adds glitter, saturated bright blue and
faceted ripple planes. Every non-lava water's own words lost "faceted
ripples" and "canopy reflections", and gained "a few long low-contrast
current streaks drifting one way, muted and cool, never bright or saturated"
(`CALM_WATER` in `kit.ts` and `wild-kit.ts`). Lava, Frostpeak (already
written that way) and the cloud sea are unchanged.

## 4. What this changes in the plan

- **Shoreline pieces move up the list.** They are what every reference game
  has and we don't (W2, W5 and W7 together). They would be painted pieces
  laid by the game along each water edge, as Ultima Online did with
  transition tiles: a dark wet band, a few stones, a thin foam line. Painting
  the edge into the magenta scene is one way to get them.
- **Shallow water near the shore (W4)** can come from the same shore
  pieces, or from a second, lighter water picture laid one tile in from the
  edge.
- **Water surfaces get calmer words.** Drop "faceted ripple planes" over the
  whole tile and keep a few glints, as Frostpeak's approved try did.
- **The sway stays subtle,** and glints and the shore edge are where motion
  goes next (W6).

## 5. Next steps

1. **Done: screenshots collected privately.** The 9 shots above are in
   `~/co-mmo-references/water` on the Owner's laptop, outside the repo.
2. **Done: the Owner picked the first Pillars of Eternity's "mill race at
   night" shot** as the water target, with Disco Elysium second (above).
3. **Score every land's water** on W1–W8 in a table here, before and after
   each change.
4. **Then paint,** in the order agreed: span 8×8, shore pieces, and the
   shores that fail W1.
