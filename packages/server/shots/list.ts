// The shot list: fixed places, hours, weather and screens that agents
// photograph before and after a change to what the game draws, so two runs
// can be laid side by side. Add a shot when a feature draws something none of
// these show; keep names stable, because comparisons pair shots by name.
// docs/screenshots.md explains the process; `/shots` runs it.

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import type { Page } from 'playwright';
import { EDIT_KINDS, Tile, collides, type Footprint, type RegionMap, type Weather, type WorldEditDraft } from '@co-mmo/shared';
import { groundCheck, groundInfo } from '../src/art-studio/ground-check.ts';
import { BIOME_KIT } from '../src/assets/kit.ts';
import { kitPieces } from '../src/assets/sea-cave-kit.ts';
import { wordsOf } from '../src/art-studio/ground-words.ts';
import { GUIDE_LABEL, footprintGuide } from '../src/assets/footprint-guide.ts';
import { footprintWords } from '../src/assets/style.ts';
import { TILE_BUILDING_SHOTS } from './tile-buildings.ts';
import { MOUNTAIN_SHOTS } from './mountains.ts';
import { BUILDING_TOOL_SHOTS } from './building-tool.ts';
import { BELL_TOWER_SHOTS } from './bell-tower.ts';

/** Where the camera stands: a tile on a floor. */
export interface Spot {
  x: number;
  y: number;
  floor?: number;
}

/** One picture the shot runner takes. */
export interface Shot {
  /** File name without .png; comparisons pair shots by it. */
  name: string;
  /** What the shot is for, in a sentence. */
  about: string;
  /** Another page than the game, by its path ('/gods-view.html'); the game when missing. */
  page?: string;
  /** On another page: what shows once it has loaded (a CSS selector). */
  ready?: string;
  /** The land the player stands in (game shots). */
  region?: string;
  /** Where they stand; the land's spawn point when missing. */
  at?: (map: RegionMap) => Spot;
  /** The game hour, 0-24 (noon when missing), and the weather (clear when missing). */
  hour?: number;
  weather?: Weather;
  /** Screen size: desktop 1280x800 (default) or a phone. */
  screen?: 'desktop' | 'phone';
  /** Things the player carries besides the Bible, for shots of the bag and what it does. */
  carry?: { item: string; qty: number }[];
  /** Skills the player knows, put on hotbar keys 1, 2 and on, for shots of the hotbar. */
  skills?: string[];
  /** World edits laid live before the page opens (a stash chest beside the player), worked out from the land and the spot. */
  edits?: (map: RegionMap, spot: Spot) => WorldEditDraft[];
  /** The spot is inside something `edits` build, so it is taken as given and not looked up on the land as it was. */
  built?: boolean;
  /** What the account's shared stash holds (docs/stash.md). */
  stash?: { item: string; qty: number }[];
  /** More characters on the player's account, by name, for shots of the character screen (docs/characters.md). */
  characters?: string[];
  /** Hide the HUD and windows, for shots of the world itself (buildings, floors). */
  hideUi?: boolean;
  /** Done after the page has settled and before the picture: open a window, click a tab. */
  open?: (page: Page) => Promise<void>;
  /** What someone looking at the picture must find in it; each is checked by eye and named in the report. */
  mustSee: string[];
}

/**
 * Fills the API log with 60 made-up requests: the shot server sends nothing
 * outside, so without them the side panel would have nothing to scroll.
 */
async function fakeApiLog(page: Page): Promise<void> {
  const at = Date.UTC(2026, 10, 26, 12, 0, 0);
  const calls = Array.from({ length: 60 }, (_, i) => ({
    id: `call-${i}`, at: at - i * 90_000, ms: 400 + ((i * 337) % 9000), method: 'POST',
    url: 'https://generativelanguage.googleapis.com/v1beta/models/x:generateContent', host: 'generativelanguage.googleapis.com',
    service: 'Gemini', kind: i % 3 ? 'chat' : 'image', model: i % 3 ? 'gemini-3.8-flash' : 'gemini-2.5-flash-image',
    purpose: i % 3 ? 'God chat' : 'Paint sanctum-shrine', status: i % 11 === 4 ? 429 : 200,
    error: i % 11 === 4 ? 'Too many requests' : undefined, requestBytes: 2048 + i * 40, responseBytes: 4096 + i * 900,
  }));
  await page.route('**/api/admin/api-log?*', (route) => route.fulfill({ json: {
    calls, matched: calls.length,
    totals: { errors: calls.filter((c) => c.status !== 200).length, ms: calls.reduce((n, c) => n + c.ms, 0), sentBytes: 300_000, receivedBytes: 2_400_000, inputTokens: 52_000, outputTokens: 9_000 },
    choices: { services: ['Gemini'], kinds: ['chat', 'image'], models: ['gemini-2.5-flash-image', 'gemini-3.8-flash'], purposes: ['God chat', 'Paint sanctum-shrine'], methods: ['POST'], statuses: [200, 429] },
    keeping: { days: 14, maxBytes: 200 * 1024 * 1024, usedBytes: 3 * 1024 * 1024, onDisk: true },
  } }));
}

/** Opens the API log side panel and scrolls it half way, to show it scrolls on its own. */
const openApiLog = async (page: Page) => {
  await fakeApiLog(page);
  await page.click('#toggle-api-log');
  await page.waitForSelector('#api-log-side .log.calls tbody tr');
  await page.evaluate(() => {
    const box = document.querySelector<HTMLElement>('#api-log-side .api-log-scroll')!;
    box.scrollTop = (box.scrollHeight - box.clientHeight) / 2;
  });
};

/** The middle of a building's floor, for shots inside it (moved to the nearest free tile if furniture stands there). */
/**
 * The shot server has no shipped-art manifest to read pictures from, so a
 * ground's checks are measured here on its game copy, and it and `painted`
 * are shown painted, as they are in the game; the page is loaded again.
 */
const showGround = async (page: Page, id: string, painted: string[]) => {
  const png = await readFile(fileURLToPath(new URL(`../../client/public/art/${id}.png`, import.meta.url)));
  const checks = await groundCheck(groundInfo(id, BIOME_KIT.find((k) => k.id === id))!, png, 'current');
  await page.route('**/api/admin/art/ground-check*', (route) => route.fulfill({ json: checks }));
  const shown = new Set([id, ...painted]);
  await page.route('**/api/admin/art/assets*', async (route) => {
    const got = (await (await route.fetch()).json()) as { assets: { id: string; status: string; thumb?: string }[] };
    await route.fulfill({ json: { ...got, assets: got.assets.map((a) => (shown.has(a.id) ? { ...a, status: 'painted', thumb: `/art/${a.id}.png` } : a)) } });
  });
  await page.reload();
  await page.waitForSelector('.asset-list button');
};

/** A walkable ground tile beside the water nearest the land's spawn, for shots of a shore. */
const byWater = (map: RegionMap): Spot => {
  let best: Spot | undefined;
  let far = Infinity;
  const at = (x: number, y: number) => map.tiles[y * map.width + x];
  for (let y = 1; y < map.height - 1; y++) {
    for (let x = 1; x < map.width - 1; x++) {
      if (at(x, y) !== Tile.Ground || ![at(x + 1, y), at(x - 1, y), at(x, y + 1), at(x, y - 1)].includes(Tile.Water)) continue;
      const d = Math.hypot(x - map.spawn.x, y - map.spawn.y);
      if (d < far) [best, far] = [{ x: x + 0.5, y: y + 0.5 }, d];
    }
  }
  if (!best) throw new Error(`There is no water in ${map.def.id}.`);
  return best;
};

const inside = (style: string, floor = 0) => (map: RegionMap): Spot => {
  const b = map.buildings.find((x) => x.style === style);
  if (!b) throw new Error(`There is no ${style} here.`);
  return { x: Math.floor(b.x + b.width / 2), y: Math.floor(b.y + b.height / 2), floor };
};

/** Standing at the top of the stairs that lead up from `lower`, on the floor above. */
const upstairs = (lower: number, nth = 0) => (map: RegionMap): Spot => {
  const way = map.stairways.filter((s) => s.lower === lower)[nth];
  if (!way) throw new Error(`There are no stairs up from floor ${lower} here.`);
  return { ...way.top, floor: way.upper };
};

/** Standing on a land's bookmark (a world editor edit), by its name. */
const bookmark = (name: string) => (map: RegionMap): Spot => {
  const b = map.bookmarks?.find((m) => m.name === name);
  if (!b) throw new Error(`There is no bookmark ${name} here.`);
  return { x: b.x, y: b.y, floor: b.floor };
};

/** Standing out of notice of the first camp leader of a kind, on open ground (its first home in a land from before camps, to compare with). */
function besideLeader(kind: string): (map: RegionMap) => Spot {
  return (map) => {
    const c = map.creatures.find((m) => m.leads && m.kind === kind) ?? map.creatures.find((m) => m.kind === kind);
    if (!c) throw new Error(`No ${kind} lives here.`);
    for (const [dx, dy] of [[5, 0], [0, 5], [-5, 0], [0, -5], [5, 3], [-5, 3], [3, 6], [-3, 6]]) {
      if (!collides(map, c.x + dx!, c.y + dy!)) return { x: c.x + dx!, y: c.y + dy! };
    }
    throw new Error(`nowhere to stand by the ${kind}`);
  };
}

/** Standing a little way from the first home of a kind of monster, to see it beside the player. */
const nearMonster = (kind: string, dx = 2) => (map: RegionMap): Spot => {
  const c = map.creatures.find((m) => m.kind === kind);
  if (!c) throw new Error(`No ${kind} lives here.`);
  return { x: Math.floor(c.x) + dx, y: Math.floor(c.y), floor: c.floor };
};

/** A stash chest on the first open spot just beside the player, in reach. */
const chestBeside = (map: RegionMap, spot: Spot): WorldEditDraft[] => {
  const x = Math.floor(spot.x);
  const y = Math.floor(spot.y);
  const at = [[1, -1], [-2, -1], [1, 1], [-2, 1], [0, -2], [-1, 1]].map(([dx, dy]) => [x + dx!, y + dy!] as [number, number])
    .find((a) => !EDIT_KINDS.stash.check(map, { kind: 'stash', at: a }, { creatures: {} }));
  if (!at) throw new Error('There is no open ground for a stash chest beside the player.');
  return [{ kind: 'stash', at }];
};

/**
 * A rounded pond of water laid over the ground and trees just east of the
 * player, for shots of a land's water where none lies near its arrival point.
 */
const pondBeside = (map: RegionMap, spot: Spot): WorldEditDraft[] => {
  const cx = Math.floor(spot.x) + 6;
  const cy = Math.floor(spot.y) - 2;
  const tiles: [number, number][] = [];
  for (let y = cy - 6; y <= cy + 6; y++) {
    for (let x = cx - 6; x <= cx + 6; x++) {
      const inPond = ((x - cx) / 5.6) ** 2 + ((y - cy) / 4.8) ** 2 <= 1;
      const here = map.tiles[y * map.width + x];
      if (inPond && (here === Tile.Ground || here === Tile.Tree)) tiles.push([x, y]);
    }
  }
  return [{ kind: 'paint', tile: 'water', tiles }];
};

/** Every shot, in the order the contact sheet shows them. */
export const SHOTS: Shot[] = [
  {
    name: 'sanctum-noon',
    about: 'Where every player arrives, in full daylight.',
    region: 'sanctum',
    mustSee: ['the player standing in the middle, whole and the right way up', 'flagstones join without seams or gaps', 'buildings stand on the ground, not floating or sunk', 'the HUD (bars, buttons) is readable and not covering the player'],
  },
  {
    name: 'sanctum-pond',
    about: "The Sanctum pond beside its meadow, by day: the shore where the dark pine-slate heath meets the large southern pond.",
    region: 'sanctum',
    hideUi: true,
    at: byWater,
    mustSee: ['dark cool slate-teal water clearly set apart from the heath by colour and darkness, so the shore reads at a glance', 'long soft currents that run on from tile to tile, with no repeating dashes or faceted triangles', 'the player readable on the meadow beside it'],
  },
  {
    name: 'sanctum-pond-night',
    about: 'The same Sanctum shore at night, a lamp at the water\'s edge: the water lit as one sheet, as the ground is.',
    region: 'sanctum',
    hideUi: true,
    hour: 23,
    at: byWater,
    // A lamp at the water's edge: its light is what picked out every tile's rim.
    edits: (_map, spot) => [{ kind: 'light', at: [Math.floor(spot.x), Math.floor(spot.y)], color: '#ffd27a', radius: 4 }],
    // The light's maps are worked out a few at a time after the page settles; wait for the water's.
    open: (page) => page.waitForFunction(() => {
      type Textures = { getTextureKeys(): string[]; get(key: string): { dataSource: unknown[] } };
      const { textures } = (window as unknown as { game: { textures: Textures } }).game;
      return textures.getTextureKeys().some((k) => k.startsWith('water-grid') && textures.get(k).dataSource.length > 0);
    }, undefined, { timeout: 300_000, polling: 1000 }).then(() => undefined),
    mustSee: ['the water reads as one surface running on from tile to tile', 'no tile outlines, bevels or pillowed rims on the water', 'the shore still set apart from the heath'],
  },
  {
    name: 'sanctum-night',
    about: 'The same spot at night: the moon, lamps and windows light the scene.',
    region: 'sanctum',
    hour: 23,
    mustSee: ['the scene is dark but the player is still readable', 'lamps light the ground around them', 'no picture glows as if it were daylight'],
  },
  {
    name: 'sanctum-dusk-rain',
    about: 'Dusk in the rain: the light grade and the weather together.',
    region: 'sanctum',
    hour: 18.5,
    weather: 'rain',
    mustSee: ['a low dusk light, greyed by the rain (weather grades the light; there is no falling rain yet)', 'names and the HUD stay readable'],
  },
  {
    name: 'sanctum-arcanum-inside',
    hideUi: true,
    about: 'Inside the Arcanum: the cutaway of a kit house.',
    region: 'sanctum',
    at: inside('sanctum-arcanum'),
    mustSee: ['near walls are cut low so the room shows', 'far walls are tall and join at the corners', 'furniture stands on the floor, inside the walls', 'the room is lit by its own lights'],
  },
  {
    name: 'sanctum-temple-inside',
    hideUi: true,
    about: 'Inside the temple: furniture where it was designed, centred in the room.',
    region: 'sanctum',
    at: inside('sanctum-temple'),
    mustSee: ['the altar and benches sit centred in the room, not slid to one side', 'no piece overlaps another', 'furniture stands on the floor, inside the walls'],
  },
  {
    name: 'sanctum-inn-inside',
    hideUi: true,
    about: 'Inside the inn: tables and benches where they were designed.',
    region: 'sanctum',
    at: inside('sanctum-inn'),
    mustSee: ['each bench stands beside its table, not under it', 'no piece overlaps another', 'furniture stands on the floor, inside the walls'],
  },
  {
    name: 'woods-noon',
    about: 'Whispering Woods at its arrival point.',
    region: 'woods',
    mustSee: ['trees stand on the ground with their trunks, not floating', 'moss ground joins without seams'],
  },
  {
    name: 'woods-pool',
    about: "The Whispering Woods pool beside its moss, by day: a pond laid just east of the arrival point, so the water picture shows over many tiles.",
    region: 'woods',
    hideUi: true,
    edits: pondBeside,
    mustSee: ['dark cool slate-teal water clearly set apart from the moss by colour, so the shore reads at a glance', 'long soft currents that run on from tile to tile, with no repeating dashes or a grid', 'the player readable on the moss beside it'],
  },
  {
    name: 'woods-camp-leader',
    about: 'A far camp led by an Elder Bark Golem (champions.ts), its wolves about it',
    region: 'woods',
    at: besideLeader('bark-golem'),
    mustSee: ['an Elder Bark Golem, its name in gold, taller than the player', 'the Thorn Wolves of its camp close by', 'nobody standing inside anybody else'],
  },
  {
    name: 'woods-fog',
    about: 'Whispering Woods in fog.',
    region: 'woods',
    hour: 9,
    weather: 'fog',
    mustSee: ['a paler, greyer light than woods-noon', 'the player stays readable'],
  },
  {
    name: 'shore-noon',
    about: 'Sunlit Shore: sand, sea and their edge.',
    region: 'shore',
    mustSee: ['sand and sea meet in a clean edge', 'the player stands on sand, not in the sea'],
  },
  {
    name: 'shore-galleon-deck',
    hideUi: true,
    about: "On the open weather deck of the Sunken Galleon (wish #273): its deck planks under the crew and the player.",
    region: 'shore',
    at: inside('shore-sunken-galleon'),
    mustSee: ['the deck planks read as a calm floor, quieter than the people and props on them', 'no seams or repeating blocks between deck tiles'],
  },
  {
    name: 'shore-sea-cave-loft',
    hideUi: true,
    about: "One floor up in the sea cave: only this floor's walls and people show.",
    region: 'shore',
    at: upstairs(0),
    mustSee: ['the floor the player is on is drawn; the land outside is hidden or dimmed', 'walls of other floors are not drawn'],
  },
  {
    name: 'woods-cave-wall-looks',
    hideUi: true,
    about: "The Whispering Woods cave's south wall from outside, with four wall tiles each side of the doorway given looks of their own (W2): grey castle stone on the left, the inn's walls on the right.",
    region: 'woods',
    at: () => ({ x: 66.5, y: 184 }),
    open: async (page) => {
      // Laid live through the editor's API, as a published change would be.
      const tiles = (xs: number[]) => xs.map((x) => ({ kind: 'wall-look', at: [x, 181] }));
      const edits = [...tiles([62, 63, 64, 65]).map((e) => ({ ...e, style: 'woods-castle' })), ...tiles([68, 69, 70, 71]).map((e) => ({ ...e, style: 'sanctum-inn' }))];
      await page.evaluate(async (body) => {
        const token = localStorage.getItem('co-mmo.token');
        const res = await fetch('/api/world-edits', { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });
        if (!res.ok) throw new Error(await res.text());
      }, { region: 'woods', edits, live: true });
      // The land is laid out again and every screen in it welcomed afresh.
      await page.waitForTimeout(3000);
    },
    mustSee: ['the cave seen closed from a few tiles away: its wall left of the doorway in green-grey castle stone for four tiles, right of it in the pale inn wall for four tiles', 'the rest of the cave wall in its own dark rock', 'no gaps where the looks meet, only the change of texture'],
  },
  {
    name: 'desert-talk',
    about: 'Talking to the Cactus Elder: the talk window bottom right with numbered choices.',
    region: 'desert',
    at: (map) => {
      const n = map.npcs.find((x) => x.id === 'cactus-elder');
      if (!n) throw new Error('The Cactus Elder is not in the desert.');
      return { x: Math.floor(n.x) + 1, y: Math.floor(n.y) + 1 };
    },
    open: async (page) => {
      await page.keyboard.press('e');
      await page.waitForSelector('#dialogue:not([hidden]) .choices');
    },
    mustSee: ['the talk window bottom right in the dark brass frame, clear of the chat and the mini map', 'the Elder in a framed portrait, the name in carved capitals with who they are under it, what they say in quotes', 'numbered choices: their questions with New dots and the tale with its count, the quest with a Quest tag, then Goodbye on Esc', 'a diamond before the Cactus Elder name over their head'],
  },
  {
    name: 'desert-talk-offer',
    about: "The Cactus Elder's quest, picked from the choices: the offer, its reward, Accept and Not now.",
    region: 'desert',
    at: (map) => {
      const n = map.npcs.find((x) => x.id === 'cactus-elder');
      if (!n) throw new Error('The Cactus Elder is not in the desert.');
      return { x: Math.floor(n.x) + 1, y: Math.floor(n.y) + 1 };
    },
    open: async (page) => {
      await page.keyboard.press('e');
      await page.waitForSelector('#dialogue:not([hidden]) .choices');
      await page.click('#dialogue .choices button:has-text("The Golden Swarm")');
      await page.waitForSelector('#dialogue .note');
    },
    mustSee: ['the offer in the Elder\'s words, the reward in a cyan line', 'two choices: I will do it (Accept) and Not now'],
  },
  {
    name: 'desert-talk-tale',
    about: "Asking the Cactus Elder how the Sun King fell: the answer, the tale's line and the follow-up it opens.",
    region: 'desert',
    at: (map) => {
      const n = map.npcs.find((x) => x.id === 'cactus-elder');
      if (!n) throw new Error('The Cactus Elder is not in the desert.');
      return { x: Math.floor(n.x) + 1, y: Math.floor(n.y) + 1 };
    },
    open: async (page) => {
      await page.keyboard.press('e');
      await page.waitForSelector('#dialogue:not([hidden]) .choices');
      await page.click('#dialogue .choices button:has-text("How did the Sun King fall?")');
      await page.waitForSelector('#dialogue .note');
    },
    mustSee: ["the Elder's answer about the Sun King in quotes, the cyan line saying it is a telling of The Sun King's Wish and who knows more", 'the follow-up "Who lies in the tomb now?" first with a New dot, the heard question muted'],
  },
  {
    name: 'desert-bible-tales',
    about: "The Bible's Tales Heard chapter after asking the Cactus Elder who they are and how the Sun King fell.",
    region: 'desert',
    at: (map) => {
      const n = map.npcs.find((x) => x.id === 'cactus-elder');
      if (!n) throw new Error('The Cactus Elder is not in the desert.');
      return { x: Math.floor(n.x) + 1, y: Math.floor(n.y) + 1 };
    },
    open: async (page) => {
      await page.keyboard.press('e');
      await page.waitForSelector('#dialogue:not([hidden]) .choices');
      await page.click('#dialogue .choices button:has-text("How did the Sun King fall?")');
      await page.waitForSelector('#dialogue .note');
      await page.click('#dialogue .choices button:has-text("Who are you, Elder?")');
      await page.waitForTimeout(300);
      await page.keyboard.press('Escape');
      await page.keyboard.press('b');
      await page.click('#bible [data-chapter="tales"]');
      await page.waitForSelector('#bible blockquote');
    },
    mustSee: ["Tales Heard in the Bible's chapter list", "The Sun King's Wish with '1 of 3 heard', the Elder's words as a quote signed Cactus Elder, The Oasis, Mirage Desert", 'the other tales greyed as not yet heard', "Other Things Said holding the Elder's answer about who they are"],
  },
  {
    name: 'sanctum-bible-monsters',
    about: "The Bible's Monsters and Their Camps chapter (client bible/monsters.ts).",
    region: 'sanctum',
    open: async (page) => {
      await page.keyboard.press('b');
      await page.click('#bible [data-chapter="monsters"]');
      await page.waitForSelector('#bible td:has-text("Walking Mushroom")');
    },
    mustSee: ['Monsters and Their Camps in the chapter list', 'how shooters, menders, ambushers, Elders and leaders fight', 'nothing cut off at the edge of the page'],
  },
  {
    name: 'desert-noon',
    about: 'Mirage Desert in bright sun.',
    region: 'desert',
    mustSee: ['dunes in three close shades, no stray rocks in the ground texture', 'cacti and ruins sit on the sand'],
  },
  {
    name: 'desert-tomb-inside',
    hideUi: true,
    about: 'Inside the Tomb of the Sun King: four canopic jars, each pair turned to face the aisle.',
    region: 'desert',
    at: inside('desert-tomb'),
    mustSee: ['the falcon and jackal jars at the left face right, the cat and hound jars at the right face left', 'each jar stands on one tile of its own', 'no piece overlaps another'],
  },
  {
    name: 'desert-sandstorm',
    about: 'Mirage Desert in a sandstorm.',
    region: 'desert',
    hour: 15,
    weather: 'sandstorm',
    mustSee: ['a warm, dusty light, more orange than desert-noon', 'cacti and the player stay readable'],
  },
  {
    name: 'frostpeak-snow',
    about: 'Frostpeak in falling snow.',
    region: 'frostpeak',
    weather: 'snow',
    mustSee: ['a cold, pale light', 'houses and cliffs stand on the ground'],
  },
  {
    name: 'frostpeak-water',
    about: "Frostpeak's water beside its ground, by day: the shore where the cold slate meets the dark glacial water.",
    region: 'frostpeak',
    at: byWater,
    mustSee: ['dark, calm water clearly darker than the grey ground, so the shore reads at a glance', 'no bright shards or glints on the water', 'the player readable on the ground beside it'],
  },
  {
    name: 'frostpeak-upstairs',
    hideUi: true,
    about: 'A Frostpeak terrace one floor up: open rims, parapets and cliff skirts.',
    region: 'frostpeak',
    at: upstairs(0),
    mustSee: ['the terrace edge has a low parapet and a cliff skirt below it', 'nothing from the floor below pokes through'],
  },
  {
    name: 'frostpeak-sunken-drafts',
    hideUi: true,
    about: 'One floor down in the Sunken Drafts mine under Frostpeak: its slate floor under the player.',
    region: 'frostpeak',
    at: () => ({ x: 44, y: 87, floor: -1 }),
    mustSee: ['the floor reads as flat cracked slate, calm and quieter than the player', 'no blocks with sides and no repeating pattern between floor tiles'],
  },
  {
    name: 'mushroom-hollow-noon',
    about: 'Mushroom Hollow at its arrival point.',
    region: 'mushroom-hollow',
    mustSee: ['mushrooms and ground are painted, not blank or magenta'],
  },
  {
    name: 'sanctum-readied-skill',
    about: 'A skill readied with Shift and its number, waiting for the next Space.',
    region: 'sanctum',
    skills: ['shield-bash', 'lunge'],
    open: async (page) => {
      await page.waitForSelector('#abilities button:not(.empty)');
      await page.keyboard.press('Shift+Digit1');
      await page.waitForSelector('#abilities button.readied');
    },
    mustSee: ['the first hotbar button is ringed as readied, the others are not', 'nothing was cast: no skill effect on the player'],
  },
  {
    name: 'sanctum-bag',
    about: 'The bag open over the game.',
    region: 'sanctum',
    open: async (page) => {
      await page.keyboard.press('i');
      await page.waitForSelector('#inventory:not([hidden])');
    },
    mustSee: ['the bag window is whole on screen, its slots and words readable', 'the player stands in the doll with worn slots down both sides and the Bag slot marked', 'all 20 cells drawn, five across, empty ones dashed'],
  },
  {
    name: 'sanctum-crafting',
    about: 'The Crafting book (C): craft skills, filters, the recipe list and the picked recipe.',
    region: 'sanctum',
    carry: [{ item: 'tool-woodcarving-1', qty: 1 }, { item: 'oak-branch', qty: 3 }, { item: 'wolf-pelt', qty: 3 }, { item: 'iron-ore', qty: 1 }],
    open: async (page) => {
      await page.keyboard.press('c');
      await page.waitForSelector('#crafting:not([hidden]) .recipe');
    },
    mustSee: ['the book is whole on screen: crafts on the left, filter chips on top, the list in the middle, the picked recipe on the right', 'every craft shows its level out of its cap, a bar and its tool or a red "No" line', 'the Oak Practice Sword has a green dot and sits first; its Make button is lit', 'tool chips for tools not carried are dashed'],
  },
  {
    name: 'sanctum-crafting-tool',
    about: 'A recipe whose tool is missing: the book says what stops you and where to get the tool.',
    region: 'sanctum',
    open: async (page) => {
      await page.keyboard.press('c');
      await page.click('#crafting [data-pick="pelt-cloak"]');
      await page.waitForSelector('#crafting .sources');
    },
    mustSee: ['the Thorn Pelt Cloak is picked in the list', 'What stops you lists the level, the skinning knife and the pelts', 'under the pelts it says they are dropped by Thorn Wolves, and the recipe gives its likely quality and practice', 'Where to get a skinning knife names Ysolde in Frostpeak with a price, and the smiths\' recipe'],
  },
  {
    name: 'sanctum-crafting-making',
    about: 'Making things takes five seconds each: the book and the line above the keys show how far along, with Stop.',
    region: 'sanctum',
    carry: [{ item: 'tool-woodcarving-1', qty: 1 }, { item: 'oak-branch', qty: 9 }],
    open: async (page) => {
      await page.keyboard.press('c');
      await page.click('#crafting [data-make-all="oak-sword"]');
      await page.waitForSelector('#making:not([hidden])');
    },
    mustSee: ['the Oak Practice Sword\'s details say "Making · 0 made so far" with a bar and Stop', 'a line above the keys says "Making Oak Practice Sword", with a bar and Stop', 'the axe is in the player\'s hand'],
  },
  {
    name: 'sanctum-crafting-track',
    about: 'From the bag, "What can I make with this?" opens the book on a material; a tracked recipe shows in the quest list.',
    region: 'sanctum',
    carry: [{ item: 'wolf-pelt', qty: 2 }],
    open: async (page) => {
      await page.keyboard.press('i');
      await page.click('#inventory .bag-grid [data-item="wolf-pelt"]', { button: 'right' });
      await page.click('#item-menu button:has-text("What can I make with this?")');
      await page.waitForSelector('#crafting:not([hidden]) .recipe');
      await page.click('#crafting [data-track]');
      await page.keyboard.press('Escape');
      await page.waitForSelector('#quests li.tracked');
    },
    mustSee: ['the quest list on the right has a "Make ..." row with Thorn Wolf Pelt counted as 2 of what it needs', 'no window is left open over the game'],
  },
  {
    name: 'phone-crafting',
    about: 'The Crafting book on a phone, with a recipe picked: its details cover the list, with a way back.',
    region: 'sanctum',
    screen: 'phone',
    carry: [{ item: 'tool-woodcarving-1', qty: 1 }, { item: 'oak-branch', qty: 3 }],
    open: async (page) => {
      await page.keyboard.press('c');
      await page.click('#crafting [data-pick="oak-sword"]');
      await page.waitForSelector('#crafting.picked');
    },
    mustSee: ['the book fills the phone screen with no sideways scrolling', 'the crafts are a strip across the top', 'the Oak Practice Sword\'s details show with a "Back to the list" button and a lit Make'],
  },
  {
    name: 'sanctum-bag-menu',
    about: 'The item menu, opened with a right-click on a carried thing.',
    region: 'sanctum',
    open: async (page) => {
      await page.keyboard.press('i');
      await page.click('#inventory .bag-grid [data-index="0"]', { button: 'right' });
      await page.waitForSelector('#item-menu:not([hidden])');
    },
    mustSee: ['the menu stands beside the cell with the thing\'s name and its actions', 'no item card covers the menu'],
  },
  {
    name: 'sanctum-belt',
    about: 'The belt pouch above the ability bar: two tonic stacks moved onto Q and R from the item menu, F left empty (docs/inventory.md, The belt).',
    region: 'sanctum',
    carry: [{ item: 'tonic', qty: 5 }, { item: 'gloam-cordial', qty: 2 }],
    open: async (page) => {
      await page.keyboard.press('i');
      for (const [item, key] of [['tonic', 'Q'], ['gloam-cordial', 'R']] as const) {
        await page.click(`#inventory .bag-grid [data-item="${item}"]`, { button: 'right' });
        await page.click(`#item-menu button:text-is("Put on belt key ${key}")`);
        await page.waitForSelector(`#belt [data-belt="${key === 'Q' ? 0 : 1}"] img`);
      }
      await page.keyboard.press('Escape');
      await page.waitForSelector('#inventory[hidden]', { state: 'attached' });
    },
    mustSee: ['three belt cells above the ability bar: Q with the Tonic and 5, R with the Gloam Cordial and 2, F empty and dashed', 'the belt does not cover the ability bar or the keys strip'],
  },
  {
    name: 'sanctum-pile',
    about: 'Shells dropped from the bag, lying as a pile anyone may take.',
    region: 'sanctum',
    carry: [{ item: 'wooden-sword', qty: 1 }, { item: 'crab-shell', qty: 5 }],
    open: async (page) => {
      await page.keyboard.press('i');
      await page.click('#inventory .bag-grid [data-item="crab-shell"]', { button: 'right' });
      await page.click('#item-menu button:has-text("Drop all 5")');
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => document.querySelector('#chat-log')?.textContent?.includes('Anyone may take it'));
    },
    mustSee: ['a small shell picture stands at the player\'s feet with the name "Dropped Crab Shell (E for loot)"', 'the chat says anyone may take it for ten minutes'],
  },
  {
    name: 'woods-bag-risk',
    about: 'The bag outside a safe area: the "If you fall here" line names what a death costs.',
    region: 'woods',
    at: (map) => ({ x: map.spawn.x + 12, y: map.spawn.y }),
    carry: [{ item: 'gold', qty: 340 }],
    open: async (page) => {
      await page.keyboard.press('i');
      await page.waitForSelector('#inventory .risk-line:not(.safe)');
    },
    mustSee: ['a red line at the top of the bag: the XP and all 340 gold lost, and the 15% chances', 'a Why? link at its end'],
  },
  {
    name: 'shore-shop-docked',
    about: "Marina's shop open with the bag docked beside it, after one shell was Shift-clicked across.",
    region: 'shore',
    at: (map) => {
      const n = map.npcs.find((x) => x.id === 'marina');
      if (!n) throw new Error('Marina is not on the shore.');
      return { x: Math.floor(n.x) + 1, y: Math.floor(n.y) };
    },
    carry: [{ item: 'crab-shell', qty: 4 }, { item: 'gold', qty: 30 }],
    open: async (page) => {
      await page.keyboard.press('e');
      // The old window had a Trade button; the new one a numbered choice (comparisons run this on main too).
      await page.click('#dialogue [data-shop], #dialogue .choices button:has-text("Show me your wares.")');
      await page.waitForSelector('#shop:not([hidden])');
      await page.waitForSelector('#inventory:not([hidden])');
      // Shift-click sells one shell across.
      await page.click('#inventory [data-item="crab-shell"]', { modifiers: ['Shift'] });
      await page.waitForSelector('#inventory [data-item="crab-shell"] .qty:text("3")');
    },
    mustSee: ['the bag on the left and the shop on the right, side by side, neither covering the other', 'three shells left in the bag after one was Shift-clicked across, and more gold'],
  },
  {
    name: 'sanctum-bag-phone',
    about: 'The bag on a phone-sized screen: the doll above the grid.',
    region: 'sanctum',
    screen: 'phone',
    open: async (page) => {
      await page.keyboard.press('i');
      await page.waitForSelector('#inventory:not([hidden])');
    },
    mustSee: ['the doll sits above the grid', 'nothing runs off the screen sideways'],
  },
  {
    name: 'sanctum-bag-card',
    about: 'The item card beside a carried thing in the bag.',
    region: 'sanctum',
    open: async (page) => {
      await page.keyboard.press('i');
      await page.hover('#inventory [data-card]');
      await page.waitForSelector('#item-card:not([hidden])');
    },
    mustSee: ['the card stands beside the slot, not over it, and inside the screen', 'its name, kind and description are readable'],
  },
  {
    name: 'sanctum-phone',
    about: 'The game on a phone-sized screen.',
    region: 'sanctum',
    screen: 'phone',
    mustSee: ['the player is on screen', 'HUD parts do not overlap each other or run off the edge'],
  },
  {
    name: 'character-screen',
    about: 'The character screen after sign-in, for an account with three characters.',
    page: '/',
    ready: '.panel .characters',
    characters: ['Ilya', 'Petra'],
    mustSee: ['the title Your characters and a line saying each has their own Favor and things', 'three lines: Owner (played last), Ilya and Petra, each with level, people and Calling, the land and Play and Delete buttons', 'a New character button under the list'],
  },
  {
    name: 'character-new',
    about: 'Making a new character from the character screen.',
    page: '/',
    ready: '.panel .characters',
    characters: ['Ilya'],
    open: async (page) => {
      await page.click('#new-character');
      await page.waitForSelector('#character-form');
    },
    mustSee: ['the title New character', 'a name box, the people and Calling choosers and a box for how they look', 'Make this character and Back to your characters buttons'],
  },
  {
    name: 'sanctum-account',
    about: 'The Account window in the Sanctum, with Switch character.',
    region: 'sanctum',
    open: async (page) => {
      await page.click('#account-button');
      await page.waitForSelector('#switch-character');
    },
    mustSee: ['the Account window with Your look, then Characters with a Switch character button, then Signing in', 'nothing in the window cut off or overlapping'],
  },
  {
    name: 'sanctum-stash',
    about: 'The shared stash opened by a stash chest in the Sanctum, docked beside the bag.',
    region: 'sanctum',
    edits: chestBeside,
    stash: [{ item: 'gold', qty: 120 }, { item: 'tonic', qty: 4 }, { item: 'goat-horn', qty: 2 }],
    carry: [{ item: 'tonic', qty: 2 }],
    open: async (page) => {
      await page.keyboard.press('e');
      await page.waitForSelector('#stash:not([hidden])');
    },
    mustSee: ['the bag on the left and the Shared stash window on the right, side by side', 'the stash header says 3 of 40 slots', 'gold, tonics and goat horns in the stash with their counts', 'a line saying every character on the account opens this stash'],
  },
  {
    name: 'gods-view',
    about: "God's View as the Owner first sees it.",
    page: '/gods-view.html',
    ready: 'nav [data-tab]',
    mustSee: ['tabs along the top, the first tab filled in', 'no error text'],
  },
  {
    name: 'gods-view-sky',
    about: "God's View Sky tab: day length presets, the night share, the 24-hour strip, weather odds per land and the event tools.",
    page: '/gods-view.html#sky',
    ready: '#sky-form',
    mustSee: ['a strip showing night, dawn, day, dusk and night again with a mark for now', 'day length buttons from 1 h to 24 h and Follow the real day', 'a table of weather odds by land with sliders', 'Set the hour now and Change the weather in a land now', 'nothing cut off or overlapping'],
  },
  {
    name: 'gods-view-monsters',
    about: "God's View Monsters tab: every kind of monster with its size and loot, one size form open.",
    page: '/gods-view.html',
    ready: 'nav [data-tab]',
    open: async (page) => {
      await page.click('nav [data-tab="loot"]');
      await page.waitForSelector('section.loot');
      await page.click('section.loot details:first-of-type summary');
    },
    mustSee: ['the tab is called Monsters', 'each monster card shows its level and its size', 'the first card\'s size form is open: a Size list with its height in px, which size is its own, and the other monsters of the same size'],
  },
  {
    name: 'woods-monsters',
    about: 'Walking mushrooms (small, harmless) beside the player in Whispering Woods, to check monsters stand their size.',
    region: 'woods',
    at: nearMonster('walking-mushroom'),
    mustSee: ['the walking mushrooms stand about two thirds of the player\'s height (112 against 168 px before the camera shrinks them)', 'their feet stand on the ground'],
  },
  {
    name: 'gather-spot-hover',
    about: 'A gathering spot in the Sanctum hovered: it says it is ready to gather. Its state pictures (Picked, Growing) are not painted, so it shows its Ready picture.',
    region: 'sanctum',
    // One tile west of the first spot, so it stands just right of the player.
    at: (map) => ({ x: map.spots[0]!.x - 0.5, y: map.spots[0]!.y + 0.5 }),
    open: async (page) => {
      // The spot's tile is one tile east (80, 40 world px) of us at zoom 0.6; aim a little up its picture.
      await page.mouse.move(640 + 48, 400 + 24 - 20);
      await page.waitForTimeout(400);
    },
    mustSee: ['a gathering spot just right of the player, with a label above it naming it and saying "Ready to gather"'],
  },
  {
    name: 'art-studio',
    about: 'The AI Art Studio, where the Owner reviews and paints pictures.',
    page: '/art-studio.html',
    ready: '.asset-list button',
    mustSee: ['pictures load (no broken image icons)', 'buttons and labels are readable', 'workspaces along the top, assets docked left, the Inspector right, the painting strip along the bottom'],
  },
  {
    name: 'art-studio-building-pieces',
    about: "The AI Art Studio's Building pieces page: each look's houses cut into reusable flat pieces, with the sheet they are built from.",
    page: '/art-studio.html#art/pieces',
    ready: '.piece-sheet',
    open: async (page) => {
      // The sheets load lazily and the paint lists push the last ones off screen: bring each into view once.
      for (const sheet of await page.locator('.piece-look > a .piece-sheet').all()) await sheet.scrollIntoViewIfNeeded();
      await page.waitForFunction(() => [...document.querySelectorAll<HTMLImageElement>('.piece-look > a .piece-sheet')].every((i) => i.complete && i.naturalWidth > 0));
      await page.evaluate(() => document.querySelector('.piece-sheet')?.closest('section, .panel, main')?.scrollTo(0, 0));
      await page.evaluate(() => window.scrollTo(0, 0));
    },
    mustSee: ['a card per look with its name and a line saying how many places its pieces fill', 'each card shows a sheet of wall, roof, post and floor pieces on a dark background, none broken', 'cards of baked looks list the houses to paint in order, each with a Paint button per view'],
  },
  {
    name: 'art-studio-tile-pieces',
    about: "The first look's pieces for buildings drawn tile by tile, unfolded on the Building pieces page.",
    page: '/art-studio.html#art/pieces',
    ready: '.piece-tiles',
    open: async (page) => {
      await page.locator('.piece-tiles summary').first().click();
      await page.waitForFunction(() => (document.querySelector<HTMLImageElement>('.piece-tiles[open] .piece-sheet')?.naturalWidth ?? 0) > 0);
      await page.evaluate(() => document.querySelector('.piece-tiles')?.scrollIntoView({ block: 'start' }));
    },
    mustSee: ['a line saying how many pieces there are, and a note that they follow the houses\' paint', 'one sheet with towers and domes first, then single tiles of wall, roof and corners, in the look\'s own colours'],
  },
  {
    name: 'art-studio-picked',
    about: 'The AI Art Studio with a set piece picked in the asset browser.',
    page: '/art-studio.html',
    ready: '.asset-list button',
    open: async (page) => {
      await page.click('.asset-chips [data-group="pieces"]');
      await page.fill('.dock-left input[name=search]', 'shrine');
      await page.click('.asset-list button[data-asset="sanctum-shrine"]');
      await page.waitForSelector('.dock-right .props');
    },
    mustSee: ['the shrine row is marked in the list', 'the Inspector shows its picture and a property table with a 2 × 1 footprint'],
  },
  {
    name: 'art-studio-size',
    about: "The AI Art Studio with the Thorn Wolf picked: the Inspector's Size section, where every monster of a kind, or each person on their own, is made taller or smaller.",
    page: '/art-studio.html',
    ready: '.asset-list button',
    open: async (page) => {
      await page.click('.asset-chips [data-group="monsters"]');
      await page.fill('.dock-left input[name=search]', 'thorn wolf');
      await page.click('.asset-list button[data-asset="woods-thorn-wolf"]');
      await page.waitForSelector('.dock-right .size-panel select');
      await page.evaluate(() => document.querySelector('.size-panel')?.scrollIntoView({ block: 'center' }));
    },
    mustSee: ['the Inspector shows the Thorn Wolf', 'a Size section with a Thorn Wolf picker on "Medium (a player’s height), 168 px (its own)" and a Save size button', 'words saying every monster of this kind stands this tall'],
  },
  {
    name: 'art-studio-size-people',
    about: "The AI Art Studio with the pilgrim picture picked: the Inspector's Size section lists each person drawn with it, each with a height of their own.",
    page: '/art-studio.html',
    ready: '.asset-list button',
    open: async (page) => {
      await page.click('.asset-chips [data-group="characters"]');
      await page.fill('.dock-left input[name=search]', 'pilgrim');
      await page.click('.asset-list button[data-asset="sanctum-pilgrim"]');
      await page.waitForSelector('.dock-right .size-panel [data-npc="sister-amala"]');
      await page.evaluate(() => document.querySelector('.size-panel')?.scrollIntoView({ block: 'start' }));
    },
    mustSee: ['a Size section naming each pilgrim (Sister Amala, Brother Paul and the others) on their own row', 'each picker on "As painted (not chosen yet)" with a Save size button', "words saying players always stand a player's height"],
  },
  {
    name: 'art-studio-review-tiles',
    about: "The paint review for the Bramble cottage's herb rack, with 3 × 1 tiles picked for its footprint guide in place of its own 2 × 1.",
    page: '/art-studio.html',
    ready: '.asset-list button',
    open: async (page) => {
      await page.click('.asset-chips [data-group="pieces"]');
      await page.fill('.dock-left input[name=search]', 'herb rack');
      await page.click('.asset-list button[data-asset="bramble-cottage-furniture-herb-rack"]');
      // The shot server has no image model, so the review is answered as the server shapes it, with the real guide and words for the tiles asked.
      await page.route('**/api/admin/art/review', async (route) => {
        const asked = route.request().postDataJSON() as { tiles?: Footprint };
        const shown = asked.tiles ?? { width: 2, height: 1 };
        const guide = `data:image/png;base64,${(await footprintGuide(shown)).toString('base64')}`;
        const prompt = ['Subject: the herb rack inside Bramble Cottage: a wooden drying rack hung with bundles of herbs and flowers.', footprintWords(shown)].join('\n');
        await route.fulfill({ json: {
          title: 'Paint herb rack again', estimateUsd: 0.039, fingerprint: `shot-${shown.width}x${shown.height}`,
          parts: [{ name: 'herb rack', recipe: { at: 0, steps: [{ label: 'herb rack', media: 'picture', provider: 'gemini', model: 'gemini-3.1-flash-image', prompt, pictures: [{ name: GUIDE_LABEL, url: guide }], settings: ['1:1', '1K'], usd: 0.039 }] } }],
          tiles: { shown, footprint: { width: 2, height: 1 } },
        } });
      });
      await page.click('.dock-right [data-art-review]');
      await page.waitForSelector('form.review-tiles');
      await page.fill('form.review-tiles input[name=width]', '3');
      await page.click('form.review-tiles button[type=submit]');
      await page.waitForFunction(() => document.querySelector('form.review-tiles')?.textContent?.includes('3 × 1 tiles, not its own'));
    },
    mustSee: ['the review dialog for the herb rack', 'a tile picker saying the guide shows 3 × 1 tiles, not its own 2 × 1, with a button back to its own footprint', 'the prompt names 3 tiles and the last picture sent is the footprint guide'],
  },
  {
    name: 'art-studio-review-references',
    hideUi: true,
    about: "The paint review for the sea cave rock face with its references changed: warnings on a reference the game never shows and on an earlier version.",
    page: '/art-studio.html',
    ready: '.asset-list button',
    open: async (page) => {
      await page.fill('.dock-left input[name=search]', 'rock face');
      await page.click('.asset-list button[data-asset="sea-cave-rock-face"]');
      // The shot server has no image model, so the review is answered as the server shapes it (reference-choice.ts).
      await page.route('**/api/admin/art/review', (route) => route.fulfill({ json: {
        title: 'Paint Sea cave rock face again', estimateUsd: 0.039, fingerprint: 'shot-refs',
        parts: [{ name: 'Sea cave rock face', recipe: { at: 0, steps: [{ label: 'Sea cave rock face', media: 'picture', provider: 'gemini', model: 'gemini-3.1-flash-image', prompt: 'Subject: Sea cave rock face (tile).', pictures: [], settings: ['1:1', '1K'], usd: 0.039 }] } }],
        references: [
          { id: 'sea-cave-wall', assetId: 'sea-cave-wall', versionId: 'current', name: 'Sea cave rock', url: '/art/sea-cave-wall.png' },
          { id: 'sea-cave-floor@v1', assetId: 'sea-cave-floor', versionId: 'v1', name: 'Sea cave floor (v1)', url: '/art/sea-cave-floor.png', warning: 'This is an earlier version. The game shows the current one.' },
          { id: 'shore-sunken-galleon-floor', assetId: 'shore-sunken-galleon-floor', versionId: 'current', name: 'The Sunken Galleon floor', url: '/art/shore-sunken-galleon-floor.png', warning: 'The game never shows this picture: The Sunken Galleon is drawn with galleon-deck instead.' },
        ],
      } }));
      await page.click('.dock-right [data-art-review]');
      await page.waitForSelector('.review-references .ref-warning');
    },
    mustSee: ['the review dialog lists three reference pictures', 'the second and third say why the game does not show them'],
  },
  {
    name: 'art-studio-references',
    about: "The Inspector's Reference pictures for the sea cave rock face, with the Sunken Galleon's floor added but not saved yet.",
    page: '/art-studio.html',
    ready: '.asset-list button',
    open: async (page) => {
      await page.fill('.dock-left input[name=search]', 'rock face');
      await page.click('.asset-list button[data-asset="sea-cave-rock-face"]');
      await page.waitForSelector('.refs-panel .refs-list');
      await page.selectOption('.refs-panel .refs-add', 'shore-sunken-galleon-floor');
      await page.waitForSelector('.refs-panel [data-refs-save]');
      await page.locator('.refs-panel').scrollIntoViewIfNeeded();
    },
    mustSee: ['a Reference pictures section in the Inspector listing the sea cave rock, floor, planks and rock face, then the Sunken Galleon floor', 'the galleon floor says the game never shows it, drawn with galleon-deck instead', 'a note that it is not saved yet, with Save as its defaults and Undo changes buttons'],
  },
  {
    name: 'art-studio-ground-checks',
    about: "The Inspector's Ground checks for the woods cave floor, a building floor whose edges do not meet when it repeats.",
    page: '/art-studio.html',
    ready: '.asset-list button',
    open: async (page) => {
      await showGround(page, 'woods-cave-floor', []);
      await page.fill('.dock-left input[name=search]', 'woods cave floor');
      await page.click('.asset-list button[data-asset="woods-cave-floor"]');
      await page.waitForSelector('.ground-panel .try-verdict');
      await page.locator('.ground-panel .try-verdict').scrollIntoViewIfNeeded();
    },
    mustSee: ['a Ground checks section in the Inspector with a tick or cross on each check and what it measured', 'Edges meet fails with a tip on what to change', 'under the checks, Keep, Close and Wrong buttons for a verdict and a box for one word on why'],
  },
  {
    name: 'art-studio-pick-of-three',
    about: 'A pick of three for the woods pool under its Ground checks: three tries side by side, each with what failed and a button to pick it, then the verdict buttons.',
    page: '/art-studio.html',
    ready: '.asset-list button',
    open: async (page) => {
      await showGround(page, 'woods-pool', []);
      // Three tries of one pick of three, as the try log answers (art-studio/try-log.ts); pictures the game ships stand in for them.
      const tries = [
        { id: 'c', at: Date.UTC(2026, 11, 7, 20, 12), failed: [], shown: true, batch: 'b', url: '/art/woods-pool.webp' },
        { id: 'b', at: Date.UTC(2026, 11, 7, 20, 11), failed: ['water'], shown: false, batch: 'b', url: '/art/sanctum-pond.webp' },
        { id: 'a', at: Date.UTC(2026, 11, 7, 20, 10), failed: ['spread', 'grain'], shown: false, batch: 'b', url: '/art/shore-sea.webp' },
      ];
      await page.route('**/api/admin/art/tries*', (route) => route.fulfill({ json: { tries } }));
      await page.fill('.dock-left input[name=search]', 'pool');
      await page.click('.asset-list button[data-asset="woods-pool"]');
      await page.waitForSelector('.ground-panel .try-pick img');
      await page.locator('.ground-panel .try-verdict').scrollIntoViewIfNeeded();
      await page.waitForFunction(() => [...document.images].every((i) => i.complete));
    },
    mustSee: ['a heading Pick the best of three over three water pictures side by side', 'under each: Try 1, 2 or 3, what it fails or that it passes every check, and a Pick button', 'Try 3 says shown now', 'the Keep, Close and Wrong verdict buttons below'],
  },
  {
    name: 'art-studio-verdict-limits',
    about: "What the Owner's verdicts say about the free checks' limits, opened under the woods pool's verdict buttons.",
    page: '/art-studio.html',
    ready: '.asset-list button',
    open: async (page) => {
      await showGround(page, 'woods-pool', []);
      // The verdicts as the try log would hold them (art-studio/quality-tune.ts reads them); here kept water is calm and busy water was turned down.
      const tries = [2, 3, 4, 5, 6, 9, 10, 11, 12, 13].map((spread, i) => ({ id: String(i), asset: 'woods-pool', at: i, kind: 'water', measures: { spread }, failed: [], verdict: i < 5 ? 'keep' : 'wrong' }));
      const { tuneLimits } = await import('../src/art-studio/quality-tune.ts');
      await page.route('**/api/admin/art/quality-tune*', (route) => route.fulfill({ json: { tries: tries.length, limits: tuneLimits(tries as never) } }));
      await page.fill('.dock-left input[name=search]', 'pool');
      await page.click('.asset-list button[data-asset="woods-pool"]');
      await page.click('.ground-panel .try-tune summary');
      await page.waitForSelector('.try-tune .try-list');
      await page.locator('.ground-panel .try-tune').scrollIntoViewIfNeeded();
    },
    mustSee: ['an open section What your verdicts say about the limits', 'Big contrast at most 14 with a suggestion to try 7.5 and why', 'the other checks saying there are not enough verdicts yet'],
  },
  {
    name: 'art-studio-ground-repeat',
    about: "The Ground checks' repeat preview opened large: the woods path laid tile after tile as players see it, with a band of woods moss and a pool.",
    page: '/art-studio.html',
    ready: '.asset-list button',
    open: async (page) => {
      await showGround(page, 'woods-path', ['woods-moss', 'woods-pool']);
      await page.fill('.dock-left input[name=search]', 'woods path');
      await page.click('.asset-list button[data-asset="woods-path"]');
      await page.click('.ground-panel [data-repeat-open]');
      await page.waitForSelector('.repeat-dialog .repeat-patch');
      await page.waitForFunction(() => [...document.images].every((i) => i.complete));
    },
    mustSee: ['a dialog titled with the woods path, repeated', 'diamond tiles of the dark path, a band of green moss across it and a pool of water in one corner', 'buttons for As players see it, Small screen and Close up', 'a legend naming each picture'],
  },
  {
    name: 'art-studio-ground-words',
    hideUi: true,
    about: "The paint review's Ground words for the sea cave floor, with words typed in that went wrong for grounds before and the warnings they raise.",
    page: '/art-studio.html',
    ready: '.asset-list button',
    open: async (page) => {
      await page.fill('.dock-left input[name=search]', 'sea cave floor');
      await page.click('.asset-list button[data-asset="sea-cave-floor"]');
      // The shot server has no image model, so the review is answered as the server shapes it (ground-words.ts), with the floor's own words.
      const words = wordsOf(kitPieces().find((a) => a.id === 'sea-cave-floor')!);
      await page.route('**/api/admin/art/review', (route) => route.fulfill({ json: {
        title: 'Paint Sea cave floor again', estimateUsd: 0.035, fingerprint: 'shot-words',
        parts: [{ name: 'Sea cave floor', recipe: { at: 0, steps: [{ label: 'Sea cave floor', media: 'picture', provider: 'gemini', model: 'gemini-3.1-flash-lite-image', prompt: 'Subject: Sea cave floor (tile).', pictures: [], settings: ['1:1', '1K'], usd: 0.035 }] } }],
        ground: { words, usual: words, saved: false, warnings: [] },
      } }));
      await page.click('.dock-right [data-art-review]');
      await page.waitForSelector('.ground-words-form', { state: 'attached' });
      await page.click('.ground-words summary');
      await page.fill('.ground-words-form [name=structure]', 'polished faceted flagstones with pebbles, roots and skulls, like the sanctum flagstones');
      await page.fill('.ground-words-form [name=second]', 'pale stone (#9a9a9a)');
      await page.waitForSelector('.ground-warnings li');
      // A blinking caret would keep the screen from holding still.
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      await page.locator('.ground-words-form .card-actions').scrollIntoViewIfNeeded();
    },
    mustSee: ['a Ground words section in the paint review with fields for structure, shapes, two colours with colour pickers, details and mood', 'warnings under the fields: facets, polished, things lying on it, like the sanctum flagstones, colours far apart', 'a Use these words button'],
  },
  {
    name: 'art-studio-paint-pick',
    about: "The Paint workspace's Items page with a picture's card clicked: it is outlined and the Inspector shows it.",
    page: '/art-studio.html#art/items',
    ready: '.art-item[data-asset-card]',
    open: async (page) => {
      const id = await page.$$eval('.art-item[data-asset-card]', (els) => (els[Math.min(2, els.length - 1)] as HTMLElement).dataset.assetCard!);
      await page.click(`[data-asset-card="${id}"] figcaption b`);
      await page.waitForSelector(`[data-asset-card="${id}"][data-picked]`);
      await page.waitForFunction((x) => document.querySelector('#dock-right')?.textContent?.includes(x), id);
    },
    mustSee: ['a picture card on the Items page outlined in gold', "the Inspector on the right shows that picture's name, id and kind", 'the address ends with ?asset= and its id'],
  },
  {
    name: 'art-studio-card-menu',
    about: "The Paint workspace's tidy cards: the second card's ⋯ menu open, and the card bar set to Large. The shot server has no painted item pictures, so cards show a ?.",
    page: '/art-studio.html#art/items',
    ready: '.art-item[data-asset-card]',
    open: async (page) => {
      await page.click('.card-bar [data-card-size="large"]');
      await page.waitForFunction(() => document.querySelector<HTMLElement>('#main')?.style.getPropertyValue('--card-width') === '240px');
      await page.locator('.art-item[data-asset-card] .card-more summary').first().click();
      await page.waitForSelector('.card-more[open] .card-menu');
    },
    mustSee: ['large cards, each with a picture, a name, small badges and one Paint again button with its price', 'one card\'s ⋯ menu open with Add to queue', 'a bar over the cards with Small, Medium, Large (Large marked) and Needs attention only'],
  },
  {
    name: 'art-studio-batch',
    about: 'Several cards at once: two item cards Ctrl-clicked into the batch, the batch bar with the total price at the bottom, and the spend meter in the bottom strip.',
    page: '/art-studio.html#art/items',
    ready: '.art-item[data-asset-card]',
    open: async (page) => {
      const cards = page.locator('.art-item[data-asset-card]:has(.card-paint)');
      for (const i of [0, 1]) await cards.nth(i).locator('.ph, img').first().click({ modifiers: ['Control'] });
      await page.waitForFunction(() => document.querySelectorAll('.art-item[data-batched]').length === 2);
    },
    mustSee: ['two cards outlined in blue', 'a bar along the bottom: "2 picked", "Add 2 to the queue · about $0.078", Review and paint 2, Clear', 'the strip along the bottom shows "Today $0.00/$10 · Month $0.00/$70" beside Queue and jobs'],
  },
  {
    name: 'art-studio-saved-words',
    about: 'Saved words in the paint review: two phrases saved, one clicked into "Anything to change?".',
    page: '/art-studio.html#art/items',
    ready: '.art-item .card-paint',
    open: async (page) => {
      const saved = await page.evaluate(async () => (await fetch('/api/admin/art/saved-words', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${localStorage.getItem('co-mmo.token') ?? ''}` }, body: JSON.stringify({ words: ['no floor under it', 'darker, cooler shadows'] }) })).status);
      if (saved !== 200) throw new Error(`Saving the words answered ${saved}.`);
      await page.route('**/api/admin/art/review', (route) => route.fulfill({ json: {
        title: 'Paint Holy Water', estimateUsd: 0.047, fingerprint: 'shot-saved-words',
        parts: [{ name: 'Holy Water', recipe: { at: 0, steps: [{ label: 'Holy Water', media: 'picture', provider: 'replicate', model: 'openai/gpt-image-2', prompt: 'Subject: Holy Water, a small glass flask of glowing blessed water.', pictures: [], settings: ['1:1', '1K'], usd: 0.047 }] } }],
      } }));
      await page.click('.art-item .card-paint[data-note="yes"]');
      await page.waitForSelector('.saved-words [data-saved-word="0"]');
      await page.click('.saved-words [data-saved-word="0"]');
      await page.waitForFunction(() => document.querySelector<HTMLTextAreaElement>('form.review-note textarea')?.value === 'no floor under it');
    },
    mustSee: ['the review dialog with a "Saved words" row: "no floor under it" and "darker, cooler shadows" chips, each with ×, and Save these words', '"no floor under it" written in Anything to change?'],
  },
  {
    name: 'art-studio-objects',
    about: "The Inspector's Objects section for the Sanctum shrine: what a vision model found (answered here as the server would keep it), with the candles hovered and lit on the picture.",
    page: '/art-studio.html#art/canvas?asset=sanctum-shrine',
    ready: '.studio-canvas',
    open: async (page) => {
      // The shot server has no judge model: the kept list is answered as the server shapes it.
      await page.route((url) => url.pathname === '/api/admin/art/objects', (route) => route.fulfill({ json: { model: 'gemini-3.8-flash', usd: 0.0008, objects: [
        { name: 'crystal', box: [0.36, 0.02, 0.64, 0.2] },
        { name: 'shrine arch', box: [0.3, 0.15, 0.7, 0.62] },
        { name: 'candle', box: [0.16, 0.5, 0.26, 0.68] },
        { name: 'candle', box: [0.74, 0.5, 0.84, 0.68] },
        { name: 'stone steps', box: [0.08, 0.55, 0.92, 0.95] },
      ], cut: [0], hidden: [{ name: 'moss', box: [0.1, 0.8, 0.3, 0.95], from: 'shipped' }] } }));
      // The shot server has no art manifest, so the shrine is given its picture as a painted one has, and the Studio reloaded.
      await page.route((url) => url.pathname === '/api/admin/art/assets', async (route) => {
        const body = (await (await route.fetch()).json()) as { assets: { id: string; thumb?: string; status?: string }[] };
        for (const a of body.assets) if (a.id === 'sanctum-shrine') Object.assign(a, { thumb: '/art/sanctum-shrine.png', status: 'painted' });
        await route.fulfill({ json: body });
      });
      await page.reload();
      await page.waitForSelector('.studio-canvas');
      // Picked again, so the Inspector asks for the list through the answer above.
      await page.evaluate(() => (location.hash = '#art/items'));
      await page.waitForSelector('.art-item');
      await page.evaluate(() => (location.hash = '#art/canvas?asset=sanctum-shrine'));
      // The Inspector is drawn again when the shrine's base check comes back; wait for that to settle.
      await page.waitForLoadState('networkidle');
      await page.waitForSelector('.objects-list li');
      await page.evaluate(() => document.querySelector('.objects-panel')?.scrollIntoView({ block: 'start' }));
      await page.hover('.objects-list li[data-objs="2,3"]');
      await page.waitForSelector('.objects-panel.lit .obj-box.on');
    },
    mustSee: ['an Objects section in the Inspector with the shrine picture', 'name chips: crystal, shrine arch, candle ×2, stone steps', 'crystal with a Hide button (free), the others with Paint out', 'a dashed "moss hidden" chip with Show', 'the two candle boxes outlined in gold, the others faded', '"Found by gemini-3.8-flash"'],
  },
  {
    name: 'art-studio-older-repaints',
    about: 'The Paint workspace when pictures painted on the laptop are older than the ones the game ships now (as found on 2026-12-14), after "Pick all" in the notice over the cards: the cards flagged, and the batch bar offering the shipped pictures back.',
    page: '/art-studio.html#art/items/Craft%20tools',
    ready: '.asset-list button',
    open: async (page) => {
      // The shot server paints nothing and has no git dates, so three craft tools are answered as repaints older than their shipped pictures, as on the laptop, and one walk.
      const older = ['item-tool-smithing', 'item-tool-tailoring', 'item-tool-fletching'];
      await page.route((url) => url.pathname === '/api/admin/art', async (route) => {
        const body = (await (await route.fetch()).json()) as { items: { id: string }[]; olderRepaints?: unknown[] };
        for (const i of body.items) if (older.includes(i.id)) Object.assign(i, { url: `/art/${i.id}.png`, source: 'redone', shipped: { url: `/art/${i.id}.png` }, shippedNewer: true, repaintable: true, standIn: undefined });
        body.olderRepaints = [...older.map((id) => ({ id, kind: 'item', paintedAt: Date.parse('2026-11-12'), shippedAt: Date.parse('2026-12-01') })), { id: 'bramble-ursine-walk-front-left', kind: 'walk', paintedAt: Date.parse('2026-11-05'), shippedAt: Date.parse('2026-12-01') }];
        await route.fulfill({ json: body });
      });
      await page.reload();
      await page.waitForSelector('.older-notice');
      await page.click('.older-notice [data-older="pick"]');
      await page.waitForSelector('.batch-bar [data-batch="shipped"]');
      await page.evaluate(() => document.querySelector('.art-item[data-batched]')?.scrollIntoView({ block: 'start' }));
    },
    mustSee: ['the smithing, tailoring and fletching tool cards with a red "older than shipped" badge, marked as picked', 'a batch bar along the bottom with "3 picked" and "Use the shipped picture for 3"'],
  },
  {
    name: 'art-studio-older-walks',
    about: 'The notice over the Paint cards when, as on the laptop after "Use the shipped picture", only walk strips painted before the shipped ones are left: its "Use the shipped walks" button.',
    page: '/art-studio.html#art/items/Craft%20tools',
    ready: '.asset-list button',
    open: async (page) => {
      // The shot server has no git dates, so two walkers' strips are answered as older repaints.
      const walks = ['bramble-ursine', 'tide-lutran'].flatMap((w) => ['front-left', 'front-right'].map((d) => `${w}-walk-${d}`));
      await page.route((url) => url.pathname === '/api/admin/art', async (route) => {
        const body = (await (await route.fetch()).json()) as { olderRepaints?: unknown[] };
        body.olderRepaints = walks.map((id) => ({ id, kind: 'walk', paintedAt: Date.parse('2026-11-05'), shippedAt: Date.parse('2026-12-01') }));
        await route.fulfill({ json: body });
      });
      await page.reload();
      await page.waitForSelector('.older-notice [data-older="walks"]');
      await page.click('.older-notice details summary');
    },
    mustSee: ['a red-edged notice over the cards: "4 pictures painted here are older than the picture the game ships now."', 'a "Use the shipped walks for these 4" button and no "Pick" button', 'the open list "4 walks and other pictures without a card" naming the bramble-ursine and tide-lutran walk strips'],
  },
  {
    name: 'art-studio-older-filter',
    about: 'The asset browser filtered to "Out of date": every picture painted here before the game shipped a newer one, in one list.',
    page: '/art-studio.html#art/items/Craft%20tools',
    ready: '.asset-list button',
    open: async (page) => {
      // The shot server has no git dates, so three craft tools and a walker are answered as older repaints, as on the laptop.
      const older = ['item-tool-smithing', 'item-tool-tailoring', 'item-tool-fletching', 'bramble-ursine'];
      await page.route((url) => url.pathname === '/api/admin/art/assets', async (route) => {
        const body = (await (await route.fetch()).json()) as { assets: { id: string; thumb?: string; status?: string; older?: true }[] };
        for (const a of body.assets) if (older.includes(a.id)) Object.assign(a, { older: true, status: 'painted', thumb: a.thumb ?? `/art/${a.id}.png` });
        await route.fulfill({ json: body });
      });
      await page.reload();
      await page.waitForSelector('.asset-list button');
      await page.selectOption('.asset-selects select[name=status]', 'older');
      await page.waitForSelector('.asset-list small .older');
    },
    mustSee: ['the Assets list on the left with "Out of date (4)" chosen in the state picker', 'only four rows: Bramble Ursine and the smithing, tailoring and fletching tools, each saying "painted · older than shipped" with the last words in red', '"4 shown." under the list'],
  },
  {
    name: 'art-studio-palette',
    about: "The Inspector's Palette section for the Sanctum shrine: its main colours, two picked and turned round the hue wheel, the picture beside the code preview, and the repaint button the preview guides.",
    page: '/art-studio.html#art/canvas?asset=sanctum-shrine',
    ready: '.studio-canvas',
    open: async (page) => {
      // The shot server has no art manifest, so the shrine is given its picture as a painted one has, and the Studio reloaded.
      await page.route((url) => url.pathname === '/api/admin/art/assets', async (route) => {
        const body = (await (await route.fetch()).json()) as { assets: { id: string; thumb?: string; status?: string }[] };
        for (const a of body.assets) if (a.id === 'sanctum-shrine') Object.assign(a, { thumb: '/art/sanctum-shrine.png', status: 'painted' });
        await route.fulfill({ json: body });
      });
      await page.route((url) => url.pathname === '/api/admin/art', async (route) => {
        const body = (await (await route.fetch()).json()) as { items: { id: string; url?: string; repaintable?: boolean; standIn?: unknown }[] };
        for (const i of body.items) if (i.id === 'sanctum-shrine') Object.assign(i, { url: '/art/sanctum-shrine.png', repaintable: true, standIn: undefined });
        await route.fulfill({ json: body });
      });
      await page.reload();
      await page.waitForSelector('.studio-canvas');
      await page.waitForLoadState('networkidle');
      await page.waitForSelector('.palette-panel .swatch');
      await page.evaluate(() => document.querySelector('.palette-panel')?.scrollIntoView({ block: 'start' }));
      await page.click('.palette-panel .swatch >> nth=0');
      await page.click('.palette-panel .swatch >> nth=1');
      await page.$eval('.palette-panel [data-shift="hue"]', (el) => {
        (el as HTMLInputElement).value = '120';
        el.dispatchEvent(new Event('input', { bubbles: true }));
      });
    },
    mustSee: ['a Palette section with up to 8 colour swatches', 'the first two swatches outlined in gold, each with its new colour beside it', 'Hue, Saturation and Lightness sliders', 'the shrine as it is beside a preview with those colours turned', '"Repaint like this · about $…"', 'a note that the preview never reaches the game'],
  },
  {
    name: 'art-studio-angles',
    about: "The Inspector's Angles section for the Sanctum shrine: the four ways it can stand, the mirror shown for free, away not painted yet, and a paint button beside each.",
    page: '/art-studio.html#art/canvas?asset=sanctum-shrine',
    ready: '.studio-canvas',
    open: async (page) => {
      // The shot server has no art manifest, so the shrine is given its picture as a painted one has, and the Studio reloaded.
      await page.route((url) => url.pathname === '/api/admin/art/assets', async (route) => {
        const body = (await (await route.fetch()).json()) as { assets: { id: string; thumb?: string; status?: string }[] };
        for (const a of body.assets) if (a.id === 'sanctum-shrine') Object.assign(a, { thumb: '/art/sanctum-shrine.png', status: 'painted' });
        await route.fulfill({ json: body });
      });
      await page.route((url) => url.pathname === '/api/admin/art', async (route) => {
        const body = (await (await route.fetch()).json()) as { items: { id: string; url?: string; repaintable?: boolean; standIn?: unknown }[] };
        for (const i of body.items) if (i.id === 'sanctum-shrine') Object.assign(i, { url: '/art/sanctum-shrine.png', repaintable: true, standIn: undefined });
        await route.fulfill({ json: body });
      });
      await page.reload();
      await page.waitForSelector('.studio-canvas');
      await page.waitForLoadState('networkidle');
      await page.waitForSelector('.angles-panel .angle-slot');
      await page.evaluate(() => document.querySelector('.angles-panel')?.scrollIntoView({ block: 'start' }));
    },
    mustSee: ['an Angles section with four slots in two rows', 'Towards us as painted (the shrine), Towards us mirrored (the shrine flipped, "Mirrored, free")', 'Away and Away mirrored with "?" and "Not painted"', 'a Paint · $… button under each slot but the first', 'a note that R turns a piece in the world editor'],
  },
  {
    name: 'art-studio-scenery-motion',
    about: "The Animate workspace's Scenery motion page for the Sanctum shrine: the Owner's words, the parts a model worked out (crystal glows, candle flames flicker, sparks rise), outlined on the picture and held in one pose of their motion.",
    page: '/art-studio.html#art/scenery?asset=sanctum-shrine',
    ready: '.studio-top',
    open: async (page) => {
      // The shot server has no judge model: the kept motion is answered as the server shapes it.
      await page.route((url) => url.pathname === '/api/admin/art/motion', (route) => route.fulfill({ json: { words: 'Make the crystal glow, the candles flicker, and a few sparks rise from the crystal', at: 0, motions: [
        { kind: 'pulse', box: [0.36, 0.02, 0.64, 0.2], strength: 0.6, seconds: 2.5 },
        { kind: 'flicker', box: [0.15, 0.58, 0.24, 0.7], strength: 0.6, seconds: 0.9 },
        { kind: 'flicker', box: [0.76, 0.58, 0.85, 0.7], strength: 0.6, seconds: 0.9 },
        { kind: 'drift', box: [0.44, 0.04, 0.56, 0.12], strength: 0.5, seconds: 3, up: true },
      ] } }));
      // The shot server has no art manifest, so the shrine is given its picture as a painted one has, and the Studio reloaded.
      await page.route((url) => url.pathname === '/api/admin/art/assets', async (route) => {
        const body = (await (await route.fetch()).json()) as { assets: { id: string; thumb?: string; status?: string }[] };
        for (const a of body.assets) if (a.id === 'sanctum-shrine') Object.assign(a, { thumb: '/art/sanctum-shrine.png', status: 'painted' });
        await route.fulfill({ json: body });
      });
      await page.reload();
      await page.waitForSelector('.scenery-page .motion-row');
    },
    mustSee: ['the Animate workspace marked, with a Scenery motion tab', 'the shrine large on a checkerboard, four dashed boxes (crystal, two candles, sparks), the first in gold', 'the crystal, candle flames and a spark copy held mid-motion', 'the words box, "Work out the motion · under $0.01", four part rows (Pulse, Flicker, Flicker, Drift with Rises ticked)', '"Save, so the game moves it" and "Stop it moving"'],
  },
  {
    name: 'art-studio-scenery-film',
    about: "Filming scenery with the video model: the review the Owner sees before paying, with the start frame (the shrine on the key colour), the words sent, the model and the price.",
    page: '/art-studio.html#art/scenery?asset=sanctum-shrine',
    ready: '.studio-top',
    open: async (page) => {
      await page.route((url) => url.pathname === '/api/admin/art/motion', (route) => route.fulfill({ json: { words: 'Make the candle flames flicker', at: 0, motions: [] } }));
      // The shot server has no video model: the review is answered as the server shapes it.
      await page.route((url) => url.pathname === '/api/admin/art/scenery-clip', (route) => route.fulfill({ json: route.request().method() === 'GET' ? {} : {
        model: 'minimax/h3-lite', seconds: 5, estimateUsd: 0.2, fingerprint: 'shot', first: '/art/sanctum-shrine.png',
        prompt: 'Animate this game picture: Make the candle flames flicker. Only that moves, gently and in a seamless loop: the last frame matches the first. The camera does not move or zoom. Everything else stays exactly in place, the same size, shape and colours. The flat magenta background stays flat, plain and still: no shadows, light or anything else on it.',
      } }));
      await page.route((url) => url.pathname === '/api/admin/art/assets', async (route) => {
        const body = (await (await route.fetch()).json()) as { assets: { id: string; thumb?: string; status?: string }[] };
        for (const a of body.assets) if (a.id === 'sanctum-shrine') Object.assign(a, { thumb: '/art/sanctum-shrine.png', status: 'painted' });
        await route.fulfill({ json: body });
      });
      await page.reload();
      await page.waitForSelector('.film-box [data-film-review]');
      await page.click('.film-box [data-film-review]');
      await page.waitForSelector('#art-dialog[open] [data-film-go]');
    },
    mustSee: ['a dialog "Film it with minimax/h3-lite"', 'the start and end frame picture', 'the whole prompt sent', '"5 s of video · about $0.20" and that it counts against the day\'s clips', 'Cancel and "Film it · about $0.20"'],
  },
  {
    name: 'art-studio-canvas',
    about: 'The Studio canvas: the Sanctum shrine standing on its 2 by 1 tiles at game size, a player beside it, lit at dusk.',
    page: '/art-studio.html#art/canvas?asset=sanctum-shrine',
    ready: '.studio-canvas',
    open: async (page) => {
      await page.click('.canvas-bar [data-hour="19"]');
      await page.waitForSelector('.studio-canvas[data-lit="19"]');
    },
    mustSee: ['the shrine stands on two outlined tile diamonds, on painted Sanctum meadow', 'a player figure stands beside it at game size', 'the Place workspace and its Canvas tab are marked', 'the Inspector shows the shrine'],
  },
  {
    name: 'art-studio-in-land',
    about: 'The Studio canvas with "In its land" on: the Sanctum shrine among the land\'s own painted trees and a rock, a player beside it, at midday.',
    page: '/art-studio.html#art/canvas?asset=sanctum-shrine',
    ready: '.studio-canvas',
    open: async (page) => {
      await page.click('.canvas-bar [data-hour="12.5"]');
      await page.waitForSelector('.studio-canvas[data-lit="12.5"]');
      await page.click('.canvas-bar [data-land]');
      await page.waitForSelector('.studio-canvas[data-land="true"]');
    },
    mustSee: ['"In its land" pressed in the canvas bar', 'Sanctum trees standing behind the shrine on both sides, one tree and a rock in front to the right', 'the ground reaches further around', 'the player beside the shrine, the trees overlapping it in the right order'],
  },
  {
    name: 'art-studio-offset',
    about: 'Placing on the grid: the shrine stepped a whole tile west (Shift A), then a quarter tile back east (D), not saved yet.',
    page: '/art-studio.html#art/canvas?asset=sanctum-shrine',
    ready: '.studio-canvas[data-lit="none"]',
    open: async (page) => {
      await page.keyboard.press('Shift+KeyA');
      await page.keyboard.press('KeyD');
      await page.waitForFunction(() => document.querySelector('.fit-panel .move-words')?.textContent === '0.75 tiles west');
    },
    mustSee: ['the shrine stands three quarters of a tile up and to the left of its outlined tiles, an orange cross at its anchor', 'the Inspector\'s Offset section shows "Can be moved" ticked and "0.75 tiles west" in gold', 'Save the fit is enabled, "not saved yet"'],
  },
  {
    name: 'art-studio-drag',
    about: 'Dragging on the Place canvas: the shrine picked up and carried right, a faint copy where it started.',
    page: '/art-studio.html#art/canvas?asset=sanctum-shrine',
    ready: '.studio-canvas[data-lit="none"]',
    open: async (page) => {
      const r = await page.locator('.studio-canvas').boundingBox();
      if (!r) throw new Error('No canvas');
      // The middle of its tiles sits at the canvas middle, 62 % down: a press there is on its own tiles.
      const [x, y] = [r.x + r.width / 2, r.y + r.height * 0.62];
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + 60, y + 10, { steps: 4 });
      await page.waitForSelector('.studio-canvas[data-dragging="true"]');
    },
    mustSee: ['the shrine drawn 60 px right of its tiles', 'a faint see-through copy of the shrine still on its outlined tiles', 'the Offset section counts the move in tiles, "not saved yet"'],
  },
  {
    name: 'art-studio-keys',
    about: 'The ? key: every Studio key listed over the Place canvas.',
    page: '/art-studio.html#art/canvas?asset=sanctum-shrine',
    ready: '.studio-canvas[data-lit="none"]',
    open: async (page) => {
      await page.keyboard.press('Shift+Slash');
      await page.waitForSelector('dialog.keys-dialog[open]');
    },
    mustSee: ['a dialog titled "Studio keys" with a gold border', 'rows for W A S D or arrows, Shift, Alt, dragging, C, B, Ctrl Z and ?', 'the Studio dimmed behind it'],
  },
  {
    name: 'art-studio-hitbox',
    about: 'The Hitbox tool: the shrine with its left tile opened and the tile left of its footprint blocked, not saved yet.',
    page: '/art-studio.html#art/canvas?asset=sanctum-shrine',
    ready: '.studio-canvas[data-lit="none"]',
    open: async (page) => {
      await page.keyboard.press('b');
      await page.waitForSelector('.studio-canvas[data-hitbox="true"]');
      // The shrine's left tile (0, 0): its middle is 80 px right of the canvas world origin's projection.
      await page.evaluate(() => {
        const c = document.querySelector<HTMLCanvasElement>('.studio-canvas')!;
        const r = c.getBoundingClientRect();
        // The tiles' middle (1, 0.5) sits at the canvas middle, 62 % down; tile (0, 0)'s middle is (0.5, 0.5), 40 px left and 20 px up of it.
        // Tile (-1, 0), just past the footprint, is 120 px left and 60 px up of it.
        for (const [dx, dy] of [[-40, -20], [-120, -60]]) {
          const [x, y] = [r.left + r.width / 2 + dx, r.top + r.height * 0.62 + dy];
          for (const type of ['pointerdown', 'pointerup']) c.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, bubbles: true, pointerId: 1 }));
        }
      });
      await page.waitForSelector('.fit-panel .hitbox-words');
      await page.waitForFunction(() => document.querySelector('.fit-panel .hitbox-words')?.textContent?.startsWith('Blocks 2 tiles'));
    },
    mustSee: ['the shrine\'s left tile is green and its right tile red on the canvas', 'the tile just left of the footprint is red, and faint outlined tiles ring the footprint two deep', 'the Inspector\'s Hitbox section says "Blocks 2 tiles; its footprint is 2 by 1" and "Done choosing"', 'Save the fit is enabled, "not saved yet"'],
  },
  {
    name: 'art-studio-light',
    about: "The Light tool: the shrine's glow turned blue, 150 % bright, reaching 3.5 tiles and moved 40 px up, seen at night, not saved yet.",
    page: '/art-studio.html#art/canvas?asset=sanctum-shrine',
    ready: '.studio-canvas[data-lit="none"]',
    open: async (page) => {
      await page.waitForSelector('.light-panel input[name=light-color]');
      const type = async (name: string, value: string) => {
        await page.$eval(`.light-panel input[name=${name}]`, (el, v) => {
          (el as HTMLInputElement).value = v;
          el.dispatchEvent(new Event('input', { bubbles: true }));
        }, value);
      };
      await type('light-color', '#66aaff');
      await type('light-strength', '150');
      await type('light-radius', '3.5');
      await type('light-y', '-40');
      await page.click('.canvas-light [data-hour="23"]');
      await page.waitForSelector('.studio-canvas[data-lit="23"]');
      await page.waitForFunction(() => document.querySelector('.light-panel .light-words')?.textContent?.includes('#66aaff'));
      await page.$eval('.light-panel', (el) => el.scrollIntoView({ block: 'start' }));
    },
    mustSee: ['a blue marker above the shrine with a soft blue pool of light around it on the night-lit ground', 'the Inspector\'s Light section with Colour, Brightness 150 %, Reach 3.5, x 0, y -40 and Flickers unticked', 'its words say "40 px up, #66aaff, at 150 %, reaching 3.5 tiles"', 'Save the fit is enabled, "not saved yet"'],
  },
  {
    name: 'art-studio-frames',
    about: 'The frame strip: Bramble Ursine\'s walk, one track per way, stopped on frame 4 of front left, with Create with AI in the Inspector.',
    page: '/art-studio.html#art/canvas?asset=bramble-ursine',
    ready: '.asset-list button',
    open: async (page) => {
      // The shot server ships no art manifest, so Bramble Ursine's shipped walk sheets (12 frames each) are added to what it says.
      await page.route('**/api/admin/art', async (route) => {
        const res = await route.fetch();
        const body = await res.json();
        const strip = (d: string) => ({ url: `/art/bramble-ursine-walk-${d}.png`, frames: 12, width: 1656, height: 185, cycleSeconds: 1.5, versions: [] });
        for (const w of body.walkers ?? []) if (w.id === 'bramble-ursine') w.walks = Object.fromEntries(['front-left', 'front-right', 'back-left', 'back-right'].map((d) => [d, strip(d)]));
        await route.fulfill({ response: res, json: body });
      });
      await page.reload();
      await page.waitForSelector('.frames:not([hidden]) .frames-track button');
      await page.click('.frames-track [data-way="front-left"][data-frame="3"]');
      await page.waitForSelector('.frames [data-way="front-left"][data-frame="3"][aria-current="true"]');
      await page.evaluate(() => document.querySelector('.create-dock')?.scrollIntoView({ block: 'center' }));
    },
    mustSee: ['four tracks of walk frames along the bottom, front left frame 4 marked', 'the preview shows that frame and the button says Play', 'the Inspector has a Create with AI section with paint buttons and their costs'],
  },
  {
    name: 'art-studio-hands',
    about: 'Hands and gear: from Sylvan Cervid on the canvas, H opens its hand workbench on its Animate page.',
    page: '/art-studio.html#art/canvas?asset=sylvan-cervid',
    ready: '.asset-list button',
    open: async (page) => {
      await page.waitForSelector('#dock-right a[data-hands-to]');
      await page.keyboard.press('h');
      await page.waitForSelector('.hand-workbench[data-wb-walker="sylvan-cervid"]');
      await page.waitForTimeout(1200);
    },
    mustSee: ['the Animate workspace is open on Sylvan Cervid\'s page', 'the hand workbench is at the top of the page, with Walk/Run/Attack, the four ways, and Right Hand and Left Hand item choices', 'the Inspector shows a Hands and gear section with "Edit hands and try gear (H)"'],
  },
  {
    name: 'art-studio-spot-states',
    about: 'A gathering spot in the Studio: the strip shows its Ready, Picked and Growing pictures side by side (none painted on the shot server).',
    page: '/art-studio.html#art/canvas?asset=spot-sanctum-sage',
    ready: '.frames:not([hidden]) .spot-state',
    mustSee: ['the bottom strip says "States · Sage Bush" with three boxes, Ready, Picked and Growing', 'the Inspector shows the Sage Bush and Create with AI'],
  },
  {
    name: 'art-studio-centre',
    about: 'Auto-centre for a group: the Centre page offering to measure the set pieces shown.',
    page: '/art-studio.html#art/centre',
    ready: '.asset-list button',
    open: async (page) => {
      await page.click('.asset-chips [data-group="pieces"]');
      await page.waitForSelector('[data-centre-measure]');
    },
    mustSee: ['the Place workspace with Canvas, Centre a group and Buildings tabs, Centre a group marked', 'a button to measure the pieces shown, with their number'],
  },
  {
    name: 'art-studio-api-log',
    about: 'The API log opened from the AI Art Studio: a side panel on the right, scrolled half way through 60 requests.',
    page: '/art-studio.html',
    ready: '.asset-list button',
    open: openApiLog,
    mustSee: ['the API log panel fills the right side from top to bottom, with a Close button', 'the Studio still shows beside it, squeezed to the left, not covered', 'the request table is scrolled to its middle rows, its column names stuck at the top', 'nothing runs off the right edge'],
  },
  {
    name: 'gods-view-api-log',
    about: "The API log opened from God's View's header: the same side panel beside the World tab.",
    page: '/gods-view.html',
    ready: 'nav [data-tab]',
    open: openApiLog,
    mustSee: ["God's View's tabs on the left, with no API Log tab", 'the API log panel on the right, scrolled to its middle rows', 'the API log button in the header marked as open'],
  },
  {
    name: 'art-studio-centre-measured',
    about: 'The Centre page after measuring two shrines: each with its auto-centre and its base check, those painted at the wrong angle or turned the wrong way counted at the top.',
    page: '/art-studio.html#art/centre',
    ready: '.asset-list button',
    open: async (page) => {
      // The shot server paints nothing, so the measures are answered as the server gives them for two painted pieces (assets/feet.ts).
      await page.route('**/api/admin/art/measure', (route) => route.fulfill({ json: { measures: {
        'sanctum-shrine': { width: 240, height: 247, base: { x: 120, y: 240, width: 236 }, bottom: 247, sure: 'high', verdict: { ok: false, words: 'Painted at the wrong angle: its left edge at 19°, where the tiles slope at 27°. Paint it again.' } },
        'shore-tide-shrine': { width: 240, height: 230, base: { x: 120, y: 224, width: 230 }, bottom: 230, sure: 'high', verdict: { ok: true, words: "Its base runs at the tiles' angle (left 27°, right 28°)." } },
      } } }));
      await page.click('.asset-chips [data-group="pieces"]');
      await page.fill('.dock-left input[name=search]', 'shrine');
      await page.click('[data-centre-measure]');
      await page.waitForSelector('.centre-table');
    },
    mustSee: ['a table of the two shrines with Asset, Now, Auto-centre and Base columns', "Base says for each whether it runs at the tiles' angle, wrong ones in the warning colour", 'a line above the table counting the pieces painted at the wrong angle'],
  },
  {
    name: 'art-studio-phone',
    about: 'The AI Art Studio on a phone: one pane at a time, chosen with tabs.',
    page: '/art-studio.html',
    ready: '#strip .strip-title',
    screen: 'phone',
    mustSee: ['the page fills the screen, no docks squeezed beside it', 'the Assets, Page and Inspector tabs are readable', 'nothing runs off the right edge'],
  },
  {
    name: 'testbed-terrace-rim',
    about: "The testbed's bookmark G2-B: the first terrace's rim, with its low parapet and cliff skirt.",
    region: 'arch-testbed',
    at: bookmark('G2-B'),
    hideUi: true,
    mustSee: ['an open terrace a floor up, its low parapet along the rim', 'the cliff skirt below the rim down to the ground'],
  },
  {
    name: 'testbed-outdoor-stairs',
    about: "The testbed's bookmark G6-A: outdoor stairs from the ground up onto a small terrace, the terrace reaching over the stairs' top.",
    region: 'arch-testbed',
    at: bookmark('G6-A'),
    hideUi: true,
    mustSee: ['stairs climbing north from the ground onto the terrace', 'the terrace floor meeting the top of the stairs with no gap'],
  },
  {
    name: 'testbed-terrace-stairs',
    about: "The testbed's bookmark G6-E: stairs from the first-floor terrace up to the second-floor terrace above it.",
    region: 'arch-testbed',
    at: bookmark('G6-E'),
    hideUi: true,
    mustSee: ['the stairs between the two terraces', 'both terraces drawn whole, nothing floating'],
  },
  {
    name: 'testbed-ramp',
    about: "The testbed's bookmark G6-F: a stone ramp 3 long rising north from the ground onto the terrace's south edge.",
    region: 'arch-testbed',
    at: bookmark('G6-F'),
    hideUi: true,
    mustSee: ['a "Ramp up to floor 1" label on the ground south of the terrace', 'a "Ramp down to the ground floor" label at the terrace\'s south edge', 'the ramp\'s high end meets the terrace\'s edge, a full storey up'],
  },
  {
    name: 'editor-testbed',
    about: 'The world editor open in the Architectural Testbed, beside the mini map.',
    region: 'arch-testbed',
    at: () => ({ x: 50, y: 52 }),
    open: async (page) => {
      await page.click('#edit-world-button');
      await page.waitForSelector('#editor:not([hidden])');
    },
    mustSee: [
      'edit mode: the game HUD, chat, stats and key bar are gone; a top bar (land, floor stepper, hour and weather, Tiles and Hitboxes, drafts, Done) runs across the top',
      'the editor panel on the right and the mini map at the bottom left, neither covering the other',
      'with nothing selected the panel shows the land: its name, tabs Changes, Places (25), Checks and Land, and the Changes tab with Drafts, Published and a folded Built in list',
      'a status strip along the bottom with Chat, Undo and Redo',
      'no red hitbox fill: hitboxes start off',
    ],
  },
  {
    name: 'editor-free-camera',
    about: 'The world editor with its camera moved away from the player and zoomed out one step, with the tile wireframe on around the middle of the screen.',
    region: 'arch-testbed',
    at: () => ({ x: 50, y: 52 }),
    open: async (page) => {
      await page.click('#edit-world-button');
      await page.waitForSelector('#editor:not([hidden])');
      await page.click('#editor input[name="tile-grid"]');
      await page.mouse.move(400, 400);
      await page.mouse.wheel(0, 200);
      // A right-drag pans (the keys pan too, but software drawing runs too few frames to show it here).
      await page.mouse.move(600, 450);
      await page.mouse.down({ button: 'right' });
      await page.mouse.move(400, 450, { steps: 8 });
      await page.mouse.up({ button: 'right' });
      await page.waitForTimeout(1200);
    },
    mustSee: [
      'the world seen from further out than editor-testbed, panned east: the player stands well left of the middle',
      'the tile wireframe around the middle of the screen, not around the player',
      'the status strip says the zoom (75%) and offers Back to me and Bring me here',
      'the mini map centred on the camera rather than on the player',
    ],
  },
  {
    name: 'editor-finder',
    about: 'The world editor with the Life group chosen on the rail and the finder (Ctrl K) open with "sta" typed.',
    region: 'arch-testbed',
    at: () => ({ x: 50, y: 52 }),
    open: async (page) => {
      await page.click('#edit-world-button');
      await page.waitForSelector('#editor:not([hidden])');
      await page.click('#editor [data-group="life"]');
      await page.keyboard.press('Control+k');
      await page.keyboard.type('sta');
      await page.waitForTimeout(300);
    },
    mustSee: [
      'a rail of six groups down the left (Select, Ground, Build, Furnish, Life, Places), each with its key letter, Life standing out',
      'the options bar beside the rail with the Life tools (Person, Monsters, Gathering), Person chosen',
      'the finder in the middle near the top: Stairs first, then bookmarks to go to (Go to …), with Tool, Place or Do beside each',
      'the panel on the right no longer has a wall of tool buttons',
    ],
  },
  {
    name: 'editor-land-places',
    about: "The world editor's land panel on its Places tab, in the Architectural Testbed.",
    region: 'arch-testbed',
    at: () => ({ x: 50, y: 52 }),
    open: async (page) => {
      await page.click('#edit-world-button');
      await page.waitForSelector('#editor:not([hidden])');
      await page.click('#editor [data-land-tab="places"]');
    },
    mustSee: ['the Places tab chosen: a name box and "Bookmark this view (Ctrl D)", then the testbed\'s bookmarks each with Go', 'the list scrolls inside the panel, above the status strip'],
  },
  {
    name: 'editor-land-checks',
    about: "The world editor's land panel after Check again, in the Sanctum.",
    region: 'sanctum',
    open: async (page) => {
      await page.click('#edit-world-button');
      await page.waitForSelector('#editor:not([hidden])');
      await page.click('#editor [data-land-tab="checks"]');
      await page.click('#editor [data-check]');
      await page.waitForTimeout(500);
    },
    mustSee: ['the Checks tab chosen, with Shapes, Walks and Not painted yet, each saying all is well or listing what it found', 'when something is listed, the Checks tab shows a count and red squares mark those places in the world'],
  },
  {
    name: 'editor-asset-picker',
    about: "The world editor's asset picker, opened from the Person tool's \"Looks like\", with the pointer over a picture.",
    region: 'arch-testbed',
    at: () => ({ x: 50, y: 52 }),
    open: async (page) => {
      await page.click('#edit-world-button');
      await page.waitForSelector('#editor:not([hidden])');
      await page.click('#editor [data-group="life"]');
      await page.click('#editor [data-asset-field="look"]');
      await page.waitForSelector('.asset-picker:not([hidden]) [data-asset]');
      await page.hover('.asset-picker [data-asset]:nth-child(3)');
      await page.waitForTimeout(800);
    },
    mustSee: [
      'a picker over the editor: "Choose: Looks like", a search box, and filters All, Kept, Recent, In this land, Not painted yet',
      'a grid of character pictures, each with its name and a star to keep it; the chosen one outlined in green',
      'the hovered picture large on the right with its name and "Stands on 1 × 1 tile"',
    ],
  },
  {
    name: 'editor-ghost',
    about: 'The Person tool in the world editor with the pointer over open ground: a see-through ghost of who would stand there and the check result.',
    region: 'arch-testbed',
    at: () => ({ x: 50, y: 52 }),
    open: async (page) => {
      await page.click('#edit-world-button');
      await page.waitForSelector('#editor:not([hidden])');
      await page.click('#editor [data-group="life"]');
      await page.mouse.move(700, 520);
      await page.mouse.move(720, 540, { steps: 4 });
      await page.waitForTimeout(500);
    },
    mustSee: [
      'a see-through figure standing on the tile under the pointer, the size of the player, with a yellow outline on its tile',
      'the status strip starts with "✓ It fits here"',
      'the Person form shows "Looks like" as a picture button',
    ],
  },
  {
    name: 'editor-wall',
    about: 'The Wall tool in the world editor: an L of walls dragged as two lines, the second after R turned the side, with the pointer showing the next side to wall.',
    region: 'arch-testbed',
    at: () => ({ x: 50, y: 52 }),
    open: async (page) => {
      await page.click('#edit-world-button');
      await page.waitForSelector('#editor:not([hidden])');
      await page.click('#editor [data-tools~="wall"]');
      await page.click('#editor [data-tool="wall"]');
      await page.selectOption('#editor select[name="shape"]', 'line');
      // Tiles are 96 by 48 pixels on screen here: a line east along the north sides, then R and a line south along the east sides.
      const line = async (from: [number, number], to: [number, number]) => {
        await page.mouse.move(...from);
        await page.mouse.down();
        await page.mouse.move(...to, { steps: 6 });
        await page.mouse.up();
        // The editor takes no press while a change is saving: wait for the save (Undo comes back), so the next line is not lost.
        await page.waitForSelector('[data-undo]:not([disabled])', { timeout: 15_000 });
      };
      await line([400, 280], [592, 376]);
      await page.keyboard.press('r');
      await line([592, 376], [400, 472]);
      await page.mouse.move(328, 544);
      await page.waitForTimeout(1200);
    },
    mustSee: [
      'two upright walls meeting in an L, painted in grey castle stone, as tall as the player: one running to the lower right, one to the lower left from its end',
      'they stand on the lines between tiles, not filling whole tiles',
      'the Wall tool chosen in the options bar under Build; the panel shows Side (East), a Look picture button (Mossgate Castle), Height, Shape and "Take walls down instead"',
      'a thin yellow outline along one side of the tile under the pointer',
    ],
  },
  {
    name: 'editor-wall-hitboxes',
    about: 'The same L of walls as editor-wall, with Hitboxes switched on: each wall marked by a thin red band along its edge, not a whole tile.',
    region: 'arch-testbed',
    at: () => ({ x: 50, y: 52 }),
    open: async (page) => {
      await page.click('#edit-world-button');
      await page.waitForSelector('#editor:not([hidden])');
      await page.click('#editor [data-tools~="wall"]');
      await page.click('#editor [data-tool="wall"]');
      await page.selectOption('#editor select[name="shape"]', 'line');
      const line = async (from: [number, number], to: [number, number]) => {
        await page.mouse.move(...from);
        await page.mouse.down();
        await page.mouse.move(...to, { steps: 6 });
        await page.mouse.up();
        // The editor takes no press while a change is saving: wait for the save (Undo comes back), so the next line is not lost.
        await page.waitForSelector('[data-undo]:not([disabled])', { timeout: 15_000 });
      };
      await line([400, 280], [592, 376]);
      await page.keyboard.press('r');
      await line([592, 376], [400, 472]);
      await page.click('#editor input[name="hitboxes"]');
      await page.mouse.move(328, 544);
      await page.waitForTimeout(1200);
    },
    mustSee: [
      'thin red bands on the ground along the foot of both walls of the L, each as long as the wall and much thinner than a tile',
      'the buildings\' walls nearby filled red tile by tile as before',
    ],
  },
  {
    name: 'editor-house-hitboxes',
    about: 'Inside the Arcanum with Hitboxes switched on: its walls stop bodies in a red band as thick as the cutaway draws them, on the floor\'s edges, not in the whole ring of wall tiles.',
    region: 'sanctum',
    at: inside('sanctum-arcanum'),
    open: async (page) => {
      await page.click('#edit-world-button');
      await page.waitForSelector('#editor:not([hidden])');
      await page.click('#editor input[name="hitboxes"]');
      await page.mouse.move(40, 700);
      await page.waitForTimeout(1200);
    },
    mustSee: [
      'a thin red band under each of the Arcanum\'s walls, as thick as the cut walls, closed at the corners',
      'the band in the south wall broken at the doorway',
      'no whole red tiles in the ring round the house\'s floor',
    ],
  },
  {
    name: 'editor-wall-picked',
    about: 'Select picks one wall of the L from editor-wall (pointer near its side of the tile): the inspector names the wall and offers its look and height for this wall or its whole run.',
    region: 'arch-testbed',
    at: () => ({ x: 50, y: 52 }),
    open: async (page) => {
      await page.click('#edit-world-button');
      await page.waitForSelector('#editor:not([hidden])');
      await page.click('#editor [data-tools~="wall"]');
      await page.click('#editor [data-tool="wall"]');
      await page.selectOption('#editor select[name="shape"]', 'line');
      const line = async (from: [number, number], to: [number, number]) => {
        await page.mouse.move(...from);
        await page.mouse.down();
        await page.mouse.move(...to, { steps: 6 });
        await page.mouse.up();
        await page.waitForSelector('[data-undo]:not([disabled])', { timeout: 15_000 });
      };
      await line([400, 280], [592, 376]);
      await page.keyboard.press('r');
      await line([592, 376], [400, 472]);
      await page.click('#editor [data-group="select"]');
      // On the first wall's line, halfway along it.
      await page.mouse.click(496, 328);
      await page.waitForSelector('#editor details[data-section="wall-look"]');
      await page.mouse.move(328, 544);
      await page.waitForTimeout(600);
    },
    mustSee: [
      'one wall of the L outlined in green along its foot, not a whole tile',
      'the inspector: "Mossgate Castle wall" with "Wall" beside it, "A storey high, running east to west", "Stood with 4 more in one go", and Move, Copy and Take away',
      'a "Look and height" section open with a Look picture button, Height, and Change (This wall only)',
    ],
  },
  {
    name: 'editor-inspector',
    about: 'The world editor with the shop the player stands in selected: its inspector, with the Floors section unfolded.',
    region: 'sanctum',
    at: inside('sanctum-arcanum'),
    open: async (page) => {
      await page.click('#edit-world-button');
      await page.waitForSelector('#editor:not([hidden])');
      await page.mouse.click(640, 400);
      await page.click('#editor details[data-section="floors"] summary');
      await page.waitForTimeout(300);
    },
    mustSee: [
      'the shop outlined in green in the world',
      'the inspector: the building\'s name with "Building" beside it, its size, and Move (M), Copy (Ctrl C) and Take away (Del)',
      'sections "Look and size" (open, its look chosen) and "Floors above and below" (open, with Floors up, Floors down and Ladders, and a "Set the floors" button)',
    ],
  },
  {
    name: 'editor-turn-piece',
    about: 'Select picks the standing stones by the Sanctum graveyard (a landmark the land was made with), then R turns it: the stones stand mirrored as a draft and the inspector\'s Way it stands fold shows the new way.',
    region: 'sanctum',
    at: (map) => {
      const stones = map.landmarks.find((l) => l.asset === 'sanctum-standing-stones');
      if (!stones) throw new Error('There are no standing stones here.');
      return { x: Math.floor(stones.x) + 2, y: Math.floor(stones.y) + 1 };
    },
    open: async (page) => {
      await page.click('#edit-world-button');
      await page.waitForSelector('#editor:not([hidden])');
      // A point on the screen over the stones' tiles (the game puts its scene on window for checks like this).
      const at = await page.evaluate(() => {
        const scene = (window as unknown as { scene: any }).scene;
        const box = scene.game.canvas.getBoundingClientRect();
        for (let r = 0; r < 400; r += 8) {
          for (let a = 0; a < 16; a++) {
            const x = box.left + box.width / 2 + Math.cos((a * Math.PI) / 8) * r;
            const y = box.top + box.height / 2 + Math.sin((a * Math.PI) / 8) * r;
            const t = scene.tileAt(x, y);
            const stones = t?.map.landmarks.find((l: any) => l.asset === 'sanctum-standing-stones');
            if (!stones) continue;
            const [w, h] = [stones.footprint.width, stones.footprint.height];
            if (t.x >= stones.x - w / 2 && t.x < stones.x + w / 2 && t.y >= stones.y - h && t.y < stones.y) return { x, y };
          }
        }
        return undefined;
      });
      if (!at) throw new Error('The standing stones are not in view.');
      await page.mouse.click(at.x, at.y);
      await page.waitForSelector('#editor details[data-section="turn"]');
      await page.keyboard.press('r');
      await page.waitForSelector('[data-undo]:not([disabled])', { timeout: 15_000 });
      await page.waitForSelector('#editor details[data-section="turn"][open]');
      await page.mouse.move(1000, 700);
      await page.waitForTimeout(1200);
    },
    mustSee: [
      'the standing stones outlined in green, drawn mirrored (the other way round from main)',
      'the inspector: "A piece" with "Piece" beside it, Move, Copy and Take away, and a "Way it stands" section open with "Towards us, mirrored" chosen and a "Turn it" button',
      'the top bar\'s drafts pill counting 1 draft',
    ],
  },
  {
    name: 'editor-monster',
    about: "The world editor after clicking a wandering walking mushroom: its home is picked, and the inspector links to the monster's size and loot in God's View.",
    region: 'woods',
    at: nearMonster('walking-mushroom', 3),
    open: async (page) => {
      await page.click('#edit-world-button');
      await page.waitForSelector('#editor:not([hidden])');
      // Where a live walking mushroom is drawn on the screen (the game puts its scene on window for checks like this).
      const at = await page.evaluate(() => {
        const scene = (window as unknown as { scene: any }).scene;
        const cam = scene.cameras.main;
        const box = scene.game.canvas.getBoundingClientRect();
        const ratio = box.width / scene.scale.width;
        for (const [id, a] of scene.creatures) {
          if (!String(id).includes('walking-mushroom') || !a.body.visible) continue;
          const b = a.body.getBounds();
          return { x: box.left + (b.centerX - cam.worldView.x) * cam.zoom * ratio, y: box.top + (b.centerY - cam.worldView.y) * cam.zoom * ratio };
        }
        return undefined;
      });
      if (!at) throw new Error('No walking mushroom is in view.');
      await page.mouse.click(at.x, at.y);
      await page.waitForSelector('#editor .gods-view-link');
    },
    mustSee: [
      'the inspector says "Walking Mushroom’s home" with "Monster’s home" beside it, and its home outlined in the world (not where the mushroom was clicked)',
      'a "Size and loot in God\'s View ↗" link under its details, then Move, Copy and Take away',
      'the section "Level, ways and hours" open',
    ],
  },
  {
    name: 'gods-view-monster-link',
    about: "God's View opened from the editor's link for the bark golem: the Monsters tab scrolled to its card, size form open.",
    page: '/gods-view.html#loot/bark-golem',
    ready: 'section.loot.linked',
    mustSee: ['the Monsters tab chosen', 'the Bark Golem card at the top of the view, outlined in the accent colour, its "Change its size" form open with Tall chosen'],
  },
  {
    name: 'editor-kit-form',
    about: 'The world editor in edit mode with the Kit building tool chosen, so its settings and shape checks show in the panel.',
    region: 'arch-testbed',
    at: () => ({ x: 50, y: 52 }),
    open: async (page) => {
      await page.click('#edit-world-button');
      await page.waitForSelector('#editor:not([hidden])');
      await page.click('#editor [data-group="build"]');
      await page.click('#editor [data-tool="kit"]');
    },
    mustSee: ['the Kit building settings (Look, Bays across, Bays deep, Storeys) in the panel under the tools', 'the panel ends above the status strip and scrolls rather than running off the screen'],
  },
  {
    name: 'editor-drafts-menu',
    about: 'The world editor with the drafts menu open and hitboxes switched on.',
    region: 'arch-testbed',
    at: () => ({ x: 50, y: 52 }),
    open: async (page) => {
      await page.click('#edit-world-button');
      await page.waitForSelector('#editor:not([hidden])');
      await page.click('#editor input[name="hitboxes"]');
      await page.click('#editor .publish-menu summary');
    },
    mustSee: ['the drafts pill reads "No drafts" and its menu shows "Make my changes live at once"', 'red and orange hitbox fills on the walls near the player', 'the Hitboxes box ticked in the top bar'],
  },
  {
    name: 'editor-phone',
    about: 'The world editor opened on a phone-sized screen, which says it needs a bigger one.',
    region: 'arch-testbed',
    at: () => ({ x: 50, y: 52 }),
    screen: 'phone',
    open: async (page) => {
      // The HUD may push the button off a narrow screen; the shot is about what the editor shows.
      await page.evaluate(() => document.getElementById('edit-world-button')?.click());
      await page.waitForSelector('#editor:not([hidden])');
    },
    mustSee: ['a short note saying the world editor needs a bigger screen', 'a Done button to leave', 'no squeezed tool panel'],
  },
  {
    name: 'editor-tile-grid',
    about: 'The world editor open in the Architectural Testbed with its Tiles switch on: a thin wireframe around every tile near the player.',
    region: 'arch-testbed',
    at: () => ({ x: 50, y: 52 }),
    open: async (page) => {
      await page.click('#edit-world-button');
      await page.waitForSelector('#editor:not([hidden])');
      await page.click('#editor input[name="tile-grid"]');
    },
    mustSee: ['thin light lines along the tile edges around the player, lying flat on the ground in the diamond grid', 'the Tiles switch ticked beside Hitboxes in the editor title', 'the lines stop at the land\'s edge and do not cover the editor window'],
  },
  {
    name: 'editor-plan',
    about: "The world editor's Plan camera over the Sanctum, zoomed in twice, with the Build group chosen.",
    region: 'sanctum',
    open: async (page) => {
      await page.click('#edit-world-button');
      await page.waitForSelector('#editor:not([hidden])');
      await page.click('#editor [data-camera="plan"]');
      await page.waitForSelector('#editor .editor-plan canvas');
      await page.click('#editor [data-plan-zoom="in"]');
      await page.click('#editor [data-plan-zoom="in"]');
      await page.click('#editor [data-group="build"]');
    },
    mustSee: ['the Sanctum from above, coloured by tile, filling the space between the rail and the panel and scrolling inside it', 'World and Plan in the top bar with Plan chosen; the plan\'s own bar with the land menu, zoom at 225% and Tiles, Hitboxes, Spots, People & monsters', 'the Build tools (Kit building, House, Storey, Stairs) and Kit building\'s settings in the panel', 'no mini map, sky or game HUD showing through'],
  },
  {
    name: 'editor-plan-architect',
    about: "The world editor's Plan camera over the Sanctum with its Tiles layer on and the land panel's Architect tab.",
    region: 'sanctum',
    open: async (page) => {
      await page.click('#edit-world-button');
      await page.waitForSelector('#editor:not([hidden])');
      await page.keyboard.press('Tab');
      await page.waitForSelector('#editor .editor-plan canvas');
      await page.click('#editor [data-plan-zoom="in"]');
      await page.click('#editor input[name="plan-layer"][value="grid"]');
      await page.click('#editor [data-land-tab="architect"]');
    },
    mustSee: ['a thin line around every tile of the plan, brighter every fifth tile', 'the Architect tab chosen: a box to say what to change and "Show the steps"', 'the Tiles box ticked in the plan\'s bar'],
  },
  {
    name: 'editor-keys',
    about: "The world editor's sheet of keys (?), over the Sanctum, with the panel dragged 100 pixels wider.",
    region: 'sanctum',
    open: async (page) => {
      await page.click('#edit-world-button');
      await page.waitForSelector('#editor:not([hidden])');
      const grip = (await page.locator('#editor .panel-grip').boundingBox())!;
      await page.mouse.move(grip.x + 4, grip.y + 200);
      await page.mouse.down();
      await page.mouse.move(grip.x - 96, grip.y + 200, { steps: 6 });
      await page.mouse.up();
      await page.keyboard.press('?');
      await page.waitForSelector('#editor .editor-keys:not([hidden])');
    },
    mustSee: ['a sheet of keys in the middle: Tools with each group\'s letter, Camera, What is picked and Editor', 'the panel on the right about 440 pixels wide, the options bar and world left of it', 'Keys ? in the status strip'],
  },
  {
    name: 'studio-map',
    about: "The Art Studio's Map editor tab: a link into the game's Plan camera.",
    page: '/art-studio.html#art/map-editor',
    ready: '[data-plan-link]',
    mustSee: ['a short card saying the map editor is in the game now', 'a button-like link "Open the Plan camera in the game"'],
  },
  {
    name: 'studio-models',
    about: "The Art Studio's AI Models tab: which provider and model paint pictures, clips and sounds.",
    page: '/art-studio.html#art/models',
    ready: '#studio-models-form',
    mustSee: ['an image provider list that offers Gemini and Replicate', 'a note that owner/name models paint on Replicate', 'the price table lists openai/gpt-image-2 at about $0.047 a picture'],
  },
  ...TILE_BUILDING_SHOTS,
  ...MOUNTAIN_SHOTS,
  ...BUILDING_TOOL_SHOTS,
  ...BELL_TOWER_SHOTS,
];
