import type Phaser from 'phaser';
import { BIOMES, WALK_FRAMES, biomeLook, type ArtEntry, type ArtManifest, type BiomeId } from '@co-mmo/shared';
import { pictureFrom } from '../picture-address.ts';

// The world's pictures arrive in two waves, so the player stands in the world
// sooner. The first holds everything but the scenery of other lands: the
// player's own land, every figure, item and effect. The scenery of the other
// lands (their ground, trees, rocks, stairs, houses and furniture, about two
// fifths of all the pictures) comes after, and the lands beside ours are
// drawn once it has arrived.

/** The kinds of picture that are scenery: a land's ground, plants, rocks, buildings and furnishings. */
const SCENERY = new Set<ArtEntry['kind']>(['tile', 'prop', 'set-piece', 'building', 'furniture']);

/** Each land's art name, the start of its pictures' ids ("desert-rock", "stairs-desert-east-up"). */
const LAND_NAMES: { biome: BiomeId; name: string }[] = (Object.keys(BIOMES) as BiomeId[])
  .map((biome) => ({ biome, name: biomeLook(biome).ground.replace(/-[^-]+$/, '') }))
  // The longest first, so "mushroom-hollow" is not taken for a shorter name.
  .sort((a, b) => b.name.length - a.name.length);

/** The land a picture belongs to, by its id; undefined when it is no land's own. */
export function landOf(id: string): BiomeId | undefined {
  const bare = id.replace(/^(stairs|ramp)-/, '');
  return LAND_NAMES.find((l) => bare.startsWith(`${l.name}-`))?.biome;
}

/** The pictures to load before the world is drawn, and those that can come after. */
export function artWaves(art: ArtManifest, biome: string): { now: ArtManifest; later: ArtManifest } {
  const now: ArtManifest = {};
  const later: ArtManifest = {};
  for (const [id, entry] of Object.entries(art)) {
    const land = SCENERY.has(entry.kind) ? landOf(id) : undefined;
    if (land && land !== biome) later[id] = entry;
    else now[id] = entry;
  }
  return { now, later };
}

/** Queues pictures on the scene's loader, skipping those already there. */
export function queueArt(scene: Phaser.Scene, art: ArtManifest): void {
  for (const [id, entry] of Object.entries(art)) {
    if (scene.textures.exists(id)) continue;
    pictureFrom(id, entry.file);
    // A walk strip, or filmed scenery (scenery-motion.ts), is one cycle's frames, side by side.
    if (entry.kind === 'walk' || entry.kind === 'clip') scene.load.spritesheet(id, entry.file, { frameWidth: entry.width / (entry.frames ?? WALK_FRAMES), frameHeight: entry.height });
    else scene.load.image(id, entry.file);
  }
}

/**
 * The two waves for a scene. Made in preload, it queues the first wave and
 * watches the texture manager until the second has arrived, noting whether
 * anything drawn meanwhile asked for one of its pictures (and so must be drawn
 * again once it is there).
 */
export class ArtWaves {
  /** True once the second wave has arrived. */
  complete = false;
  /**
   * How many of the lands beside ours may be drawn: none until the second wave
   * has arrived, then one more at a time, so drawing them is spread over frames.
   */
  neighbours = 0;
  private readonly later: ArtManifest;
  private asked = false;
  private readonly restore: () => void;
  /** Runs `fn` without noting what it asks for. */
  private readonly quiet: (fn: () => void) => void;

  constructor(private readonly scene: Phaser.Scene, art: ArtManifest, biome: string) {
    const { now, later } = artWaves(art, biome);
    this.later = later;
    queueArt(scene, now);
    const textures = scene.textures;
    const { exists, get, addImage, addSpriteSheet } = textures;
    // The loader adding a picture asks after it too: that is not the world wanting it.
    let adding = 0;
    const note = (key: unknown) => {
      // Only a miss counts: asking after a picture already here draws it as it is.
      if (!adding && typeof key === 'string' && key in later && !exists.call(textures, key)) this.asked = true;
    };
    textures.exists = (key: string) => (note(key), exists.call(textures, key));
    textures.get = ((key: Parameters<typeof get>[0]) => (note(key), get.call(textures, key))) as typeof get;
    const quietly = <F extends (...args: never[]) => unknown>(add: F): F =>
      ((...args: Parameters<F>) => {
        adding++;
        try {
          return add.apply(textures, args);
        } finally {
          adding--;
        }
      }) as F;
    textures.addImage = quietly(addImage);
    textures.addSpriteSheet = quietly(addSpriteSheet);
    this.restore = () => {
      Object.assign(textures, { exists, get, addImage, addSpriteSheet });
    };
    this.quiet = (fn) => {
      adding++;
      try {
        fn();
      } finally {
        adding--;
      }
    };
  }

  /** Loads the second wave in the background; `done(asked)` says whether what was drawn must be drawn again. */
  loadLater(done: (asked: boolean) => void): void {
    const finish = () => {
      this.restore();
      this.complete = true;
      done(this.asked);
    };
    this.quiet(() => queueArt(this.scene, this.later));
    if (!this.scene.load.list.size) return finish();
    this.scene.load.once('complete', finish); // Phaser.Loader.Events.COMPLETE
    this.scene.load.start();
  }
}
