import Phaser from 'phaser';
import { FLIP, LitQuad, type LitPart } from './lit-pipeline.ts';

// How scenery that never moves is drawn (world-scene/still-scenery.ts). Phaser
// works out every picture's corners and sends them to the graphics card again
// each frame, and breaks off wherever the paint changes, so a wood of three
// pictures cost hundreds of draws. Here the corners are sent once, in the
// world's own pixels, the camera is applied on the card, and one draw may use
// several pictures. The light is the same as on every other picture.

/** The batcher for still scenery. */
export const LIT_STILL = 'CoMmoLitStill';
/** How many pictures, each with its normal map, one draw may use. A land's trees and rocks are three. */
export const STILL_PAGE = 4;

const slots = Array.from({ length: STILL_PAGE }, (_, i) => i);

/** Applies the camera, and reads which picture and which way round out of Phaser's rotation number. */
const PLACE: LitPart = {
  name: 'CoMmoStillPlace',
  replaces: 'RotDatum',
  additions: {
    vertexHeader: 'uniform mat3 uStillView;',
    vertexProcess: `gl_Position = uProjectionMatrix * vec4((uStillView * vec3(inPosition, 1.0)).xy, 1.0, 1.0);
    float rotation = 0.0;
    outFlipX = 1.0;
    outSlot = inTexDatum;
    if (outSlot > ${FLIP / 2}.0) { outSlot -= ${FLIP}.0; outFlipX = -1.0; }`,
    outVariables: 'varying float outFlipX;\nvarying float outSlot;',
  },
  tags: ['LIGHTING'],
};

/** Turns the normal, already read with the paint, round with a mirrored picture. */
const NORMAL: LitPart = {
  name: 'CoMmoStillNormal',
  replaces: 'NormalMap',
  additions: {
    fragmentProcess: `vec3 facing = normTex.rgb * 2.0 - 1.0;
    facing.x *= outFlipX;
    vec3 normal = normalize(outInverseRotationMatrix * facing);`,
  },
  tags: ['LIGHTING'],
};

/** Reads the paint and the normal map of the picture in this still's slot. */
const PAINT = {
  name: 'CoMmoStillPaint',
  additions: {
    fragmentHeader: `uniform sampler2D uStillPaint[${STILL_PAGE}];
uniform sampler2D uStillNormals[${STILL_PAGE}];`,
    fragmentProcess: `vec4 fragColor;
    vec4 normTex;
    ${slots.map((i) => `${i ? 'else ' : ''}${i < STILL_PAGE - 1 ? `if (outSlot < ${i}.5) ` : ''}{ fragColor = texture2D(uStillPaint[${i}], texCoord); normTex = texture2D(uStillNormals[${i}], texCoord); }`).join('\n    ')}`,
  },
  tags: ['TEXTURE'],
};

/** One still as its corners are sent: its box in the world's pixels, its slot, which way round it is, and its tint. */
export interface StillQuad {
  left: number;
  top: number;
  right: number;
  bottom: number;
  slot: number;
  flip: boolean;
  tint: number;
}

type Context = Phaser.Renderer.WebGL.DrawingContext;
type Wrappers = typeof Phaser.Renderer.WebGL.Wrappers;
/** A compiled program and the corners it reads; Phaser gives none while it still compiles. */
interface Suite {
  program: InstanceType<Wrappers['WebGLProgramWrapper']>;
  vao: InstanceType<Wrappers['WebGLVAOWrapper']>;
}

/** The corners of a scene's still scenery, kept on the graphics card and drawn a run at a time. */
export class LitStill extends LitQuad {
  private suite: Suite | null = null;

  constructor(manager: Phaser.Renderer.WebGL.RenderNodes.RenderNodeManager) {
    super(manager, LIT_STILL, [PLACE, NORMAL]);
    const programs = this.programManager;
    programs.replaceAddition(programs.getAdditionsByTag('TEXTURE')[0]!.name, PAINT);
    programs.setUniform('uStillPaint[0]', slots.map((i) => i * 2));
    programs.setUniform('uStillNormals[0]', slots.map((i) => i * 2 + 1));
    this.updateRenderOptions({ alphaStrategy: 'keep', multiTexturing: false, smoothPixelArt: false, lighting: { selfShadow: { enabled: false } } } as never);
    this.updateShaderConfig();
  }

  /** How many stills there is room for. */
  get room(): number {
    return this.instancesPerBatch;
  }

  /** Sends stills to the graphics card, in place of any it had. */
  send(stills: readonly StillQuad[]): void {
    const { viewF32, viewU32 } = this.vertexBufferLayout.buffer as unknown as { viewF32: Float32Array; viewU32: Uint32Array };
    let at = 0;
    for (const { left, top, right, bottom, slot, flip, tint } of stills) {
      const datum = slot + (flip ? FLIP : 0);
      const [u0, u1] = flip ? [1, 0] : [0, 1];
      // Phaser's corners, in Phaser's order; paint is stored bottom up.
      for (const [x, y, u, v] of [[left, bottom, u0, 0], [left, top, u0, 1], [right, bottom, u1, 0], [right, top, u1, 1]] as const) {
        viewF32[at++] = x;
        viewF32[at++] = y;
        viewF32[at++] = u;
        viewF32[at++] = v;
        viewF32[at++] = datum;
        viewU32[at++] = 0;
        viewU32[at++] = (0xff000000 | tint) >>> 0;
      }
    }
    this.manager.renderer.glWrapper.updateVAO({ vao: null } as never);
    this.vertexBufferLayout.buffer.update(at * 4);
  }

  /** Draws the stills `from` up to `to`, whose paint and normal maps are `textures`, in turn. `first` in a frame sets the camera and the light. */
  drawRun(context: Context, textures: Phaser.Renderer.WebGL.Wrappers.WebGLTextureWrapper[], from: number, to: number, first: boolean): void {
    this.manager.startStandAloneRender();
    if (first) {
      const m = context.camera!.getViewMatrix(!context.useCanvas);
      this.programManager.setUniform('uStillView', [m.a, m.b, 0, m.c, m.d, 0, m.e, m.f, 1]);
      this.setupUniforms(context);
      // The frame's other runs use this program too, which has the camera and the light set.
      this.suite = this.programManager.getCurrentProgramSuite() as Suite | null;
      if (this.suite) this.programManager.applyUniforms(this.suite.program);
    }
    const { suite } = this;
    if (!suite) return;
    this.manager.renderer.drawElements(context, textures, suite.program, suite.vao, (to - from) * this.indicesPerInstance, from * this.bytesPerIndexPerInstance);
  }
}

/** The render nodes the game registers at boot. */
export const STILL_NODES = { [LIT_STILL]: LitStill };
