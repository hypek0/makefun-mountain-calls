// Gear and pack items. Equipment is limited to three slots, so what you carry is a
// decision: the crampons that tame the icefall are a slot the sun-charm cannot have.
// Every gate in the pass has its key findable before it — the clue says where.

export const GEAR = {
  crampons: {
    id: 'crampons',
    name: 'Crampons',
    glyph: '[',
    fg: '#bfe3f2',
    blurb: 'Walk ice without sliding; kicks bite.',
    gate: 'the Icefall',
  },
  rope: {
    id: 'rope',
    name: 'Rope',
    glyph: '(',
    fg: '#d9c08a',
    blurb: 'Cross the chasm below the Shoulder.',
    gate: 'the chasm',
  },
  lantern: {
    id: 'lantern',
    name: 'Lantern',
    glyph: '!',
    fg: '#ffd75e',
    blurb: 'See far in the Echo Caves; sleepers show.',
    gate: 'the Echo Caves',
  },
  suncharm: {
    id: 'suncharm',
    name: 'Sun-charm',
    glyph: '"',
    fg: '#e8b34b',
    blurb: 'No cold can touch you; wraiths keep off.',
    gate: 'the summit cold',
  },
  iceaxe: {
    id: 'iceaxe',
    name: 'Ice axe',
    glyph: ')',
    fg: '#cfd8e3',
    blurb: 'Strikes for 3-6 instead of 2-4.',
    gate: null,
  },
  cloak: {
    id: 'cloak',
    name: 'Warm cloak',
    glyph: ']',
    fg: '#c97b5a',
    blurb: 'Cold bites half as often.',
    gate: null,
  },
};

/** Consumables live in the pack, outside the three equipment slots. */
export const PACK_ITEMS = {
  stones: { id: 'stones', name: 'Stones', glyph: '·', fg: '#a8b2c1', blurb: 'Throw (t) to lure or sting.' },
  meat: { id: 'meat', name: 'Salted meat', glyph: '%', fg: '#e08a7a', blurb: 'Drop (m) as bait beasts cannot refuse.' },
  berries: { id: 'berries', name: 'Berries', glyph: 'o', fg: '#b565d8', blurb: 'Eat (b) to mend 7 health.' },
};

/** True when the player carries the named equipment. */
export function hasGear(player, id) {
  return player.gear.includes(id);
}

/**
 * Try to take equipment `id`. Returns 'taken', or 'full' when all slots are used —
 * the caller then offers a swap (drop one piece, take the new one).
 */
export function takeGear(player, id, slots) {
  if (player.gear.includes(id)) return 'have';
  if (player.gear.length >= slots) return 'full';
  player.gear.push(id);
  return 'taken';
}
