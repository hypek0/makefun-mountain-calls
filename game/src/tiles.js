// The tiles of the pass: one character each, what it looks like, and how it plays.
// Terrain is the third combatant in this game — ice slides, scree slows and crackles,
// high ground hits harder, water and chasms say no.

/**
 * walk: can be stepped on (before gear checks).
 * sight: blocks line of sight.
 * cost: movement cost for pathfinding (scree and climbs are dear).
 * slide: ice — entering without crampons keeps you sliding.
 * slow: scree — entering uses your whole turn and makes noise.
 * high: high ground — striking down from it hurts more.
 * cold: this tile chills you (the high snowfields).
 */
export const TILES = {
  '#': { name: 'rock', glyph: '#', fg: '#8d99ae', walk: false, sight: true, cost: Infinity },
  T: { name: 'pine', glyph: 'T', fg: '#4e9a51', walk: false, sight: true, cost: Infinity },
  '.': { name: 'grass', glyph: '.', fg: '#7a9a5b', walk: true, sight: false, cost: 1 },
  ',': { name: 'ford', glyph: ',', fg: '#6fb3c9', walk: true, sight: false, cost: 2 },
  '~': { name: 'deep water', glyph: '~', fg: '#3e7cb1', walk: false, sight: false, cost: Infinity },
  '=': { name: 'ice', glyph: '=', fg: '#bfe3f2', walk: true, sight: false, cost: 1, slide: true },
  ':': { name: 'scree', glyph: ':', fg: '#b8a88a', walk: true, sight: false, cost: 3, slow: true },
  '*': { name: 'snow', glyph: '*', fg: '#eef4f8', walk: true, sight: false, cost: 1, cold: true },
  '^': { name: 'high ground', glyph: '^', fg: '#d9c08a', walk: true, sight: false, cost: 2, high: true },
  ' ': { name: 'chasm', glyph: ' ', fg: '#000000', walk: false, sight: false, cost: Infinity },
  '+': { name: 'rope crossing', glyph: '+', fg: '#e8b34b', walk: true, sight: false, cost: 1, needsRope: true },
  '>': { name: 'pass', glyph: '>', fg: '#e8b34b', walk: true, sight: false, cost: 1 },
  C: { name: 'cairn', glyph: 'C', fg: '#e8b34b', walk: false, sight: false, cost: Infinity },
  H: { name: 'hut', glyph: 'H', fg: '#d98e4a', walk: false, sight: true, cost: Infinity },
  A: { name: 'altar', glyph: 'A', fg: '#c9b8e8', walk: false, sight: false, cost: Infinity },
  _: { name: 'cave floor', glyph: '.', fg: '#8a7f6a', walk: true, sight: false, cost: 1 },
  f: { name: 'cave fungus', glyph: 'f', fg: '#7fd4c1', walk: true, sight: false, cost: 1 },
};

/** The tile definition for a grid character (unknown characters are rock). */
export function tileDef(ch) {
  return TILES[ch] || TILES['#'];
}

/** True when the tile can be stepped on at all (gear gates are checked separately). */
export function isWalkable(ch) {
  return tileDef(ch).walk;
}
