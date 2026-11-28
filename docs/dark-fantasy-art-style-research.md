# Art Direction Research: Evolving co-MMO Toward Luminous Dark Fantasy ("Twilight Mythic")

> **Core Thesis — Darkness Is the Stage, Wonder Is the Spotlight:** Making *co-MMO* darker **without losing its fantasy soul** requires shifting from **High-Key Pastel Uniformity** (`Style Bible v3`) to **Chiaroscuro Mythic Contrast** (`Style Bible v4`)—deep mineral environment values ($L \in [45, 95]$) that turn darkness into a velvet canvas for **saturated jewel-tone magic (*Wishstuff*)**, **warm sanctuary hearths**, **weathered gothic-monolithic silhouettes**, and **uncanny fairytale creatures of the Hush**.

---

## 1. Why Dark Fantasy Fits *Wishmere* (Narrative-Visual Alignment)

In [`docs/world.md`](./world.md), the narrative foundation of *Wishmere* already possesses a haunting, mythic dark-fantasy soul:

- **The Silence of the Listener & The Hush:** An ancient God granted every wish without restraint until catastrophic wishes broke the world, plunging creation into *the Hush*—a creeping metaphysical amnesia in which roads forget where they lead, golems forget whom they served, and kingdoms crumble into overgrown silence.
- **Tragic Relics of Broken Wishes:**
  - *Mossgate's War Wish:* Bark-and-iron golems that won a war and now wander forgotten ruins around Sir Alder, the last knight.
  - *The Sun King's Wish:* Undying funerary guards marching every night out of desert crypts to defend a dead dynasty.
  - *The Chained Demon:* An apocalyptic war-wish bound beneath the High Cathedral by aging celestial runes that *"hold, for now."*
- **Wishstuff & The Waking Shrine:** Half-granted wishes settled across the earth like shimmering dew (*wishstuff*), animating uncanny creatures and fueling Wishweavers, while a young, warm God has newly awakened at the Sanctum Shrine.

### Approved Core Tone: Luminous "Twilight Mythic" (60 / 30 / 10 Rule)

![Approved Core Tone — Luminous "Twilight Mythic"](./art-research/dark-fantasy/concepts/concept-sanctum-twilight-shrine.jpg)

Currently, [`FLAT_ISOMETRIC`](../packages/server/src/assets/style-profile.ts) (`Style Bible v3`) mandates *"soft, muted warm pastels (sand, terracotta, dusty rose, sage green, teal, cream, brass)"* paired with bright ambient daylight (`SKY_FILL = 0.55`). Avoiding muddy brown grimdark (which would erase *Wishstuff* wonder, hurt `168px` silhouette clarity, contaminate `#FF00FF` chroma-keying in `key-cut.ts`, and break $L \ge 110$ stair visibility), **Style Bible v4 ("Twilight Mythic")** establishes:

- **Darkness is the canvas (~60% area):** Deep obsidian slate, wet moss, smoked oak, basalt, and creeping indigo mist ($L \in [45, 95]$).
- **Heritage materiality is the structure (~30% area):** Tarnished bronze, weathered bone-ivory, oxblood cloth, cold-forged iron, and carved limestone.
- **High-chroma Fantasy is the focal spark (~10% area):** Bioluminescent cyan-gold *Wishstuff*, amber sanctuary braziers, spectral runes, stained-glass lancets, and uncanny fungal glow.

---

## 2. Visual & Technical Audit of the Current State + Approved Sky & Atmosphere

### 2.1 Live Engine Baseline Screenshots Across Biomes, Hours & Cutaways

| Current Daylight Baseline (`sanctum-noon`) | Current Night Lighting (`sanctum-night`) |
| :---: | :---: |
| ![Sanctum at Noon](./art-research/dark-fantasy/current/sanctum-noon.png) | ![Sanctum at Night](./art-research/dark-fantasy/current/sanctum-night.png) |
| High-luminance cream flagstones ($L = 216.2$) and pastel blossom trees flatten contrast; the shrine orb cannot visually radiate against near-white stone. | `NIGHT_TINT = 0x5866a8` bathes the world in soft periwinkle-lavender rather than nocturnal shadow; windows and runes dim alongside stone. |

| Cutaway Interior (`sanctum-temple-inside`) | Multi-Storey Geometry (`terrace-rim-cliff-skirt-f1`) |
| :---: | :---: |
| ![Sanctum Temple Cutaway](./art-research/dark-fantasy/current/sanctum-temple-inside.png) | ![Multi-Storey Terrace](./art-research/dark-fantasy/current/terrace-rim-cliff-skirt-f1.png) |
| Isometric cutaway walls (`rockWalls`) read cleanly in 3D, but high-key cream chequer floors leave indoor altar lights with little shadow headroom to carve pools of mystery. | Demonstrates `co-MMO`'s crisp 2:1 isometric projection and `168px` figure scale; pale repeating masonry lacks vertical weathering or contact grounding. |

| Whispering Woods Noon (`woods-noon`) | Whispering Woods Fog (`woods-fog`) | Mirage Desert Noon (`desert-noon`) |
| :---: | :---: | :---: |
| ![Whispering Woods Noon](./art-research/dark-fantasy/current/woods-noon.png) | ![Whispering Woods Fog](./art-research/dark-fantasy/current/woods-fog.png) | ![Mirage Desert Noon](./art-research/dark-fantasy/current/desert-noon.png) |
| **Strongest existing baseline:** Darker moss ground ($L = 81.0$) immediately gives characters and foliage richer figure-ground pop. | `WEATHER_TINT.fog = 0xd4d9de` lifts midtones uniformly rather than adding depth-layered twilight mist. | Warm peach sand ($L = 191.8$) reads cheerful rather than evoking cursed Sun-Court tombs and buried cathedrals. |

### 2.2 Quantitative Colorimetric & Shader Diagnosis

Measuring solid-pixel luminance ($L = 0.299R + 0.587G + 0.114B$, $0\text{–}255$) across shipped assets in `packages/client/public/art/` reveals why the game resists a dark-fantasy mood today:

| Shipped Asset | Role | Mean RGB | Mean Luminance ($L$) | 90th Percentile $L$ | Mean Saturation | Visual Consequence |
| :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| `shore-sand.png` | Ground Tile | `(250, 241, 215)` | **`240.7`** | `244.1` | `14.2%` | Near-white ground clips dynamic point lights immediately. |
| `sanctum-flagstones.png` | Hub Path Tile | `(224, 218, 187)` | **`216.2`** | `237.1` | `17.6%` | Brighter than players (`145.7`), inverting figure-ground focus. |
| `desert-dunes.png` | Ground Tile | `(241, 180, 122)` | **`191.8`** | `201.0` | `49.6%` | High-key apricot warmth suppresses ancient tomb tension. |
| `sanctum-meadow.png` | Ground Tile | `(154, 183, 148)` | **`170.4`** | `176.3` | `19.9%` | Pastel sage lawn reads pastoral rather than sacred/ancient. |
| `bramble-ursine.png` | Player/NPC Sprite | `(170, 139, 114)` | **`145.7`** | `190.3` | `35.7%` | Darker than 3 of 4 launch grounds (silhouette inversion). |
| `desert-mummy-guard.png` | Creature Sprite | `(137,  99,  89)` | **`109.6`** | `184.4` | `43.8%` | Reads as a dark cutout on bright sand instead of emerging from shadow. |
| `woods-moss.png` | Ground Tile | `( 59,  91,  87)` | **`81.0`** | `89.1` | `37.5%` | **Ideal dark-fantasy ground value**—characters & lanterns pop! |
| `bramble-cottage-wall.png` | Cutaway Wall | `( 51,  50,  46)` | **`49.7`** | `69.1` | `22.3%` | Strong dark enclosure value that frames warm interior furniture. |

#### Four Engine-Level Root Causes Identified in Code
1. **Inverted Figure-Ground Value Hierarchy:** Ground tiles (`170–241`) currently outshine characters (`110–146`), reversing dark-fantasy value staging ($L \approx 40\text{–}95$ terrain, $110\text{–}175$ characters, $210\text{–}255$ magic/flame).
2. **Multiplicative Shader Clipping (`lit-pipeline.ts`):** Line 77 of [`packages/client/src/lit-pipeline.ts`](../packages/client/src/lit-pipeline.ts) computes `gl_FragColor = color * vec4(light, 1.0)`. On `0.85–0.95` stone, `LAMP_LIGHT` (`#ffd27a`) clips instead of carving warm amber pools.
3. **High Ambient Fill & Soft Lavender Night (`lighting.ts` & `sky.ts`):** `SKY_FILL = 0.55` flattens faceted normal maps, while `NIGHT_TINT = 0x5866a8` grades midnight in soft periwinkle.
4. **Unused `uNormSampler.a` Channel (`relief.ts:73` & `lit-pipeline.ts:49`):** Normal-map alpha is currently hardcoded to `255` and unused in fragment lighting, offering a zero-overhead channel for self-illuminated emissive pixels.

### 2.3 Approved Sky Cycle Direction — Visual-Only Perpetual Gloaming

![Approved Sky Cycle — Visual-Only Perpetual Gloaming](./art-research/dark-fantasy/concepts/sky-option2-perpetual-gloaming.jpg)
*Approved Sky Cycle — **Visual-Only Perpetual Gloaming**: Wishmere never sees harsh bright midday; `"Day"` (Left) renders in copper-amber and bruised-plum twilight (`DAY_GLOW ≈ 0.85`, `SKY_FILL ≈ 0.36`) while `"Night"` (Right) deepens to abyssal witchlight (`NIGHT_TINT ≈ 0x182036`). HUD `skyWords` (`"Day, clear skies"`), [`docs/world.md`](./world.md), and 4-phase NPC/creature routines remain untouched.*

### 2.4 Approved Atmospheric Engine Layers (Screen Vignette Skipped)

| Contact Shadows & Wall-Base AO | Ambient Biome Particles (`biomes.ts`) | Active Weather & Creeping Ground Mist |
| :---: | :---: | :---: |
| ![Approved Contact Shadows & Wall AO](./art-research/dark-fantasy/concepts/atmo-option2-contact-shadows-ao.jpg) | ![Approved Ambient Biome Particles](./art-research/dark-fantasy/concepts/atmo-option3-biome-particles.jpg) | ![Approved Active Weather & Ground Mist](./art-research/dark-fantasy/concepts/atmo-option4-weather-mist.jpg) |
| Soft contact ellipses and wall-base ambient occlusion anchor masonry, trees, rocks, and interior furniture onto dark stone. | Drifting cyan-gold *Wishstuff* motes (Sanctum), warm forest fireflies (Woods), bioluminescent spores (Mushroom Hollow), and embers. | Diagonal rain streaks + stone puddle ripples, low creeping indigo ground fog, wind-driven snow, and desert dust. *(Screen-space vignette is skipped so viewport edges stay open.)* |

---

## 3. External Benchmarks & Approved Geometry Treatment

### 3.1 *Death's Door* (Acid Nerve) — Faceted Low-Poly Geometry + Somber Mythic Atmosphere

| Somber Twilight Masonry & Warm Braziers | High-Chroma Arcane Energy on Clean Geometry |
| :---: | :---: |
| ![Death's Door Courtyard Reference](./art-research/dark-fantasy/references/deaths-door-0.jpg) | ![Death's Door Arcane Beam Reference](./art-research/dark-fantasy/references/deaths-door-2.jpg) |

- **Takeaway:** Keep `co-MMO`'s clean lineless faceted shapes and playful creature silhouettes while aging masonry into mauve-slate stone, wrought iron, and warm brazier pools.

### 3.2 *Tunic* & *Hades II* — Planar Chiaroscuro & Nocturnal Jewel Tones

| *Tunic* — Planar Chiaroscuro & Abyssal Water | *Hades II* — Nocturnal Jewel-Tone Anti-Grimdark |
| :---: | :---: |
| ![Tunic Isometric Lighting Reference](./art-research/dark-fantasy/references/tunic-1.jpg) | ![Hades II Nocturnal Palette Reference](./art-research/dark-fantasy/references/hades-ii-2.jpg) |

- **Takeaway:** Steep directional falloff (`SKY_FILL = 0.36`) and low-value charcoal/indigo terrain (`60–75%` of screen) make high-chroma cyan, jade, gold, and crimson spells (`10%`) burn like stained glass.

### 3.3 *No Rest for the Wicked* & *V Rising* — Surface Grounding & Sanctuary Warmth

| *No Rest for the Wicked* — Grounded Paths | *V Rising* — Gothic Brazier Halls | *V Rising* — Moonlight vs. Lantern Pools |
| :---: | :---: | :---: |
| ![No Rest for the Wicked Reference](./art-research/dark-fantasy/references/no-rest-wicked-1.jpg) | ![V Rising Gothic Interior Reference](./art-research/dark-fantasy/references/v-rising-castle.jpg) | ![V Rising Moonlight Street Reference](./art-research/dark-fantasy/references/v-rising-combat.jpg) |

- **Takeaway:** Cool nocturnal slate light in the wilds makes every amber lantern, inn window, and Sanctum brazier feel emotionally magnetic.

### 3.4 Approved Geometry & Contours — Lineless Carved Low-Poly (`relief.ts`)

![Approved Geometry — Lineless Carved Low-Poly](./art-research/dark-fantasy/concepts/chosen-geometry-lineless-carved-lowpoly.jpg)
*Approved Geometry Treatment — **Lineless Carved Low-Poly**: Preserves crisp lineless geometric planes (zero black comic-ink outlines), adding subtle chipped stone bevels, recessed mortar seams, and mineral facets (Left: unlit mineral base) that catch directional gloaming and brazier point lights naturally via `normalMapOf()` in [`packages/client/src/relief.ts`](../packages/client/src/relief.ts) (Right).*

---

## 4. Approved Art Direction Across Biomes, Architecture, Characters, Emissives & UI

### 4.1 The Sanctum Hub — Obsidian-Slate Plaza, Pale Bone Shrine & Ember-Rose Blossoms

| Concept Painting — The Waking Shrine in the Hush | Live Phaser `LitPipeline` WebGL Prototype (Approved Option 1) |
| :---: | :---: |
| ![Approved Sanctum Concept](./art-research/dark-fantasy/concepts/concept-sanctum-twilight-shrine.jpg) | ![Approved Sanctum Option 1 WebGL](./art-research/dark-fantasy/concepts/sanctum-option1-obsidian-ember-webgl.png) |
| Concentric weathered obsidian-slate flagstones ($L \approx 55\text{–}75$), gothic arches, oxblood banners, and warm votive braziers around the pale-bone Shrine and cyan-gold *Wishstuff* Orb. | Rendered live in `co-MMO`'s `LitPipeline` WebGL engine: obsidian-slate & moss flagstones, dark pine-moss lawn, and charcoal-bark blossom trees with glowing dusk-rose/ember petals. |

---

### 4.2 Biomes — Full Dark-Mythic Material Recast (Keeping Canonical IDs & Names)

![Approved Whispering Woods & Mossgate Ruin](./art-research/dark-fantasy/concepts/concept-whispering-woods-mossgate.jpg)
*Approved Biome Concept A — **Whispering Woods & Mossgate Ruin**: Deep charcoal-teal trunks with warm lantern-lit root hollows, sunken slate flagstones, a thorn-wrapped gothic gatehouse, bioluminescent spore-caps, and a slumbering Bark-and-Iron Mossgate Golem.*

![Approved Shore, Mirage Desert & Frostpeak Dark-Mythic Recast](./art-research/dark-fantasy/concepts/chosen-biomes-shore-desert-frostpeak.jpg)
*Approved Biome Concept B — **Sunlit Shore, Mirage Desert & Frostpeak Recast** (left to right): **Sunlit Shore** recast in wet volcanic basalt-and-pearl black sand, glowing cyan bioluminescent tidepools, abyssal coral arches, and barnacled shipwreck lanterns; **Mirage Desert** recast in burnt umber-ochre twilight dunes, faceted black obsidian obelisks, Sun-King jackal stone, and turquoise soul-fire; **Frostpeak** recast in storm-slate crags, rime-silver monoliths, glowing aurora ice fissures, and warm fur-lined eyrie hearths.*

| Biome (`biomes.ts` ID Kept) | Current Look (Pastel v3) | Approved "Twilight Mythic" Direction | Target `keyColors` | Target `lightTint` |
| :--- | :--- | :--- | :--- | :--- |
| **The Sanctum** | Cream stone, pink blossoms | Obsidian-slate rings, bone-ivory Shrine, votive candles, ember-petal trees, cyan-gold Wish Orb | `0x2b303d`, `0xd6cbb5`, `0x7a2834`, `0x64f0df` | `0xefe4d2` |
| **Whispering Woods** | Bright moss, cosy hollow logs | Deep pine-slate canopy, lantern-lit root doors, thorn-choked Mossgate ruins, teal spore-caps | `0x1e3b36`, `0x3b2c26`, `0x4a6b53`, `0xf5b841` | `0xcadbd0` |
| **Sunlit Shore** | Bright white sand & turquoise | Wet volcanic black-and-pearl sand, bioluminescent tidepools, barnacled shipwrecks, abyssal coral | `0x1f4e5f`, `0x8c8578`, `0x283347`, `0x5ef2e4` | `0xdce8f2` |
| **Mirage Desert** | Peach dunes & bright sandstone | Burnt umber-ochre twilight dunes, obsidian obelisks, half-buried Sun-King colossi, teal soul-fire | `0x8f5b38`, `0x362a33`, `0xc49245`, `0x4de8d2` | `0xf0d5b8` |
| **Frostpeak** | Crisp pastel baby-blue snow | Storm-slate crags, rime-silver monoliths, aurora-tinted ice fissures, warm fur-lined eyrie hearths | `0x7d95b0`, `0x2b3548`, `0xd8e2f0`, `0x6ef0d6` | `0xd2def2` |
| **Mushroom Hollow** | Pastel lavender & pink caps | Deep velvet-indigo mycelium mats, towering dark caps with glowing cyan/cerise gill-veins | `0x2d2240`, `0x6e2b5c`, `0x1c3842`, `0x5cf2e8` | `0xc6bde0` |

---

### 4.3 Cutaway Architecture, All 6 `KitLook`s & Low-Poly Interior Furniture Repaint

![Approved Cutaway KitLooks & Low-Poly Temple Furniture Repaint](./art-research/dark-fantasy/concepts/chosen-architecture-kitlooks-lowpoly-furniture.jpg)
*Approved Architecture & Furniture Concept — **In-Place `KitLook` Replacement + Lineless Low-Poly Interior Props**: Dressed dark slate-ashlar walls, knee-high South/East cutaway walls (`WALL_RISE = 0.25`) topped with pale bone-limestone coping caps ($L \ge 135$), a gleaming brass threshold lip, a $L \ge 110$ pale limestone stairwell plunging into a dark crypt, and **crisp lineless carved low-poly temple pews, altar, candelabras, and bookshelves** replacing legacy chunky pixel-art props.*

| Cutaway Arcanum Reliquary Study | Full-Bleed `128×128` Seamless Dark-Mineral Material Tiles |
| :---: | :---: |
| ![Approved Cutaway Reliquary](./art-research/dark-fantasy/concepts/concept-cutaway-arcanum-reliquary.jpg) | ![Approved Seamless Dark-Fantasy Tileset](./art-research/dark-fantasy/concepts/concept-seamless-tileset-comparison.jpg) |
| Dual-temperature interior staging: cool silver-blue Gothic lancet shafts (`#7aa2e8`) + warm amber iron sconces (`#ff9e42`) + cyan *Wishstuff* alembics (`#3df5e6`). | Square-on, unlit flat-faceted albedo tiles ($L \in [45, 95]$): Obsidian & Moss Flagstones, Basalt & Bronze Ashlar, Twilight Root-Spore Soil, and Scorched Ember-Stone. |

---

### 4.4 Characters, Uncanny Hush Monsters & Lossless Beastfolk Re-grade (`StyleProfile` v4)

![Approved Uncanny Hush Monsters, NPCs & Callings](./art-research/dark-fantasy/concepts/concept-characters-creatures-lineup.jpg)
*Approved `StyleProfile` v4 Lineup — (Left to right) **Bellkeeper Falcon-folk Mystic** with tarnished shoulder-bells and cyan-flame censer; **Mossgate Ursine Warden** in battered iron plate with an amber-runed tower shield; **Hush-Touched Mycelid Stalker** with dark velvet cap and bioluminescent gill-veins; **Sun-Tomb Jackal Sentinel** in faceted black obsidian and funerary gold.*

![Approved Lossless Local Re-grade of the 5 Playable Beastfolk Rigs](./art-research/dark-fantasy/concepts/chosen-beastfolk-lossless-regrade.png)
*Approved Playable Beastfolk Strategy — **Lossless Local Palette Re-grading**: Preserves 100% of the 60 existing walk/run/attack animation strips and calibrated hand-grip coordinates across all 5 playable Beastfolk (`bramble-ursine`, `dune-scorpid`, `sylvan-cervid`, `tide-lutran`, `zephyr-falcon`) while shifting high-key pastels into weathered twilight leather/slate/bronze ($L \ge 24$, zero `#FF00FF` spill).*

---

### 4.5 Crisp `uNormSampler.a` Emissives & Tarnished-Brass Reliquary UI

#### 4.5A Approved Emissives — Crisp Self-Lit Cores (`uNormSampler.a`) + Soft `LitPoint` Spill (Zero Blurry Bloom)

![Approved Crisp Emissive Cores + Soft Point-Light Spill](./art-research/dark-fantasy/concepts/chosen-emissives-crisp-cores-point-spill.jpg)
*Approved Emissive Pass — Packing self-illumination weight into the unused alpha channel of `uNormSampler` in [`packages/client/src/relief.ts`](../packages/client/src/relief.ts) and applying it after `color * vec4(light, 1.0)` in [`packages/client/src/lit-pipeline.ts`](../packages/client/src/lit-pipeline.ts) keeps stained-glass lancets, runic weapon fullers, star-flame censers, faceted potion flasks, and mushroom spore-gills razor-sharp at midnight (`0x182036`) while `LitPoint` casts soft amber/cyan pools onto surrounding stone—with zero hazy post-FX screen bloom.*

#### 4.5B Approved HUD & World Bible — Tarnished-Brass & Obsidian Reliquary UI + Aged Smoked-Vellum `#bible`

![Approved Tarnished-Brass Reliquary HUD & Aged Smoked-Vellum World Bible](./art-research/dark-fantasy/concepts/chosen-ui-reliquary-hud-and-bible.png)
*Approved UI Prototype — **Left:** `#hud`, `#stats`, `#inventory` satchel, Item Card, `#quests`, `#chat`, and `#keys` unified in deep `#12111a` obsidian-vellum with `#8f7242` tarnished-brass borders & corner filigree ticks, carved serif headers (`Cinzel`/`Georgia`), and crisp sans/mono stats & chat. **Right:** `#bible` restyled from bright `#f3e6c8` to **aged smoked vellum** with charred-oak outer binding and oxblood chapter titles.*

---

## 5. Approved Rollout Plan & Style Bible v4 Illustrated Decision Record

Following the section-by-section design review (`/grill-me`, 2026-11-28), **Style Bible v4 ("Twilight Mythic")** is approved as the **single canonical visual direction** of *co-MMO* (retiring Pastel v3 across four staged Pull Requests):

### 5.1 Locked Design Decisions — Complete Illustrated Visual Spec

| # | Area & Approved Choice | Key Technical & Artistic Rules | Chosen Concept / Prototype |
| :---: | :--- | :--- | :---: |
| **1** | **Core Tone**<br/>*Luminous "Twilight Mythic"* | ~60% deep mineral shadows ($L \in [45, 95]$), ~30% weathered sacred/heritage stone & metal, ~10% high-chroma jewel-tone *Wishstuff* & warm hearths. Never muddy grimdark or gory. | ![Core Tone](./art-research/dark-fantasy/concepts/concept-sanctum-twilight-shrine.jpg) |
| **2** | **Sky Cycle**<br/>*Visual-Only Perpetual Gloaming* | `"Day"` renders in copper-amber / bruised-plum twilight (`DAY_GLOW ≈ 0.85`, `SKY_FILL ≈ 0.36`); `"Night"` deepens to abyssal witchlight (`NIGHT_TINT ≈ 0x182036`). Keep `skyWords`, `docs/world.md`, and 4-phase NPC/creature routines untouched. | ![Perpetual Gloaming](./art-research/dark-fantasy/concepts/sky-option2-perpetual-gloaming.jpg) |
| **3A** | **Atmosphere (AO)**<br/>*Contact Shadows & Wall-Base AO* | Skip screen-space vignette to keep viewport edges open; ground walls, trees, rocks, and furniture with soft contact shadows and wall-base ambient occlusion. | ![Contact Shadows AO](./art-research/dark-fantasy/concepts/atmo-option2-contact-shadows-ao.jpg) |
| **3B** | **Atmosphere (Particles)**<br/>*Ambient Biome Particles* | Add per-biome drifting ambient particles in `biomes.ts`: cyan-gold *Wishstuff* motes (Sanctum), warm fireflies (Woods), bioluminescent spores (Mushroom Hollow), embers/ash. | ![Biome Particles](./art-research/dark-fantasy/concepts/atmo-option3-biome-particles.jpg) |
| **3C** | **Atmosphere (Weather)**<br/>*Active Weather & Ground Mist* | Replace flat grey fog tints with diagonal rain streaks + stone puddle ripples, low creeping indigo ground mist, wind-driven snow, and desert dust. | ![Weather and Mist](./art-research/dark-fantasy/concepts/atmo-option4-weather-mist.jpg) |
| **4** | **Geometry**<br/>*Lineless Carved Low-Poly* | Preserve crisp lineless geometric planes (zero black ink contours), adding subtle chipped bevels, recessed mortar seams, and mineral facets that feed `normalMapOf()` in `relief.ts`. | ![Lineless Carved Low-Poly](./art-research/dark-fantasy/concepts/chosen-geometry-lineless-carved-lowpoly.jpg) |
| **5** | **Sanctum Hub**<br/>*Option 1 — Obsidian-Slate + Ember Blossoms* | Invert flagstones to weathered obsidian-slate & moss ($L \approx 55\text{–}75$), keep pale bone-ivory on Shrine/Cathedral trim, and shift blossom trees to charcoal bark with glowing dusk-rose/ember petals. | ![Sanctum Option 1 WebGL](./art-research/dark-fantasy/concepts/sanctum-option1-obsidian-ember-webgl.png) |
| **6** | **Biomes**<br/>*Full Dark-Mythic Material Recast* | Keep canonical IDs/names while recasting *Whispering Woods*, *Sunlit Shore* (volcanic basalt sand & bioluminescent coral), *Mirage Desert* (umber dusk dunes, obsidian & turquoise soul-fire), and *Frostpeak* (storm-slate & aurora fissures). | ![Biomes Recast](./art-research/dark-fantasy/concepts/chosen-biomes-shore-desert-frostpeak.jpg) |
| **7** | **Architecture & Props**<br/>*6 `KitLook`s In-Place + Low-Poly Furniture* | Replace all 6 `KitLook` sheets in-place, top cutaway walls (`WALL_RISE = 0.25`) with pale $L \ge 135$ coping caps + $L \ge 110$ brass-lipped stairs, and repaint legacy pixel-art furniture into crisp carved low-poly. | ![Cutaway KitLooks & Low-Poly Furniture](./art-research/dark-fantasy/concepts/chosen-architecture-kitlooks-lowpoly-furniture.jpg) |
| **8A** | **Monsters & NPCs**<br/>*`StyleProfile` v4 Uncanny Hush Cast* | Promote `DEFAULT_STYLE` to v4 and repaint all 14 monsters & 13 NPCs in uncanny Hush designs ($L \ge 24$ min albedo, zero `#FF00FF` magenta spill). | ![Uncanny Hush Lineup](./art-research/dark-fantasy/concepts/concept-characters-creatures-lineup.jpg) |
| **8B** | **Playable Beastfolk**<br/>*Lossless Local Re-grade (60 Strips)* | Preserve all 5 animated Beastfolk rigs (`60` walk/run/attack strips & calibrated hand-grip coordinates) via lossless local twilight-mineral palette re-grading. | ![Beastfolk Lossless Re-grade](./art-research/dark-fantasy/concepts/chosen-beastfolk-lossless-regrade.png) |
| **9** | **Emissives**<br/>*Crisp `uNormSampler.a` Cores + `LitPoint` Spill* | Pack automatic + Art-Studio-overridable emissive weight into `uNormSampler.a` in `relief.ts` and apply after diffuse light in `lit-pipeline.ts`, with zero blurry post-FX bloom. | ![Crisp Emissive Cores](./art-research/dark-fantasy/concepts/chosen-emissives-crisp-cores-point-spill.jpg) |
| **10** | **HUD & World Bible**<br/>*Tarnished-Brass Reliquary UI + Smoked Vellum* | Unify `#hud`, `#inventory`, Item Cards, and `#prayer` in `#12111a` obsidian-vellum with `#8f7242` tarnished-brass corner filigree, carved serif headers, crisp sans/mono stats & chat, and aged smoked vellum in `#bible`. | ![Reliquary UI & Smoked Vellum Bible](./art-research/dark-fantasy/concepts/chosen-ui-reliquary-hud-and-bible.png) |
| **11** | **Asset Production**<br/>*Hybrid Free-First + `.env` Fallback* | Use the free IDE `image-generator` subagent first, with Owner-approved fallback to the configured `.env` image provider (~`\$0.047`/pic) whenever the IDE subagent hits its 3-hour quota limit. | *Workflow Policy* |

### 5.2 Four-PR Execution Roadmap

```mermaid
flowchart LR
    PR1["PR 1: Engine, Sky & Reliquary HUD<br/>(Gloaming, uNormSampler.a, AO, Particles, CSS)"] --> PR2["PR 2: Sanctum Vertical Slice<br/>(Obsidian Plaza, Ember Blossoms, Shrine)"]
    PR2 --> PR3["PR 3: Biomes, 6 KitLooks & Furniture<br/>(All Lands + Low-Poly Cutaway Props)"]
    PR3 --> PR4["PR 4: StyleProfile v4, Monsters & Peoples<br/>(14 Monsters, 13 NPCs, 60 Strip Re-grade)"]
```

| Milestone PR | Concrete Engineering & Art Scope | Verification |
| :--- | :--- | :--- |
| **PR 1: Engine, Sky & Reliquary UI** | Visual-only Perpetual Gloaming sky tints & `KEYS`, `DAY_GLOW = 0.85`, `uNormSampler.a` emissive pass in `relief.ts` + `lit-pipeline.ts`, wall/prop contact shadows, `biomes.ts` ambient particles, active weather/mist layers, and Reliquary brass/obsidian CSS (`style.css`, `#bible`). | `npm run typecheck`, `npm test`, live `shots` across hours & weathers. |
| **PR 2: The Sanctum Vertical Slice** | Repaint `sanctum-flagstones`, `sanctum-meadow`, `sanctum-pond`, `sanctum-blossom-tree-a/b`, `sanctum-rock`, and Shrine emissive mask in Option 1's Obsidian-Slate + Ember-Rose palette. | Luminance check ($L \in [45, 85]$ ground, $L \ge 110$ stairs) + Sanctum `shots`. |
| **PR 3: Biomes, `KitLook`s & Interiors** | Recast Woods, Shore, Desert, Frostpeak, and Mushroom Hollow kits; replace all 6 `KitLook` sheets in-place; repaint legacy pixel-art interior furniture into lineless carved low-poly. | `kit-houses.test.ts`, `biome-stairs.test.ts`, cutaway interior `shots`. |
| **PR 4: `StyleProfile` v4, Monsters & Peoples** | Promote `StyleProfile` v4 as default; repaint 14 Hush monsters & 13 NPCs; run lossless local palette re-grading across all 60 Beastfolk walk/run/attack strips preserving hand-grip coordinates. | Chroma-key & hand-grip tests + full world visual review. |
