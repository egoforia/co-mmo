// How dark a ground is asked to be, and whether its painting kept to it
// (docs/ground-and-water.md). The image model follows a colour code's hue but
// not its darkness (the galleon deck came out a third lighter than its codes),
// so every ground prompt says its darkness in words too, worked out from its
// main colour code, and a painting that drifts too far is painted once more.

/** The first colour code (#rrggbb) in a text, if any. */
export function colourCode(text: string | undefined): string | undefined {
  return text?.match(/#[0-9a-f]{6}\b/i)?.[0];
}

/** A colour code's lightness, 0 (black) to 255 (white), weighted as the surface checks measure it. */
export function codeLightness(code: string): number {
  const n = Number.parseInt(code.slice(1), 16);
  return 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
}

/** How far a painting's average lightness may drift from its main colour code's. */
export const DARKNESS_SLACK = 20;

const shade = (l: number) => (l < 50 ? 'very dark' : l < 80 ? 'dark' : l < 120 ? 'mid-dark' : l < 170 ? 'mid-tone' : 'light');

/** The darkness sentence for a ground whose main colour is `main`, or undefined when it names no colour code. */
export function darknessWords(main: string | undefined, what = 'ground'): string | undefined {
  const code = colourCode(main);
  if (!code) return undefined;
  const l = codeLightness(code);
  const share = Math.max(5, Math.round((l / 255) * 20) * 5);
  return `Darkness: a ${shade(l)} ${what}, about ${share}% of the way from black to white, as dark as its main colour ${code}; the lightest shapes stay close to it. Keep it this dark whatever the light or mood of its biome.`;
}

/** Why a painting is too light or too dark for its main colour code, or undefined when it is close enough. */
export function darknessReason(mean: number, main: string | undefined): string | undefined {
  const code = colourCode(main);
  if (!code) return undefined;
  const target = codeLightness(code);
  if (Math.abs(mean - target) <= DARKNESS_SLACK) return undefined;
  const way = mean > target ? 'too light' : 'too dark';
  return `the picture is ${way} (average lightness ${Math.round(mean)}, its main colour ${code} is ${Math.round(target)} on 0 to 255): paint the same ground ${mean > target ? 'darker' : 'lighter'}, as dark as ${code}`;
}
