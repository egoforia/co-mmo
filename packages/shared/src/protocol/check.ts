// Checks a message from a browser before the server reads it: nothing it sends is trusted (protocol.ts).
import { isCalling } from '../classes.ts';
import { isRace } from '../races.ts';
import { isMakeCount } from '../crafting/making.ts';
import { BAG_SLOTS, EQUIP_SLOTS, MOST_STASH_SLOTS, isStat, type EquipSlot } from '../rpg.ts';
import { CHAT_CHANNELS, MAX_HISTORY_ASK, type ChatChannel, type ClientMessage } from './client.ts';

/** True when a browser's message has a known shape and sane values; the server drops anything else unread. */
export function isClientMessage(value: unknown): value is ClientMessage {
  if (typeof value !== 'object' || value === null) return false;
  const m = value as Record<string, unknown>;
  if (m.t === 'input') {
    return (
      Number.isInteger(m.seq) &&
      isAxis(m.dx) &&
      isAxis(m.dy)
    );
  }
  if (m.t === 'chat') {
    return CHAT_CHANNELS.includes(m.channel as ChatChannel) && typeof m.text === 'string' &&
      (m.to === undefined || (typeof m.to === 'string' && m.to.length <= 64));
  }
  if (m.t === 'party') {
    return ['invite', 'accept', 'decline', 'leave'].includes(m.action as string) &&
      (m.name === undefined || (typeof m.name === 'string' && m.name.length <= 64));
  }
  if (m.t === 'attack') return m.target === undefined || isId(m.target);
  if (m.t === 'interact' || m.t === 'wake') return true;
  if (m.t === 'ping') return Number.isSafeInteger(m.n);
  if (m.t === 'history') return Array.isArray(m.items) && m.items.length <= MAX_HISTORY_ASK && m.items.every(isItemId);
  if (m.t === 'seen') return Number.isSafeInteger(m.tick) && (m.tick as number) >= 0;
  if (m.t === 'loot') {
    return ['take', 'all', 'close'].includes(m.action as string) && isId(m.body) &&
      (m.index === undefined || (Number.isInteger(m.index) && (m.index as number) >= 0 && (m.index as number) < 100)) &&
      (m.item === undefined || isItemId(m.item));
  }
  if (m.t === 'use') return isItemId(m.item) && (m.target === undefined || (typeof m.target === 'string' && m.target.length <= 64));
  if (m.t === 'bag') {
    const cell = (n: unknown) => n === undefined || (Number.isInteger(n) && (n as number) >= 0 && (n as number) < BAG_SLOTS);
    return ['move', 'split', 'sort', 'drop'].includes(m.action as string) && cell(m.from) && cell(m.to) &&
      (m.qty === undefined || (Number.isSafeInteger(m.qty) && (m.qty as number) > 0));
  }
  if (m.t === 'stash') {
    return ['open', 'in', 'out', 'close'].includes(m.action as string) &&
      (m.index === undefined || (Number.isInteger(m.index) && (m.index as number) >= 0 && (m.index as number) < MOST_STASH_SLOTS)) &&
      (m.qty === undefined || (Number.isSafeInteger(m.qty) && (m.qty as number) > 0));
  }
  if (m.t === 'accept') return typeof m.quest === 'string' && m.quest.length <= 64;
  if (m.t === 'pray') return typeof m.text === 'string';
  if (m.t === 'report') {
    return (m.kind === 'content' || m.kind === 'player') && typeof m.target === 'string' && m.target.length <= 64 && typeof m.reason === 'string';
  }
  if (m.t === 'wish') return typeof m.card === 'string' && m.card.length <= 64 && typeof m.confirm === 'boolean';
  if (m.t === 'draft') {
    return ['start', 'edit', 'ask', 'fill', 'shape', 'sample', 'send', 'drop'].includes(m.action as string) &&
      (m.category === undefined || isId(m.category)) && (m.sub === undefined || isId(m.sub)) &&
      (m.say === undefined || (typeof m.say === 'string' && m.say.length <= 400)) &&
      (m.carry === undefined || typeof m.carry === 'boolean') &&
      (m.locked === undefined || (Array.isArray(m.locked) && m.locked.length <= 30 && m.locked.every(isId))) &&
      (m.fields === undefined || (typeof m.fields === 'object' && m.fields !== null && JSON.stringify(m.fields).length <= 8000));
  }
  if (m.t === 'equip') {
    return isItemId(m.item) || EQUIP_SLOTS.includes(m.slot as EquipSlot);
  }
  if (m.t === 'spendPoint') return isStat(m.stat);
  if (m.t === 'chooseCalling') return isRace(m.race) && isCalling(m.calling);
  if (m.t === 'choosePath') return isId(m.npc) && isId(m.path);
  if (m.t === 'askNpc') return isId(m.npc) && isId(m.topic);
  if (m.t === 'ability') return isId(m.ability) && (m.target === undefined || isId(m.target));
  if (m.t === 'belt') {
    const key = Number.isInteger(m.key) && (m.key as number) >= 0 && (m.key as number) < 3;
    if (m.action === 'put') return key && Number.isInteger(m.from) && (m.from as number) >= 0 && (m.from as number) < 100;
    if (m.action === 'use') return key && (m.target === undefined || isId(m.target));
    return m.action === 'take' && key;
  }
  if (m.t === 'hotbar') return Array.isArray(m.slots) && m.slots.length <= 6 && m.slots.every((s) => s === '' || isId(s));
  if (m.t === 'craft') return m.stop === true || (isId(m.recipe) && (m.lean === undefined || isStat(m.lean)) && (m.count === undefined || isMakeCount(m.count)));
  if (m.t === 'shop') {
    return ['buy', 'sell', 'learn', 'master'].includes(m.action as string) && isId(m.npc) && isItemId(m.id) &&
      (m.replace === undefined || isId(m.replace)) &&
      (m.qty === undefined || (Number.isInteger(m.qty) && (m.qty as number) > 0 && (m.qty as number) <= 99));
  }
  if (m.t === 'trade') {
    return ['request', 'accept', 'decline', 'offer', 'confirm', 'cancel'].includes(m.action as string) &&
      (m.name === undefined || (typeof m.name === 'string' && m.name.length <= 64)) &&
      (m.offer === undefined || (typeof m.offer === 'object' && m.offer !== null));
  }
  if (m.t === 'teleport') {
    return (
      (m.region === undefined || (typeof m.region === 'string' && m.region.length <= 64)) &&
      (m.x === undefined || (typeof m.x === 'number' && Number.isFinite(m.x))) &&
      (m.y === undefined || (typeof m.y === 'number' && Number.isFinite(m.y))) &&
      (m.floor === undefined || (typeof m.floor === 'number' && Number.isFinite(m.floor)))
    );
  }
  return false;
}

function isId(v: unknown): v is string {
  return typeof v === 'string' && v.length > 0 && v.length <= 64;
}

/** An item id, which may be a crafted copy's (copies.ts): those carry their maker and material, so they run longer. */
function isItemId(v: unknown): v is string {
  return typeof v === 'string' && v.length > 0 && v.length <= 200;
}

function isAxis(v: unknown): v is number {
  return v === -1 || v === 0 || v === 1;
}
