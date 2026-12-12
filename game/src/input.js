// Keyboard: arrows, WASD and vi-keys move (bumping a creature fights it);
// single keys for the pack and the pack's choices; digits set the seed on the
// title screen. Returns plain action objects for combat.act().

const MOVES = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
  k: [0, -1], j: [0, 1], h: [-1, 0], l: [1, 0],
  y: [-1, -1], u: [1, -1], b: null, n: [1, 1],
};
// 'b' is berries in this game, so south-west is on 'z' for vi hands.
MOVES.z = [-1, 1];
delete MOVES.b;

/**
 * Translate a keydown event into an intent for main.js:
 * { kind: 'action', action } | { kind: 'start' } | { kind: 'seed', text } |
 * { kind: 'retry' } | { kind: 'newSeed' } | null.
 */
export function translateKey(event, screen, seedText) {
  const key = event.key;
  if (screen === 'title') {
    if (key === 'Enter') return { kind: 'start' };
    if (/^[0-9]$/.test(key)) return { kind: 'seed', text: (seedText + key).slice(-9) };
    if (key === 'Backspace') return { kind: 'seed', text: seedText.slice(0, -1) };
    return null;
  }
  if (screen === 'over') {
    if (key === 'Enter') return { kind: 'retry' };
    if (key === 'r' || key === 'R') return { kind: 'newSeed' };
    return null;
  }
  // Play screen.
  if (MOVES[key]) {
    const [dx, dy] = MOVES[key];
    return { kind: 'action', action: { type: 'move', dx, dy } };
  }
  switch (key) {
    case '.': case ' ': return { kind: 'action', action: { type: 'wait' } };
    case 't': return { kind: 'action', action: { type: 'throw' } };
    case 'm': return { kind: 'action', action: { type: 'bait' } };
    case 'b': return { kind: 'action', action: { type: 'eat' } };
    case 'g': return { kind: 'action', action: { type: 'pickup' } };
    case 'Enter': return { kind: 'action', action: { type: 'interact' } };
    case '1': case '2': case '3':
      return { kind: 'action', action: { type: 'swap', index: Number(key) - 1 } };
    case 'Escape': return { kind: 'action', action: { type: 'cancelSwap' } };
    default: return null;
  }
}
