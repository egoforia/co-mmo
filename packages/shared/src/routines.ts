import type { DayPart } from './sky.ts';

// The people of each land keep a day: at work by day, gathering where
// travellers arrive at dusk, asleep at night. Some keep their own hours. A
// routine is data, so a wished person gets the usual day and a land's own
// people can be given theirs here.

/** Where someone spends part of their day: their own spot, or the square where travellers arrive. */
export type RoutinePlace = 'work' | 'square';

export interface RoutineStep {
  place: RoutinePlace;
  /** Asleep there: they wake when spoken to, then talk and trade as usual. */
  sleep?: boolean;
  /** Said first when someone talks to them at this time. */
  words?: string;
}

export type Routine = Record<DayPart, RoutineStep>;

/** Everyone's day unless their own says otherwise. */
export const DEFAULT_ROUTINE: Routine = {
  dawn: { place: 'work' },
  day: { place: 'work' },
  dusk: { place: 'square' },
  night: { place: 'work', sleep: true },
};

/** The land's own people and the hours they keep. */
export const NPC_ROUTINES: Record<string, Partial<Routine>> = {
  'sister-amala': {
    dawn: { place: 'work', words: 'Sister Amala preens the frost from her owl-cowl beside the waking shrine.' },
    dusk: { place: 'work', words: 'Sister Amala kindles the brass votive lamps one by one against the encroaching Hush.' },
    night: { place: 'work', words: 'Sister Amala turns her silent barn-owl gaze from the shrine\'s cyan glow toward you.' },
  },
  'old-bramble': {
    dawn: { place: 'work', words: 'Old Bramble shakes damp pine-needles from her quills over a simmering iron pot.' },
    day: { place: 'square', words: 'Old Bramble is out probing the dark moss for roots that still remember their names.' },
    dusk: { place: 'work', words: 'Old Bramble hangs ward-bundles above her hollow-tree threshold.' },
  },
  marina: {
    dawn: { place: 'work', words: 'Marina sorts black-sand salvage with nimble webbed paws while the tide ebbs.' },
    dusk: { place: 'square', words: 'Marina clicks two pearls together by the lantern-post, trading wreck-tales with travellers.' },
  },
  'cactus-elder': {
    dawn: { place: 'work', words: 'The Cactus Elder drinks the cold dew from their own shell before the sun can take it.' },
    night: { place: 'work', words: 'The Cactus Elder stands motionless beneath the stars, counting constellations older than the Sun King.' },
  },
  'brother-tolle': {
    dawn: { place: 'work', words: 'Brother Tolle brushes verdigris from the memory-bells with a heavy badger paw.' },
    dusk: { place: 'square', words: 'Brother Tolle rings the vesper chime across the dark flagstones so no pilgrim loses the road.' },
  },
  'sir-alder': {
    dawn: { place: 'work', words: 'Sir Alder oils the joints of his dented hound-plate beside the broken gate.' },
    night: { place: 'work', words: 'Sir Alder\'s ears twitch toward the dark trees, keeping solitary watch over fallen Mossgate.' },
  },
  'high-priest-cassian': {
    dawn: { place: 'work', words: 'High Priest Cassian chants the Dawn Binding over the cold cathedral flagstones.' },
    day: { place: 'work', words: 'High Priest Cassian traces a warding sigil in tarnished censer-smoke: "May the Great Bell steady your spirit."' },
    dusk: { place: 'square', words: 'High Priest Cassian walks the gloaming plaza, blessing lanterns before the deep watch.' },
    night: { place: 'work', words: 'High Priest Cassian stands before the chained crypt gate, listening to the iron seals groan below.' },
  },
  'brother-paul': {
    dawn: { place: 'work', words: 'Brother Paul grinds soot-and-gall ink to preserve fading names before the Hush takes them.' },
    day: { place: 'work', words: 'Brother Paul peers over his smoked vellum folio: "Only what is written and spoken endures the silence."' },
    dusk: { place: 'square', words: 'Brother Paul steps into the lantern-lit square, flexing ink-stained claws.' },
    night: { place: 'work', sleep: true, words: 'Brother Paul dozes over an illuminated chronicle beside a guttering tallow candle.' },
  },
  'mother-elena': {
    dawn: { place: 'work', words: 'Mother Elena rakes red embers in the tavern hearth and kneads dark pilgrim rye.' },
    day: { place: 'work', words: 'Mother Elena ladles steaming bone-and-herb broth: "Warm your paws, traveller—the road outside is cold."' },
    dusk: { place: 'work', words: 'Mother Elena sets spiced mugs down for road-worn Wishbearers gathering out of the mist.' },
    night: { place: 'work', words: 'Mother Elena lowers her voice by the hearth: "Hear that tremor under the cellar stones? The Cathedral chains are straining again..."' },
  },
  'gravedigger-joshua': {
    dawn: { place: 'work', words: 'Joshua leans on his iron spade, watching pale mist cling to the sunken ossuary stones.' },
    day: { place: 'work', words: 'Joshua mutters low: "The roots down here have turned black as pitch, and the earth refuses to stay packed."' },
    dusk: { place: 'square', words: 'Joshua lingers near the square\'s braziers, reluctant to return to the cemetery dark alone.' },
    night: { place: 'work', words: 'Joshua grips a brass lantern with trembling claws, eyes fixed on the barred mausoleum arch.' },
  },
};

/** What someone does in each part of the day: their own hours when the editor gave them some, else the land's. */
export function routineOf(npc: string, own?: Partial<Routine>): Routine {
  return { ...DEFAULT_ROUTINE, ...NPC_ROUTINES[npc], ...own };
}

/** The first thing said when someone talks to this person now, if anything. */
export function routineWords(name: string, step: RoutineStep, asleep: boolean): string | undefined {
  if (asleep) return step.words ?? `${name} wakes with a start and blinks at you.`;
  return step.words;
}
