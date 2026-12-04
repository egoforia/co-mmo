# Water benchmark: isometric and dark fantasy games

What good water looks like in games close to ours, and a scorecard to judge
our own water against it. Owner's ask, 2026-12-04: water should be judged
against a known target, not guessed. The rules are in
`docs/ground-and-water.md`, and the tries so far in
`docs/ground-and-water-tries.md`.

**Use this to judge, never to paint from.** These games' pictures belong to
their makers. Never send their screenshots to the image model as references,
and never commit them to this repo, because the repo is public. Their
screenshots are for the Owner and agents to look at, and our own approved
in-game shots are the painting references.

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

1. **Collect screenshots privately.** The Owner (or an agent in the
   browser, from the games' official store and press pages) saves 2–3 shots
   per game of water beside land, in a folder outside the repo.
2. **Owner picks.** Which 3–4 of these games feel closest to what our water
   should be? Those become the water target board, together with our
   approved Frostpeak water shot.
3. **Score every land's water** on W1–W8 in a table here, before and after
   each change.
4. **Then paint,** in the order agreed: span 8×8, shore pieces, and the
   shores that fail W1.
