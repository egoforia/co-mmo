// Show or hide a thing in a picture, for free, from the Studio's object list
// (art-studio/objects.ts). Hiding cuts a thing's box out when nothing else
// sits there: no other thing's box overlaps it and its box's edge is mostly
// clear background, so only the thing goes. Anything else needs the model to
// paint what was behind it, which is a reviewed repaint chosen in the Studio.
// Each change is the picture's new version; a hidden thing comes back from
// the version that still shows it.

import sharp from 'sharp';
import type { HiddenObject, ObjectList, PictureObject, PictureObjects } from './objects.ts';

/** Box overlap (share of the smaller box) past which two things are taken to sit on each other. */
const OVERLAP = 0.04;
/** Share of a box's edge that must be clear background for a free cut. */
const CLEAR_EDGE = 0.7;
/** Pixels added around a box, so a thing's soft edge goes with it. */
const PAD = 2;

type Box = PictureObject['box'];

/** How much two boxes overlap, as a share of the smaller one. */
export function overlap(a: Box, b: Box): number {
  const w = Math.min(a[2], b[2]) - Math.max(a[0], b[0]);
  const h = Math.min(a[3], b[3]) - Math.max(a[1], b[1]);
  if (w <= 0 || h <= 0) return 0;
  const area = (x: Box) => (x[2] - x[0]) * (x[3] - x[1]);
  return (w * h) / Math.max(1e-9, Math.min(area(a), area(b)));
}

/** A box in pixels, grown by PAD and kept inside the picture. */
function pixels(box: Box, width: number, height: number): { left: number; top: number; right: number; bottom: number } {
  return {
    left: Math.max(0, Math.floor(box[0] * width) - PAD),
    top: Math.max(0, Math.floor(box[1] * height) - PAD),
    right: Math.min(width, Math.ceil(box[2] * width) + PAD),
    bottom: Math.min(height, Math.ceil(box[3] * height) + PAD),
  };
}

/** The picture's pixels as RGBA. */
async function rgba(png: Buffer): Promise<{ data: Buffer; width: number; height: number }> {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

/** Share of the pixels on a box's edge that are clear (alpha under 16). */
function clearEdge(px: { data: Buffer; width: number; height: number }, box: Box): number {
  const b = pixels(box, px.width, px.height);
  let clear = 0;
  let all = 0;
  const at = (x: number, y: number) => {
    all++;
    if (px.data[(y * px.width + x) * 4 + 3]! < 16) clear++;
  };
  for (let x = b.left; x < b.right; x++) [b.top, b.bottom - 1].forEach((y) => at(x, y));
  for (let y = b.top + 1; y < b.bottom - 1; y++) [b.left, b.right - 1].forEach((x) => at(x, y));
  return all ? clear / all : 0;
}

/** Indexes of the things that can be cut out for free. */
export async function cuttable(png: Buffer, objects: readonly PictureObject[]): Promise<number[]> {
  const px = await rgba(png);
  return objects.flatMap((o, i) => {
    const alone = objects.every((other, j) => j === i || overlap(o.box, other.box) <= OVERLAP);
    return alone && clearEdge(px, o.box) >= CLEAR_EDGE ? [i] : [];
  });
}

/** The picture with these boxes cut to clear background. */
export async function cutBoxes(png: Buffer, boxes: readonly Box[]): Promise<Buffer> {
  const px = await rgba(png);
  for (const box of boxes) {
    const b = pixels(box, px.width, px.height);
    for (let y = b.top; y < b.bottom; y++) px.data.fill(0, (y * px.width + b.left) * 4, (y * px.width + b.right) * 4);
  }
  return sharp(px.data, { raw: { width: px.width, height: px.height, channels: 4 } }).png().toBuffer();
}

/** The picture with these boxes copied back from an earlier one (resized to match when its size differs). */
export async function bringBack(png: Buffer, earlier: Buffer, boxes: readonly Box[]): Promise<Buffer> {
  const px = await rgba(png);
  const { data } = await sharp(earlier).ensureAlpha().resize(px.width, px.height, { fit: 'fill' }).raw().toBuffer({ resolveWithObject: true });
  for (const box of boxes) {
    const b = pixels(box, px.width, px.height);
    for (let y = b.top; y < b.bottom; y++) data.copy(px.data, (y * px.width + b.left) * 4, (y * px.width + b.left) * 4, (y * px.width + b.right) * 4);
  }
  return sharp(px.data, { raw: { width: px.width, height: px.height, channels: 4 } }).png().toBuffer();
}

/** What hide and show need from the Studio. */
export interface EditDeps {
  objects: PictureObjects;
  picture: (asset: string) => Promise<Buffer | undefined>;
  versionPicture: (asset: string, version: string) => Promise<Buffer | undefined>;
  saveEdit: (asset: string, png: Buffer) => Promise<string>;
}

/** A plain reason a hide or show cannot happen. */
export class EditRefused extends Error {}

/** Hides these things (indexes in the list) for free, or refuses when one needs a repaint. Returns the new picture's list. */
export async function hideObjects(deps: EditDeps, asset: string, indexes: readonly number[]): Promise<ObjectList> {
  const png = await deps.picture(asset);
  const list = png && (await deps.objects.kept(png));
  if (!png || !list) throw new EditRefused('Find its objects first.');
  const picked = [...new Set(indexes)].filter((i) => list.objects[i]);
  if (!picked.length) throw new EditRefused('Choose something to hide.');
  const free = new Set(await cuttable(png, list.objects));
  if (!picked.every((i) => free.has(i))) throw new EditRefused('Something sits behind it, so it needs a repaint.');
  const next = await cutBoxes(png, picked.map((i) => list.objects[i]!.box));
  const from = await deps.saveEdit(asset, next);
  const hidden: HiddenObject[] = [...(list.hidden ?? []), ...picked.map((i) => ({ ...list.objects[i]!, from }))];
  const out: ObjectList = { ...list, objects: list.objects.filter((_, i) => !picked.includes(i)), hidden };
  await deps.objects.put(next, out);
  return out;
}

/** Brings hidden things (indexes in the hidden list) back from the versions that still show them. */
export async function showObjects(deps: EditDeps, asset: string, indexes: readonly number[]): Promise<ObjectList> {
  let png = await deps.picture(asset);
  const list = png && (await deps.objects.kept(png));
  if (!png || !list?.hidden?.length) throw new EditRefused('Nothing is hidden in this picture.');
  const picked = [...new Set(indexes)].filter((i) => list.hidden![i]);
  if (!picked.length) throw new EditRefused('Choose something to show.');
  for (const from of new Set(picked.map((i) => list.hidden![i]!.from))) {
    const earlier = await deps.versionPicture(asset, from);
    if (!earlier) throw new EditRefused('The version that shows it is not there any more.');
    png = await bringBack(png, earlier, picked.filter((i) => list.hidden![i]!.from === from).map((i) => list.hidden![i]!.box));
  }
  await deps.saveEdit(asset, png);
  const back = picked.map((i) => ({ name: list.hidden![i]!.name, box: list.hidden![i]!.box }));
  const out: ObjectList = { ...list, objects: [...list.objects, ...back], hidden: list.hidden.filter((_, i) => !picked.includes(i)) };
  await deps.objects.put(png, out);
  return out;
}
