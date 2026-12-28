import Phaser from 'phaser';
import { fitOf, onFitChange } from '@co-mmo/shared';
import type { ReliefJob } from './relief-worker.ts';
import { DRAWN_EVERY, drawnKeys, nextKey, type Drawn } from './normal-map-order.ts';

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
 * or repainted, worked out in a worker a few at a time: pictures being drawn
 * first, one started and one handed to the graphics card a frame
 * (normal-map-order.ts). Painted maps named `<key>-normal` win.
 */
export function shadePictures(scene: Phaser.Scene): void {
  const worker = new Worker(new URL('./relief-worker.ts', import.meta.url), { type: 'module' });
  const queue = new Set(scene.textures.getTextureKeys().filter(isPicture));
  const working = new Map<number, { key: string; source: unknown }>();
  const ready: { key: string; source: unknown; picture: ImageBitmap }[] = [];
  let drawn = new Set<string>();
  let frame = 0;
  let next = 0;
  let closed = false;

  /** Starts working out one waiting picture, if there is room; a painted map is handed over instead. */
  const startOne = () => {
    while (working.size < AT_ONCE) {
      const key = nextKey(queue, drawn);
      if (key === undefined) return;
      queue.delete(key);
      if (!scene.textures.exists(key)) continue;
      const texture = scene.textures.get(key);
      const painted = `${key}-normal`;
      // A normal map painted in the Art tab wins over one worked out here.
      if (scene.textures.exists(painted)) {
        setNormalMap(texture, scene.textures.get(painted).getSourceImage() as HTMLImageElement);
        return;
      }
      const source = texture.getSourceImage() as HTMLImageElement | HTMLCanvasElement;
      const shape = standIns.get(source) ?? source;
      if (!shape.width || !shape.height || shape.width * shape.height > MAX_PIXELS) continue;
      const id = next++;
      const emissiveScale = emissiveScaleFor(key);
      working.set(id, { key, source });
      void createImageBitmap(shape).then(
        (picture) => worker.postMessage({ id, picture, emissiveScale } satisfies ReliefJob, [picture]),
        () => working.delete(id),
      );
      return;
    }
  };
  worker.onmessage = (event: MessageEvent<ReliefJob>) => {
    const { id, picture } = event.data;
    const job = working.get(id);
    working.delete(id);
    if (!closed && job) ready.push({ ...job, picture });
    else picture.close();
  };
  /** Each frame: hand one finished map to the card, and start one more. */
  const step = () => {
    if (frame++ % DRAWN_EVERY === 0) drawn = drawnKeys(scene.children.list as unknown as Drawn[]);
    const done = ready.shift();
    // Skip a map for a picture that was repainted or dropped meanwhile.
    if (done && scene.textures.exists(done.key) && scene.textures.get(done.key).getSourceImage() === done.source) {
      setNormalMap(scene.textures.get(done.key), done.picture);
    } else done?.picture.close();
    startOne();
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
  };
  const offFit = onFitChange((asset) => {
    if (scene.textures.exists(asset) && isPicture(asset)) queue.add(asset);
  });
  scene.textures.on(Phaser.Textures.Events.ADD, onAdd);
  scene.events.on(Phaser.Scenes.Events.POST_UPDATE, step);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    closed = true;
    offFit();
    scene.textures.off(Phaser.Textures.Events.ADD, onAdd);
    scene.events.off(Phaser.Scenes.Events.POST_UPDATE, step);
    for (const r of ready.splice(0)) r.picture.close();
    worker.terminate();
  });
}
