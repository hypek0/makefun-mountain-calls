// The mountain's tenants. Every creature fights differently, and the dangerous ones
// telegraph: a goat paws the scree before it charges, a spitter takes aim at the tile
// you stand on, an eagle folds its wings above you. The choice — step aside, bait the
// charge into rock, break the line of sight, throw meat — is the game.

import { MAP } from './config.js';
import { tileDef } from './tiles.js';
import { hasGear } from './gear.js';

export const CREATURES = {
  wolf: {
    kind: 'wolf', name: 'Wolf', glyph: 'w', fg: '#c8cfda', hp: 6, damage: 2,
    blurb: 'Circles to flank; never fights fair alone.',
  },
  goat: {
    kind: 'goat', name: 'Scree goat', glyph: 'g', fg: '#d9c08a', hp: 7, damage: 2, chargeDamage: 5,
    blurb: 'Paws the ground, then charges in a straight line. It cannot turn.',
  },
  spitter: {
    kind: 'spitter', name: 'Spitter', glyph: 's', fg: '#7fc97f', hp: 5, damage: 3,
    blurb: 'Keeps its distance and spits at the tile you stand on.',
  },
  bear: {
    kind: 'bear', name: 'Cave bear', glyph: 'B', fg: '#c98a5a', hp: 16, damage: 6,
    blurb: 'Sleeps deep. Wake it and it mauls; sneak past on soft feet.',
  },
  eagle: {
    kind: 'eagle', name: 'Eagle', glyph: 'e', fg: '#e8e3d5', hp: 4, damage: 4,
    blurb: 'Folds its wings and dives at where you stand. Grounded if it misses.',
  },
  wraith: {
    kind: 'wraith', name: 'Cold wraith', glyph: 'W', fg: '#9fd8e8', hp: 7, damage: 2,
    blurb: 'Drifts through rock, drinking warmth. A sun-charm keeps it off.',
  },
  beast: {
    kind: 'beast', name: 'The Beast', glyph: '&', fg: '#e5534b', hp: 28, damage: 5, chargeDamage: 7,
    blurb: 'Charges like a goat, swipes like a bear, and cannot refuse salted meat.',
  },
};

/** A fresh enemy instance from a worldgen spawn point. */
export function makeEnemy(spawn) {
  const def = CREATURES[spawn.kind];
  return {
    kind: spawn.kind,
    def,
    region: spawn.region,
    x: spawn.x,
    y: spawn.y,
    hp: def.hp,
    maxHp: def.hp,
    intent: null, // telegraphed next action: { type, tiles?, x?, y?, dx?, dy? }
    asleep: spawn.kind === 'bear',
    stunned: 0,
    grounded: 0,
    baitTurns: 0,
    roarCooldown: 4,
  };
}

const DIRS8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

export function chebyshev(a, b) {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

/** Tiles on the straight line from (x, y) along (dx, dy), up to `range`, stopping at rock. */
export function lineTiles(region, x, y, dx, dy, range) {
  const tiles = [];
  for (let i = 1; i <= range; i += 1) {
    const tx = x + dx * i;
    const ty = y + dy * i;
    if (tx < 0 || ty < 0 || tx >= MAP.cols || ty >= MAP.rows) break;
    const ch = region.grid[ty][tx];
    if (ch === '#' || ch === 'T' || ch === 'H') break;
    tiles.push({ x: tx, y: ty });
  }
  return tiles;
}

/** True when nothing sight-blocking stands between a and b (Bresenham). */
export function hasLineOfSight(region, a, b) {
  let x = a.x;
  let y = a.y;
  const dx = Math.abs(b.x - x);
  const dy = Math.abs(b.y - y);
  const sx = Math.sign(b.x - x);
  const sy = Math.sign(b.y - y);
  let err = dx - dy;
  for (let guard = 0; guard < 80; guard += 1) {
    if (x === b.x && y === b.y) return true;
    if (!(x === a.x && y === a.y) && tileDef(region.grid[y][x]).sight) return false;
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
  }
  return false;
}

/** The direction from enemy to player when they share a row, column or diagonal. */
function alignedDirection(enemy, player) {
  const dx = Math.sign(player.x - enemy.x);
  const dy = Math.sign(player.y - enemy.y);
  const ax = Math.abs(player.x - enemy.x);
  const ay = Math.abs(player.y - enemy.y);
  if (ax === 0 || ay === 0 || ax === ay) return { dx, dy, dist: Math.max(ax, ay) };
  return null;
}

/** Can this creature step on tile (x, y)? (Wraiths drift, eagles fly, the rest walk.) */
export function creatureCanEnter(state, enemy, x, y) {
  if (x < 0 || y < 0 || x >= MAP.cols || y >= MAP.rows) return false;
  const region = state.world.regions[enemy.region];
  const ch = region.grid[y][x];
  if (enemy.kind === 'wraith') return ch !== ' ';
  if (enemy.kind === 'eagle' && enemy.grounded === 0) return ch !== ' ';
  if (!tileDef(ch).walk) return false;
  if (ch === '+') return false; // nothing else trusts the rope
  return true;
}

function occupiedBy(state, x, y, except) {
  return state.enemies.some((e) => e !== except && e.hp > 0
    && e.region === state.player.region && e.x === x && e.y === y);
}

/** Step toward the player along the distance field; `prefer` may rank candidate tiles. */
function stepToward(state, enemy, ctx, prefer) {
  const field = ctx.distField;
  let best = null;
  let bestScore = Infinity;
  for (const [dx, dy] of DIRS8) {
    const x = enemy.x + dx;
    const y = enemy.y + dy;
    if (!creatureCanEnter(state, enemy, x, y)) continue;
    if (occupiedBy(state, x, y, enemy)) continue;
    if (x === state.player.x && y === state.player.y) continue;
    const d = field[y * MAP.cols + x];
    if (d === undefined || d === Infinity) continue;
    const score = prefer ? prefer(x, y, d) : d;
    if (score < bestScore) {
      bestScore = score;
      best = { x, y };
    }
  }
  if (best) {
    enemy.x = best.x;
    enemy.y = best.y;
    return true;
  }
  return false;
}

/** Step greedily toward the player, ignoring terrain (wraiths drift through rock). */
function greedyStep(state, enemy) {
  const player = state.player;
  let best = null;
  let bestDist = chebyshev(enemy, player);
  for (const [dx, dy] of DIRS8) {
    const x = enemy.x + dx;
    const y = enemy.y + dy;
    if (!creatureCanEnter(state, enemy, x, y)) continue;
    if (occupiedBy(state, x, y, enemy)) continue;
    if (x === player.x && y === player.y) continue;
    const d = chebyshev({ x, y }, player);
    if (d < bestDist) {
      bestDist = d;
      best = { x, y };
    }
  }
  if (best) {
    enemy.x = best.x;
    enemy.y = best.y;
    return true;
  }
  return false;
}

/** Step away from the player (spitters and warded wraiths keep their distance). */
function stepAway(state, enemy) {
  const player = state.player;
  let best = null;
  let bestDist = chebyshev(enemy, player);
  for (const [dx, dy] of DIRS8) {
    const x = enemy.x + dx;
    const y = enemy.y + dy;
    if (!creatureCanEnter(state, enemy, x, y)) continue;
    if (occupiedBy(state, x, y, enemy)) continue;
    const d = chebyshev({ x, y }, player);
    if (d > bestDist) {
      bestDist = d;
      best = { x, y };
    }
  }
  if (best) {
    enemy.x = best.x;
    enemy.y = best.y;
    return true;
  }
  return false;
}

/**
 * One creature's turn. Telegraphing creatures alternate: decide an intent one turn
 * (shown on the map and in the panel), execute it the next. ctx carries the callbacks
 * combat provides: log(text), hurtPlayer(amount, cause), distField, rng.
 */
export function actCreature(state, enemy, ctx) {
  const player = state.player;
  const region = state.world.regions[enemy.region];
  if (enemy.hp <= 0 || enemy.region !== player.region) return;
  if (enemy.stunned > 0) {
    enemy.stunned -= 1;
    if (enemy.stunned === 0) ctx.log(`The ${enemy.def.name.toLowerCase()} shakes its head clear.`);
    return;
  }
  if (enemy.grounded > 0) enemy.grounded -= 1;

  // Bait: meat on the ground outranks you, for wolves and the Beast alike.
  const bait = state.bait && state.bait.region === enemy.region ? state.bait : null;
  if (bait && (enemy.kind === 'wolf' || enemy.kind === 'beast')) {
    if (enemy.x === bait.x && enemy.y === bait.y) {
      enemy.baitTurns += 1;
      if (enemy.baitTurns >= 2) {
        ctx.log(`The ${enemy.def.name.toLowerCase()} finishes the salted meat.`);
        state.bait = null;
        enemy.baitTurns = 0;
      } else {
        ctx.log(`The ${enemy.def.name.toLowerCase()} tears at the salted meat.`);
      }
      enemy.intent = null;
      return;
    }
    const field = ctx.fieldTo(bait.x, bait.y);
    stepToward(state, enemy, { distField: field });
    enemy.intent = null;
    return;
  }

  // Sleeping bear: wakes to closeness or noise (scree underfoot, a thrown stone).
  if (enemy.asleep) {
    const near = chebyshev(enemy, player) <= 2;
    const noise = state.noise && chebyshev(enemy, player) <= 7;
    if (near || noise) {
      enemy.asleep = false;
      ctx.log('The cave bear wakes with a roar that shakes dust from the roof!');
    } else {
      return;
    }
  }

  // Execute a telegraphed intent.
  if (enemy.intent) {
    const intent = enemy.intent;
    enemy.intent = null;
    if (intent.type === 'charge') {
      let hitWall = false;
      for (let i = 0; i < 7; i += 1) {
        const nx = enemy.x + intent.dx;
        const ny = enemy.y + intent.dy;
        if (nx === player.x && ny === player.y) {
          ctx.hurtPlayer(enemy.def.chargeDamage, `the ${enemy.def.name.toLowerCase()}'s charge`);
          ctx.knockPlayer(intent.dx, intent.dy);
          ctx.log(`The ${enemy.def.name.toLowerCase()} slams into you!`);
          return;
        }
        if (!creatureCanEnter(state, enemy, nx, ny) || occupiedBy(state, nx, ny, enemy)) {
          hitWall = true;
          break;
        }
        enemy.x = nx;
        enemy.y = ny;
        if (region.grid[ny][nx] === ':') break; // scree steals its footing
      }
      if (hitWall) {
        enemy.stunned = 2;
        ctx.log(`The ${enemy.def.name.toLowerCase()} crashes into rock and staggers, stunned!`);
      }
      return;
    }
    if (intent.type === 'spit') {
      if (player.x === intent.x && player.y === intent.y) {
        ctx.hurtPlayer(enemy.def.damage, 'spitter venom');
        ctx.log('Venom strikes you where you stand!');
      } else {
        ctx.log('Venom splashes on the stone where you stood.');
      }
      return;
    }
    if (intent.type === 'dive') {
      enemy.x = intent.x;
      enemy.y = intent.y;
      if (player.x === intent.x && player.y === intent.y) {
        ctx.hurtPlayer(enemy.def.damage, "the eagle's dive");
        ctx.log('The eagle rakes you as it dives past!');
        // It pulls up beside you rather than sharing your tile.
        const aside = DIRS8.map(([dx, dy]) => ({ x: intent.x + dx, y: intent.y + dy }))
          .find((p) => creatureCanEnter(state, enemy, p.x, p.y) && !occupiedBy(state, p.x, p.y, enemy));
        if (aside) { enemy.x = aside.x; enemy.y = aside.y; }
      } else {
        enemy.grounded = 2;
        ctx.log('The eagle slams into the ground where you stood, grounded!');
      }
      return;
    }
    if (intent.type === 'swipe') {
      const hit = intent.tiles.some((t) => t.x === player.x && t.y === player.y);
      if (hit) {
        ctx.hurtPlayer(enemy.def.damage, "the Beast's swipe");
        ctx.log('The Beast swipes you with a paw like a falling tree!');
      } else {
        ctx.log('The Beast swipes at empty air.');
      }
      return;
    }
  }

  const dist = chebyshev(enemy, player);
  const aligned = alignedDirection(enemy, player);

  switch (enemy.kind) {
    case 'wolf': {
      if (dist <= 1) {
        ctx.hurtPlayer(enemy.def.damage, 'a wolf bite');
        ctx.log('The wolf bites and worries at you.');
      } else {
        // Flank: prefer tiles beside the player, away from the other wolves.
        const others = state.enemies.filter((e) => e !== enemy && e.kind === 'wolf' && e.hp > 0 && e.region === enemy.region);
        stepToward(state, enemy, ctx, (x, y, d) => {
          let score = d;
          if (chebyshev({ x, y }, player) <= 1) {
            score -= 2;
            for (const o of others) if (chebyshev({ x, y }, o) <= 1) score += 3;
          }
          return score;
        });
      }
      break;
    }
    case 'goat': {
      if (aligned && aligned.dist >= 2 && aligned.dist <= 6
        && lineTiles(region, enemy.x, enemy.y, aligned.dx, aligned.dy, aligned.dist).length === aligned.dist) {
        enemy.intent = {
          type: 'charge', dx: aligned.dx, dy: aligned.dy,
          tiles: lineTiles(region, enemy.x, enemy.y, aligned.dx, aligned.dy, 7),
        };
        ctx.log('The scree goat paws the ground, lining up a charge!');
      } else if (dist <= 1) {
        ctx.hurtPlayer(enemy.def.damage, 'a goat butt');
        ctx.log('The goat butts you.');
      } else {
        stepToward(state, enemy, ctx);
      }
      break;
    }
    case 'spitter': {
      if (dist >= 2 && dist <= 5 && hasLineOfSight(region, enemy, player)) {
        enemy.intent = { type: 'spit', x: player.x, y: player.y, tiles: [{ x: player.x, y: player.y }] };
        ctx.log('The spitter takes aim at where you stand.');
      } else if (dist < 3) {
        stepAway(state, enemy);
      } else {
        stepToward(state, enemy, ctx);
      }
      break;
    }
    case 'bear': {
      if (dist <= 1) {
        ctx.hurtPlayer(enemy.def.damage, 'a bear maul');
        ctx.log('The cave bear mauls you!');
      } else {
        stepToward(state, enemy, ctx);
      }
      break;
    }
    case 'eagle': {
      if (enemy.grounded > 0) {
        // Grounded: hop away if it can, else sit vulnerable.
        stepAway(state, enemy);
      } else if (dist <= 5) {
        enemy.intent = { type: 'dive', x: player.x, y: player.y, tiles: [{ x: player.x, y: player.y }] };
        ctx.log('The eagle folds its wings above you!');
      } else {
        stepToward(state, enemy, ctx);
      }
      break;
    }
    case 'wraith': {
      const warded = hasGear(player, 'suncharm');
      if (dist <= 1 && !warded) {
        ctx.hurtPlayer(enemy.def.damage, "the wraith's cold");
        ctx.log('The wraith drinks your warmth.');
      } else if (warded && dist <= 3) {
        stepAway(state, enemy);
      } else if (state.turn % 2 === 0) {
        greedyStep(state, enemy); // drifts, half-speed, through anything
      }
      break;
    }
    case 'beast': {
      enemy.roarCooldown -= 1;
      if (dist <= 1) {
        const dx = Math.sign(player.x - enemy.x);
        const dy = Math.sign(player.y - enemy.y);
        const tiles = [
          { x: enemy.x + dx, y: enemy.y + dy },
          { x: enemy.x + dx - dy, y: enemy.y + dy + dx },
          { x: enemy.x + dx + dy, y: enemy.y + dy - dx },
        ];
        enemy.intent = { type: 'swipe', tiles };
        ctx.log('The Beast rears up, paw raised to swipe!');
      } else if (aligned && aligned.dist >= 2 && aligned.dist <= 7
        && lineTiles(region, enemy.x, enemy.y, aligned.dx, aligned.dy, aligned.dist).length === aligned.dist) {
        enemy.intent = {
          type: 'charge', dx: aligned.dx, dy: aligned.dy,
          tiles: lineTiles(region, enemy.x, enemy.y, aligned.dx, aligned.dy, 8),
        };
        ctx.log('The Beast paws the earth, lining up a charge!');
      } else if (enemy.roarCooldown <= 0 && dist <= 6) {
        enemy.roarCooldown = 5;
        state.fearTurns = 1;
        ctx.log('The Beast roars! Your legs will not carry you toward it.');
      } else {
        stepToward(state, enemy, ctx);
      }
      break;
    }
    default:
      break;
  }
}

/** A one-line description of what a creature is about to do, for the encounter panel. */
export function describeIntent(enemy) {
  if (enemy.asleep) return `${enemy.def.name} sleeps. Soft feet, or wake it from afar.`;
  if (enemy.stunned > 0) return `${enemy.def.name} is stunned (${enemy.stunned}) — strike now!`;
  if (enemy.grounded > 0) return `${enemy.def.name} is grounded — it takes +2 damage.`;
  if (!enemy.intent) {
    if (enemy.kind === 'wolf') return 'Wolf circles to flank you.';
    if (enemy.kind === 'wraith') return 'Cold wraith drifts closer through the rock.';
    if (enemy.kind === 'bear') return 'Cave bear lumbers toward you.';
    return `${enemy.def.name} watches you.`;
  }
  switch (enemy.intent.type) {
    case 'charge': return `${enemy.def.name} will CHARGE along the red line — step off it, or bait it into rock!`;
    case 'spit': return 'Spitter will spit on the marked tile — move off it!';
    case 'dive': return 'Eagle will DIVE on the marked tile — move, then punish it grounded!';
    case 'swipe': return 'The Beast will SWIPE the red arc — step out of it!';
    default: return `${enemy.def.name} is about to act.`;
  }
}
