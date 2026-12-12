// Tonics and other things a player drinks, eats or burns from the bag
// (docs/inventory.md, Tonics). A tonic heals (ItemDef.heal), and may also
// give energy, a helpful status, or clear every harmful one. The server
// applies them in region/drinks.ts; the belt (rpg/belt.ts) takes only these.

/** The helpful statuses a tonic may give. */
export type DrinkStatus = 'graced' | 'shielded' | 'hallowed';

/** What a tonic does besides healing. */
export interface DrinkEffect {
  /** Energy restored. */
  energy?: number;
  /** A helpful status put on the drinker, for `seconds`. */
  status?: DrinkStatus;
  seconds?: number;
  /** Graced: health back each second. Shielded: the shield's size. */
  amount?: number;
  /** Takes away every harmful status. */
  cleanse?: boolean;
  /** How the game says it is taken: drunk (the default), eaten or burned. */
  verb?: 'drink' | 'eat' | 'burn';
}

/** The parts of an item a tonic's rules read. */
interface Drinkable {
  kind: string;
  heal?: number;
  drink?: DrinkEffect;
}

/** True for a thing taken from the bag for its effect: a tonic, bread or incense. */
export function isTonic(def: Drinkable | undefined): boolean {
  return !!def && def.kind === 'consumable' && (!!def.heal || hasEffect(def.drink));
}

function hasEffect(d: DrinkEffect | undefined): boolean {
  return !!d && (!!d.energy || !!d.status || !!d.cleanse);
}

/** The word for taking it, as the bag's menu shows it: Drink, Eat or Burn. */
export function takeWord(def: Drinkable): string {
  const verb = def.drink?.verb ?? 'drink';
  return verb[0]!.toUpperCase() + verb.slice(1);
}

/** "You drink a Tonic." / "You eat a Pilgrim Bread." / "You burn a Warding Incense." */
export function takenWords(def: Drinkable & { name: string }): string {
  const verb = def.drink?.verb ?? 'drink';
  return `You ${verb} ${/^[aeiou]/i.test(def.name) ? 'an' : 'a'} ${def.name}.`;
}
