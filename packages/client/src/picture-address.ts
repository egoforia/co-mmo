// Which file each picture came from, so the normal-map worker
// (relief-worker.ts) can fetch and unpack it away from the game's own thread.

/** Where the loader fetched each picture from, by its key: Phaser loads through a throwaway address, so the picture itself no longer says. */
const loadedFrom = new Map<string, string>();

/** Notes that the picture `key` is loaded from the file at `url`. */
export function pictureFrom(key: string, url: string): void {
  loadedFrom.set(key, url);
}

/**
 * The address the worker can fetch `picture` from itself, so the game's own
 * thread need not unpack and copy it (an eighth of that thread's time on the
 * Owner's laptop while the maps were made); undefined for one drawn on a canvas.
 */
export function addressOf(key: string, picture: { src?: string }): string | undefined {
  if (!picture.src) return undefined;
  return picture.src.startsWith('blob:') ? loadedFrom.get(key) : picture.src;
}
