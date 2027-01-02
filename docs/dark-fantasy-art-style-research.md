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

*Brightened 2026-12-23 on the Owner's word ("the game is too dark"): `SKY_FILL = 0.55`, a paler plum day (`DAY_TINT = 0xe6d8de`, about 90% of the paint at noon), a moonlit blue night (`NIGHT_TINT = 0x3a4a6e`, about a quarter of the paint), a steady warm light indoors (`INDOOR_LIGHT`) and a faint glow around your own character after dark. God's View's Sky tab sets all four as brightness sliders ([`docs/world.md`](./world.md), Brightness).*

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

### 4.4 A 100% Beastfolk World: Retiring All Human NPCs, Human Monsters & Legacy Human Sprites

![Approved Non-Playable Beastfolk NPC Peoples & Undead Guardians](./art-research/dark-fantasy/concepts/chosen-beastfolk-npc-peoples-and-undead.jpg)
*Approved Zero-Human NPC & Undead Cast — (Left to right) **Sister Amala** (Nocturne Strigid / Barn-Owl Shrine Keeper), **Brother Tolle** (Stone-Badger `Meles` Bell-Monk), **Sultana Zahra** (Oasis Caracal `Felid` Sovereign), **Queen Nerissa** (Abyssal Coral Leviathan Sovereign), and **Ossuary Antler-Warden** (undead Cervid crypt guardian).*

| Uncanny Hush Monsters, NPCs & Callings (`StyleProfile` v4) | Lossless Local Re-grade of the 5 Playable Beastfolk Rigs |
| :---: | :---: |
| ![Approved Uncanny Hush Monsters, NPCs & Callings](./art-research/dark-fantasy/concepts/concept-characters-creatures-lineup.jpg) | ![Approved Lossless Local Re-grade of the 5 Playable Beastfolk Rigs](./art-research/dark-fantasy/concepts/chosen-beastfolk-lossless-regrade.png) |
| **Bellkeeper Falcon-folk Mystic**, **Mossgate Ursine Warden**, **Hush-Touched Mycelid Stalker**, and **Sun-Tomb Jackal Sentinel**. | Preserves 100% of the 60 existing walk/run/attack animation strips and calibrated hand-grip coordinates across all 5 playable Beastfolk (`L >= 24`, zero `#FF00FF` spill). |

> **Canonical Species Law — Zero Humans in *Wishmere*:** All human NPCs, human-shaped undead monsters, and legacy human fallback sprites (`player-mara`, `player-ilya`) are retired across *co-MMO*. While players continue to choose from the **5 playable Beastfolk peoples** in [`packages/shared/src/races.ts`](../packages/shared/src/races.ts), **NPCs and monsters introduce rich non-playable Beastfolk peoples** (static NPC anchors & World Bible entries requiring zero 60-strip combat rig overhead).

#### Complete Human-to-Beastfolk Retirement & Replacement Map

| Current Asset / Character | Current Human Form | Approved Beastfolk People & Dark-Mythic Design |
| :--- | :--- | :--- |
| `sanctum-pilgrim`<br/>(*Sister Amala*, *High Priest Cassian*, *Mother Elena*) | Human cleric in pointed white hood (shared by 5 Sanctum NPCs in [`world.ts`](../packages/shared/src/world.ts)) | **Nocturne Strigid (Barn-Owl & Horned-Owl folk — New NPC People):** Heart-shaped porcelain-white owl facial disc, obsidian eyes, oxblood-and-slate vestments, and brass votive lantern / astral censer. |
| `sanctum-bell-keeper`<br/>(*Brother Tolle*, *Gravedigger Joshua*, *Brother Paul*) | Bald human monk in brown habit ([`land-anchors.ts`](../packages/server/src/assets/land-anchors.ts)) | **Stone-Badger (`Meles`-folk — New NPC People):** Bold charcoal-and-bone striped badger snout, broad digging claws, smoked-wool monastic habit, iron key-ring, and patinated bronze sanctum bell / iron spade. |
| `woods-herbalist`<br/>(*Old Bramble*) | Stooped human elder with white beard ([`anchors.ts`](../packages/server/src/assets/anchors.ts)) | **Moss-Quill Erinaceid (Hedgehog-folk — New NPC People):** Stooped elder hedgehog-folk with weathered quill-mantle, round brass spectacles, towering wicker herb pack, and firefly lantern. |
| `woods-old-knight`<br/>(*Sir Alder*, Last Knight of Mossgate) | Old human knight with white moustache ([`land-anchors.ts`](../packages/server/src/assets/land-anchors.ts)) | **Iron-Hound (`Canid`-folk — New NPC People) / Grizzled Elder Ursine:** Silver-muzzled wolfhound knight in dented mossy iron plate and tattered oak-crest cloak keeping vigil beside the Bark Golems. |
| `shore-trader`<br/>(*Marina the Trader*) | Sun-tanned human in straw hat ([`anchors.ts`](../packages/server/src/assets/anchors.ts)) | **Tide Lutran / Albatross Harbourfolk:** Sleek sea-otter or sea-bird merchant in dark oilskin coat, mother-of-pearl vest, and barnacled brass lantern-pole. |
| `shore-sea-queen`<br/>(*Queen Nerissa*) | Humanoid sea queen with aqua hair ([`land-anchors.ts`](../packages/server/src/assets/land-anchors.ts)) | **Abyssal Coral Leviathan (`Siren-Salamander` folk — New NPC People):** Branching bioluminescent crimson-and-cyan coral gill-frills, sleek sea-dragon snout, dark iridescent fin-gown, and pearl regalia. |
| `desert-sultana`<br/>(*Sultana Zahra*) | Human sultana in silk robes ([`land-anchors.ts`](../packages/server/src/assets/land-anchors.ts)) | **Oasis Caracal (`Felid`-folk — New NPC People):** Tall black-tufted lynx ears pierced with gold rings, tawny feline muzzle, burnt-saffron & oxblood silk robes, and turquoise *Wishstuff* jewels. |
| `shore-drowned-deckhand`<br/>(*Drowned Deckhand* monster) | Ghostly human sailor ([`land-anchors.ts`](../packages/server/src/assets/land-anchors.ts), [`galleon.ts`](../packages/shared/src/galleon.ts)) | **Drowned Brine-Corsair (Monster):** Barnacle-and-kelp **Angler/Shark-folk or Bilge-Rat corsair** with bioluminescent cyan lure/eyes, wet oilskins, and rusted boat-hook. |
| `desert-mummy-guard`<br/>(*Mummy Guard* monster) | Linen-wrapped human mummy ([`land-anchors.ts`](../packages/server/src/assets/land-anchors.ts)) | **Sun-Tomb Jackal Sentinel (Monster):** Aged funerary-linen **Jackal-folk** guardian wearing a faceted black-obsidian jackal mask, funerary gold collar, and turquoise soul-fire eyes. |
| `crypt-skeleton`<br/>(*Crypt Skeleton* monster) | Human skeleton reusing `desert-mummy-guard` ([`world.ts`](../packages/shared/src/world.ts)) | **Ossuary Antler-Warden (`sanctum-ossuary-warden` Monster):** Undead **Cervid/Horned-Beastfolk** skeleton with brass-wired antlers, tattered oxblood shroud, and cyan rune-lit eye sockets. |
| `player-mara`, `player-ilya` & `sanctum-fountain` | Legacy human player anchors ([`anchors.ts`](../packages/server/src/assets/anchors.ts), [`wish-art.ts`](../packages/server/src/assets/wish-art.ts), [`content.ts`](../packages/shared/src/content.ts), [`walk.ts`](../packages/shared/src/walk.ts)) | **Retired Completely:** Point fallback player/calling references to Beastfolk anchors (`['zephyr-falcon', 'bramble-ursine']`), recast the `sanctum-fountain` statue as a hooded Barn-Owl pilgrim, and clean `"atop a human crown"` in `bramble-ursine` (`anchors.ts`) to `"atop a broad ursine skull"`. |

#### 4.4.2 Dark-Mythic Beastfolk NPC Lore, Voices, Routines & Quests ([`rpg.ts`](../packages/shared/src/rpg.ts), [`lands.ts`](../packages/shared/src/lands.ts), [`routines.ts`](../packages/shared/src/routines.ts))

Currently, several early NPCs still speak in a breezy pastoral register (*"Those crab knights charge a toll in pinches... Teach three of them some manners"*, *"The walking mushrooms keep trampling my herb beds"*, *"whenever the sun is up"*). To match *Hollow Knight* (Dirtmouth), *Death's Door*, and *Wishmere*'s own lore of **the Hush** without turning cruel or nihilistic, every NPC's backstory, greeting, quest motivation, and 4-phase routine is deepened around **four dark-mythic narrative pillars**:

1. **Metaphysical Erosion of the Hush:** Unwatched ink bleaches off vellum, unwalked paths knot shut, and Beastfolk tie tarnished brass memory-bells, bone tallies, or knotted cords to their vestments so they do not forget the dead.
2. **Vigil Over Catastrophic Old Wishes:** Every settlement endures the fallout of an ancient unchecked wish—the straining celestial seals of the **Chained Demon** beneath the High Cathedral, the tireless **Mossgate Golems**, the undying **Sun-Tomb Jackal Legion**, the drowned fleets of the **Abyssal Shelf**, and the severed **Rootless King**.
3. **Embodied Beastfolk Instincts:** Dialogue grounds each character in their animal senses—unblinking Strigid owl night-sight, Stone-Badger claws feeling sub-crypt tremors, Erinaceid quills bristling at Hush-spores, Caracal lynx ears tracking tomb marches across twilight dunes, and Leviathan gill-frills reading deep tide currents.
4. **Precious Sanctuary Warmth (Never Edgy Cynicism):** Darkness makes hospitality sacred—a hot bowl at *Mother Elena*'s hearth or *Sister Amala*'s lit shrine lamp feels moving precisely because oblivion presses against the outer stones.

| NPC & Beastfolk People | Current Cozy / Generic Lore | Approved Dark-Mythic Lore, Voice & Quest Motivation |
| :--- | :--- | :--- |
| **Sister Amala**<br/>*Barn-Owl Strigid Shrine Keeper* | Polite greeter waiting at a sunny shrine (`rpg.ts:880`). | **Sleepless Vigil-Keeper of the First Ember:** Tended the cold, silent Shrine alone through decades of the Hush, burning lantern-moth oil so returning Wishbearers could find the hearth. Speaks in hushed, reverent owl-cadence: *"Keep within the lantern-ring, Wishbearer. The Shrine's ember is still young, and the Hush listens at the edge of the stones."* |
| **High Priest Cassian**<br/>*Great Horned Strigid Prelate* | Generic church blessing (`lands.ts:170`). | **Warden of the Failing Seal:** Bears the iron-and-bone seal-key to Floor `-2`, where the **Chained Demon** strains against fading runes beneath the High Cathedral. By night (`routines.ts:46`), his feathers ruffle before the crypt gate as hairline cracks widen in the flagstones: *"Two vaults beneath our talons, an old war-wish gnaws its celestial chains. Pray the bells keep holding."* |
| **Brother Tolle**<br/>*Stone-Badger (`Meles`) Bell-Monk* | Jolly monk catching moths for bright lamp oil (`lands.ts:150, 194`). | **Keeper of the Memory-Bells (`bellkeeper` Mentor):** Rings the oxidized bronze sanctum bells so citizens remember their own names; harvests **Lantern-Moth dust** from the ruined belfry because ordinary tallow gutters out where the Hush thickens. |
| **Brother Paul**<br/>*Nocturne Strigid / Badger Chronicler* | Bright scholar praising heavenly knowledge (`lands.ts:175`). | **Scribe Against Oblivion:** Copies vanishing names and blessings into iron-gall and *Wishstuff*-ink folios in the Scriptorium faster than the Hush can bleach the older pages blank. |
| **Mother Elena**<br/>*Mourning-Dove / Cervid Innkeeper* | Cheerful baker in a cosy tavern (`lands.ts:180`, `routines.ts:56`). | **Mistress of the Last Warm Hearth (*Pilgrim's Haven*):** Bakes spiced ash-rye loaves and stitches protective `Pilgrim` ward-seams (`fashion-styles.ts`) for travellers shaken by the road—while hearing the Chained Demon's low iron groans vibrate through her cellar stones at midnight (`routines.ts:58`). |
| **Gravedigger Joshua**<br/>*Stone-Badger (`Meles`) Sexton* | Nervous caretaker (`lands.ts:185`, `routines.ts:61`). | **Keeper of the Restless Ossuary:** Feels tremors from the Catacombs directly through his heavy digging claws; binds awakened **Ossuary Antler-Wardens** back beneath brass-wired cairns when old oaths stir the dead. |
| **5 Sanctum Mentors**<br/>*Ursine, Lutran, Falcon, Scorpid, Cervid* | Plain level-10 class signposts (`rpg.ts:885-889`). | **Remnant Oath-Bearers of Nearly Forgotten Orders:** Each mentor is a weathered survivor keeping a fading Calling alive in exile until Wishbearers are strong enough (Lv 10) to reclaim its fallen seat. |
| **Old Bramble**<br/>*Moss-Quill Erinaceid Herbalist* | Grumpy gardener whose herb beds get trampled (`rpg.ts:852`). | **Hedge-Apothecary of the Root-Ward:** Brews memory-tonics from night-spores to keep forest travellers from forgetting their names on overgrown trails; sends players against Hush-maddened **Walking Mushrooms** whose suffocating spore-clouds choke out her ward-herbs. |
| **Sir Alder**<br/>*Grizzled Iron-Hound (`Canid`) Knight* | Noble last knight at a mossy ruin (`lands.ts:155, 203`). | **Oath-Bound Last Warden of Mossgate:** His notched shield bears six scratched-out heraldries whose names the Hush took, though his hound's scent still knows friend from foe; begs Wishbearers to grant solemn rest to his former comrades' **Bark-and-Iron Golems**, who still crush anyone approaching the gate they died defending. |
| **Marina**<br/>*Tide Lutran Salvager-Merchant* | Carefree beach shell seller annoyed by pinches (`rpg.ts:861, 882`). | **Wreck-Lantern Salvager of the Basalt Tide:** Trades shipwreck relics, abyssal salt, and `Pearlcoat` warding gear by barnacled lantern-light; hires players to break the blockade of ceremonial **Crab Knights** — armored crustaceans animated by a drowned admiral's dying wish to hold the beachhead forever. |
| **Queen Nerissa**<br/>*Abyssal Coral Leviathan Sovereign* | Sunny sea ruler annoyed by daytime gulls (`lands.ts:159, 212`). | **Keeper of Sunken Memory-Pearls (`wishweaver` Mentor):** Rules the bioluminescent Coral Halls where half-granted wishes sink and calcify into **memory-pearls**; sends players at the *amber turn of the gloaming tide* (retiring *"whenever the sun is up"*) to scatter scavenging **Gull Raiders** plundering relics from shipwrecked hulls. |
| **Cactus Elder**<br/>*Desert Tortoise (`Testudine`) Sage (the Owner's choice on 2027-01-02)* | Slow desert welcomer (`rpg.ts:870, 883`). | **Ancient Witness of the Sun-Court's Fall:** Kept the oasis before the Listener went silent; guides parched night-caravans by starlight and warns against **Sun Scarabs** still hoarding fragments of the Sun King's cursed golden disc. |
| **Sultana Zahra**<br/>*Oasis Caracal (`Felid`) Sovereign* | Cordial palace host (`lands.ts:165, 221`). | **Veiled Blade-Regent of the Besieged Oasis (`duelist` Mentor):** Rules the last living court in the twilight dunes while **Sun-Tomb Jackal Sentinels** march out of buried pyramids every night to enforce a dead tyrant's decree; trains Duelists in lethal precision to keep the caravan roads open. |
| **Frostpeak Eyrie Cast**<br/>*Ysolde, Kaen, Kip, Sula, Aurius, Vail (Falcons)* | Stoic mountain artisans & sentries (`frostpeak.ts:613-640`). | **The Unblinking First Watch:** Deepen their existing vigil—*Kaen* carves memory-runes into storm-slate so history cannot fade; *Kip* delves aurora fissures where pre-Hush wind-voices echo; *Sula* weaves rime-warding `Windfelt` shrouds; *Ysolde*, *Aurius*, and *Vail* hold freezing watch for the **Hoarfrost Roc**, their frost-maddened ancient guardian. |
| **Mother Morel**<br/>*Elder Sylvan Cervid Mycelial Seer* | Gentle elder under a mushroom cap (`mushroom-hollow.ts:53, 95`). | **Blind-Root Seer of the Severed Web:** Listens through mushroom-hung velvet antlers to the dying pulse of the underground mycelium torn apart by the tragic **Rootless King**, asking Wishbearers to lay violent, deafened **Mycelid Stalkers** to rest so the earth's memory-threads can mend. |

- **Runtime Wished-NPC Lore Guardrail ([`packages/shared/src/content.ts`](../packages/shared/src/content.ts) & God's Workshop):** Update the NPC wish generation system prompt so every future player-wished NPC is authored as a **Beastfolk survivor, artisan, penitent, or oath-keeper** shaped by the Hush, old wishes, and Perpetual Gloaming—warm toward travellers at the hearth, never modern, tourist-bright, or human.

---

### 4.5 Crisp `uNormSampler.a` Emissives & Tarnished-Brass Reliquary UI

#### 4.5A Approved Emissives — Crisp Self-Lit Cores (`uNormSampler.a`) + Soft `LitPoint` Spill (Zero Blurry Bloom)

![Approved Crisp Emissive Cores + Soft Point-Light Spill](./art-research/dark-fantasy/concepts/chosen-emissives-crisp-cores-point-spill.jpg)
*Approved Emissive Pass — Packing self-illumination weight into the unused alpha channel of `uNormSampler` in [`packages/client/src/relief.ts`](../packages/client/src/relief.ts) and applying it after `color * vec4(light, 1.0)` in [`packages/client/src/lit-pipeline.ts`](../packages/client/src/lit-pipeline.ts) keeps stained-glass lancets, runic weapon fullers, star-flame censers, faceted potion flasks, and mushroom spore-gills razor-sharp at midnight (`0x182036`) while `LitPoint` casts soft amber/cyan pools onto surrounding stone—with zero hazy post-FX screen bloom.*

#### 4.5B Approved HUD & World Bible — Tarnished-Brass & Obsidian Reliquary UI + Aged Smoked-Vellum `#bible`

![Approved Tarnished-Brass Reliquary HUD & Aged Smoked-Vellum World Bible](./art-research/dark-fantasy/concepts/chosen-ui-reliquary-hud-and-bible.png)
*Approved UI Prototype — **Left:** `#hud`, `#stats`, `#inventory` satchel, Item Card, `#quests`, `#chat`, and `#keys` unified in deep `#12111a` obsidian-vellum with `#8f7242` tarnished-brass borders & corner filigree ticks, carved serif headers (`Cinzel`/`Georgia`), and crisp sans/mono stats & chat. **Right:** `#bible` restyled from bright `#f3e6c8` to **aged smoked vellum** with charred-oak outer binding and oxblood chapter titles.*

### 4.6 Ground, Water & Moving Pictures (Approved 2026-12-02)

**Ground is the stage, not a subject.** The first v4 `sanctum-meadow` was a carpet of tiny leaves with near-black gaps: at game size it turned into dark fizz that swallowed creatures and the tile marker. Part of the cause was the old tile framing itself ("small details spread evenly with no clumps or patches"). Full rules, checks and today's measurements: [`docs/ground-and-water.md`](./ground-and-water.md).

![Sanctum meadow, old (left) and test repaint (right), with a Spore Puff standing on it](./art-research/dark-fantasy/concepts/ground-meadow-old-vs-new.jpg)
*Sanctum meadow, old (left, spread 20, grain 11) and the 2026-12-02 test repaint (right, spread 9, grain 1.5). The repaint is calm, but its one darker patch per tile lines up into columns when repeated: variants or a more even repaint are still needed.*

| Surface | Approved Rule | Free Check (`surface-check.ts`, at 128 px game size) |
| :--- | :--- | :--- |
| **Ground** | Calm close shades of one mid-dark colour ($L \in [45, 95]$), no near-black gaps; one natural structure in crisp flat shapes of very different sizes (ripples, cracks, wind-flattened swathes) or nearly flat colour, two colour codes barely apart, explicitly low detail, no small objects (accents come from patches), solemn worn mood; never a lattice of same-sized pieces, soft blur, or cute icons; no mineral words or tile counts in its prompt; quieter than what stands on it; no landmark or lattice; not blank. | spread ≤ 14, grain ≤ 7, mean $L \le 115$; a kit tile that fails is painted once more, told why |
| **Water** | Clearly lighter or darker than its biome's ground and a different hue; a few broad faceted wave planes, sparse accent glints; open water only, never its own bank (kit keeps the middle half); main colour above near-black so it never becomes a hole at night; glints carry it after dark. Lava reads by being far brighter than its basalt. | same busy limits; water ≥ 12 $L$ apart from its ground (`npm run surfaces`) |
| **Moving pictures** | Water and lava move by the game sliding and fading their painted pictures (slow drift, about one tile per 8–12 s; glints fade); fire gets short painted frame strips (6 frames, 8–12 fps); video stays on hold. The ground never moves; loops close; light and flame share one beat; motion adds no glow; one shared texture per kind, paused off screen, a reduced-motion setting stills it. Not built yet. | reviewed in motion with a checklist (seams, popping, loop jump, outline wobble) |

---

## 5. Music & Sound Direction ("Acoustic Twilight Mythic")

### 5.1 Current Audio Audit: Daytime Storybook Prompts vs. Twilight Visuals

In *co-MMO*, every region track and gameplay sound effect is generated through a provider-agnostic audio pipeline—[`MUSIC_STYLE`](../packages/shared/src/sounds.ts), [`MUSIC`](../packages/shared/src/sounds.ts), [`EFFECT_STYLE`](../packages/shared/src/sounds.ts), and [`SOUND_EFFECTS`](../packages/shared/src/sounds.ts) feed [`LyriaMusicProvider`](../packages/server/src/assets/sound.ts) (`lyria-3-clip-preview`, `30s` clips) and [`ElevenLabsSoundProvider`](../packages/server/src/assets/sound.ts) (`eleven_text_to_sound_v2`), normalized by `ffmpeg` in [`packages/server/src/assets/sound-finish.ts`](../packages/server/src/assets/sound-finish.ts) (`-20 LUFS` + `LOOP_BLEND = 2s` seamless loop crossfade for music; `-16 LUFS` silence-trimmed MP3s for effects) and played via Web Audio in [`packages/client/src/sound.ts`](../packages/client/src/sound.ts) (`FADE = 2s` crossfades).

Today, the shared audio prompts mirror Pastel v3's sunny life-sim tone:
- `MUSIC_STYLE` asks for *"a gentle hand-painted fantasy role-playing game... warm, melodic and storybook-like"*, with `sanctum` set in *"a sunlit temple garden"* and `sunlit-shore` asking for *"steel-string guitar, a light accordion melody... carefree and warm."*
- `EFFECT_STYLE` asks for *"a cosy hand-painted fantasy role-playing game"*, producing cues like *"A soft cartoonish thump... with a small bright smack"* (`hit`) and *"A tiny friendly blip"* (`talk`).

Left unchanged, sunny accordions and cartoon smacks will clash immediately with obsidian-slate plazas, Perpetual Gloaming skies, and uncanny Hush creatures.

### 5.2 The "Acoustic Twilight Mythic" Sonic Rule (60 / 30 / 10 Mirror)

To make *Wishmere* sound darker **without turning into harsh industrial horror or exhausting brass bombast**, the audio palette mirrors our visual 60 / 30 / 10 architecture—drawing on ***Hollow Knight*** (Christopher Larkin's intimate chamber strings & felt piano), ***Death's Door*** (melancholic cello, solo woodwinds & bells), and ***Hades II*** (modal acoustic folk & nocturnal chime textures):

- **60% Resonant Twilight Bed (Shadow & Space):** Bowed cello and viola da gamba drones, felt-damped piano, breathy bass flute / duduk, low frame drums, and natural stone/cathedral room air—intimate, modal (Dorian / Aeolian / Phrygian Dominant), and non-fatiguing across `30s` seamless loops.
- **30% Tactile Heritage Timbres (Stone, Wood & Iron):** Gut-strung lute, plucked dulcimer, concert harp, aged harmonium, forged steel, heavy leather satchels, and carved stone foley.
- **10% Luminous *Wishstuff* & Sanctuary Spark (Wonder):** Cast bronze sanctum bells, antique celesta, bowed glass / crystal harmonics, and distant wordless choral resonance reserved for Shrine prayers, Favor, and granted Wishes.

### 5.3 Concrete Prompt Evolution for [`packages/shared/src/sounds.ts`](../packages/shared/src/sounds.ts)

```ts
export const MUSIC_STYLE =
  'Instrumental chamber soundtrack for a luminous dark-mythic fantasy RPG (in the spirit of Hollow Knight, Death\'s Door and acoustic 1990s dark-fairytale RPG scores): intimate acoustic instruments, modal melancholy mingled with quiet magical wonder, warm resonant room air, never harsh horror or loud epic brass. No vocals, no lyrics. Designed to loop seamlessly as background music: steady tempo and dynamics throughout, no intro, no climax, no fade-out.';

export const EFFECT_STYLE =
  'Clean, close-miked tactile foley and crystalline arcane sound effect for a dark-mythic isometric fantasy RPG: grounded materials (forged iron, weathered stone, worn leather, bronze bells, resonant glass shimmer), never cartoonish. One single clear sound, no music, no voices, no background hiss.';
```

| Biome / Sound ID | Current Pastel v3 Prompt | Approved "Acoustic Twilight Mythic" Prompt |
| :--- | :--- | :--- |
| `sanctum` | Sunlit temple garden, cheerful harp & flute | Reverent twilight sanctuary: resonant bronze bell harmonics, solemn harp arpeggios, warm solo cello, felt piano—a safe hearth against encroaching silence. |
| `whispering-woods` | Gentle forest dulcimer & marimba | Enchanted ancient forest in dusk mist: bowed viola da gamba, plucked gut-string lute, breathy alto flute, distant glass wind-chimes, mysterious and folkloric. |
| `sunlit-shore` | Carefree sunny seaside accordion | Nocturnal volcanic shore & bioluminescent tidepools: resonant harp-guitar, mournful solo cello, crystalline water-bell harmonics, slow deep frame-drum swell. |
| `mirage-desert` | Bright adventurous desert oud | Twilight dunes & sunken Sun-Court tombs: deep oud ostinato, haunting ney flute in Phrygian mode, low dumbek pulse, faint obsidian chime resonance. |
| `frostpeak` | Quiet lonely mountain bells | Storm-slate crags & glowing aurora fissures: bowed glass harmonica, sparse low felt piano, shivering sul-ponticello strings, deep distant horn warmth. |
| `mushroom-hollow` | Playful bouncy bassoon & music box | Uncanny bioluminescent cavern: antique celesta over bowed contrabass, muted bass clarinet, eerie glass marimba—strange, enchanted, and slightly humorous. |
| `swing` / `hit` / `defeat` | Light whoosh / cartoonish smack / sparkly puff | Tempered blade air-cut (`swing`); grounded leather-and-iron strike (`hit`); hollow resonant hush-sigh dissolving into faint crystalline Wishstuff dust (`defeat`). |
| `talk` / `notify` | Tiny friendly blip / wooden chime | Soft smoked-vellum page & brass reliquary latch (`talk`); two-note tarnished bronze sanctum bell (`notify`). |
| `favor` / `wish-granted` | Bright harp jingle / glittery choir | Warm resonant bronze chime (`favor`); deep cathedral bell toll blooming into luminous astral harp and wordless sanctuary choir (`wish-granted`). |

- **Zero Pipeline Rewrites Required:** Keeping `MUSIC_SECONDS = 30`, `-20 LUFS` music normalization + `LOOP_BLEND = 2` in [`sound-finish.ts`](../packages/server/src/assets/sound-finish.ts), and `FADE = 2` in [`sound.ts`](../packages/client/src/sound.ts) means regenerating all 10 land tracks (`\$0.40` total on `lyria-3-clip-preview`) and 13 effects (~`\$0.03` total on ElevenLabs) works through the existing Art Studio **Sounds** tab with version rollback intact.

---

## 6. Strategy for AI-Generated Art: Following the Art Guide & Keeping New Art Concise in Style Bible v4

Because *co-MMO* generates art both **offline** (`npm run game-art`, `npm run building-art`, Art Studio redos) and **live at runtime when players pray Wishes** ([`packages/server/src/assets/wish-art.ts`](../packages/server/src/assets/wish-art.ts)), shifting to Dark Fantasy will drift or bloat unless every generation path is governed by deterministic guardrails that strictly obey [`docs/art-pipeline.md`](./art-pipeline.md) and [`docs/buildings-and-walls.md`](./buildings-and-walls.md).

```mermaid
flowchart LR
    W["Player Wish or CLI Spec (Concise Slot Budget)"] --> SP["1. StyleProfile v4 (style-profile.ts v2)"]
    SP --> REF["2. v4 Reference Anchors + 2:1 Footprint Guide"]
    REF --> GEN["3. Provider Render (promptExpansion: false)"]
    GEN --> CUT["4. Deterministic Post (key-cut.ts + feet.ts)"]
    CUT --> CHK["5. v4 Style Gate (freeChecks + Vision Judge)"]
    CHK -->|Pass| REL["6. Runtime Relief (uNormSampler.rgb + .a)"]
    CHK -->|Fail: retryNote| GEN
```

### 6.1 Pillar 1 — Concise Two-Part Prompt Architecture (`style-profile.ts` + `style.ts`)

Long, poetic dark-fantasy prompts cause diffusion models to hallucinate baked spotlights, foggy backdrops on `#FF00FF`, comic ink outlines, or noisy grunge. We prevent this by strictly separating **How It Is Painted** (`STYLE.base`) from **What The Subject Is** (`AssetDescription`):

1. **Single Compact `DEFAULT_STYLE` (`version: 2` in [`packages/server/src/assets/style-profile.ts`](../packages/server/src/assets/style-profile.ts)):** Keep `STYLE.base` under **~90 words** of hard geometric and material rules:
   - *Geometry:* Lineless carved low-poly isometric planes with crisp edges, subtle chipped stone bevels, and recessed mortar seams—zero black comic-ink outlines.
   - *Lighting Neutrality:* **Unlit flat base colours (`NO BAKED DIRECTIONAL LIGHTING`)**—no cast shadows, no drop shadows, no gradients, and no outer air-glow halos (all lighting and `uNormSampler.a` emissives happen in `LitPipeline`).
   - *Palette & Zero-Human World Law:* 60/30/10 twilight-mineral base (`L >= 24`, charcoal-slate, smoked oak, tarnished bronze, bone-ivory, oxblood, deep pine-teal) with concise jewel-tone *Wishstuff* cores (cyan-teal, warm amber); zero `#000000` and zero `#FF00FF`-adjacent magenta on subjects. Every person or humanoid guardian is an anthropomorphic **Beastfolk** (snout/beak/muzzle, animal ears/antlers/horns/frills, paws/talons/hooves)—never human (`'human', 'human face', 'human skin', 'human ears'` added to `STYLE.negatives`).
2. **Strict Conciseness & Beastfolk Default on Subject Prompts ([`describeWish`](../packages/server/src/assets/wish-art.ts) & `AssetDescription`):**
   - `silhouetteHook`: **$\le 12$ words** naming the unmistakable Beastfolk or creature silhouette (e.g., *"a barn-owl cleric in an oxblood cowl with brass lantern"*). If a wished NPC or humanoid monster omits a species, the wish translator assigns a biome-fitting Beastfolk people automatically.
   - `body`: **$\le 25$ words** of physical construction & materials—forbidding lighting/weather words (*"dramatic moonlight"*, *"foggy background"*, *"glowing aura"*).
   - `colors.main`: **2–3 twilight-mineral/heritage hues + at most 1 *Wishstuff* accent** (never more than 4 named colours).
   - `details`: **$\le 2$ short clauses**; `mood`: **2–4 words** (*"solemn, ancient, enchanted"*).
3. **Disable Provider Prompt Rewriting (`promptExpansion: false`):** Per [`docs/art-pipeline.md`](./art-pipeline.md), keep provider-side LLM prompt expansion disabled across all image and video adapters so concise prompts are never rewritten into humans, two-handed spell-auras, or painterly illustrations.

### 6.2 Pillar 2 — Reference-Anchor Cascade Renewal (`wish-art.ts` & `held-anchors.ts`)

Image models weight **attached reference images** (`REFERENCE_NOTE` in [`gemini.ts`](../packages/server/src/assets/gemini.ts) / `input_images` in [`replicate-image.ts`](../packages/server/src/assets/replicate-image.ts)) more heavily than text. If `REFERENCES` or `BIOME_REFERENCES` in [`wish-art.ts`](../packages/server/src/assets/wish-art.ts) still send Pastel v3 or human (`player-mara`, `player-ilya`, human `sanctum-pilgrim`) PNGs, wished items, NPCs, and creatures will regress toward humans and pastels.
- **Anchor First Rule:** Replace `REFERENCES.player` (`['player-mara', 'player-ilya']`) with Beastfolk anchors (`['zephyr-falcon', 'bramble-ursine']`), repaint all canonical anchor sprites (`item-tonic`, `item-goat-horn`, `item-scroll`, Barn-Owl `sanctum-pilgrim`, Hedgehog `woods-herbalist`, `woods-mushroom`, `shore-crab-knight`, `desert-scarab`, plus `frostpeak` and `mushroom-hollow` entries in `BIOME_REFERENCES`), repaint the 14 weapon / 4 off-hand [`held-<family>`](../packages/server/src/assets/held-anchors.ts) anchors, and re-grade the 5 `RACES[race].body` figures **before** opening v4 Wish generation.

### 6.3 Pillar 3 — Strict Adherence to Art Guide & Building/Wall Invariants

Every generated asset continues to pass the exact deterministic geometric contracts in [`docs/art-pipeline.md`](./art-pipeline.md) and [`docs/buildings-and-walls.md`](./buildings-and-walls.md):
- **Sprites vs. Full-Bleed Tiles:** Characters, creatures, props, and interior furniture render isolated on solid `#FF00FF` magenta and run through CIELAB [`removeKeyBackground`](../packages/server/src/assets/postprocess/key-cut.ts) + `removeKeySpill`; ground, floor, and `KitLook` wall sheets render **square-on, edge-to-edge seamless** with zero magenta and zero 3D block edges.
- **2:1 Footprint Guide & Free Hull Angle Check:** Every tile-standing prop, set-piece, and low-poly furniture sprite sends [`footprintGuide(fp)`](../packages/server/src/assets/footprint-guide.ts) (`1024×1024` white wireframe diamond at $26.6^\circ$) and is verified at `\$0` by [`feet.ts`](../packages/server/src/assets/feet.ts) (`GROUND_DEGREES ≈ 26.6° ± 7°`).
- **Canonical Height Tiers, 4-Way Turnarounds & Combat Rig Rules:** Normalize heights strictly to `64 / 112 / 168 / 224 / 320px`; preserve clockwise turntable column mapping (`Col 0 = FL`, `Col 1 = FR`, `Col 2 = BR`, `Col 3 = BL`); keep character hands empty for `held-*` grip placement; and enforce anatomical **RIGHT-arm-only** `12`-frame (`0.8s @ 15fps`) attacks with $\ge 230\text{px}$ horizontal `#FF00FF` margins.
- **Architectural Visibility Floors:** Enforce $L \in [45, 95]$ on ground/wall sheets while preserving $L \ge 135$ on `WALL_RISE = 0.25` cutaway coping caps, $L \ge 110$ on 4-heading (`stairHeading()`) stairs, closed ground exteriors (`v.outside`) when `mine > 0`, and $\ge 2$-tile cliff buffers.

### 6.4 Pillar 4 — Recalibrating [`packages/server/src/assets/style-check.ts`](../packages/server/src/assets/style-check.ts) for Style Bible v4

To keep automated QA aligned with Style Bible v4:
1. **Free Pixel Gate (`freeChecks`):** Tighten crushed-black rejection (`max < 18` share $\le 0.15$ so darkest facets keep $L \ge 24$), retain `s.magenta <= 0.02` spill rejection, allow compact high-chroma *Wishstuff* cores (`s.neon <= 0.20`), and add a tile-luminance ceiling ($L_{\text{mean}} \le 115$) on terrain/wall textures so pastel high-key tiles cannot slip back in.
2. **Vision Style Judge (`judgePicture`):** Composite transparent sprites onto a **neutral mid-slate card `(72, 76, 88)`** instead of bright `(200, 200, 200)` grey, update `STYLE.judge.look` to enforce lineless carved low-poly dark-mineral facets, and add a **Zero-Human Species Check** rejecting any NPC, player, or humanoid monster rendered with a human face (`retryNote('every person in Wishmere is an anthropomorphic beastfolk, never human')`).

---

## 7. Approved Rollout Plan & Style Bible v4 Illustrated Decision Record

Following the section-by-section design review (`/grill-me`, 2026-11-28), **Style Bible v4 ("Twilight Mythic")** is approved as the **single canonical visual and audio direction** of *co-MMO* (retiring Pastel v3 across four staged Pull Requests):

### 7.1 Locked Design Decisions — Complete Illustrated Visual & Audio Spec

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
| **8A** | **Zero-Human World & Dark Lore**<br/>*Beastfolk NPCs, Lore & Undead* | Retire **all** human NPCs, human undead (`shore-drowned-deckhand`, `desert-mummy-guard`, `crypt-skeleton`), and `player-mara` / `player-ilya` fallbacks; introduce NPC Beastfolk peoples + Beastfolk undead, and rewrite all NPC greetings, routines, quests, and wished-NPC prompts (`rpg.ts`, `lands.ts`, `routines.ts`, `content.ts`) in a haunted, Hush-scarred, hearth-warm register. | ![Non-Playable Beastfolk NPCs & Undead](./art-research/dark-fantasy/concepts/chosen-beastfolk-npc-peoples-and-undead.jpg) |
| **8B** | **Monsters & Callings**<br/>*`StyleProfile` v4 Uncanny Hush Cast* | Promote `DEFAULT_STYLE` to v4 and repaint all monsters & NPCs in uncanny Hush designs ($L \ge 24$ min albedo, zero `#FF00FF` magenta spill). | ![Uncanny Hush Lineup](./art-research/dark-fantasy/concepts/concept-characters-creatures-lineup.jpg) |
| **8C** | **Playable Beastfolk**<br/>*Lossless Local Re-grade (60 Strips)* | Preserve all 5 animated Beastfolk rigs (`60` walk/run/attack strips & calibrated hand-grip coordinates) via lossless local twilight-mineral palette re-grading. | ![Beastfolk Lossless Re-grade](./art-research/dark-fantasy/concepts/chosen-beastfolk-lossless-regrade.png) |
| **9** | **Emissives**<br/>*Crisp `uNormSampler.a` Cores + `LitPoint` Spill* | Pack automatic + Art-Studio-overridable emissive weight into `uNormSampler.a` in `relief.ts` and apply after diffuse light in `lit-pipeline.ts`, with zero blurry post-FX bloom. | ![Crisp Emissive Cores](./art-research/dark-fantasy/concepts/chosen-emissives-crisp-cores-point-spill.jpg) |
| **10** | **HUD & World Bible**<br/>*Tarnished-Brass Reliquary UI + Smoked Vellum* | Unify `#hud`, `#inventory`, Item Cards, and `#prayer` in `#12111a` obsidian-vellum with `#8f7242` tarnished-brass corner filigree, carved serif headers, crisp sans/mono stats & chat, and aged smoked vellum in `#bible`. | ![Reliquary UI & Smoked Vellum Bible](./art-research/dark-fantasy/concepts/chosen-ui-reliquary-hud-and-bible.png) |
| **11** | **Music & Sound**<br/>*"Acoustic Twilight Mythic"* | Evolve `MUSIC_STYLE`, `MUSIC`, `EFFECT_STYLE`, and `SOUND_EFFECTS` in `sounds.ts` to intimate modal chamber music (`30s` `-20 LUFS` seamless `LOOP_BLEND = 2s` loops) and tactile iron/stone/bell/crystal foley (`-16 LUFS`). | *Section 5 Audio Spec* |
| **12** | **AI Art Consistency**<br/>*6-Layer Art-Guide & Zero-Human Gate* | Enforce concise slot budgets, `promptExpansion: false`, Zero-Human Beastfolk-only species law, v4 reference anchors (`wish-art.ts` / `held-anchors.ts`), 2:1 `footprint-guide.ts` + `feet.ts` hull checks, and v4 `style-check.ts` pixel + judge gates. | *Section 6 Pipeline Spec* |
| **13** | **Asset Production**<br/>*Hybrid Free-First + `.env` Fallback* | Use the free IDE `image-generator` subagent first, with Owner-approved fallback to the configured `.env` image provider (~`\$0.047`/pic) whenever the IDE subagent hits its 3-hour quota limit. | *Workflow Policy* |
| **14** | **Ground**<br/>*Calm Stage, Big Shapes* | 3–6 big soft faceted patches per tile in close shades ($L \in [45, 95]$), a few accents, no near-black gaps, leaf carpets or lattices; spread ≤ 14 and grain ≤ 7 at game size (`surface-check.ts`). | ![Meadow old vs new](./art-research/dark-fantasy/concepts/ground-meadow-old-vs-new.jpg) |
| **15** | **Water**<br/>*Reads Apart From the Land* | Open water only (no bank), broad faceted wave planes and sparse glints, ≥ 12 $L$ apart from its biome's ground and a different hue, never near-black. | *Section 4.6* |
| **16** | **Moving Pictures**<br/>*Slide Painted Pictures + Fire Strips* | The game drifts and fades painted water/lava and glints; fire gets short painted frame strips; video on hold; ground never moves. | *Section 4.6* |

### 7.2 Four-PR Execution Roadmap

```mermaid
flowchart LR
    PR1["PR 1: Engine, Sky, UI & Audio Prompts (Gloaming, uNormSampler.a, AO, CSS, sounds.ts)"] --> PR2["PR 2: Sanctum Vertical Slice (Obsidian Plaza, Ember Blossoms, Shrine)"]
    PR2 --> PR3["PR 3: Biomes, 6 KitLooks & Furniture (All Lands + Low-Poly Cutaway Props)"]
    PR3 --> PR4["PR 4: Zero-Human Beastfolk Cast, StyleProfile v4 & Audio (NPC Peoples, Monsters, 60 Strips)"]
```

| Milestone PR | Concrete Engineering, Art & Audio Scope | Verification |
| :--- | :--- | :--- |
| **PR 1: Engine, Sky, Reliquary UI & Audio Prompts** | Visual-only Perpetual Gloaming sky tints & `KEYS`, `DAY_GLOW = 0.85`, `uNormSampler.a` emissive pass in `relief.ts` + `lit-pipeline.ts`, wall/prop contact shadows, `biomes.ts` ambient particles, active weather/mist layers, Reliquary brass/obsidian CSS (`style.css`, `#bible`), and updated "Acoustic Twilight Mythic" prompt definitions in `sounds.ts`. | `npm run typecheck`, `npm test`, live `shots` across hours & weathers. |
| **PR 2: The Sanctum Vertical Slice** | Repaint `sanctum-flagstones`, `sanctum-meadow`, `sanctum-pond`, `sanctum-blossom-tree-a/b`, `sanctum-rock`, `sanctum-fountain` (Barn-Owl pilgrim statue), Shrine emissive mask, and `music-sanctum` loop in Option 1's Obsidian-Slate + Ember-Rose + chamber-bell direction. | Luminance check ($L \in [45, 85]$ ground, $L \ge 110$ stairs) + Sanctum `shots`. |
| **PR 3: Biomes, `KitLook`s & Interiors** | Recast Woods, Shore, Desert, Frostpeak, and Mushroom Hollow visual & music kits; replace all 6 `KitLook` sheets in-place; repaint legacy pixel-art interior furniture into lineless carved low-poly passing `footprint-guide.ts` + `feet.ts`. | `kit-houses.test.ts`, `biome-stairs.test.ts`, cutaway interior `shots`. |
| **PR 4: Zero-Human Beastfolk Cast, Dark NPC Lore & `StyleProfile` v4** | Retire `player-mara`, `player-ilya`, and all human NPCs/monsters; introduce non-playable Beastfolk NPC peoples + Beastfolk undead (`Brine-Corsair`, `Jackal Sentinel`, `Ossuary Antler-Warden`); rewrite NPC greetings, 4-phase routines, quest dialogue, and wished-NPC lore prompts (`rpg.ts`, `lands.ts`, `routines.ts`, `frostpeak.ts`, `mushroom-hollow.ts`, `content.ts`, `docs/world.md`) to match Perpetual Gloaming & the Hush; promote `StyleProfile` v4 + Zero-Human `style-check.ts` gates; refresh `wish-art.ts` & `held-*` anchors; regenerate 13 SFX; locally re-grade all 60 playable Beastfolk strips. | `style-check` & `feet` tests, zero-human & sunny-dialogue audit, quest/routine tests, chroma-key & hand-grip tests. |
