// The screenshot scenes behind ?shot=cover|encounter|return|end. Each one plays the
// real rules forward with the autopilot until the moment the scene exists to show —
// the Windgap vista with a full pack, a goat's telegraphed charge, the flooded Tarn
// on the way home, the run's outcome — so every frame is what a real game looks like
// and the same seed always gives the same frame.

import { createGame, enemiesHere } from './game.js';
import { act } from './combat.js';
import { createAutopilot } from './autopilot.js';
import { visibleTiles } from './render.js';

const TURN_CAP = 6000;

/** Run the autopilot until `predicate(state)` holds; returns the frozen state. */
function playUntil(state, autopilot, predicate, cap = TURN_CAP) {
  for (let i = 0; i < cap && state.phase === 'play'; i += 1) {
    if (predicate(state)) break;
    const action = autopilot.nextAction(state);
    const spent = act(state, action);
    if (!spent) {
      // A refused action must not spin forever: wait a turn instead.
      act(state, { type: 'wait' });
    }
  }
  return state;
}

/**
 * Stage the named scene for `seed`. Returns { state, screen } ready to draw:
 * 'play' for cover/encounter/return, 'over' for the end screen.
 */
export function stageShot(name, seed) {
  const state = createGame(seed);

  if (name === 'encounter') {
    // Head for the Scree Fields and freeze the turn a goat lines up its charge
    // with the adventurer standing in the red.
    const pilot = createAutopilot({ wantedGear: ['crampons', 'suncharm', 'cloak'] });
    playUntil(state, pilot, (s) => {
      if (s.player.region !== 3 || !s.player.gear.includes('crampons')) return false;
      return enemiesHere(s).some((e) => e.kind === 'goat' && e.intent && e.intent.type === 'charge'
        && e.intent.tiles.some((t) => t.x === s.player.x && t.y === s.player.y));
    });
    return { state, screen: 'play' };
  }

  if (name === 'return') {
    // Fetch crampons, sun-charm and rope, enter the shrine from the Shoulder so the
    // rockfall seals that road, and come home through the flooded Tarn.
    const pilot = createAutopilot({ wantedGear: ['crampons', 'suncharm', 'rope'] });
    playUntil(state, pilot, (s) => {
      if (!s.quest.done || s.player.region !== 6 || s.player.y < 5) return false;
      const visible = visibleTiles(s);
      const region = s.world.regions[6];
      let water = 0;
      for (const key of visible) {
        const [x, y] = key.split(',').map(Number);
        if (region.grid[y][x] === '~' || region.grid[y][x] === ',') water += 1;
      }
      return water >= 12;
    });
    return { state, screen: 'play' };
  }

  if (name === 'end') {
    const pilot = createAutopilot();
    playUntil(state, pilot, () => false);
    return { state, screen: 'over' };
  }

  // Cover: the Windgap vista — full pack, chasm and rope crossing in sight,
  // quest and clue on the panel, three regions already crossed on the minimap.
  const pilot = createAutopilot({ wantedGear: ['crampons', 'suncharm', 'rope'] });
  playUntil(state, pilot, (s) => {
    if (s.player.region !== 5 || !s.player.gear.includes('rope')) return false;
    const visible = visibleTiles(s);
    const region = s.world.regions[5];
    if (!region.ropeCrossing) return false;
    return visible.has(`${region.ropeCrossing.x},${region.ropeCrossing.y}`);
  });
  return { state, screen: 'play' };
}
