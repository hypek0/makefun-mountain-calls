// The turn engine: one player action, then the mountain answers — wind, cold,
// lightning, and every creature in the region acting on its telegraphed intent.
// Everything the screenshots promise (gear gates, choices, the changed return)
// is decided here, in plain rules the autopilot and the tests also drive.

import { COLD, MAP, PLAYER, WIND } from './config.js';
import { tileDef } from './tiles.js';
import { GEAR, PACK_ITEMS, hasGear, takeGear } from './gear.js';
import { actCreature, chebyshev, hasLineOfSight, makeEnemy } from './creatures.js';
import { currentRegion, enemiesHere, log, scoreOf } from './game.js';
import { findPath, regionName, regionRoute } from './world.js';

/** BFS distance field from a tile over walkable ground (Infinity where unreachable). */
function distanceField(region, tx, ty) {
  const field = new Array(MAP.cols * MAP.rows).fill(Infinity);
  const queue = [{ x: tx, y: ty }];
  field[ty * MAP.cols + tx] = 0;
  while (queue.length) {
    const cur = queue.shift();
    const d = field[cur.y * MAP.cols + cur.x];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const x = cur.x + dx;
      const y = cur.y + dy;
      if (x < 0 || y < 0 || x >= MAP.cols || y >= MAP.rows) continue;
      if (field[y * MAP.cols + x] !== Infinity) continue;
      const ch = region.grid[y][x];
      if (!tileDef(ch).walk && ch !== '>') continue;
      field[y * MAP.cols + x] = d + 1;
      queue.push({ x, y });
    }
  }
  return field;
}

function enemyAt(state, x, y) {
  return state.enemies.find((e) => e.hp > 0 && e.region === state.player.region && e.x === x && e.y === y);
}

function itemAt(state, x, y) {
  return currentRegion(state).items.find((i) => i.x === x && i.y === y);
}

function hurtPlayer(state, amount, cause) {
  if (state.phase !== 'play' || amount <= 0) return;
  state.player.hp -= amount;
  state.lastHurtCause = cause;
  if (state.player.hp <= 0) {
    state.player.hp = 0;
    endRun(state, false, cause);
  }
}

function endRun(state, win, cause) {
  state.phase = 'over';
  state.outcome = { win, cause, score: 0 };
  state.outcome.score = scoreOf(state);
  log(state, win ? 'You come down from the pass alive. The mountain lets you go.' : `You die: ${cause}.`);
}

/** Damage an enemy; handle drops, the Beast's flight, and quest completion. */
function damageEnemy(state, enemy, amount, how) {
  enemy.hp -= amount;
  if (enemy.kind === 'beast' && !state.quest.done && enemy.hp <= enemy.maxHp * 0.25) {
    enemy.hp = 0;
    completeQuest(state);
    return;
  }
  if (enemy.hp > 0) return;
  state.stats.kills += 1;
  log(state, `The ${enemy.def.name.toLowerCase()} is slain${how ? ` ${how}` : ''}.`);
  const region = state.world.regions[enemy.region];
  const drop = enemy.kind === 'wolf' || enemy.kind === 'goat' ? 'meat'
    : enemy.kind === 'spitter' || enemy.kind === 'eagle' ? 'berries' : null;
  if (drop && state.rng.chance(0.6)) {
    region.items.push({ kind: 'pack', id: drop, x: enemy.x, y: enemy.y, count: 1 });
  }
}

/** The quest objective is done: the pass changes, and the way home is the game now. */
function completeQuest(state) {
  const quest = state.quest;
  quest.done = true;
  state.returnPhase = true;
  log(state, quest.def.doneLine);
  log(state, quest.def.returnLine);
  if (quest.type === 'relic') state.storm = true;
  if (quest.type === 'curse') floodTheLowPass(state);
  if (quest.type === 'beast') state.packHunts = true;
  rockfall(state);
  log(state, 'Now get back to the Trailhead gate, alive.');
}

/** Meltwater: the Tarn bursts, low paths drown, the icefall turns to slush. */
function floodTheLowPass(state) {
  state.flooded = true;
  for (const id of [6, 3, 2]) {
    const region = state.world.regions[id];
    region.flooded = true;
    const before = region.grid.map((row) => [...row]);
    for (let y = 1; y < MAP.rows - 1; y += 1) {
      for (let x = 1; x < MAP.cols - 1; x += 1) {
        const ch = region.grid[y][x];
        const nearWater = [[1, 0], [-1, 0], [0, 1], [0, -1]]
          .some(([dx, dy]) => region.grid[y + dy][x + dx] === '~');
        if (ch === ',' && nearWater) region.grid[y][x] = '~';
        else if (ch === '.' && nearWater && state.rng.chance(0.7)) region.grid[y][x] = ',';
      }
    }
    // Never drown the only way through: if a pass is cut off, undo this region.
    const anchors = Object.values(region.passes);
    const cutOff = anchors.some((pass) => !findPath(
      region,
      { x: Math.max(1, Math.min(MAP.cols - 2, pass.x)), y: Math.max(1, Math.min(MAP.rows - 2, pass.y)) },
      { x: region.cairn.x, y: region.cairn.y },
      (x, y, ch) => tileDef(ch).walk || ch === '>',
    ));
    if (cutOff) region.grid = before;
  }
  const icefall = state.world.regions[4];
  for (let y = 1; y < MAP.rows - 1; y += 1) {
    for (let x = 1; x < MAP.cols - 1; x += 1) {
      if (icefall.grid[y][x] === '=') icefall.grid[y][x] = state.rng.chance(0.5) ? ',' : ':';
    }
  }
}

/** Rockfall seals the pass you came by — if another way home exists. */
function rockfall(state) {
  const from = state.enteredObjectiveFrom;
  const objectiveRegion = state.quest.region;
  if (!from || from === objectiveRegion) return;
  const region = state.world.regions[objectiveRegion];
  const entry = Object.entries(region.passes).find(([, p]) => p.to === from);
  if (!entry) return;
  const [dir, pass] = entry;
  pass.blocked = true;
  const back = state.world.regions[from];
  const backEntry = Object.values(back.passes).find((p) => p.to === objectiveRegion);
  if (backEntry) backEntry.blocked = true;
  if (!regionRoute(state.world.regions, objectiveRegion, 1)) {
    pass.blocked = false;
    if (backEntry) backEntry.blocked = false;
    return;
  }
  region.grid[pass.y][pass.x] = '#';
  if (backEntry) back.grid[backEntry.y][backEntry.x] = '#';
  log(state, `Rockfall seals the pass back to ${regionName(from)}! Another way home, then.`);
  void dir;
}

/** Cross to a neighbouring region through a pass tile. */
function crossPass(state, pass) {
  const from = state.player.region;
  const target = state.world.regions[pass.to];
  const arrival = Object.values(target.passes).find((p) => p.to === from);
  state.player.region = pass.to;
  state.player.x = arrival.x;
  state.player.y = arrival.y;
  state.visited.add(pass.to);
  if (pass.to === state.quest.region && !state.quest.done) {
    state.enteredObjectiveFrom = from;
  }
  log(state, `${regionName(pass.to)} — region ${pass.to} of 9.`);
  if (target.dark && !hasGear(state.player, 'lantern')) {
    log(state, 'Darkness. You can barely see your hands. A lantern would help.');
  }
  if (target.cold && !hasGear(state.player, 'suncharm')) {
    log(state, 'The cold here bites through everything you wear.');
  }
}

/** Interact with the cairn or altar the player bumped or stands beside. */
function interactFeature(state, ch) {
  const region = currentRegion(state);
  if (ch === 'C') {
    if (!state.clueRead) {
      state.clueRead = true;
      log(state, `The cairn is carved: "${state.quest.clue}"`);
      return false; // reading is free
    }
    const key = `${region.id}`;
    if (state.restedCairns.has(key)) {
      log(state, 'You have rested at this cairn already.');
      return false;
    }
    if (state.player.hp >= state.player.maxHp) {
      log(state, 'You are unhurt; the cairn offers nothing yet.');
      return false;
    }
    state.restedCairns.add(key);
    state.stats.rests += 1;
    state.player.hp = Math.min(state.player.maxHp, state.player.hp + 8);
    log(state, 'You rest in the cairn\'s lee and mend (+8 health).');
    return true;
  }
  if (ch === 'A') {
    if (region.id === 9 && !state.quest.done && state.quest.type !== 'beast') {
      if (state.quest.type === 'curse' && !hasGear(state.player, 'suncharm')) {
        hurtPlayer(state, 6, "the curse-stone's cold");
        log(state, 'The curse-stone\'s cold drives you back! You need a ward — the sun-charm.');
        return true;
      }
      completeQuest(state);
      return true;
    }
    if (region.id === 6) {
      log(state, 'A wayside shrine. The sun-charm hangs here for whoever needs it.');
      return false;
    }
    log(state, state.quest.done ? 'The altar is quiet now.' : 'The altar waits.');
    return false;
  }
  if (ch === 'H') {
    log(state, 'The hermit\'s hut. Salted meat and stones are left for climbers.');
    return false;
  }
  return false;
}

/** Pick up whatever lies under the player. Returns true when a turn is spent. */
function pickup(state) {
  const region = currentRegion(state);
  const item = itemAt(state, state.player.x, state.player.y);
  if (!item) {
    log(state, 'Nothing here to take.');
    return false;
  }
  if (item.kind === 'pack') {
    state.player.pack[item.id] += item.count;
    region.items = region.items.filter((i) => i !== item);
    log(state, `Taken: ${PACK_ITEMS[item.id].name.toLowerCase()}${item.count > 1 ? ` ×${item.count}` : ''}.`);
    return true;
  }
  const result = takeGear(state.player, item.id, PLAYER.gearSlots);
  if (result === 'taken') {
    region.items = region.items.filter((i) => i !== item);
    log(state, `Taken: ${GEAR[item.id].name} — ${GEAR[item.id].blurb}`);
    return true;
  }
  if (result === 'have') {
    log(state, `You already carry the ${GEAR[item.id].name.toLowerCase()}.`);
    return false;
  }
  state.swapOffer = item;
  log(state, `Your pack is full (3 gear). Swap out a piece for the ${GEAR[item.id].name}? (1-3 swap, Esc keep)`);
  return false;
}

/** Resolve a swap offer: drop gear[index] here, take the offered piece. */
function resolveSwap(state, index) {
  const item = state.swapOffer;
  if (!item) return false;
  const region = currentRegion(state);
  const dropped = state.player.gear[index];
  if (!dropped) return false;
  state.player.gear[index] = item.id;
  region.items = region.items.filter((i) => i !== item);
  region.items.push({ kind: 'gear', id: dropped, x: state.player.x, y: state.player.y, count: 1 });
  state.swapOffer = null;
  log(state, `Swapped: left the ${GEAR[dropped].name.toLowerCase()}, took the ${GEAR[item.id].name.toLowerCase()}.`);
  return true;
}

/** The player's bump attack. */
function bumpAttack(state, enemy) {
  const axe = hasGear(state.player, 'iceaxe');
  let damage = state.rng.int(axe ? 3 : PLAYER.fistMin, axe ? 6 : PLAYER.fistMax);
  const region = currentRegion(state);
  if (region.grid[state.player.y][state.player.x] === '^') damage += PLAYER.highGroundBonus;
  if (enemy.grounded > 0) damage += 2;
  if (enemy.asleep) {
    enemy.asleep = false;
    damage += 3;
    log(state, 'You strike the sleeping bear before it wakes!');
  }
  log(state, `You hit the ${enemy.def.name.toLowerCase()} for ${damage}.`);
  damageEnemy(state, enemy, damage, axe ? 'with the ice axe' : '');
}

/** Move the player one step (or slide, cross, bump, interact). True = turn spent. */
function movePlayer(state, dx, dy) {
  const player = state.player;
  const region = currentRegion(state);
  player.facing = { dx, dy };

  if (state.fearTurns > 0) {
    const beast = enemiesHere(state).find((e) => e.kind === 'beast');
    if (beast && chebyshev({ x: player.x + dx, y: player.y + dy }, beast) < chebyshev(player, beast)) {
      log(state, 'Fear roots you: you cannot move toward the Beast this turn.');
      return false;
    }
  }

  const tx = player.x + dx;
  const ty = player.y + dy;

  // Stepping off the edge from a pass tile crosses back.
  if (tx < 0 || ty < 0 || tx >= MAP.cols || ty >= MAP.rows) {
    const here = region.grid[player.y][player.x];
    if (here === '>') {
      const pass = Object.values(region.passes).find((p) => p.x === player.x && p.y === player.y);
      if (pass && !pass.blocked) {
        crossPass(state, pass);
        return true;
      }
    }
    return false;
  }

  const target = enemyAt(state, tx, ty);
  if (target) {
    bumpAttack(state, target);
    return true;
  }

  const ch = region.grid[ty][tx];
  if (ch === '>') {
    const pass = Object.values(region.passes).find((p) => p.x === tx && p.y === ty);
    if (pass && !pass.blocked) {
      crossPass(state, pass);
      return true;
    }
    log(state, 'Rockfall blocks this pass.');
    return false;
  }
  if (ch === '<') {
    if (state.quest.done) {
      endRun(state, true, 'came home');
    } else {
      log(state, 'The trail down to the valley. The pass calls you onward first.');
    }
    return true;
  }
  if (ch === 'C' || ch === 'A' || ch === 'H') return interactFeature(state, ch);
  if (ch === '+') {
    if (!hasGear(player, 'rope')) {
      log(state, 'A rope crossing over the chasm. Without a rope, death.');
      return false;
    }
    player.x = tx;
    player.y = ty;
    log(state, 'You inch across the rope, wind tugging at your coat.');
    return true;
  }
  if (!tileDef(ch).walk) {
    const names = { '#': 'Rock bars the way.', T: 'A pine bars the way.', '~': 'Deep water. You would drown in your gear.', ' ': 'The chasm yawns. No way across here.' };
    if (names[ch]) log(state, names[ch]);
    return false;
  }

  player.x = tx;
  player.y = ty;
  if (ch === ':') {
    state.noise = true;
    log(state, 'Scree crackles underfoot.');
  }
  // Ice: without crampons you keep sliding until the ice ends or something stops you.
  if (ch === '=' && !hasGear(player, 'crampons')) {
    let slid = 0;
    for (;;) {
      const nx = player.x + dx;
      const ny = player.y + dy;
      if (nx < 0 || ny < 0 || nx >= MAP.cols || ny >= MAP.rows) break;
      const nch = region.grid[ny][nx];
      if (enemyAt(state, nx, ny)) break;
      if (!tileDef(nch).walk || nch === '+') {
        if (slid >= 2) {
          hurtPlayer(state, 1, 'a slide into rock');
          log(state, 'You slide and slam into rock (-1 health). Crampons would grip.');
        }
        break;
      }
      player.x = nx;
      player.y = ny;
      slid += 1;
      if (nch !== '=') break;
    }
    if (slid > 0) log(state, 'You slide across the ice, arms windmilling.');
  }
  const item = itemAt(state, player.x, player.y);
  if (item) {
    const name = item.kind === 'gear' ? GEAR[item.id].name : PACK_ITEMS[item.id].name;
    log(state, `Here lies: ${name.toLowerCase()} (g to take).`);
  }
  return true;
}

/** Throw a stone: sting and distract the nearest creature, or make noise. */
function throwStone(state) {
  const player = state.player;
  if (player.pack.stones <= 0) {
    log(state, 'No stones left.');
    return false;
  }
  const region = currentRegion(state);
  const targets = enemiesHere(state)
    .filter((e) => chebyshev(e, player) <= 7 && hasLineOfSight(region, player, e))
    .sort((a, b) => chebyshev(a, player) - chebyshev(b, player));
  player.pack.stones -= 1;
  state.stats.stonesThrown += 1;
  state.noise = true;
  if (targets.length) {
    const enemy = targets[0];
    const wasIntent = enemy.intent;
    enemy.intent = null;
    log(state, `Your stone cracks off the ${enemy.def.name.toLowerCase()}${wasIntent ? ', breaking its aim' : ''}.`);
    damageEnemy(state, enemy, 1, 'with a thrown stone');
  } else {
    log(state, 'Your stone clatters away into the rocks.');
  }
  return true;
}

/** Environment phase: wind, cold, lightning, the hunting pack. */
function environmentPhase(state) {
  const player = state.player;
  const region = currentRegion(state);

  // Wind gusts shove everything east in Windgap, and in the high regions in a storm.
  const gusty = region.windy || (state.storm && [4, 5, 8, 9].includes(region.id));
  if (gusty && state.turn % WIND.everyTurns === 0 && state.turn > 0) {
    log(state, 'A gust shoves everything east!');
    const shove = (thing) => {
      const nx = thing.x + 1;
      if (nx >= MAP.cols) return;
      const ch = region.grid[thing.y][nx];
      if (tileDef(ch).walk && ch !== '+') thing.x = nx;
    };
    if (!enemyAt(state, player.x + 1, player.y)) shove(player);
    for (const enemy of enemiesHere(state)) shove(enemy);
  }

  // Summit cold.
  if (region.cold && !hasGear(player, 'suncharm')) {
    const every = hasGear(player, 'cloak') ? COLD.everyTurns * 2 : COLD.everyTurns;
    if (state.turn % every === 0 && state.turn > 0) {
      hurtPlayer(state, COLD.damage, 'the summit cold');
      log(state, 'The cold gnaws at you (-1 health). A sun-charm would ward it.');
    }
  }

  // Storm lightning: marked one turn, striking the next.
  if (state.storm && !region.dark) {
    if (state.lightning && state.lightning.region === region.id) {
      const { x, y } = state.lightning;
      log(state, 'Lightning strikes the marked ground!');
      if (player.x === x && player.y === y) hurtPlayer(state, 4, 'lightning');
      const struck = enemyAt(state, x, y);
      if (struck) damageEnemy(state, struck, 4, 'by lightning');
      state.lightning = null;
    } else if (state.turn % 3 === 0) {
      state.lightning = {
        region: region.id,
        x: Math.max(1, Math.min(MAP.cols - 2, player.x + state.rng.int(-3, 3))),
        y: Math.max(1, Math.min(MAP.rows - 2, player.y + state.rng.int(-3, 3))),
      };
      log(state, 'The air crackles: lightning is about to strike the marked ground.');
    }
  }

  // The hunting pack finds your scent.
  if (state.packHunts && state.returnPhase && state.turn % 30 === 0 && state.turn > 0) {
    const wolves = enemiesHere(state).filter((e) => e.kind === 'wolf').length;
    if (wolves < 2) {
      const edges = Object.values(region.passes);
      const entry = edges.length ? state.rng.pick(edges) : { x: 1, y: 1 };
      const wolf = makeEnemy({ kind: 'wolf', region: region.id, x: entry.x, y: entry.y });
      state.enemies.push(wolf);
      log(state, 'A howl, close: another wolf has found your scent.');
    }
  }
}

/**
 * Take one player action. Returns true when the turn was spent (the mountain then
 * answers). Free actions (reading the clue, refused moves, opening a swap) return false.
 */
export function act(state, action) {
  if (state.phase !== 'play') return false;
  state.noise = false;
  let spent = false;

  if (state.swapOffer && action.type !== 'swap' && action.type !== 'cancelSwap') {
    log(state, 'Choose: 1-3 to swap a gear piece out, Esc to keep what you carry.');
    return false;
  }

  switch (action.type) {
    case 'move': spent = movePlayer(state, action.dx, action.dy); break;
    case 'wait': spent = true; log(state, 'You wait, watching.'); break;
    case 'throw': spent = throwStone(state); break;
    case 'bait': {
      if (state.player.pack.meat <= 0) { log(state, 'No salted meat left.'); break; }
      state.player.pack.meat -= 1;
      state.bait = { region: state.player.region, x: state.player.x, y: state.player.y };
      log(state, 'You drop the salted meat. Something will come for it.');
      spent = true;
      break;
    }
    case 'eat': {
      if (state.player.pack.berries <= 0) { log(state, 'No berries left.'); break; }
      if (state.player.hp >= state.player.maxHp) { log(state, 'You are unhurt; save the berries.'); break; }
      state.player.pack.berries -= 1;
      state.player.hp = Math.min(state.player.maxHp, state.player.hp + PLAYER.berryHeal);
      log(state, `Berries, sharp and sweet (+${PLAYER.berryHeal} health).`);
      spent = true;
      break;
    }
    case 'pickup': spent = pickup(state); break;
    case 'swap': spent = resolveSwap(state, action.index); break;
    case 'cancelSwap':
      state.swapOffer = null;
      log(state, 'You keep what you carry.');
      break;
    case 'drop': {
      const dropped = state.player.gear[action.index];
      if (dropped) {
        state.player.gear.splice(action.index, 1);
        currentRegion(state).items.push({
          kind: 'gear', id: dropped, x: state.player.x, y: state.player.y, count: 1,
        });
        log(state, `Left behind: the ${GEAR[dropped].name.toLowerCase()}.`);
        spent = true;
      }
      break;
    }
    case 'interact': {
      // Interact with an adjacent cairn/altar/hut, else pick up underfoot.
      const region = currentRegion(state);
      let done = false;
      for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const ch = region.grid[state.player.y + dy]?.[state.player.x + dx];
        if (ch === 'C' || ch === 'A' || ch === 'H') {
          spent = interactFeature(state, ch);
          done = true;
          break;
        }
      }
      if (!done) spent = pickup(state);
      break;
    }
    default:
      break;
  }

  if (!spent || state.phase !== 'play') return spent;

  state.turn += 1;
  if (state.fearTurns > 0) state.fearTurns -= 1;

  environmentPhase(state);
  if (state.phase !== 'play') return true;

  const region = currentRegion(state);
  const ctx = {
    log: (text) => log(state, text),
    hurtPlayer: (amount, cause) => hurtPlayer(state, amount, cause),
    knockPlayer: (dx, dy) => {
      const nx = state.player.x + dx;
      const ny = state.player.y + dy;
      const ch = region.grid[ny]?.[nx];
      if (ch && tileDef(ch).walk && ch !== '+' && !enemyAt(state, nx, ny)) {
        state.player.x = nx;
        state.player.y = ny;
      }
    },
    distField: distanceField(region, state.player.x, state.player.y),
    fieldTo: (x, y) => distanceField(region, x, y),
    rng: state.rng,
  };
  for (const enemy of [...enemiesHere(state)]) {
    if (state.phase !== 'play') break;
    actCreature(state, enemy, ctx);
  }
  return true;
}
