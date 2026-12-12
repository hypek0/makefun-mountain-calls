// A goal-driven autopilot: fetch the gear the route needs, cross the pass, do the
// quest, come home. It plays by the real rules through combat.act() — the screenshot
// scenes stage themselves with it, and the headless tests prove seeds are winnable
// by letting it play. It is a competent climber, not a perfect one: it sidesteps
// telegraphs, eats when hurt, rests at cairns, and baits the Beast.

import { PLAYER } from './config.js';
import { tileDef } from './tiles.js';
import { hasGear } from './gear.js';
import { chebyshev } from './creatures.js';
import { currentRegion, enemiesHere } from './game.js';
import { findPath, neighboursOf } from './world.js';

/** Tiles the autopilot may step on, given what it carries. */
function passableFor(state, avoidBear = true) {
  const player = state.player;
  const here = enemiesHere(state);
  const bear = avoidBear ? here.find((e) => e.kind === 'bear' && e.asleep) : null;
  const occupied = new Set(here.map((e) => `${e.x},${e.y}`));
  return (x, y, ch) => {
    if (ch === '+') return hasGear(player, 'rope');
    if (!tileDef(ch).walk && ch !== '>') return false;
    if (ch === '=' && !hasGear(player, 'crampons')) return false;
    if (bear && Math.max(Math.abs(x - bear.x), Math.abs(y - bear.y)) <= 2) return false;
    if (occupied.has(`${x},${y}`)) return false;
    return true;
  };
}

/** Every tile currently telegraphed against the player (charge lines, marks, arcs). */
function dangerTiles(state) {
  const tiles = new Set();
  for (const enemy of enemiesHere(state)) {
    if (enemy.intent && enemy.intent.tiles) {
      for (const t of enemy.intent.tiles) tiles.add(`${t.x},${t.y}`);
    }
  }
  if (state.lightning && state.lightning.region === state.player.region) {
    tiles.add(`${state.lightning.x},${state.lightning.y}`);
  }
  return tiles;
}

/**
 * Plan a region route to `targetRegion`, pricing gates by the gear carried:
 * the icefall is dear without crampons, the caves without a lantern, the chasm
 * crossing impossible without a rope. Returns [current, ..., target] or null.
 */
function planRoute(state, targetRegion) {
  const player = state.player;
  const regions = state.world.regions;
  const enterCost = (id) => {
    let cost = 1;
    if (id === 4 && !hasGear(player, 'crampons')) cost += 2;
    if (id === 7 && !hasGear(player, 'lantern')) cost += 2;
    if ((id === 8 || id === 9) && !hasGear(player, 'suncharm') && !hasGear(player, 'cloak')) cost += 1;
    return cost;
  };
  const dist = new Map([[player.region, 0]]);
  const prev = new Map();
  const open = [player.region];
  while (open.length) {
    open.sort((a, b) => dist.get(a) - dist.get(b));
    const id = open.shift();
    if (id === targetRegion) break;
    for (const pass of Object.values(regions[id].passes)) {
      if (pass.blocked) continue;
      // The chasm crossing inside Windgap gates the 5<->8 road on a rope.
      const chasmRoad = (id === 5 && pass.to === 8) || (id === 8 && pass.to === 5);
      if (chasmRoad && !hasGear(player, 'rope')) continue;
      const d = dist.get(id) + enterCost(pass.to);
      if (d < (dist.get(pass.to) ?? Infinity)) {
        dist.set(pass.to, d);
        prev.set(pass.to, id);
        open.push(pass.to);
      }
    }
  }
  if (!dist.has(targetRegion)) return null;
  const route = [targetRegion];
  let cur = targetRegion;
  while (cur !== player.region) {
    cur = prev.get(cur);
    if (cur === undefined) return null;
    route.unshift(cur);
  }
  return route;
}

/** The next tile to step on toward a target tile in this region, or null. */
function stepTowardTile(state, target) {
  const player = state.player;
  const region = currentRegion(state);
  if (player.x === target.x && player.y === target.y) return null;
  // Prefer sneaking wide of a sleeping bear; if that seals the way, go anyway.
  const path = findPath(region, player, target, passableFor(state, true))
    || findPath(region, player, target, passableFor(state, false));
  if (!path || !path.length) return null;
  const next = path[0];
  return { type: 'move', dx: Math.sign(next.x - player.x), dy: Math.sign(next.y - player.y) };
}

/** Step toward another region: head for the pass that leads there. */
function stepTowardRegion(state, targetRegion) {
  const player = state.player;
  if (player.region === targetRegion) return null;
  const route = planRoute(state, targetRegion);
  if (!route || route.length < 2) return null;
  const region = currentRegion(state);
  const pass = Object.values(region.passes).find((p) => p.to === route[1]);
  if (!pass) return null;
  // Standing on the pass tile already: step off the edge to cross.
  if (player.x === pass.x && player.y === pass.y) {
    const dx = pass.x === 0 ? -1 : pass.x === region.grid[0].length - 1 ? 1 : 0;
    const dy = pass.y === 0 ? -1 : pass.y === region.grid.length - 1 ? 1 : 0;
    return { type: 'move', dx, dy };
  }
  return stepTowardTile(state, pass);
}

/**
 * Create an autopilot. `plan.wantedGear` lists equipment to fetch before the quest
 * (default: crampons, sun-charm, cloak — the eastern road's kit).
 */
export function createAutopilot(plan = {}) {
  const wantedGear = plan.wantedGear || ['crampons', 'suncharm', 'cloak'];
  const trail = []; // recent positions, for stall detection
  let aggressiveUntil = -1;

  /** Roughly where we are headed, so a dodge still makes progress. */
  function goalHint(state) {
    const player = state.player;
    const quest = state.quest;
    if (!quest.done) {
      for (const id of wantedGear) {
        if (hasGear(player, id)) continue;
        const holder = state.world.regions.find(
          (r) => r && r.items.some((i) => i.kind === 'gear' && i.id === id),
        );
        if (holder && holder.id === player.region) {
          return holder.items.find((i) => i.kind === 'gear' && i.id === id);
        }
        if (holder) return null;
      }
      if (player.region === quest.region) return state.world.objective;
      return null;
    }
    return player.region === 1 ? state.world.exit : null;
  }

  function nextAction(state) {
    const player = state.player;
    const region = currentRegion(state);
    if (state.phase !== 'play') return { type: 'wait' };

    // Stall detection: kited in circles by spitters, go and settle it.
    trail.push(`${player.region}:${player.x},${player.y}`);
    if (trail.length > 26) trail.shift();
    if (trail.length === 26 && new Set(trail).size <= 7 && state.turn > aggressiveUntil) {
      aggressiveUntil = state.turn + 40;
      trail.length = 0;
    }
    const aggressive = state.turn <= aggressiveUntil;

    // Resolve a gear swap: keep wanted gear, drop the rest.
    if (state.swapOffer) {
      const dropIndex = player.gear.findIndex((id) => !wantedGear.includes(id));
      if (dropIndex >= 0) return { type: 'swap', index: dropIndex };
      return { type: 'cancelSwap' };
    }

    // Read the cairn's clue at the trailhead, as a climber would: walk to the
    // cairn first, then read. Only once, and only before the quest is done.
    if (!state.clueRead && player.region === 1 && !state.quest.done) {
      if (chebyshev(player, region.cairn) <= 1) return { type: 'interact' };
      const step = stepTowardTile(state, region.cairn);
      if (step) return step;
    }

    const enemies = enemiesHere(state);
    const danger = dangerTiles(state);
    const inDanger = danger.has(`${player.x},${player.y}`);

    // Sidestep telegraphs first: the whole point of them. Dodge toward the goal
    // when we can, so a spitter cannot kite us in circles forever.
    if (inDanger && !aggressive) {
      const goal = goalHint(state);
      const options = [];
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const x = player.x + dx;
        const y = player.y + dy;
        const ch = region.grid[y]?.[x];
        if (!ch || danger.has(`${x},${y}`)) continue;
        if (enemies.some((e) => e.x === x && e.y === y)) continue;
        if (ch === '+' && !hasGear(player, 'rope')) continue;
        if (tileDef(ch).walk || ch === '>') {
          const score = goal ? chebyshev({ x, y }, goal) : 0;
          options.push({ dx, dy, score });
        }
      }
      options.sort((a, b) => a.score - b.score);
      if (options.length) return { type: 'move', dx: options[0].dx, dy: options[0].dy };
      if (player.pack.stones > 0) return { type: 'throw' }; // break the aim instead
    }

    // Mend when hurt.
    if (player.hp <= 12 && player.pack.berries > 0) return { type: 'eat' };

    // A pack closing in can be bought off with salted meat — once the Beast
    // no longer needs it more.
    const nearWolves = enemies.filter((e) => e.kind === 'wolf' && chebyshev(e, player) <= 3);
    if (nearWolves.length >= 2 && player.pack.meat > 0 && !state.bait
      && (state.quest.done || state.quest.type !== 'beast')) {
      return { type: 'bait' };
    }
    if (player.hp <= 12 && !state.restedCairns.has(`${region.id}`)
      && chebyshev(player, region.cairn) <= 1
      && !enemies.some((e) => !e.asleep && chebyshev(e, player) <= 2)) {
      return { type: 'interact' };
    }

    // Fight what is beside us (never wake the bear on purpose).
    const adjacent = enemies
      .filter((e) => !e.asleep && chebyshev(e, player) <= 1)
      .sort((a, b) => a.hp - b.hp)[0];
    if (adjacent) {
      return { type: 'move', dx: Math.sign(adjacent.x - player.x), dy: Math.sign(adjacent.y - player.y) };
    }

    // Aggressive mode: hunt the nearest creature until the way is clear.
    if (aggressive) {
      const awake = enemies.filter((e) => !e.asleep)
        .sort((a, b) => chebyshev(a, player) - chebyshev(b, player))[0];
      if (awake) {
        if (player.hp <= 6 && player.pack.berries > 0) return { type: 'eat' };
        return stepTowardTile(state, awake) || { type: 'wait' };
      }
      aggressiveUntil = -1;
    }

    // Take what lies underfoot when it is wanted.
    const underfoot = region.items.find((i) => i.x === player.x && i.y === player.y);
    if (underfoot && (underfoot.kind === 'pack' || wantedGear.includes(underfoot.id))) {
      if (underfoot.kind === 'gear' && player.gear.length >= PLAYER.gearSlots
        && player.gear.every((id) => wantedGear.includes(id))) {
        // Full of wanted gear: leave it.
      } else {
        return { type: 'pickup' };
      }
    }

    const quest = state.quest;

    if (!quest.done) {
      // The Beast: bait it, then fight it on our terms.
      if (quest.type === 'beast') {
        const beast = enemies.find((e) => e.kind === 'beast');
        if (beast) {
          if (player.pack.meat > 0 && !state.bait && chebyshev(beast, player) <= 6) {
            return { type: 'bait' };
          }
          if (state.bait && beast.baitTurns > 0 || (state.bait && beast.x === state.bait.x && beast.y === state.bait.y)) {
            if (chebyshev(beast, player) > 1) return stepTowardTile(state, beast) || { type: 'wait' };
          }
          if (chebyshev(beast, player) > 1) return stepTowardTile(state, beast) || { type: 'wait' };
          return { type: 'wait' };
        }
      }

      // Fetch wanted gear first, nearest region first.
      const missing = wantedGear.filter((id) => !hasGear(player, id));
      for (const id of missing) {
        const holder = state.world.regions.find(
          (r) => r && r.items.some((i) => i.kind === 'gear' && i.id === id),
        );
        if (!holder) continue;
        if (holder.id === player.region) {
          const item = holder.items.find((i) => i.kind === 'gear' && i.id === id);
          if (player.x === item.x && player.y === item.y) return { type: 'pickup' };
          const step = stepTowardTile(state, item);
          if (step) return step;
          continue; // unreachable for now; do not freeze on it
        }
        const step = stepTowardRegion(state, holder.id);
        if (step) return step;
      }
      // Salted meat for the Beast, from the hut or the hollow.
      if (quest.type === 'beast' && player.pack.meat === 0 && !state.bait) {
        const holder = state.world.regions.find(
          (r) => r && r.items.some((i) => i.kind === 'pack' && i.id === 'meat'),
        );
        if (holder) {
          if (holder.id === player.region) {
            const item = holder.items.find((i) => i.kind === 'pack' && i.id === 'meat');
            if (player.x === item.x && player.y === item.y) return { type: 'pickup' };
            const step = stepTowardTile(state, item);
            if (step) return step;
            // Unreachable meat (a goat died across the chasm): go without.
          } else {
            const step = stepTowardRegion(state, holder.id);
            if (step) return step;
          }
        }
      }

      // To the objective.
      if (player.region === quest.region) {
        if (quest.type === 'beast') {
          const beast = state.enemies.find((e) => e.kind === 'beast' && e.hp > 0);
          if (beast) return stepTowardTile(state, beast) || { type: 'wait' };
        } else {
          const altar = region.altar;
          if (chebyshev(player, altar) <= 1) return { type: 'interact' };
          return stepTowardTile(state, { x: altar.x, y: altar.y + 1 })
            || stepTowardTile(state, altar) || { type: 'wait' };
        }
      }
      const step = stepTowardRegion(state, quest.region);
      if (step) return step;
      return { type: 'wait' };
    }

    // The way home.
    if (player.region === 1) {
      const exit = state.world.exit;
      if (chebyshev(player, exit) <= 1) {
        return { type: 'move', dx: Math.sign(exit.x - player.x), dy: Math.sign(exit.y - player.y) };
      }
      return stepTowardTile(state, { x: exit.x, y: exit.y - 1 }) || { type: 'wait' };
    }
    // Rest and mend on the way home when the chance is safe.
    if (player.hp <= 14 && !state.restedCairns.has(`${region.id}`)
      && !enemies.some((e) => !e.asleep && chebyshev(e, player) <= 3)) {
      if (chebyshev(player, region.cairn) <= 1) return { type: 'interact' };
      const step = stepTowardTile(state, region.cairn);
      if (step && player.hp <= 12) return step;
    }
    return stepTowardRegion(state, 1) || { type: 'wait' };
  }

  return { nextAction };
}

/**
 * A reckless climber for proving death is real: seeks the nearest creature,
 * stands in every telegraph, never mends.
 */
export function recklessAction(state) {
  const player = state.player;
  if (state.phase !== 'play') return { type: 'wait' };
  if (state.swapOffer) return { type: 'cancelSwap' };
  const enemies = enemiesHere(state);
  if (enemies.length) {
    const nearest = enemies.sort((a, b) => chebyshev(a, player) - chebyshev(b, player))[0];
    if (chebyshev(nearest, player) <= 1 && !nearest.asleep) {
      return { type: 'move', dx: Math.sign(nearest.x - player.x), dy: Math.sign(nearest.y - player.y) };
    }
    return stepTowardTile(state, nearest) || { type: 'wait' };
  }
  const target = state.quest.done ? 1 : state.quest.region;
  return stepTowardRegion(state, target) || { type: 'wait' };
}

export { neighboursOf };
