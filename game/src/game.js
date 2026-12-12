// Assembling a run: seed in, whole game state out. No DOM here — the browser wiring
// (main.js), the screenshot staging (shots.js) and the headless tests all drive the
// same state through combat.act().

import { PLAYER } from './config.js';
import { createRandom } from './random.js';
import { generatePass, regionName } from './world.js';
import { pickQuest, writeClue } from './quest.js';
import { makeEnemy } from './creatures.js';

/** Create a fresh run from a seed (number or text). Same seed, same mountain. */
export function createGame(seed) {
  const seedText = String(seed ?? '1');
  const rng = createRandom(seedText);
  const quest = pickQuest(rng);
  const world = generatePass(rng, quest);
  quest.clue = writeClue(quest, regionName, world.gearRegion);

  const state = {
    seed: seedText,
    rng,
    world,
    quest,
    player: {
      region: world.start.region,
      x: world.start.x,
      y: world.start.y,
      hp: PLAYER.maxHp,
      maxHp: PLAYER.maxHp,
      gear: [],
      pack: { stones: PLAYER.startStones, meat: 0, berries: 0 },
      facing: { dx: 0, dy: -1 },
    },
    enemies: world.spawns.map(makeEnemy),
    bait: null,
    turn: 0,
    phase: 'play', // 'play' | 'over'
    outcome: null, // { win, cause, score }
    log: [],
    visited: new Set([world.start.region]),
    clueRead: false,
    restedCairns: new Set(),
    swapOffer: null,
    returnPhase: false,
    storm: false,
    flooded: false,
    packHunts: false,
    lightning: null,
    fearTurns: 0,
    noise: false,
    enteredObjectiveFrom: null,
    lastHurtCause: 'the mountain',
    stats: { kills: 0, stonesThrown: 0, rests: 0 },
  };

  log(state, 'The mountain calls. The cairn by the hut is carved with the way.');
  log(state, `Quest: ${quest.title}.`);
  return state;
}

/** Append a line to the run's log (the panel shows the last few). */
export function log(state, text) {
  state.log.push(text);
  if (state.log.length > 40) state.log.splice(0, state.log.length - 40);
}

/** The region the player is standing in. */
export function currentRegion(state) {
  return state.world.regions[state.player.region];
}

/** Live enemies in the player's region. */
export function enemiesHere(state) {
  return state.enemies.filter((e) => e.hp > 0 && e.region === state.player.region);
}

/** The score the end screen reports. */
export function scoreOf(state) {
  const s = state.stats;
  let score = state.visited.size * 40 + s.kills * 25;
  if (state.quest.done) score += 500;
  if (state.outcome && state.outcome.win) score += 500 + state.player.hp * 10;
  return Math.max(0, score - state.turn);
}
