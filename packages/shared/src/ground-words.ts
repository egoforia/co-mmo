// The words a ground is painted from, and what in them went wrong before
// (docs/ground-and-water.md, the Ground art lessons). The Art Studio's paint
// review checks a ground's words with these while the Owner types, before
// anything is paid for; the server checks the same words when it answers.

import { BIOMES } from './biomes.ts';

/** A plain ground's own words: the parts of its description the Owner can change in the paint review. */
export interface GroundWords {
  /** Its one natural structure ("packed dark earth with faint soft unevenness"). */
  structure: string;
  /** Its shapes, counted ("three or four low worn dips, nothing lying on it"). */
  shapes: string;
  /** Its main colour, with a colour code ("dark earth (#4a4038)"). */
  main: string;
  /** Its second colour, with a code a few steps from the main one. */
  second: string;
  /** Short extra notes, separated by semicolons. */
  details: string;
  mood: string;
}

/** The first colour code (#rrggbb) in a text, if any. */
export function firstCode(text: string | undefined): string | undefined {
  return text?.match(/#[0-9a-f]{6}\b/i)?.[0]?.toLowerCase();
}

/** A colour code's lightness, 0 (black) to 255 (white), weighted as the surface checks measure it. */
export function lightnessOf(code: string): number {
  const n = Number.parseInt(code.slice(1), 16);
  return 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
}

/** How far apart two colour codes are, as the eye roughly sees it (0 to about 440). */
function colourGap(a: string, b: string): number {
  const ch = (c: string, i: number) => Number.parseInt(c.slice(1 + i * 2, 3 + i * 2), 16);
  return Math.hypot(ch(a, 0) - ch(b, 0), ch(a, 1) - ch(b, 1), ch(a, 2) - ch(b, 2));
}

/** Words that gave hard edges, glints, a grid or a tilted floor on grounds, and why. */
const RISKY: [RegExp, string][] = [
  [/\b(facet(?:s|ed)?|bevel(?:s|led)?|crystal(?:s|line)?|mineral)\b/i, '"$1" gave hard edges and glints that read as tiles'],
  [/\b(polished|glossy|shiny|slick|gleaming|glinting)\b/i, '"$1" gave shiny highlights; say "wetter" or "darker" instead'],
  [/\b(isometric|perspective|horizon|tilted|from the side)\b/i, '"$1" makes the model paint a tilted floor that cannot repeat; grounds are painted flat from straight above'],
  [/\b(grid|checker(?:ed|board)?|border|frame|vignette)\b/i, '"$1" shows as a square on every tile'],
  [/\b(cute|cartoon|fresh|petals?|sparkl\w*)\b/i, '"$1" pulls it cute; the mood is dark fantasy'],
];

/** Things lying on a ground: each one named is painted somewhere, again on every tile. */
const LYING = /\b(pebbles?|stones?|rocks?|roots?|twigs?|leaves|leaf|branches|bones?|skulls?|runes?|flowers?|mushrooms?|puddles?|shells?|feathers?|coins?|debris|grass tufts?|clumps?)\b/gi;

const COUNTS = /\b(one|two|three|four|five|six|seven|eight|nine|ten|a few|a couple|\d+)\b/i;
const TILE_COUNT = /\b(\d+|two|three|four|five|six|eight|ten|twelve)\s+(?:by\s+\S+\s+)?(tiles?|slabs?|flagstones?|cobbles?|bricks?|squares?)\s+(across|wide|per|in a row|each way)/i;

/**
 * What in a ground's words went wrong for grounds before, each in plain
 * words: risky words, place names the model cannot see, too many things
 * lying on it, no shape count, tile counts, and colour codes that are
 * missing, far apart, too pale, or too close to the water beside it
 * (`neighbour`, the water's average lightness).
 */
export function groundWordWarnings(w: GroundWords, neighbour?: number): string[] {
  const text = [w.structure, w.shapes, w.details, w.mood].join(' ');
  const out: string[] = [];
  for (const [re, why] of RISKY) {
    const m = re.exec(text);
    if (m) out.push(why.replace('$1', m[1]!.toLowerCase()));
  }
  const place = Object.values(BIOMES).map((b) => b.name).find((name) => new RegExp(`\\b${name}\\b`, 'i').test(text));
  if (place) out.push(`"${place}" means nothing to the model unless its picture is sent along: say how it looks instead`);
  const like = /\blike the (?:\w+ )?(?:deck|floor|ground|flagstones|meadow|path|moss|planks|sand|shore)\b/i.exec(text);
  if (like) out.push(`"${like[0]}" names a picture the model never sees: say how it looks instead`);
  const lying = new Set([...text.matchAll(LYING)].map((m) => m[1]!.toLowerCase().replace(/s$/, '')));
  if (lying.size >= 3) out.push(`It names ${lying.size} kinds of things lying on it (${[...lying].join(', ')}): each is painted again on every tile. Keep one structure, or none`);
  if (!COUNTS.test(w.shapes)) out.push('Count its shapes ("three or four faint low bumps"): a number keeps the model from filling the square');
  const tiles = TILE_COUNT.exec(text);
  if (tiles) out.push(`"${tiles[0]}" makes the model draw a grid that fights the game's own tiles`);
  const main = firstCode(w.main);
  const second = firstCode(w.second);
  if (!main) out.push('Give its main colour a colour code (#rrggbb): the model follows a code far better than a colour name');
  if (main && !second) out.push('Give it a second colour code a few steps from the main one, for a little life without patches');
  if (main && second && colourGap(main, second) > 24) out.push(`${main} and ${second} are far apart: two close codes give a quiet ground, far ones give patches`);
  if (main && lightnessOf(main) > 115) out.push(`${main} is too pale for a ground: grounds stay dark so lamps and people stand out`);
  if (main && neighbour !== undefined && Math.abs(lightnessOf(main) - neighbour) < 12) out.push(`${main} is almost as light as the water beside it (${Math.round(Math.abs(lightnessOf(main) - neighbour))} apart, at least 12): the shore will be hard to see`);
  return out;
}
