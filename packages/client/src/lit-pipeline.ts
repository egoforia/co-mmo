import Phaser from 'phaser';
import { RIM_LIGHT, type Sun } from '@co-mmo/shared';

// How every world picture is lit: Phaser's lighting, plus the sun or moon
// shining from one side and a rim light on characters. Each pixel is its
// painted colour times the sky's colour (all round, and more on the side
// facing the sun), plus lamps nearby, plus the rim on outlines. The same sum
// is `lightOn` in @co-mmo/shared, which God's View previews with.
//
// Phaser 4 draws through render nodes. Our nodes are Phaser's own quad and
// tile batchers with three of their lighting shader parts swapped for ours
// (docs: node_modules/phaser/skills/custom-rendering), so batching, tints
// and Phaser's lamps keep working. A Phaser.Game registers them with
// `render: { renderNodes: LIT_NODES }`; `lights.ts` gives them to pictures.

/** The batcher for scenery and buildings. */
export const LIT = 'CoMmoLit';
/** The batcher for characters, creatures and what they hold: the same, with a rim light. */
export const LIT_FIGURE = 'CoMmoLitFigure';
/** The batcher for tile layers (the ground). */
export const LIT_TILES = 'CoMmoLitTiles';
/** The submitter that tells the shader when a picture is shown mirrored. */
export const LIT_SUBMITTER = 'CoMmoLitSubmitter';

// Phaser passes each picture's turn (radians, within ±2π) to the shader in
// one number. A mirrored picture's normal map must face the other way too,
// so its turn is sent FLIP higher and the vertex shader takes it back off.
export const FLIP = 100;

/** Reads the turn and the mirror flag out of Phaser's rotation number. */
const ROTATION = {
  name: 'CoMmoRotDatum',
  replaces: 'RotDatum',
  additions: {
    vertexProcess: `float rotation = inTexDatum;
    outFlipX = 1.0;
    if (rotation > ${FLIP / 2}.0) { rotation -= ${FLIP}.0; outFlipX = -1.0; }`,
    outVariables: 'varying float outFlipX;',
  },
  tags: ['LIGHTING'],
};

/** Reads the normal map, mirrored with its picture; its alpha holds how much the pixel glows by itself. */
const NORMAL = {
  name: 'CoMmoNormalMap',
  replaces: 'NormalMap',
  additions: {
    fragmentProcess: `vec4 normTex = texture2D(uNormSampler, texCoord);
    vec3 facing = normTex.rgb * 2.0 - 1.0;
    facing.x *= outFlipX;
    vec3 normal = normalize(outInverseRotationMatrix * facing);`,
  },
  tags: ['LIGHTING'],
};

/** The light that reaches a pixel: sky, sun or moon, lamps and rim. */
const APPLY = {
  name: 'CoMmoLighting',
  replaces: 'ApplyLighting',
  additions: {
    fragmentHeader: `uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform float uFill;
uniform vec3 uRim;

vec4 coMmoLight (vec4 color, vec3 normal, float glow)
{
    vec2 res = vec2(min(uResolution.x, uResolution.y)) * uCamera.w;

    // The sky all round, and the sun or moon on the side facing it.
    vec3 light = uAmbientLightColor * (uFill + uSunColor * max(dot(normal, uSunDir), 0.0));

    // Lamps nearby.
    for (int index = 0; index < kMaxLights; ++index)
    {
        if (index < uLightCount)
        {
            Light lamp = uLights[index];
            vec3 lampDir = vec3((lamp.position.xy / res) - (gl_FragCoord.xy / res), 0.1);
            float distToSurf = length(lampDir) * uCamera.w;
            float radius = (lamp.radius / res.x * uCamera.w) * uCamera.w;
            float attenuation = clamp(1.0 - distToSurf * distToSurf / (radius * radius), 0.0, 1.0);
            light += lamp.color * max(dot(normal, normalize(lampDir)), 0.0) * attenuation * lamp.intensity;
        }
    }

    // The rim: outlines, where the surface turns away from us.
    float edge = 1.0 - clamp(normal.z, 0.0, 1.0);
    light += uRim * edge * edge;

    // Crisp self-lit cores (flames, Wishstuff orbs, runes, spore-veins) packed
    // inverted in the normal map's alpha (1.0 = matte, 0.0 = full glow), no bloom.
    vec3 lit = color.rgb * light;
    return vec4(mix(lit, max(lit, color.rgb), glow), color.a);
}`,
    fragmentProcess: 'fragColor = coMmoLight(fragColor, normal, 1.0 - normTex.a);',
  },
  tags: ['LIGHTING'],
};

/** The sun or moon and how much the sky lights all round, shared by every lit batcher. */
const sky = { sun: { dir: [0, 0, 1], color: [0, 0, 0] } as Sun, fill: 1 };

/** Sets the sun or moon and the sky's all-round share for this frame. */
export function setSun(sun: Sun, fill: number): void {
  sky.sun = sun;
  sky.fill = fill;
}

/** A part of Phaser's lighting shader and the one of ours that takes its place. */
export type LitPart = Phaser.Types.Renderer.WebGL.ShaderAdditionConfig & { replaces: string };

const PARTS: readonly LitPart[] = [ROTATION, NORMAL, APPLY];

type Quad = Phaser.Renderer.WebGL.RenderNodes.BatchHandlerQuad;

/**
 * Swaps our shader parts into a Phaser batcher, in the places of the parts
 * they replace. They have names of their own, because Phaser keeps compiled
 * shaders by the names of their parts.
 */
function useOurLighting(node: Quad, parts: readonly LitPart[]): void {
  for (const { replaces, ...part } of parts) {
    // Phaser switches LIGHTING parts on and off together, so ours start in the state of the part they replace.
    const old = node.programManager.getAddition(replaces);
    if (!old) throw new Error(`Phaser's lighting shader has no ${replaces} part to replace`);
    node.programManager.replaceAddition(replaces, { ...part, disable: !!old.disable } as Phaser.Types.Renderer.WebGL.ShaderAdditionConfig);
  }
}

/** Sends the sun, sky and rim to the shader while it draws lit pictures. */
function setLightUniforms(node: Quad, rim: readonly number[]): void {
  if (!node.renderOptions.lighting) return;
  const { dir, color } = sky.sun;
  const set = node.programManager.setUniform.bind(node.programManager);
  set('uSunDir', [dir[0], dir[1], dir[2]]);
  set('uSunColor', [color[0], color[1], color[2]]);
  set('uFill', sky.fill);
  set('uRim', [rim[0], rim[1], rim[2]]);
}

const NO_RIM = [0, 0, 0];

/** Pictures of scenery and buildings, lit by the sky, sun and lamps. */
export class LitQuad extends Phaser.Renderer.WebGL.RenderNodes.BatchHandlerQuad {
  protected rim: readonly number[] = NO_RIM;

  constructor(manager: Phaser.Renderer.WebGL.RenderNodes.RenderNodeManager, name = LIT, parts: readonly LitPart[] = []) {
    super(manager, { name });
    useOurLighting(this, PARTS.map((part) => parts.find((p) => p.replaces === part.replaces) ?? part));
  }

  override setupUniforms(drawingContext: Phaser.Renderer.WebGL.DrawingContext): void {
    super.setupUniforms(drawingContext);
    setLightUniforms(this, this.rim);
  }
}

/** The same, with the rim light that keeps characters readable. */
export class LitFigureQuad extends LitQuad {
  constructor(manager: Phaser.Renderer.WebGL.RenderNodes.RenderNodeManager) {
    super(manager, LIT_FIGURE);
    this.rim = RIM_LIGHT;
  }
}

/** Tile layers (the ground), lit the same way as scenery. */
export class LitTiles extends Phaser.Renderer.WebGL.RenderNodes.BatchHandlerTileSprite {
  constructor(manager: Phaser.Renderer.WebGL.RenderNodes.RenderNodeManager) {
    super(manager, { name: LIT_TILES });
    useOurLighting(this, PARTS);
  }

  override setupUniforms(drawingContext: Phaser.Renderer.WebGL.DrawingContext): void {
    super.setupUniforms(drawingContext);
    setLightUniforms(this, NO_RIM);
  }
}

/** What Phaser's quad submitter keeps for lighting; not in its published types. */
interface LightingOptions { _lightingOptions: { normalMapRotation: number } }

/** Phaser's quad submitter, which also marks pictures shown mirrored so their normal maps turn round with them. */
export class LitSubmitter extends Phaser.Renderer.WebGL.RenderNodes.SubmitterQuad {
  constructor(manager: Phaser.Renderer.WebGL.RenderNodes.RenderNodeManager) {
    super(manager, { name: LIT_SUBMITTER });
  }

  override setRenderOptions(gameObject: Phaser.GameObjects.GameObject, normalMap?: Phaser.Renderer.WebGL.Wrappers.WebGLTextureWrapper, normalMapRotation?: number): void {
    super.setRenderOptions(gameObject, normalMap, normalMapRotation);
    const pic = gameObject as Phaser.GameObjects.Image;
    if (pic.lighting && pic.flipX) (this as unknown as LightingOptions)._lightingOptions.normalMapRotation += FLIP;
  }
}

/** The render nodes the game registers at boot. */
export const LIT_NODES = { [LIT]: LitQuad, [LIT_FIGURE]: LitFigureQuad, [LIT_TILES]: LitTiles, [LIT_SUBMITTER]: LitSubmitter };
