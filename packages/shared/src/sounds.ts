import { BIOMES, type BiomeId } from './biomes.ts';

// Every sound in the game is made by an AI sound service from a description,
// the way pictures are painted from one: nothing is synthesized in code. The
// server makes whatever is missing when it starts (sound effects with the
// effects service, one looping track per land with the music service), and
// the Owner can make any of them again from God's View's Art tab.

/** A short sound the game plays when something happens. */
export interface SoundEffect {
  id: SoundId;
  /** What it is, in words, for God's View. */
  name: string;
  /** What the sound service is asked for. */
  prompt: string;
  /** How long it should be, in seconds. */
  seconds: number;
  /** How loud it plays, 0 to 1, so a soft footstep does not drown a fanfare. */
  volume: number;
}

export type SoundId =
  | 'swing'
  | 'hit'
  | 'hurt'
  | 'defeat'
  | 'spell'
  | 'pickup'
  | 'coin'
  | 'level-up'
  | 'favor'
  | 'wish-granted'
  | 'god-speaks'
  | 'talk'
  | 'notify';

/** Said before every effect, so they sound like one game. */
export const EFFECT_STYLE =
  'Clean, close-miked tactile foley and crystalline arcane sound effect for a dark-mythic isometric fantasy RPG: grounded materials (forged iron, weathered stone, worn leather, bronze bells, resonant glass shimmer), never cartoonish. One single clear sound, no music, no voices, no background hiss.';

export const SOUND_EFFECTS: Record<SoundId, SoundEffect> = {
  swing: { id: 'swing', name: 'Swinging a weapon', seconds: 0.6, volume: 0.5, prompt: 'A swift, crisp air-cut of a tempered steel blade swung through twilight air, with a subtle leather grip shift.' },
  hit: { id: 'hit', name: 'Striking a creature', seconds: 0.6, volume: 0.6, prompt: 'A grounded, weighty strike of forged iron landing against thick hide and weathered plate, firm and tactile.' },
  hurt: { id: 'hurt', name: 'Being struck', seconds: 0.6, volume: 0.6, prompt: 'A dull heavy impact against leather armour with a brief low resonant thud.' },
  defeat: { id: 'defeat', name: 'A creature falls', seconds: 1.2, volume: 0.6, prompt: 'A hollow, resonant hush-sigh collapsing inward and dissolving into faint crystalline glass-chime dust.' },
  spell: { id: 'spell', name: 'Casting a spell', seconds: 1, volume: 0.55, prompt: 'An arcane bolt loosed from the hand: a taut bowed-glass harmonic igniting into a swift luminous rush.' },
  pickup: { id: 'pickup', name: 'Picking something up', seconds: 0.5, volume: 0.5, prompt: 'Stowing a small relic into a heavy worn leather satchel: a tactile leather rustle and a soft brass clasp.' },
  coin: { id: 'coin', name: 'Buying and selling', seconds: 0.6, volume: 0.5, prompt: 'Heavy minted bronze and silver coins clinking softly into a stitched leather pouch.' },
  'level-up': { id: 'level-up', name: 'Reaching a new level', seconds: 2, volume: 0.6, prompt: 'A solemn, uplifting dark-fantasy milestone motif: a resonant bronze sanctum bell answered by warm concert harp harmonics.' },
  favor: { id: 'favor', name: 'Gaining Favor', seconds: 1, volume: 0.45, prompt: 'A warm resonant antique bronze chime blooming into a quiet crystalline glass shimmer.' },
  'wish-granted': { id: 'wish-granted', name: 'A wish comes true', seconds: 2.5, volume: 0.6, prompt: 'A deep cathedral bronze bell toll blooming into luminous astral harp arpeggios and warm resonant glass harmonics.' },
  'god-speaks': { id: 'god-speaks', name: 'The God answers', seconds: 1.2, volume: 0.45, prompt: 'A hushed, ancient sanctuary bell harmonic with a warm bowed-glass overtone, intimate and sacred.' },
  talk: { id: 'talk', name: 'Talking to someone', seconds: 0.4, volume: 0.4, prompt: 'A soft smoked-vellum folio turn paired with a quiet tarnished brass reliquary latch.' },
  notify: { id: 'notify', name: 'Someone wants you', seconds: 0.6, volume: 0.45, prompt: 'A clear, unhurried two-note tarnished bronze sanctum bell calling softly through dusk air.' },
};

/** Said before every land's track, so the music sounds like one game. */
export const MUSIC_STYLE =
  "Instrumental chamber soundtrack for a luminous dark-mythic fantasy RPG (in the spirit of Hollow Knight, Death's Door and acoustic 1990s dark-fairytale RPG scores): intimate acoustic instruments, modal melancholy mingled with quiet magical wonder, warm resonant room air, never harsh horror or loud epic brass. No vocals, no lyrics. Designed to loop seamlessly as background music: steady tempo and dynamics throughout, no intro, no climax, no fade-out.";

/** Each land's own music, in words. */
export const MUSIC: Record<BiomeId, string> = {
  sanctum: 'Reverent twilight sanctuary theme: resonant bronze bell harmonics, solemn concert harp arpeggios, warm solo cello, and soft felt piano—a safe hearth against encroaching silence.',
  'verdant-meadows': 'Wistful gloaming pastoral theme over ancient barrow hills: fingerpicked gut-string guitar, breathy wooden alto recorder, warm viola drone, and gentle brushed frame drum at a steady walking pace.',
  'whispering-woods': 'Enchanted ancient forest in dusk mist: bowed viola da gamba, plucked gut-string lute, breathy alto flute, and distant glass wind-chimes, mysterious and folkloric.',
  'mushroom-hollow': 'Uncanny bioluminescent cavern theme: antique celesta and music-box harmonics over bowed contrabass pizzicato, muted bass clarinet, and eerie glass marimba—strange, enchanted, and slightly wry.',
  'sunlit-shore': 'Nocturnal volcanic shore and bioluminescent tidepools: resonant harp-guitar, mournful solo cello melody, crystalline water-bell harmonics, and a slow deep tide-like frame-drum swell.',
  frostpeak: 'Storm-slate crags and glowing aurora ice fissures: bowed glass harmonica, sparse low felt piano, shivering sul-ponticello chamber strings, and deep distant horn warmth.',
  'ember-wastes': 'Smouldering basalt citadel ruins: low resonant frame drums, dark cello ostinato, mournful reedy duduk melody in Phrygian mode, brooding and ancient without harsh distortion.',
  'mirage-desert': 'Twilight dunes and sunken Sun-Court tombs: deep oud ostinato, haunting ney flute in Phrygian Dominant mode, low dumbek pulse, and faint obsidian chime resonance.',
  'murkmire-swamp': 'Lantern-lit bog shrines in black water mist: slow plucked gut-string lute, low chalumeau clarinet, bowed waterphone shimmer, and muted heartbeat percussion, hushed and eerie.',
  'sky-ruins': 'Shattered astral colonnades among twilight clouds: antique harmonium pad, delicate harp harmonics, high solo violin, and distant tarnished sanctuary bells, lofty and elegiac.',
};

/** Seconds of music made per land; it loops. */
export const MUSIC_SECONDS = 30;

/** The art id of a land's music. */
export function musicId(biome: BiomeId): string {
  return `music-${biome}`;
}

/** A land's music track in words, for God's View. */
export function musicName(biome: BiomeId): string {
  return `Music of ${BIOMES[biome].name}`;
}

/** Everything the server sends a sound service for an effect. */
export function effectPrompt(effect: SoundEffect): string {
  return `${EFFECT_STYLE} ${effect.prompt}`;
}

/** Everything the server sends the music service for a land. */
export function musicPrompt(biome: BiomeId): string {
  return `${MUSIC_STYLE}\n${MUSIC[biome]}`;
}

/** A made sound, as clients load it. */
export interface SoundEntry {
  /** Where the browser loads it from. */
  file: string;
  kind: 'effect' | 'music';
  /** Its length once finished, in seconds. */
  seconds: number;
  /** Set when the Owner had it made again. */
  redone?: number;
}

/** Every sound made so far, by id (a SoundId or a music id). */
export type SoundManifest = Record<string, SoundEntry>;
