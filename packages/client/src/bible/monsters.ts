import { BIOMES, BIOME_CAMPS, CHAMPION, CHAMPION_ODDS, CREATURES, LEADER_RALLY, type BiomeId, type CreatureDef } from '@co-mmo/shared';
import type { Chapter } from '../bible.ts';

// The in-game edition of docs/combat.md's Monster roles and Champions, and
// docs/world.md's Monster camps. Each land's table comes from its camps, so
// the book names whatever lives there.

/** How a kind fights, in a few plain words. */
export function monsterWords(def: Pick<CreatureDef, 'role' | 'behavior' | 'active'>): string {
  const how =
    def.role === 'shooter' ? 'keeps its distance and shoots'
    : def.role === 'mender' ? 'stays back and heals the others'
    : def.role === 'ambusher' ? 'hides until you are close, then strikes hard'
    : def.behavior === 'timid' ? 'runs from you'
    : def.behavior === 'pack' ? 'hunts in a pack'
    : def.behavior === 'patrol' ? 'walks a patrol and fights up close'
    : def.behavior === 'wander' ? 'wanders, and fights only if you start it'
    : 'fights up close';
  const asleep = def.active === 'night' ? '; sleeps by day' : def.active === 'day' ? '; sleeps at night' : '';
  return how + asleep;
}

/** The kinds in a land's camps, the lowest level first. */
function kindsOf(biome: BiomeId): CreatureDef[] {
  const kinds = new Set(BIOME_CAMPS[biome]!.recipes.flatMap((r) => r.members.map((m) => m.kind)));
  return [...kinds].map((k) => CREATURES[k]!).sort((a, b) => a.level - b.level);
}

/** One land's monsters, as a heading and a table. */
function landTable(biome: BiomeId): string {
  const name = BIOMES[biome].name;
  return `
    <h3>${name[0]!.toUpperCase()}${name.slice(1)}</h3>
    <table>
      <tr><th>Monster</th><th>Level</th><th>How it fights</th></tr>
      ${kindsOf(biome).map((d) => `<tr><td>${d.name}</td><td>${d.level}</td><td>${monsterWords(d)}</td></tr>`).join('')}
    </table>`;
}

/** "twice", or "3 times". */
const timesWords = (n: number) => (n === 2 ? 'twice' : `${n} times`);
const percentMore = (times: number) => Math.round((times - 1) * 100);

export const MONSTERS_CHAPTER: Chapter = {
  id: 'monsters',
  title: 'Monsters and Their Camps',
  html: () => `
    <h2>Monsters and Their Camps</h2>
    <p>Out in the wild lands, monsters stand together in camps. Set on one, and the others near it come too, so look before you strike.</p>
    <ul>
      <li><b>Shooters</b> back away and hit from a few tiles off. Close in on them, or put a wall or a tree between you.</li>
      <li><b>Menders</b> heal the monsters round them. Bring them down first.</li>
      <li><b>Ambushers</b> cannot be seen until they spring, and their first blows land twice as hard.</li>
      <li><b>Elders</b> have their name in gold and stand taller. About one monster in ${CHAMPION_ODDS} is one. It has ${timesWords(CHAMPION.hp)} the health and hits ${percentMore(CHAMPION.damage)}% harder, but gives ${timesWords(CHAMPION.reward)} the experience and gold, and leaves things behind twice as often.</li>
      <li><b>Camp leaders:</b> a camp far out in the wilds is led by an Elder. While it stands, the rest hit ${percentMore(LEADER_RALLY)}% harder.</li>
      <li><b>Getting away:</b> an angry monster follows you a long way. It gives up at the edge of a safe area.</li>
    </ul>
    ${(Object.keys(BIOME_CAMPS) as BiomeId[]).map(landTable).join('')}
    <p>Greater things live in the deep and lonely places. Those you must find for yourself.</p>`,
};
