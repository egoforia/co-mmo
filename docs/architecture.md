# Architecture: the module map

Where each part of co-MMO lives, what it promises, what it may use, and how
to replace it. Read this before adding a feature or swapping a module; the
design itself is in `design.md`.

## The three packages

| Package | Runs on | May import |
| --- | --- | --- |
| `packages/shared` | server and browser | nothing of ours |
| `packages/server` | Node | `@co-mmo/shared` |
| `packages/client` | browser (Phaser 4) | `@co-mmo/shared` |

The server simulates in **tiles** (x east, y south) and never knows how the
world is drawn. The client turns tiles into pixels in one place
(`projection.ts`). Rules both sides must agree on live in `shared`.

The client bundles Phaser 4 without its physics and 3D world
(`packages/client/vite.config.ts` points `phaser` at its no-physics source),
so `Phaser.Physics` and `add.world3D` compile but are not there at run time.
Point the alias back at Phaser's full build before using them.

## Swappable parts and their contracts

Each row is an interface with one or more implementations. Replacing a part
means writing one class that implements the interface (or a third-party
adapter) and picking it in the place named under "Chosen in".

| Part | Contract | Implementations | Chosen in |
| --- | --- | --- | --- |
| Saved world | `StoreBackend` (`server/src/store.ts`) | Postgres (`store-postgres.ts`): a server, or built in (PGlite, `db.ts`) | `main.ts` (`DATABASE_URL`, `DB_DIR`) |
| Messages between servers | `Bus` (`bus.ts`) | `MemoryBus`, `RedisBus` | `main.ts` (`REDIS_URL`) |
| Paint queue | `PaintQueue` (`paint-queue.ts`) | `MemoryPaintQueue`, `SharedPaintQueue` (Redis) | `main.ts` |
| Where regions run | `Hosting` (`world.ts`), `RegionHandle` (`region-link.ts`) | in process, `RegionServers` + `RemoteRegion` | `main.ts` (`REDIS_URL`); `scripts/dev.mjs` starts `REGION_SERVERS` of them |
| Language models | `ChatModel` (`ai/chat.ts`) | Gemini, Claude, OpenAI-compatible, offline God | `ai/services.ts` |
| Pictures | `ImageProvider` (`assets/provider.ts`) | Gemini image models | `ai/services.ts` |
| Video (walks) | `VideoProvider` (`assets/video.ts`) | Veo, Replicate (`assets/replicate.ts`, Wan 3) | `ai/services.ts` |
| Music and effects | `SoundProvider` (`assets/sound.ts`) | Lyria, ElevenLabs | `ai/services.ts` |
| Art style | `StyleProfile` (`assets/style-profile.ts`) | `FLAT_ISOMETRIC` | `chooseStyle` (`ART_STYLE`) |
| Camera | `Projection` (`client/src/projection.ts`) | `ISOMETRIC` | `chooseCamera` (`client/src/camera.ts`) |
| Building shapes | `BuildingSpec` in, `KitBuilding` parts out, judged by `shapeChecks` (`shared/src/building-kit/`) and `pictureChecks` (`server/src/assets/building-kit/`) | timber-frame kit (`K`), crowns (`crown.ts`) | `kitHouse` (a building style's `kit` look), drawn by `KitHouses` for the isometric camera |
| Building textures | a `KitLook`'s words in, a sheet painted to `regions()` out, judged by `checkSheet` (`server/src/assets/building-kit/`) | `TIMBER_COTTAGE` and the great halls' looks | `KitSheets` in `app.ts` |
| God's View tab | `Tab` (`client/src/gods-view/core.ts`) | one file per tab in `gods-view/` | `TABS` in `gods-view.ts` |

Every contract has a test a new implementation must pass:
`server/test/services.test.ts` (services swap one at a time),
`server/test/style-profile.test.ts`, `client/test/projection.test.ts`,
`shared/test/building-kit.test.ts`, `server/test/building-kit-render.test.ts`
and `server/test/building-kit-sheets.test.ts` (good buildings and sheets pass,
every planted fault is caught), `shared/test/kit-houses.test.ts` and
`server/test/kit-houses.test.ts`, and the store, bus and paint-queue tests.

## Server modules

**Start-up.** `main.ts` reads the environment and picks backends;
`app.ts` builds every service once and passes each its parts (no part is set
on another object after it is built). `region-main.ts` starts a region server.

**Services every feature uses.**
- `settings.ts`: the Owner's saved settings, their defaults and readers.
- `budget.ts`: the monthly budget, the daily cap, recording spend. Anything
  that pays calls `budget.spend`, and checks `budget.paused()` first.
- `ai/services.ts`: picks every chat, image, video, music and effects service
  from settings, keys and the budget; tests override one at a time.
- `api-log.ts`: records every request to an outside service, secrets masked; kept in the `api_log` table (`api-log-db.ts`).

**How hard it works.** `load-meter.ts` times each tick, ticks a second,
the event loop's delay and memory, in the gateway and every region server;
God's View's Server health tab shows every host, and `perf.ts` gives the
performance overlay the host running a player's region.

**HTTP and the socket.** `http.ts` (JSON, files, bearer tokens),
`account-routes.ts`, `character-routes.ts` and `store-roster.ts` (several
characters on one account, `docs/characters.md`), `stash.ts` (the account's
shared stash, `docs/stash.md`), `auth.ts`, `admin.ts` (God's View API: a thin facade asking route groups in `admin/` in turn,
`debug`, `wishes`, `people`, `ai`, `art` and `servers`, sharing `admin/types.ts`; `art-buildings.ts` lists
every building for the Art tab's Buildings page), `art-files.ts`
(table of painted-art URLs), `game-socket.ts` (the player WebSocket).

**The world.** `world.ts` (regions, travel, hosting), `region.ts` (one
region's tick: movement, snapshots, joining and leaving) with its systems in
`region/`: `state.ts` (who and what is here, shared by all), `combat.ts`
(attacks, rewards, and `useAbility`, which looks each ability's effect up in
`effects/`: one small file per family of the effect kit, all given the same
`EffectKit` moves, and `skills/`: one file per Calling for what a core skill
does beyond its effect's data, as a `SkillRule`), `statuses.ts` (putting statuses on players and creatures,
Vigor shortening them, damage ticks), `gauges.ts` (each player's signature
gauge: what fills, empties and spends it, sent as a `gauge` message),
`fallen.ts`, `paths/` (Path skills at work: `PATH_RULES`, one file per
Calling, for what a skill does beyond its effect's data, and the `Paths`
hooks combat and the minds ask for passives, timed hits and Hidden),
`minds.ts` (runs the creatures and NPCs below each tick), `kit.ts` (gear, items, crafting, shops),
`quests.ts` (talking and quests), `bodies.ts` (loot), `chat.ts`,
`types.ts` (the shapes the world and region servers share: `Connection`, `Cell`,
`Ghosts`, `Carry`, `Departure`), `snapshots.ts` (each player's snapshot and what
borders show), `upkeep.ts` (regen, leaving by an edge, freeing the wedged),
`sky-news.ts` (sky and weather words) and `replay-state.ts` (replay traces' start),
`region-views.ts` (what players see of each thing: the one shape both
snapshots and split-region borders send), `region/beyond.ts` (what stands
near a region's edges, moved onto each neighbour's corner, so players see
across region edges), `split-region.ts`, the
`region-*`/`remote-region.ts` files for region servers, `parties.ts`,
`trades.ts`, `character-ops.ts`. What lives in a region keeps its own module:
`creature-brain.ts` (each creature's behaviour: wander, guard, chase,
patrol, timid, pack; sleep out of its hours, fleeing) with `threat.ts`
(who it fights: the threat list, the 10% rule, taunts), `townsfolk.ts`
(people keeping their day) and `walkers.ts` (moving and path finding both
use). Hit boxes: shared `hit-boxes.ts` gives every player, creature and
person a round body (creature width from `CreatureDef.size`) and says who
stops whom (creatures stop everyone; players stop players except their
party, and people step aside for them); `region/crowd.ts` gathers the region's bodies into a grid each tick
(neighbour cells' ghosts too), players step with it (`walkOn`, predicted the
same in the browser from the snapshot), and walkers steer round it, so only
a ring of creatures can reach one player at once. Moving on tiles (being built, `docs/combat.md`): shared `tiles.ts` (`tiles/`) holds the grid rules that will replace free movement and round bodies. Players already walk on tiles
(`walkOn` runs `walkTiles`: a step once begun is finished, and the browser
sends input every tick of it). The rules: eight-way steps checked against the land (`canStep`), one body per tile (`TileClaims`), routes (`findTileRoute`) and steps under way (`Stride`). The hour and weather come from shared `sky.ts`, worked out from the
clock and the region alone, so every server, cell and browser agrees
without being told; people's days are in shared `routines.ts`.
Character rules are shared `rpg.ts`, a face over `rpg/` that nothing in
`rpg/` imports back: `character.ts` holds the `Character` shape, its gear
slots and shared constants and what worn gear adds (`totalStats`,
`gearBonus`, `STYLES`), `items.ts` every item (`ITEMS`, with crafted copies
worked out from their ids), `attributes.ts`
holds the five attributes' numbers (health, Energy, regeneration, attack
power, speed and reach, crits, stagger, dodge, block, cooldowns, Armor and
Ward; `docs/attributes.md`), `callings.ts` how a people and Calling
build them (creation, level-ups, free points, changing Calling),
`abilities.ts` the effect kit an ability is made of (`AbilityEffect`,
`AbilityDef`) and every ability (`ABILITIES`) and `statuses.ts` the status rules both sides use (lengths,
stun immunity, pace, shields; `docs/attributes.md#statuses`), and
`gauges.ts` the signature gauges' numbers (`docs/classes.md#signature-gauges`),
and `skills.ts` learning skills (`learnAbility`) and the six-key hotbar the server
checks, and `paths.ts` choosing a Path after the trial, learning its skills at
10, 15 and 20, and counting Calling Wishes. Each Calling's skill data is one
file in shared `skills/`, its Path skills in `skills/<calling>-paths.ts`
(actives join `ABILITIES`, passives take no key); the five trial quests and
the Path choice a mentor offers are in shared `trials.ts`; the Calling Wish
(a skill's new name and look, never its numbers) is checked in shared
`calling-wish.ts` and granted through `wishes/cards.ts` like any instant
wish. Shared
`wished-abilities.ts` holds the world-set numbers for each effect a wish may
choose. Statuses travel in snapshots; until their icons are painted (build
plan step 10) the browser shows them as words on name tags and the HUD. The
peoples and Callings themselves are plain data in shared `races.ts` and
`classes.ts` (`docs/races.md`, `docs/classes.md`).
A character saved before Callings is held at `game-socket.ts` with a
`callingNeeded` message until it answers `chooseCalling`; changing people or
Calling later is a `calling` wish made only in the Workshop, like a new look.
Shared `materials.ts` gives every material its data (`ItemDef.material`:
family, home regions, source, tier 1 to 3, at most one trait) and works out
each region's materials from it; a wished material is cleaned by
`cleanMaterial` (tier 1 or 2, homes default to where the wisher stands).
Shared `copies.ts` makes crafted and shop-bought gear its own copy: the item
id `<base>~c~<quality>~<maker>~<people>~<trait>~<material>~<nonce>` carries
who made it, how well (quality 80 to 130 sizes its bonus and value) and the
main material's trait, and `ITEMS[id]` works the copy's ItemDef out from the
id, so bags, trades, saves and every server agree with nothing to sync.
Copies never show when ITEMS is listed, and ids holding `~` are refused
wherever a wish or rule names an item, so only crafting and shops make them.
Shared `fashion.ts`, `fashion-styles.ts` and `fashion-wishes.ts` are
Region fashion (`docs/fashion.md`): a copy's people lean and material trait,
the six region styles with their full-style bonuses (`STYLES`, `fullStyles`
in `rpg/character.ts`), and the style and recipe a wished garment brings.
Shared `crafts.ts` holds the seven crafts (Woodcarving, Leatherwork,
Tailoring, Smithing, Fletching, Herbalism, Jewellery): the material families
each works, a level from 1 to 20 per character (`Character.crafts`) that
grows by practice, two masteries (`Character.masteries`, taken from a
craft's master, a shop with `masters`; past level 10, tier 3 materials and
the top quality need one), a people's home crafts (start at level 3, +10
quality, their first tool free once) and the tools, `tool-<craft>-<tier>`,
which every craft needs in the bag and which wear out now and then. A recipe
names its craft and level (`RecipeDef.craft`, `level`); a wished one takes
its main material's craft (`recipeCraft`). Tool pictures are in
`server/src/assets/craft-tool-anchors.ts`, painted first from the Art tab.
Shared `crafting.ts` + `crafting/` feed the Crafting book: `facts.ts` (each
recipe's craft, gear kind, materials, readiness and blockers, agreeing with
`cannotCraft`), `filters.ts` (show, tool, gear, material, words) and
`sources.ts` (`toolSources`: who sells a tool and where, `PEOPLE_LANDS`).
Shared `gathering.ts` holds the gathering spots: four kinds per shipped
biome (`SPOTS`), the materials only gathering gives, and `layOutSpots`,
which `layOut` (world.ts) calls so every land of a biome gets its spots on
open ground (`RegionMap.spots`, each blocking its tile); the world editor's
`spot` edit stands or takes one away. The server's `region/gathering.ts`
starts gathering when E finds no one to talk to or loot beside a spot (the
right craft's tool, fine enough for the material's tier), finishes it after
`GATHER_MS` unless the player was hit or walked off, and keeps each player's
own regrow timer per spot. While gathering, the tool shows in the hand
(`gather` messages, and `held` in the player view). The browser draws a spot's
picture, or its material's icon until it is painted
(`world-scene/regions.ts`), and the Cervid's Mycelial Sense (`sensesSpots`)
puts spots on the mini map. Spot pictures are in
`server/src/assets/gather-spot-anchors.ts`.
Recipe tiers (`recipeTier` in `kit.ts`): common uses one land's materials
(the Sanctum's count anywhere), rare mixes lands, and unique needs a tier 3
or key item and a master. Shared `recipes.ts` holds the starting recipes:
every tool in three tiers (Smithing), common and rare recipes from each
land's materials, and five unique pieces (`ItemDef.unique`). A unique copy
binds to whoever first wears it: its id's tag turns from `c` to `b`
(`bindOnWear`), and a bound copy is never sold, traded or dropped. A copy of
quality 115 or more is one rarity finer than its base item. A wished recipe
that is rare or unique goes before the Stewards (`wishes/cards.ts`). Items may
name a `standIn`, a shipped picture shown in the bag and the hand until
their own is painted; the materials' and unique pieces' own icons are in
`server/src/assets/material-icon-anchors.ts`.
Shared `weapons.ts` holds the weapon and off-hand families, damage types,
creature Armor and Ward, and `trainedIn`, which says whether a Calling is
trained in a family (`docs/classes.md#weapons`).

**Wishes.** `wishes.ts` is one face over the parts in `wishes/`:
`prayers.ts` (talking to the God, its limits and cost), `cards.ts` (wish
cards and what saying yes does), `granting.ts` (putting wishes into the
world, review, switching off and on, undo), `drafting.ts` (scripted rule
drafts), `painter.ts` (wish art) and `news.ts` (telling players and
Stewards). Every granted wish is a mod: `shared/src/mods.ts` holds the
switch (`modOn`) that Engine wish code checks. `god.ts` (the God's
prompts), `workshop.ts` (Wish Workshop), `compiler.ts` + `rules.ts` +
`rule-test.ts` + `live-rules.ts` (scripted rules in the QuickJS sandbox),
`builds.ts` (Engine wishes built on GitHub).

**Art and sound.** `assets/` holds the providers, the style profile and every
prompt builder; `art-jobs.ts` (the painting log), `art-recipes.ts` (what was
sent for each picture), `art-history.ts` (versions), `art-studio.ts` (Art
tab API facade) + `art-studio/`: `types.ts` (studio interfaces), `catalog.ts`
(asset scanning, prompt builders, hand/ways sheet assembly and overview) and
`review.ts` (dry-run review preview registry `REVIEW_HANDLERS`, single-item
review and missing-art batch estimator) and `older-repaints.ts` (pictures painted
here before the game shipped a newer one, found from main's git dates and flagged
in the Studio, whose batch puts the shipped one back), `building-painter.ts`, `walk-painter.ts` (+ `walk-painter/clips.ts`: denied and put-aside clips, one-at-a-time publishing), `hand-finder.ts` (+ `hand-finder/recall.ts`: the same picture gets its hands back free; `hand-finder/questions.ts`: the Owner's hand questions; `hand-finder/ask.ts`: when a big search waits for the Owner) +
`hand-sources.ts`, `sound-maker.ts`, `normal-painter.ts` (painted normal
maps), `paint-requests.ts` (resume after restart). `assets/style.ts` names the active profile's words for the
prompt builders; never write style sentences anywhere else.

**The lands.** Shared `world.ts` lays out each region from its definition
(256 tiles a side). What a laid-out map is and the small tools that read and
set its tiles live in `world/map.ts`; what the layouts share (gates, building
sizes, `placer`, `creatures`) in `world/layout-kit.ts`. Floors, world edits,
places and home lands import those two, never `world.ts`, which imports them
(so no import cycle); `world.ts` re-exports both for everyone else. The
launch lands' own layouts are `world/sanctum.ts` and `world/layouts.ts` (Woods,
Shore, Desert, wished lands), and `world/glades.ts` cuts trails to every glade. `places.ts` adds the launch lands' great places (temple,
caves, castle, palaces, tomb and wonders, joined by roads and bridges) and
`lands.ts` their creatures, treasures, people and quests. Every picture
they need is a description: buildings in `land-buildings.ts`, the rest in
`server/src/assets/land-anchors.ts`. The home lands beyond the launch four
(Frostpeak, Mushroom Hollow) are one file each in shared `home-lands/`
(layout, creatures, finds, people, quests; `home-lands.ts` adds them to the
tables); their pictures are described in `assets/home-land-anchors.ts` and
`wild-kit.ts` and painted the first time from the Art tab
(`homeLandBox` gives their size). A layout sets `RegionMap.gates` where a
building stands in the middle road's way, and the land beyond sets the same.
A wished region whose square a shipped land took moves to the nearest free
one (`World.freeCellNear`).

**Floors.** Shared `floors.ts`: the ground is floor 0, a building's upper
floors 1, 2... and the floors under it -1, -2... Each floor off the ground is
a `Storey` on the map, its own tiles over a rectangle (`tileAt` and
`collides` take a floor; off every storey a floor is solid). A `Stairway`
(stairs, or a ladder only players and people climb) takes up the same tiles
on the two floors it joins; stepping onto it puts you on the landing beside
it on the other floor (`walkOn`, used by the server and by each browser's
prediction alike). A ramp (`floors/ramps.ts`, `addRamp`) is the exception:
1 wide and 1 to 3 long, its tiles stand on the lower floor only, and it is
walked like any ground (`floors/ramp-walk.ts`). You get on and off at its two
ends, never over its sides, except that one a single tile long is stepped onto
and off from any side (and only rises north or west, so its slope shows). Its head tile belongs to both floors (over the
top one, no floor needed), and your floor changes as you walk off the head,
not when you step onto the ramp. `onSlope` says how high up you are, the same
from either floor, so the browser draws everyone rising evenly
(`client/src/world-scene/slopes.ts`) and never fades the screen as it does
for stairs. Out in the open a ramp's picture shows from the floors above too.
Walkers head for `stairsEntry`, the end on their floor. Its picture (15 in the Art
tab, `server/src/assets/ramp-kit.ts`: stone, wood or earth, 1 to 3 long,
rising away or toward the camera; the ones 1 long are made from the ones 2 long by
`npm run shorten-ramps`) stands on its tiles like a set piece,
mirrored for ramps climbing west or east; a land's own
`ramp-<biome>-<look>-<length>-<way>` wins (`rampTexture` in
`client/src/stair-art.ts`). Until one is painted a ramp shows its labels. A
picture rising away is raised to the full storey after it is painted
(`server/src/assets/ramp-raise.ts`), as models stop about half way up.
A mountain (`floors/mountains.ts`, `raiseMountain`) is a mass of rock laid
as tiers of open storeys tagged `Storey.mountain`, with tunnels walled in
rock at ground level and ramps between the tiers, each tier solid where the
next one stands on it; the client cuts all its
tiers above you away together when they would cover you
(`client/src/world-scene/mountain-view.ts`). Players, creatures, NPCs and bodies carry their floor, and
snapshots, fights, talk, loot, trades and chat only reach the same floor.
Walkers take stairs only on purpose (`goTo`, `stairsToward` in
`floors/ways.ts`, which counts storeys that touch as one place, so nobody
climbs the wrong building to reach a floor of the same number): a creature
follows its prey up stairs or a ramp within its leash, never up a ladder; people who
live upstairs come down to the square. `buildFloors` gives a building floors
and finds room for each flight; the world editor's Floors tool uses it. The
browser draws your active floor along with non-occluding upper storeys above
(`compromisesPlayerView` in `world-scene/floor-view.ts`; the ground of an open
floor above is lit a step lighter for each floor up, `setDepthShade`, so its
far edges show) and depth-shaded lower
storeys and vertical cliff skirts (`skirt` in `world-scene/walls.ts`) below
when above ground (`mine >= 0`), while enclosed lower storeys (`!s.open`)
stand on closed full-height walls (`world-scene/below.ts`); underground
(`mine < 0`), only your floor shows. Your floor is saved with your place. Stairs show their painted pictures (`Stairway.art`)
once there are any, and always a label saying where they go.

**The Smugglers' Sea Cave.** Shared `sea-cave.ts`: the shore's sea cave built
from its Art Kit (wish #75) while that wish is on. Each of its six floors (the
Lookout, Gallery and Smugglers' Loft above, the Cave Mouth, the Tide Grotto
and Drowned Hoard below) is a plan of letters the size of its walls: rock,
floor, plank walkway, kit props, stairs and ladders. The building carries
`Building.art` (like `Storey.art`), so it shows no outside picture and is
drawn in the kit's rock, floor and plank tiles (`registerKitTileset`); stairs
name the floors they join. In the isometric camera its walls stand up, cut
low like the building kit's near walls: their tops lifted and the painted
`sea-cave-rock-face` (`TileArt.face`) fitted to each edge facing the camera
(`registerWallFace`; the east side mirrored). Lamps burn only on their own floor. With the wish
off the painted one-floor cave stands as before.

**The world editor.** The Owner and Stewards change the lands in the game
(the "Edit world" button). An edit is data on its land's definition
(`RegionDef.edits`, shared `world-edits.ts`): paint ground, paths, water,
trees or rocks; move or take away a tree, rock, water or set piece; a road;
a house of any building style (kit-friendly floor sizes, so it stands as a
kit house in the isometric camera); floors above and below a building, by
stairs or ladders; a set piece's or furniture's footprint (the tiles it
blocks, from the Art tab's Buildings page); a monster spawn; clearing monsters
away. Each kind of edit is one file in shared `world-edits/kinds/` keeping the
`EditKind` contract (`world-edits/kind.ts`): its checks, how it lays itself
on the map, the fields it keeps when stamped, its tool name, hint and
settings, its words in the list of edits and its shape for the AI Map
Architect. `world-edits/registry.ts` (`EDIT_KINDS`) is the only place that
looks a kind up, so a new kind is one file there and one line in the
registry; `world-edits.ts` is the face over them. Everything standing on a land has a name
(`world-edits/names.ts`): generated things in the order they are laid
(`gen:building:4`), what an edit lays after the edit. An edit names its floor
(`level`, the ground when missing) and, for tools that change one thing, that
thing (`target`); kinds marked `onFloors` work on every floor, the rest on the
ground for now. An edit that no longer fits is passed over and listed in
`RegionMap.unlaid`, which the editor shows. Checks and previews lay one more
edit on a copy of the laid land (`withEdit`) instead of laying it all again. `generateRegion` lays the edits over the land in order, so the server,
every region server and every browser lay out the same map, and a browser
draws a land again when its definition changes: the new drawing goes up
before the old one comes down (`world-scene/redraw.ts`), keeping the chunks
of ground a change did not touch (`keep-chunks.ts`) and standing its houses
at once in pictures already loaded (`world-scene/kit-houses.ts`), so an edit
does not make the screen blink. `world-editor.ts` keeps
each land's edits in the store (`world_edits` table) with undo and redo,
refuses edits that do not fit or would block where players arrive, and has
`World.reshape` set the land up again wherever it runs, players put back
where they stood or the nearest open spot. Routes in `world-edit-routes.ts`;
the browser side is `client/src/editor/`: `core.ts` holds the tools (Select,
Copy and paste, and one per kind in the registry), their settings drawn from
each kind's fields, what a press, drag or release makes (`make`), what to
outline (`outline`) and the words for what is under the pointer
(`hereWords`), and `in-game.ts`, the game's edit mode, uses it through two
cameras (`cameras.ts`; Tab, or World and Plan in the top bar): the World
camera is the game's own view, free of the player, and the Plan camera
(`plan-view.ts`, drawn by `plan-draw.ts`) shows any land from above, read
from the server (`lands-io.ts`, `readLand`), on any floor, zoomed in or out,
with the same tools, inspector, panel and drafts. The land being changed and
its edits are `editing.ts`. Edit mode hides the game's HUD (the
page's `editing` class) and frames the world with a top bar and a status
strip (`shell.ts`: land, camera, floor stepper, hour and weather, Tiles and
Hitboxes, the drafts pill with Publish, Done; what is under the pointer,
the last result, Chat, Undo and Redo); the panel on the right holds the
tool's settings, what Select picked, or, with nothing picked, the land panel
(`land-panel.ts`, run by `land-control.ts`): Changes (drafts, published and
built in, `changes.ts`, hover to outline, Go, a filter by group), Places
(bookmarks, Bookmark this view with Ctrl D), Checks (run again after each
change, the places they name marked red), Architect (the AI Map Architect,
`architect.ts`: say in plain words what to change, or type it in the finder;
its steps are checked by the server and marked on the land, cyan on the plan,
to tick before anything is made) and Land (its settings, workshop lands and
files). The Art Studio's Map tab is a link into the Plan camera (`/?edit=plan`). A choice
whose items carry `art` (and `size`) is a thing to place: the forms draw it as a
picture button and `asset-picker.ts` offers it as pictures (search, Kept,
Recent, In this land, Not painted yet, a large preview), its pictures read from
the art manifests by `art-index.ts`. A one-click making tool shows a
see-through ghost of what it would stand under the pointer (`ghost.ts`) and
the server's own check of that spot in the status strip (`EditorCore.aimAt`).
`world-input.ts`
wires the pointer, wheel and frames, and `marks.ts` draws the hitboxes and tile wireframe.
`keys-sheet.ts` is the sheet of keys (?), and `panel-size.ts` the panel's
grip (its width remembered in the browser, set as `--panel-w`). How it is
used, for the person editing: `docs/world-editor.md`. Their outlines and the
Plan camera's tile plan are the editor's own marks, seen only while it is open,
never game art. The redesign plan it follows step by step:
https://claude.ai/artifact/QwzvrLNrhdy6J6w6hBWvRR.
The in-game floor stepper reaches any floor from 3 down to 4 up (the
scene shows that floor, `WorldScene.viewFloor`, while the player stays where
they are). The Select tool (`world-edits/select.ts`, `pickAt`) picks the
smallest thing on a tile of a floor (bookmark, spot, person, monster's home,
piece, stairs, storey, building) and shows what it is; Take it away is a
`remove` edit naming it, Copy lays a new edit read from it (`copyDraft`), and
Move is the piece's own `move`, or a take-away and a copy sent together
(`moveDrafts`). Select is the editor's inspector (`client/src/editor/inspector.ts`):
select first, then change. A kind that changes a thing already there
declares `inspects` (the picked kinds it changes, its section's title and
button, and the thing's settings as they are now), and its fields may carry a
`when` rule so they show only when they apply (`editor/fields.ts`). Change
building, Floors, Footprint, Change monsters, Patrol path, Clear and Quest
are sections of the inspector, not tools on the rail (`rail.ts`, `FOLDED`;
they stay in the finder), and dragging over bare ground with Select copies
that area for Copy and paste. `edit-keys.ts` says what each key does. Edits sent together (`POST /api/world-edits { edits }`) are
made all or none and share a `group`, so undo, redo and take out treat them
as one step. A `bookmark` edit names a place to look from on a floor with a
line on what it tests (`RegionMap.bookmarks`); the window lists a land's
bookmarks with a Go button (a teleport), and the testbed's 25 camera check
places are its bookmarks (`ARCH_TESTBED_WAYPOINTS` reads them).
New edits are **drafts** (`draft: true` on the saved edit) unless sent with
`live: true` ("Make changes live at once"): `World` lays only published edits
for players, while the editor checks and shows a land with its drafts
(`WorldEditor.editorMap`; in the game `WorldScene.previewEdits` draws the land
with them for the editor alone, the server still walking them on the
published land). `POST /publish` makes a land's drafts live, `POST /discard`
throws them away (redo brings them back); a workshop land may stay drafts
for good. Players are shown the land again only when its published edits change.
The **kit building designer** is the `kit` edit kind (`world-edits/kinds/kit.ts`):
its settings (look, bays across and deep, storeys, doorway bay, windows, gable
or flat roof, battlements, towers, dome, chimney) make a `BuildingSpec`
(`designSpec`), the kit's own shape checks run on it as the settings change
(`kitProblems`, shown under the settings through the kind's `notes`), and
laid it is a walled building carrying the spec (`Building.kit`), whose kit
house (`buildingKit.kitHouse`) is built from that spec instead of its
style's. Its one doorway is in the ground storey's south wall, where the
game's doorway is; upper storeys get floors to walk on (`buildFloors`).

**Tile buildings** are the `tile-building` edit kind: a building of any
outline, a storey at a time. shared `tile-buildings/plan.ts` knows shapes only
(outside edges, courtyards, overhangs, pillars, what does not hold together),
`lay.ts` stands one on a land (floor tiles, edge walls marked `building`,
storeys that cover only its own tiles, stairs) and `standing.ts` answers which
one a tile is inside (`tileBuildingAt`). They live in `RegionMap.tileBuildings`,
beside the rectangles in `buildings`, so code asking "is this inside a
building?" asks both.

The editor's Building tool draws and changes one a stroke at a time.
`tile-buildings/change.ts` works out the new storeys (doorways and windows
follow the outline, pillars go where a part hangs over too far), and
`world-edits/kinds/tile-building-tool.ts` reads what a stroke means on the land
(`EditKind.reads`, for tools whose edit depends on what stands there). Each
stroke is saved as the whole building laid again in place of its `target`.

They are drawn from one fixed set of **tile pieces** per look, so a new shape
never needs new art: `tile-buildings/pieces.ts` names every piece (one tile of
wall, footing, cut wall, floor, roof, parapet or eave, a corner, a pillar, a
chimney, a storey of tower, a dome) and
`layout.ts` (`layStorey`) says which stand where, from outside or as a cutaway.
Each piece is drawn alone and laid far to near by x + y, running a hair on
under its nearer neighbour so no seam shows. A sloping
roof (`StoreyPlan.roof: 'hip'`) needs no more than that: `hips.ts` makes every
point of it as high as it is far from the nearest wall, so each tile is one of
47 shapes lifted some steps (`StandingPiece.lift`). Towers and domes
(`crowns.ts`, `crown-layout.ts`) are the only pieces wider than a tile: each fills
a square of tiles, sorts by its middle, and what would show inside it is left
out; `crown-change.ts` keeps them in step with the building. Their 3D shapes
(`building-kit/tile-kit/`) and the baker (server `assets/tile-pieces/`) are
only used while art is made (`npm run bake-tiles` writes `tiles.webp` and its
maps beside each look's house pieces). They cost nothing: `painted.ts` reads
the paint a look's houses already have back onto its textures, so both kinds of
building match. `tile-piece-bake.test.ts` checks that laid pieces
make the same picture as the whole shape.

The world draws those pieces as they are, one image each from the look's one
sheet (client `tile-piece-art.ts`), so nothing is composed on the server and a
new outline shows at once. `world-scene/tile-layers.ts` is the plain sums: what
a building shows someone (`tileShowing`: its outside, the storey opened up, or
nothing underground) and where each piece goes. The outside keeps every storey
at full height; the storeys under a player upstairs are cut where the next
floor starts, since floors we walk on lie closer together (`floorLift`).
`world-scene/tile-buildings.ts` stands each set of pieces the first time it is
looked at and is the only thing that shows or hides them; the floor view calls
it. A tall wall of an opened storey that stands between the player and the
camera, as round a courtyard, turns see-through (`edge-walls.ts`).

**People** are the `person` edit kind (`world-edits/kinds/person.ts`): someone
new with a name, a look (`PERSON_LOOKS`, the pictures of the shipped people),
what they say, a shop and the hours they keep, or (`target`) someone already
on the land moved and changed. Their words, shop and day ride on the land's
`NpcPlacement` (`greeting`, `shop`, `routine`); the server reads those before
the game's tables (`shopOf`, `routineOf(id, own)`), and a dialogue carries
their shop as `wares`, since browsers have no table for it. Select moves a
person to the floor shown, copies them, or loads them into the Person tool
(`personValues`) to change.

**Monsters** in full: a spawn (`kinds/spawn.ts`) may set its monsters' level,
ways (behaviour) and hours; `monsters` changes them later for a whole spawn,
picked by one home; `patrol` gives a spawn a patrol path dragged from a home
(`kinds/patrol.ts`). The changes ride on each home (`CreatureSpawn` extends
`CreatureTune`, with `spawn` naming the edit it came from, so Take away takes
the spawn as one), and the server makes its live monsters from
`tunedCreature(def, home)`, which scales health, harm, experience, gold and
defence with the level as levelled creatures do (`creature-tune.ts`). The
edit's monster level is `monsterLevel`, apart from `level`, its floor.

A spawn (or Change monsters) may also add **loot** of its own (`loot`,
`lootChance`; on the home as `CreatureTune.loot`, added to the kind's drops).
A monster's **size** belongs to its kind, not its spawn, so similar monsters
stay one size: `creatureSize(kind)` (shared `creature-size.ts`) is the newest
God's View choice that stands (a `size` content entry, set on the Monsters
tab, undone like loot), else `CreatureDef.size`, else medium. It sets the
body's width and reach (`hit-boxes.ts`) and the height the browser fits the
picture to (`sizeCreature` in `avatars.ts`), whatever height it was painted at.
The Art Studio's Inspector sets the same size for a monster's picture, and
each **person's** (NPC's) own size, one by one, by their id (`npcSize`, a
`size` entry with `npc` set; `art-studio/size-tool.ts`, listed from
`World.people()`). People stand as painted until a size is chosen (`npcLook`
in `world-scene/npc-look.ts`).
**Lights** on their own are the `light` kind: a colour, reach and flicker on a
tile of any floor (`RegionMap.lights`), lit by the game like a lamp's
(`placeLamps`). **Change building** (`restyle`) gives a building another look,
or lays it again at another floor size from the same corner, keeping its name
(`takeBuilding` in `kinds/remove.ts` clears what was inside). **Gathering**
can scatter up to `MAX_SPOTS` spots round the one clicked (`count`).

**Walls on a tile's side** are the `wall` kind (`kinds/wall.ts`): a side
(north, east, south, west; the editor's R key turns it, from a choice field
marked `turns`), a building look and a height, on each tile dragged over, or
`down` to take them away. They live in `RegionMap.edgeWalls` as the edge they
stand on (shared `edge-walls.ts`), so both tiles stay open: `collides` stops a
body within `WALL_HALF_THICKNESS` of the line, and `wallBetween` closes the
step for `findPath` and the land checks. The client stands each as one wall
face of its look (`world-scene/edge-walls.ts`, the faces `rockWalls` uses),
see-through while it stands in front of the player.

**Quests** on people are the `quest` kind (`kinds/quest.ts`): defeat so many
of a monster or bring so many of a thing, for experience and gold, given by
the person clicked. Laid, a quest joins `QUESTS` as `<edit id>:quest` (as
wished content joins the shared tables) with `edit: true`, and the land lists
it in `RegionMap.quests`; `questOffered(c, npc, land)` offers an editor's
quest only where its land lists it, so drafts and quests taken back are
never offered. **Land settings** (`land`) set weather that stays
(`RegionMap.weather`, read by the server's `sky()` and `skyOver`) and where
players arrive (`map.spawn`). **Scenery** (`scenery`) grows trees and rocks
over a round patch the way the layouts scatter them, drawn in the land's
biome kit, or clears them back to open ground.

**Group C tools.** Paint has brush shapes (`brushTiles`: free, a
rectangle or a line dragged out, or a 4-connected fill capped at
`MAX_STROKE`). **Copy and paste** (`world-edits/area.ts`) turns an area
into edits counted from its corner (`copyArea`: paint by tile kind, then
everything standing wholly inside, copied the way Select copies it;
bookmarks are left out, as they name places) and `pasteArea` shifts them to
each click, laid together, all or none; the client keeps prefabs in the
browser (`client/src/editor/area.ts`). The in-game editor previews the
land at another hour or in other weather on that screen only
(`SkyClock.showAs`), and its **checks panel** (`landChecks` in
`world-edits/checks.ts`) lists shape problems (`floorChecks`, `kitProblems`
on kit buildings), people, doorways and gathering spots a player cannot walk
to from `map.spawn` across the stairs, and pictures this screen has none of,
with a cost range. **Take a shot here** saves the game canvas as a PNG.

**Workshop lands.** A land with `layout: 'blank'` is flat open ground and
nothing else; everything on it is laid by edits, those it ships with
(`RegionDef.base`) first, then the editor's. A `workshop` land stands off the
world grid: no roads join it, nothing grows beside it, and players reach it
with `/teleport`. The Architectural Testbed is one, its bays shipped as
`shared/src/testbed/arch-testbed.edits.json`; the Owner and Stewards make
more from the editor's Land tab (`POST /api/world-edits/lands`, server
`workshop-lands.ts`, kept with the land's edits in `world_edits`). Any land's
edits go out as a file (`?export=1`) and are laid on another land
(`/import`), each checked as if made by hand. The kinds that build a land up
from nothing are `storey` (a floor or an open terrace), `stairs` and
`furniture`.

**The building kit.** `shared/src/building-kit/` (exported as `buildingKit`)
turns a building as data (`BuildingSpec`: footprint in bays, doors and
windows per wall, stairs, and a crown: a pitched or flat roof,
battlements, corner towers, a dome; `crown.ts`) into exact parts on one set
of sizes, with each storey's blocking lines and a cutaway per storey. `shapeChecks` measures
every recorded joint on the placed solids (rests on, set into, held by,
clear of, level with) and that walls are complete, nothing floats and the
stairs fit. On the server, `assets/building-kit/` draws every view (outside
and each storey's cutaway, on one frame) into unlit colour, normal and glow
maps (`buildingViews`) and checks the picture: hidden faces stay hidden, no
gaps, no stretched paint, no layout colour, no two surfaces in one place,
rooms take only inside light, the way down shows. Code makes the shapes; the
image model paints only their flat textures, all of a look at once on one
sheet: a magenta guide with a green shape per texture (`sheet.ts`), painted
through the Art tab's review (Art > Building looks), the budget and the
paint queue (`ArtStudio.paintSheet`, route `art/sheet`). `KitSheets` keeps each painting
with its layout and words (shipped ones in `assets/kit-sheets/`, later ones
in the art folder) and checks them in a worker thread (`sheet-checks.ts`,
`tiling.ts`): in place, filled, no spill, no baked light, even, no frame, and
a tile that repeats without slicing shapes. Each texture comes from the
newest painting where it passed. In play so far: a building style with a
`kit` look (`BUILDING_STYLES`) whose floor falls on whole bays, two tiles to
a bay, becomes a kit house on that floor (`kitHouse`), shaped by the
style's `kitShape`; each land's great hall (temple, castle, coral palace,
desert palace) is one, in a look of its own; `KitHouses` draws it
in a worker the first time `GET /api/kit-houses` asks (any signed-in
player, for the isometric camera), keeps it in the art folder and draws it again when
its look is painted again. The game's collision is still its wall tiles.

**Building pieces.** Houses are on their way to shipping as reusable 2D
pieces (the Owner's choice of 2026-12-19). The piece baker
(`server/src/assets/building-pieces/`, `npm run bake-pieces`) draws every
kit house of a look in 3D, only while art is made, cuts each view into the
cells of a bay grid (a bay across, a bay deep, a storey high; `cut.ts`) and
keeps each different piece once (`bake.ts`). A look ships in
`assets/building-pieces/<look>/` as `pieces.json` (shared
`buildingPieces.LookPieces`: the pieces, and per house which piece stands
where in each view) and three sheets (colour, normal, glow; `sheet.ts`).
`composeView` puts a view back together in plain 2D by adding the pieces'
covered colour, so the cells' shared edges leave no seam. `PieceLibrary`
reads the looks and serves their files at `/building-pieces/`; the Art
Studio's Building pieces page shows them.

The game stands every house from its pieces: `PieceHouses` (`piece-houses.ts`)
puts each view's colour, normal and glow pictures together in 2D, keeps them
in `<artDir>/piece-houses/` and answers `/api/kit-houses` like the kit did
(`house-source.ts`). A shape with no pieces is drawn by the 3D kit only while
the Owner's "3D kit houses" switch is on (`Settings.houses.kit3d`, off by
default); its drawing code is imported only then. The Building pieces page
bakes a look again on the Owner's word (`baker.ts`, in a worker), writing to
`<artDir>/building-pieces/<look>/`, which wins over the shipped look. The
browser never downloads the 3D kit: the editor's kit designer leaves shape
checks to the server (`useKitShapeChecks`), and `scripts/bundle-budget.mjs`
fails a build that carries it.

## Client modules

`main.ts` (sign-in and boot), `net.ts` + `api.ts` (server talk),
shared `prediction.ts` (our own steps predicted, others smoothed) and
`snapshot-clock.ts` (others drawn on the server's time from each snapshot's
tick, just far enough behind for the network's wobble; measured with
`npm run netbench`, docs/playtest.md),
`world-scene.ts` (the Phaser scene facade; positions go through `PROJECTION`, and
walkers face its `ways`: the four isometric ways show standing pictures
until walks are made for them, and a walker with no isometric pictures yet
glides in its own picture, turned to the side it faces; the
ground, trees and rocks are drawn in chunks near the player) + `world-scene/`:
`types.ts` (view interfaces and shade helpers), `depth.ts` (draw order: ground,
room floors, wall caps, storeys and labels, safe at negative world coordinates), `walls.ts`
(`rockWalls` half-tile coping and vertical wall extrusion), `regions.ts`
(terrain chunks, building shells, `KitHouse` upgrade and `applyFloorView`),
`avatars.ts` (player, NPC, creature and loot views, `FigureMetricsCache` for
opaque bounds and hand grips, walk animations and speech bubbles) and `combat.ts`
(hit sparks, floating numbers, screen shake, sound cues and mini-map view), `sky.ts` (the
light of the hour and the weather),
`textures.ts` (tilesets from painted art, and the same tiles turned into
diamonds for the isometric camera), `camera.ts` (isometric projection for everyone), `kit-house-view.ts` (kit
houses stood on their floors in upright strips, so walkers pass behind and in
front of them), `tile-stand.ts` (how a picture stands on its tiles: set pieces
and furniture wider than a tile in the same upright strips, and a picture
painted for the isometric camera, `view: 'isometric'` in the manifest, as
wide as its footprint's diamond), `wished.ts` (wished content),
`lights.ts` + `lit-pipeline.ts` + `water-node.ts` (Phaser 4 render nodes, which swap our parts into Phaser's lighting shader, and sway water and lava; pictures are lit by the sky's colour, the
sun or moon of the hour from shared `lighting.ts`, and lamps at fires,
lanterns, shrines and windows; characters get a rim light; `light-preview.ts`
shows the same light in the Art tab), `still-pipeline.ts` +
`world-scene/still-scenery.ts` + `world-scene/still-runs.ts` (trees and rocks, whose corners are
sent to the graphics card once and drawn in runs between the walkers and walls that stand among them), `normal-maps.ts` + `relief.ts` + `relief-worker.ts` (a normal map
worked out for every picture in a worker; a painted `<key>-normal` wins),
`sound.ts`, `perf-overlay.ts` + `perf-stats.ts` (the performance overlay for
Stewards and the Owner, F3 or Account: frame rate and stutters, draw calls,
objects, lights, pictures held for the GPU, memory, ping and snapshots, what
is drawn near you, and the server running your part of the world from
`GET /api/admin/perf`; it measures nothing while hidden), `picture-pace.ts` +
`world-scene/soft-picture.ts` (in a heavy fight that runs late the world is drawn at three
quarters sharpness, only while that helps; windows and chat stay sharp), `mini-map.ts` +
`mini-map-plan.ts` + `mini-map-pixels.ts` (the mini map, M or the HUD's Map
button: your floor centred on you, turned as the camera turns, in plain
pixels: one flat colour for each kind of ground (`land-colors.ts`, shared with
the editor's Plan camera) and dots for people, as in God's View, with zoom and a look at the other floors where you stand;
minimized or closed it draws nothing; the
scene hands it `miniMapView()`), `inventory-ui.ts` + `inventory/` (the bag:
paper doll, 20-cell grid, Sheet tab, item card, drag and drop, item menu,
risk line and docking beside loot, shop and trade; `docs/inventory.md`),
`crafting/` (the Crafting book, C: `book.ts` the window, `book-html.ts` the
drawing; `kit-ui.ts` keeps the skill bar, shops and trade), and
one `*-ui.ts` per panel. God's View is
`gods-view.ts` (shell) plus `gods-view/*.ts`, `art-ui.ts` (Art tab shell and
`BUTTON_ACTIONS` dispatch table) + `art-ui/` (`state.ts` shared `artState`,
`pages.ts` sub-tab renderers, `walkers.ts` character/ways/hand-point editors,
`dialogs.ts` review and history modals, `buildings.ts` the Buildings page:
each building's kit views and furniture hit boxes, `hand-status.ts` the
"Finding hands" line, from `art/hands/status`) and `loot-tab.ts`. The API
log is a right side panel in God's View and the AI Art Studio:
`api-log-panel.ts` (the panel, its width grip and scroll) around
`api-log-ui.ts` (filters, totals, request rows).

## Changing something big

| Change | What to write |
| --- | --- |
| New art style | A `StyleProfile` in `style-profile.ts`, `ART_STYLE=<id>` in `.env`, then repaint from the Art tab (old versions stay for rollback). `server/test/style-prompts.test.ts` snapshots every prompt, so the change shows word for word. |
| Isometric camera & kit buildings | Everyone plays through `ISOMETRIC`, painted in the `FLAT_ISOMETRIC` style. Walkers are painted in their four isometric ways together on one turnaround sheet (Art tab, `waysSheetPrompt`), and start-up paints no walks. Set pieces and furniture stand in upright strips on their footprints (`artFootprint`, `footprintWords`) and are sized to them (`isoSpan`); each is painted with a footprint guide (`assets/footprint-guide.ts`: the patch outlined on magenta at the camera's exact 2:1 angle, sent as the last reference and never shown to players). A free base check (`assets/feet.ts`) reads each picture's feet from its see-through edges: the Art Studio's Inspector and Centre page say when a base is painted at the wrong angle or turned the wrong way for its tiles, and auto-centre stands found feet on the tiles' corners. Buildings stand as 3D `KitHouse` structures or tall vertical cutaway walls (`docs/buildings-and-walls.md`). |
| New AI service | An adapter implementing the provider interface, and one branch in `ai/services.ts`. |
| New database | A `StoreBackend` class and its choice in `main.ts`. |
| New God's View tab | A file in `gods-view/` exporting a `Tab`, and one line in `TABS`. |
| New Art studio review action | An entry in `REVIEW_HANDLERS` (`server/src/art-studio/review.ts`) and `BUTTON_ACTIONS` (`client/src/art-ui.ts`). |

## The robot playtester

`packages/server/playtest/`: robot players (`bot.ts`) and a browser play the
real server with fake AI; `npm run playtest`. One `*.play.ts` per area of
play; a new feature adds one. See `playtest.md`.

## Rules every module keeps

- A short doc comment on each export; comments say why.
- Keep new or freshly split modules under ~400 lines. When an existing module
  grows past ~500 lines or mixes distinct domains, split it into a thin facade
  (`<module>.ts`) and focused submodules (`<module>/*.ts`, like `wishes/`,
  `region/`, `art-studio/`, `world-scene/`, `art-ui/`, `gods-view/`). Add new
  domain logic to the matching submodule, never by growing the facade.
- Paid calls go through the paint queue and the budget, and are reviewable
  before they are sent (the Art tab shows the exact prompt).
- No art drawn in code (the building kit's shapes are the one exception:
  code builds them, the image model paints them), and no left/right
  mirroring of characters.
- Limits and settings come from `.env` or God's View, not constants in code.
- Words players read are plain and friendly, never error codes.
- The wish guard (`scripts/wish-guard.mjs`) protects core files by path:
  moving or adding a core file means adding it to `CORE` there.

## Next splits (not done yet)

A renderer interface around Phaser.
