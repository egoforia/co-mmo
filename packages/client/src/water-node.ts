import { TILE_PIXELS } from '@co-mmo/shared';
import { LitTiles } from './lit-pipeline.ts';
import { DIAMOND_BLEED } from './textures.ts';

// How moving water and lava are drawn: the lit tile batcher, with one more
// shader part that reads the painted picture a few pixels to the side, by slow
// waves. The picture itself is painted once and never changes, so a lake costs
// the processor nothing: swaying it on a canvas and sending it to the graphics
// card 12 times a second took a whole frame each time. The picture's tiles run
// on past their diamonds to fill their slots (moving-water.ts), so the shader
// always has paint to read, and it cuts the diamonds' edges itself, which
// hold still while the paint within them sways.

/** The batcher for water. */
export const LIT_WATER = 'CoMmoLitWater';
/** The batcher for lava, which sways slower. */
export const LIT_LAVA = 'CoMmoLitLava';

/** How far, in the tile's pixels, the waves bend the picture at most. */
export const BEND = 2.5;

/** The sway's place repeats after this many sways, as its second wave runs at 0.6 of the first's pace. */
const BEAT = 5;

/** Seconds one sway of the waves takes: slow, so a fight on a lakeshore never feels busy; lava slower. */
export function waveSeconds(lava: boolean): number {
  return lava ? 11 : 6;
}

/** How far into its sway the water is after `seconds`, in radians, kept small so the shader's sums stay exact. */
export function waveTurn(seconds: number, lava: boolean): number {
  return ((seconds / waveSeconds(lava)) % BEAT) * Math.PI * 2;
}

const glsl = (n: number) => n.toFixed(6);

/**
 * Bends each row of the tile sideways, then each column up and down, by two
 * slow waves whose lengths divide the tile, so the bent picture still meets
 * itself at every edge. `tile` is the place in the square tile, 0 to 1 each
 * way, of a pixel in the diamond.
 */
const WATER = {
  name: 'CoMmoWater',
  additions: {
    fragmentHeader: `uniform float uWaveTurn;
float coMmoBend (float at, float turn, float longShare, float shortShare, float longPace, float shortPace)
{
    return ${glsl(BEND / TILE_PIXELS)} * (longShare * sin(at * 6.283185 + turn * longPace) + shortShare * sin(at * 12.566371 + turn * shortPace));
}`,
    texCoord: `vec2 inSlot = (texCoord - outFrame.xy) / outFrame.zw;
    vec2 square = vec2(inSlot.x * 2.0 - 1.0, 2.0 - inSlot.y * 2.0);
    vec2 tile = vec2(square.y + square.x, square.y - square.x) * 0.5;
    vec2 within = smoothstep(${glsl(-DIAMOND_BLEED / TILE_PIXELS - 0.012)}, ${glsl(-DIAMOND_BLEED / TILE_PIXELS)}, tile) * (1.0 - smoothstep(${glsl(1 + DIAMOND_BLEED / TILE_PIXELS)}, ${glsl(1 + DIAMOND_BLEED / TILE_PIXELS + 0.012)}, tile));
    float inDiamond = within.x * within.y;
    float bendDown = coMmoBend(tile.x, uWaveTurn, 0.35, 0.65, 0.6, -1.0);
    float bendAcross = coMmoBend(tile.y + bendDown, uWaveTurn, 0.65, 0.35, 1.0, 0.6);
    texCoord += vec2(bendAcross - bendDown, -bendAcross - bendDown) * 0.5 * outFrame.zw;`,
    fragmentProcess: 'fragColor *= inDiamond;',
  },
};

/** The seconds on the world's clock, set each frame. */
let clock = 0;

/** Tells the water what time it is, once a frame. */
export function setWaterClock(seconds: number): void {
  clock = seconds;
}

/** Water tiles: lit as the ground is, their painted picture swaying. */
class WaterTiles extends LitTiles {
  constructor(manager: Phaser.Renderer.WebGL.RenderNodes.RenderNodeManager, name = LIT_WATER, private readonly lava = false) {
    super(manager, name);
    this.programManager.addAddition(WATER as Phaser.Types.Renderer.WebGL.ShaderAdditionConfig);
  }

  override setupUniforms(drawingContext: Phaser.Renderer.WebGL.DrawingContext): void {
    super.setupUniforms(drawingContext);
    this.programManager.setUniform('uWaveTurn', waveTurn(clock, this.lava));
  }
}

class LavaTiles extends WaterTiles {
  constructor(manager: Phaser.Renderer.WebGL.RenderNodes.RenderNodeManager) {
    super(manager, LIT_LAVA, true);
  }
}

/** The render nodes the game registers at boot, beside lit-pipeline.ts's. */
export const WATER_NODES = { [LIT_WATER]: WaterTiles, [LIT_LAVA]: LavaTiles };
