import type Phaser from 'phaser';

/**
 * Adds a canvas we painted as the picture `key`. Phaser's own addCanvas also
 * reads every pixel back from the graphics card, for games that change pixels
 * by hand; we never do, and reading back all of a land's tiles and walls
 * stopped the game for a quarter of a second. A canvas painted again later is
 * sent to the graphics card with `repaintPicture`.
 */
export function addPicture(textures: Phaser.Textures.TextureManager, key: string, canvas: HTMLCanvasElement): void {
  // Typed for images only, but it takes a canvas as well (Phaser's TextureSource knows it for one).
  textures.addImage(key, canvas as unknown as HTMLImageElement);
}

/** Sends the picture `key`'s canvas to the graphics card again, after painting it anew. */
export function repaintPicture(textures: Phaser.Textures.TextureManager, key: string): void {
  textures.get(key).source[0]!.update();
}
