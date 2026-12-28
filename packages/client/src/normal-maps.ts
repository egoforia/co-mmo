import Phaser from 'phaser';
import { fitOf, onFitChange } from '@co-mmo/shared';
import type { ReliefDone, ReliefJob } from './relief-worker.ts';
import { addressOf } from './picture-address.ts';

// Normal maps tell the light which way each pixel of a picture faces, so a
// lantern lights the near side of a face, a roof or a tree. Players never see
// them. Every painted picture gets one worked out from its own outline and
// shading (the Owner chose this, with painted maps from the Art tab replacing
// them): edges round away like a soft relief, light and dark paint adds the
// small bumps. Each walk frame and direction is its own painted picture, so
// each gets its own map.

/** Biggest picture worked out (pixels); bigger ones stay flat. */
const MAX_PIXELS = 3000 * 3000;
/** Pictures being worked out at once. */
const AT_ONCE = 2;

/**
 * Stand-ins to work maps out from, by picture: for pictures whose see-through
 * edges are not outlines (the diamond ground tiles), the same paint running
 * on past those edges, so the map has no rim.
 */
const standIns = new WeakMap<object, HTMLCanvasElement>();

/** Works `picture`'s normal map out from `standIn`, the same paint without its see-through edges. */
export function reliefFrom(picture: HTMLCanvasElement, standIn: HTMLCanvasElement): void {
  standIns.set(picture, standIn);
}

/** True for textures that are pictures of the world rather than Phaser's own. */
function isPicture(key: string): boolean {
  return !key.startsWith('__') && !key.endsWith('-normal');
}

/** Self-glow scale for `key`: tile strips and masonry faces stay matte unless fitted otherwise. */
function emissiveScaleFor(key: string): number {
  const own = fitOf(key)?.light?.emissive;
  if (own !== undefined) return own;
  if (key.startsWith('tileset-') || key.includes('-face-') || key.includes('-cap-')) return 0;
  return 1;
}

/** Hands `map` to the light as `texture`'s normal map, in place of any it had. */
function setNormalMap(texture: Phaser.Textures.Texture, map: HTMLImageElement | HTMLCanvasElement | ImageBitmap): void {
  for (const old of texture.dataSource) old.destroy();
  texture.dataSource.length = 0;
  texture.setDataSource(map as HTMLImageElement);
}

/**
 * Gives every picture in `scene` a normal map, now and whenever one is added
 * or repainted, worked out in a worker a few at a time. Painted maps named
 * `<key>-normal` win.
 */
export function shadePictures(scene: Phaser.Scene): void {
  const worker = new Worker(new URL('./relief-worker.ts', import.meta.url), { type: 'module' });
  const queue = new Set(scene.textures.getTextureKeys().filter(isPicture));
  const working = new Map<number, { key: string; source: unknown; copy: () => void }>();
  let next = 0;
  let closed = false;

  /** Hands the worker a copy of the picture, for one it cannot fetch. */
  const copy = (id: number, shape: HTMLImageElement | HTMLCanvasElement, emissiveScale: number) =>
    void createImageBitmap(shape).then(
      (picture) => worker.postMessage({ id, picture, emissiveScale } satisfies ReliefJob, [picture]),
      () => { working.delete(id); pump(); },
    );

  const pump = () => {
    for (const key of queue) {
      if (working.size >= AT_ONCE) return;
      queue.delete(key);
      if (!scene.textures.exists(key)) continue;
      const texture = scene.textures.get(key);
      const painted = `${key}-normal`;
      // A normal map painted in the Art tab wins over one worked out here.
      if (scene.textures.exists(painted)) {
        setNormalMap(texture, scene.textures.get(painted).getSourceImage() as HTMLImageElement);
        continue;
      }
      const source = texture.getSourceImage() as HTMLImageElement | HTMLCanvasElement;
      const shape = standIns.get(source) ?? source;
      if (!shape.width || !shape.height || shape.width * shape.height > MAX_PIXELS) continue;
      const id = next++;
      const emissiveScale = emissiveScaleFor(key);
      const url = shape === source ? addressOf(key, source as { src?: string }) : undefined;
      working.set(id, { key, source, copy: () => copy(id, shape, emissiveScale) });
      // Whole addresses: a worker reads a bare path from where its own file is.
      if (url) worker.postMessage({ id, picture: new URL(url, location.href).href, emissiveScale } satisfies ReliefJob);
      else copy(id, shape, emissiveScale);
    }
  };
  worker.onmessage = (event: MessageEvent<ReliefDone>) => {
    const { id, picture } = event.data;
    const job = working.get(id);
    if (!picture) return job?.copy();
    working.delete(id);
    // Skip a map for a picture that was repainted or dropped meanwhile.
    if (!closed && job && scene.textures.exists(job.key) && scene.textures.get(job.key).getSourceImage() === job.source) {
      setNormalMap(scene.textures.get(job.key), picture);
    } else picture.close();
    if (!closed) pump();
  };
  // A painted map needs no worker, so it is handed over at once rather than
  // waiting behind the pictures being worked out (a kit house stood while
  // they were showed unlit until its turn came).
  const painted = (key: string): boolean => {
    const map = `${key}-normal`;
    if (!scene.textures.exists(key) || !scene.textures.exists(map)) return false;
    setNormalMap(scene.textures.get(key), scene.textures.get(map).getSourceImage() as HTMLImageElement);
    queue.delete(key);
    return true;
  };
  const onAdd = (key: string) => {
    const picture = isPicture(key) ? key : key.endsWith('-normal') ? key.slice(0, -'-normal'.length) : undefined;
    // A painted map arriving after its picture replaces the worked-out one.
    if (picture && !painted(picture)) queue.add(picture);
    pump();
  };
  const offFit = onFitChange((asset) => {
    if (scene.textures.exists(asset) && isPicture(asset)) {
      queue.add(asset);
      pump();
    }
  });
  scene.textures.on(Phaser.Textures.Events.ADD, onAdd);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    closed = true;
    offFit();
    scene.textures.off(Phaser.Textures.Events.ADD, onAdd);
    worker.terminate();
  });
  pump();
}
