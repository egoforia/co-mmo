import { normalMapOf } from './relief.ts';

// Works out normal maps away from the game's own thread, so a big picture
// never makes the game stutter. Takes a picture, hands back its map.

/** A picture to work out: itself, or the address the worker fetches and unpacks it from, which spares the game's thread the copying. */
export interface ReliefJob {
  id: number;
  picture: ImageBitmap | string;
  emissiveScale?: number;
}

/** The map handed back for a job; none when its address gave no picture. */
export interface ReliefDone {
  id: number;
  picture?: ImageBitmap;
}

/** The picture at `url`; undefined when it cannot be had. */
async function fetched(url: string): Promise<ImageBitmap | undefined> {
  try {
    const res = await fetch(url);
    return res.ok ? await createImageBitmap(await res.blob()) : undefined;
  } catch {
    return undefined;
  }
}

function mapOf(picture: ImageBitmap, emissiveScale: number): ImageBitmap {
  const { width: w, height: h } = picture;
  const canvas = new OffscreenCanvas(w, h);
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(picture, 0, 0);
  picture.close();
  ctx.putImageData(new ImageData(normalMapOf(ctx.getImageData(0, 0, w, h).data, w, h, emissiveScale), w, h), 0, 0);
  return canvas.transferToImageBitmap();
}

async function work({ id, picture, emissiveScale = 1 }: ReliefJob): Promise<void> {
  const from = typeof picture === 'string' ? await fetched(picture) : picture;
  const map = from && mapOf(from, emissiveScale);
  (self as unknown as Worker).postMessage({ id, picture: map } satisfies ReliefDone, map ? [map] : []);
}

self.onmessage = (event: MessageEvent<ReliefJob>) => void work(event.data);
