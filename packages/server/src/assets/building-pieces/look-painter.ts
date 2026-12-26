import { createHash } from 'node:crypto';
import { copyFile, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { buildingPieces } from '@co-mmo/shared';
import type { AiServices } from '../../ai/services.ts';
import type { Budget } from '../../budget.ts';
import { estimateImageUsd, imageUsd } from '../wish-art.ts';
import { composeView, decodeSheet, type Sheet } from './compose.ts';
import type { PieceLibrary } from './library.ts';
import { PAINT_ASPECT, checkPainting, frameOf, guideFrame, guidePicture, guideView, isFringe, isMagenta, paintPieces, paintWords, paintingInFrame, sampleHouse, type Frame, type PaintingReport } from './paint-look.ts';
import { EXTRA_FILES, ROOM, cutExtras, packExtras, type CutExtra } from './extras.ts';
import { KIT_COLOUR } from './sheet.ts';

type LookPieces = buildingPieces.LookPieces;

// The Owner paints a look on the Building pieces page: one view of one house
// at a time, shown first exactly as it will be sent (guide, words, price),
// paid only on the Owner's click. Every painting is kept, with its checks,
// in <artDir>/piece-paintings/<look>/, and the Owner picks which ones the
// look's pieces take their colours from.

export interface LookPainterOptions {
  pieces: PieceLibrary;
  ai: AiServices;
  budget: Budget;
  /** Where paintings are kept: `<paintings>/<look>/`. */
  paintings: string;
  /** The URL `paintings` is served at. */
  url: string;
  /** Where a painted look is written: `<baked>/<look>/`, read before the shipped pieces. */
  baked: string;
  /** Makes the look's tile pieces again in its new paint; true when they follow it. */
  follow?(look: string): Promise<boolean>;
}

/** What would be sent to paint one view, for the Owner to see before paying. */
export interface PaintAsk {
  look: string;
  house: string;
  view: string;
  prompt: string;
  guide: string;
  model: string;
  estimateUsd: number;
  /** Names exactly this guide and these words: a paint with another fingerprint is refused. */
  fingerprint: string;
}

/** A kept painting and how it fared. */
export interface KeptPainting {
  id: number;
  house: string;
  view: string;
  picture: string;
  at: number;
  usd: number;
  /** The house's layout it was painted over; a painting of an older bake no longer fits. */
  layout: string;
  report: PaintingReport;
  /** Where the house sat in the guide it was painted over (the whole view for the first paintings, which carry none). */
  frame?: Frame;
  /** Whether the look's pieces take colours from it now. */
  used?: boolean;
}

const sha = (...parts: (string | Buffer)[]) => parts.reduce((h, p) => h.update(p), createHash('sha1')).digest('hex').slice(0, 16);

/** Paints looks and puts their paintings on the pieces. */
export class LookPainter {
  constructor(private readonly o: LookPainterOptions) {}

  /** Exactly what painting one view of a look's house would send, and what it costs. */
  async ask(look: string, house: string | undefined, view: string, note = ''): Promise<PaintAsk> {
    const { pieces, colour } = await this.now(look);
    const key = house ?? sampleHouse(pieces);
    if (!key || !pieces.houses[key]?.views[view]) throw new Error('That house has no such view.');
    const guide = await guidePicture(pieces, key, view, colour);
    const dir = join(this.o.paintings, look);
    await mkdir(dir, { recursive: true });
    const name = `guide-${key}-${view}.png`;
    await writeFile(join(dir, name), guide);
    const prompt = paintWords(look, view, note);
    const provider = this.o.ai.image('buildings');
    if (!provider) throw new Error('No image model is set. Choose one on the AI models tab first.');
    return { look, house: key, view, prompt, guide: `${this.o.url}/${look}/${name}?v=${sha(guide)}`, model: provider.model, estimateUsd: estimateImageUsd(provider.model), fingerprint: sha(guide, prompt, provider.model) };
  }

  /** Paints one view as asked, if the ask is still exactly what the Owner saw; keeps and checks it. */
  async paint(look: string, house: string, view: string, note: string, fingerprint: string): Promise<KeptPainting> {
    const budget = this.o.budget.state();
    if (budget.over || budget.overToday) throw new Error('The spending cap is reached, so nothing more can be painted for now.');
    const asked = await this.ask(look, house, view, note);
    if (asked.fingerprint !== fingerprint) throw new Error('What would be sent has changed since you looked. Look at it again before painting.');
    const provider = this.o.ai.image('buildings')!;
    const { pieces, colour } = await this.now(look);
    const guide = await guidePicture(pieces, house, view, colour);
    const image = await provider.generate({
      prompt: asked.prompt,
      references: [{ mimeType: 'image/png', data: guide }],
      labels: ['The house to paint over, on magenta'],
      edit: true,
      aspectRatio: PAINT_ASPECT,
      size: '2K',
    });
    const usd = imageUsd(provider.model, image);
    this.o.budget.spend('image', { provider: provider.id, model: provider.model }, usd);
    const all = await this.list(look);
    const id = Math.max(0, ...all.map((p) => p.id)) + 1;
    const dir = join(this.o.paintings, look);
    await writeFile(join(dir, `${id}.png`), await sharp(image.data).png().toBuffer());
    const shown = guideView(pieces, house, view, colour);
    const frame = frameOf(shown.px, shown.layout.frame.width, shown.layout.frame.height);
    const report = await this.check(pieces, colour, look, house, view, image.data, frame);
    const kept: KeptPainting = { id, house, view, picture: `${this.o.url}/${look}/${id}.png`, at: Date.now(), usd, layout: sha(JSON.stringify(pieces.houses[house])), report, frame };
    await writeFile(join(dir, `${id}.json`), JSON.stringify({ ...kept, prompt: asked.prompt }, null, 1));
    return kept;
  }

  /** Every painting kept for a look, oldest first, with which ones are in use. */
  async list(look: string): Promise<KeptPainting[]> {
    const dir = join(this.o.paintings, look);
    const names = await readdir(dir).catch(() => [] as string[]);
    const used = await this.used(look);
    const out: KeptPainting[] = [];
    for (const name of names.filter((n) => /^\d+\.json$/.test(n))) {
      const kept = JSON.parse(await readFile(join(dir, name), 'utf8')) as KeptPainting & { prompt?: string };
      delete kept.prompt;
      out.push({ ...kept, ...(used.includes(kept.id) ? { used: true } : {}) });
    }
    return out.sort((a, b) => a.id - b.id);
  }

  /**
   * Gives the look's pieces their colours from the chosen paintings (outside
   * views first, so cutaways copy the outside's wall stubs); none puts the
   * kit's colours back. Writes the look where it wins over the shipped one;
   * `tiles` says whether buildings drawn tile by tile follow.
   */
  async use(look: string, ids: number[]): Promise<{ painted: number; pieces: number; tiles: boolean }> {
    const { pieces, colour } = await this.kit(look);
    const chosen = (await this.list(look)).filter((p) => ids.includes(p.id));
    const stale = chosen.find((p) => p.layout !== sha(JSON.stringify(pieces.houses[p.house] ?? null)));
    if (stale) throw new Error(`Painting ${stale.id} was painted over an older bake of its house. Paint it again.`);
    chosen.sort((a, b) => Number(b.view === 'outside') - Number(a.view === 'outside') || a.view.localeCompare(b.view) || a.id - b.id);
    const inFrame = [];
    const extras = new Map<number, CutExtra>();
    for (const p of chosen) {
      const { width, height } = pieces.houses[p.house]!.frame;
      const frame = p.frame ?? guideFrame(width, height);
      let px = await paintingInFrame(await readFile(join(this.o.paintings, look, `${p.id}.png`)), frame);
      // An outside painted with room above the roof: its rooftop extras, then the house's own frame.
      if (p.view === 'outside' && frame.height === height + ROOM) {
        const shown = guideView(pieces, p.house, p.view, colour);
        for (const e of cutExtras(shown.layout, p.view, px, shown.zone!, (r, g, b) => isMagenta(r, g, b) || isFringe(r, g, b))) if (!extras.has(e.piece)) extras.set(e.piece, e);
        px = px.subarray(ROOM * width * 4);
      }
      inFrame.push({ house: p.house, view: p.view, px });
    }
    const { data, painted } = paintPieces(pieces, colour, inFrame);
    const dir = await this.ownCopy(look);
    const { PIECE_FILES: F } = buildingPieces;
    await this.keepExtras(dir, [...extras.values()]);
    await sharp(Buffer.from(data), { raw: { width: colour.width, height: colour.height, channels: 4 } }).png({ compressionLevel: 9 }).toFile(join(dir, F.colour));
    await writeFile(join(dir, 'painted.json'), JSON.stringify({ paintings: chosen.map((p) => p.id) }));
    this.o.pieces.forget(look);
    // The houses are painted whatever becomes of the tile pieces.
    const tiles = (await this.o.follow?.(look).catch(() => false)) ?? false;
    return { painted, pieces: pieces.pieces.length, tiles };
  }

  /**
   * A look's pieces and its colours as they are now, painted where paintings
   * are in use: what a guide shows, so a later view is painted to match the
   * views painted before it.
   */
  private async now(look: string): Promise<{ pieces: LookPieces; colour: Sheet }> {
    const { pieces, colour } = await this.kit(look);
    return { pieces, colour: (await this.o.pieces.sheet(look, 'colour')) ?? colour };
  }

  /** A look's pieces and its kit colours (from before any painting), where it is read from now. */
  private async kit(look: string): Promise<{ pieces: LookPieces; colour: Sheet }> {
    const found = await this.o.pieces.source(look);
    if (!found) throw new Error('That look has no pieces yet. Bake it first.');
    const own = join(found.dir, KIT_COLOUR);
    const file = (await stat(own).then(() => true, () => false)) ? own : join(found.dir, buildingPieces.PIECE_FILES.colour);
    const colour = await decodeSheet(file);
    if (!colour) throw new Error("The look's pieces could not be read.");
    return { pieces: found.pieces, colour };
  }

  /** The look's folder among the Owner's own bakes, copied from the shipped pieces the first time, with the kit's colours kept aside. */
  private async ownCopy(look: string): Promise<string> {
    const found = (await this.o.pieces.source(look))!;
    const dir = join(this.o.baked, look);
    const { PIECE_FILES: F } = buildingPieces;
    await mkdir(dir, { recursive: true });
    const has = (file: string) => stat(file).then(() => true, () => false);
    if (found.dir !== dir) {
      for (const file of Object.values(F)) await copyFile(join(found.dir, file), join(dir, file));
      // Shipped pieces may come painted: their kit colours are kept beside them.
      if (await has(join(found.dir, KIT_COLOUR))) await copyFile(join(found.dir, KIT_COLOUR), join(dir, KIT_COLOUR));
    }
    if (!(await has(join(dir, KIT_COLOUR)))) await copyFile(join(dir, F.colour), join(dir, KIT_COLOUR));
    return dir;
  }

  private async used(look: string): Promise<number[]> {
    const found = await this.o.pieces.source(look);
    if (!found) return [];
    return readFile(join(found.dir, 'painted.json'), 'utf8').then((t) => (JSON.parse(t) as { paintings: number[] }).paintings, () => []);
  }

  private async check(pieces: LookPieces, colour: Sheet, look: string, house: string, view: string, picture: Buffer, frame: Frame): Promise<PaintingReport> {
    const shown = guideView(pieces, house, view, colour);
    const normal = await this.o.pieces.sheet(look, 'normal');
    const painted = await paintingInFrame(picture, frame);
    return checkPainting(painted, shown.px, normal ? composeView(pieces, shown.layout, view, normal) : new Uint8Array(shown.px.length), shown.zone);
  }

  /** Writes a look's rooftop extras beside its pieces, or takes them away when there are none. */
  private async keepExtras(dir: string, cut: CutExtra[]): Promise<void> {
    if (!cut.length) {
      for (const file of Object.values(EXTRA_FILES)) await rm(join(dir, file), { force: true });
      return;
    }
    const { index, sheet } = packExtras(cut);
    await sharp(Buffer.from(sheet.data), { raw: { width: sheet.width, height: sheet.height, channels: 4 } }).png().toFile(join(dir, EXTRA_FILES.colour));
    await writeFile(join(dir, EXTRA_FILES.index), JSON.stringify(index));
  }
}
