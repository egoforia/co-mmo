import type Phaser from 'phaser';

/**
 * Adds a canvas we painted as the picture `key`. Phaser's own addCanvas also
 * reads every pixel back from the graphics card, for games that change pixels
 * by hand; we never do, and reading back all of a land's tiles and walls
 * stopped the game for a quarter of a second.
 */
export function addPicture(textures: Phaser.Textures.TextureManager, key: string, canvas: HTMLCanvasElement): void {
  // Typed for images only, but it takes a canvas as well (Phaser's TextureSource knows it for one).
  textures.addImage(key, canvas as unknown as HTMLImageElement);
}
