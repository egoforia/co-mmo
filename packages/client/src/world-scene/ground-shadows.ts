// The soft shadows under a chunk's trees and rocks, drawn in one go. They all
// use one picture, lie on the ground at one depth and never move, yet as
// pictures of their own they were a third of all the pictures on screen, each
// placed and sent to the graphics card again every frame. One layer sends
// them once and keeps them there (Phaser's SpriteGPULayer).

import Phaser from 'phaser';
import { CONTACT_SHADOW_KEY, SHOWN } from './atmosphere.ts';
import { keepBox } from './cull.ts';

/** A shadow's middle on the screen plane and how wide it lies. */
export interface GroundShadow {
  x: number;
  y: number;
  width: number;
}

/** The box round shadows, each half as tall as it is wide. */
export function shadowsBox(shadows: readonly GroundShadow[]): { left: number; top: number; right: number; bottom: number } {
  const box = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
  for (const { x, y, width } of shadows) {
    box.left = Math.min(box.left, x - width / 2);
    box.right = Math.max(box.right, x + width / 2);
    box.top = Math.min(box.top, y - width / 4);
    box.bottom = Math.max(box.bottom, y + width / 4);
  }
  return box;
}

/** Lays shadows at one depth, looking as `addContactShadow` makes them; nothing while the pad is not painted, or without WebGL, which the layer needs. */
export function addGroundShadows(scene: Phaser.Scene, shadows: readonly GroundShadow[], depth: number): Phaser.GameObjects.SpriteGPULayer | undefined {
  if (!shadows.length || scene.game.renderer.type !== Phaser.WEBGL || !scene.textures.exists(CONTACT_SHADOW_KEY)) return undefined;
  const layer = scene.add.spriteGPULayer(CONTACT_SHADOW_KEY, shadows.length);
  const tint = SHOWN.shadow.tint;
  for (const { x, y, width } of shadows) {
    layer.addMember({
      x,
      y,
      scaleX: width / layer.frame.realWidth,
      scaleY: width / 2 / layer.frame.realHeight,
      alpha: SHOWN.shadow.alpha,
      tintTopLeft: tint,
      tintTopRight: tint,
      tintBottomLeft: tint,
      tintBottomRight: tint,
    });
  }
  layer.setData('unlit', true).setData('keepLook', true);
  layer.setDepth(depth);
  keepBox(layer, shadowsBox(shadows));
  return layer;
}
