// Generating the pass: nine regions in a 3x3 arrangement, each a 38x21 tile screen,
// joined by passes. Terrain is scattered by theme, then paths are carved between every
// pass, cairn, cache and altar, so the pass is always connected and every gate's gear
// is findable before the gate. The seed decides the quest, the pass positions, the
// scatter and the spawns; the geography (which region holds what) is the mountain's own.

import { MAP } from './config.js';
import { isWalkable } from './tiles.js';

export const REGION_DEFS = [
  null,
  { id: 1, name: 'The Trailhead', col: 0, row: 2, theme: 'trailhead', bg: '#111a14' },
  { id: 2, name: 'Pine Hollow', col: 1, row: 2, theme: 'pines', bg: '#0f1a12' },
  { id: 3, name: 'Scree Fields', col: 2, row: 2, theme: 'scree', bg: '#1a1710' },
  { id: 4, name: 'The Icefall', col: 0, row: 1, theme: 'ice', bg: '#101922' },
  { id: 5, name: 'Windgap', col: 1, row: 1, theme: 'windgap', bg: '#141820', windy: true },
  { id: 6, name: 'The Tarn', col: 2, row: 1, theme: 'tarn', bg: '#0e1a1e' },
  { id: 7, name: 'Echo Caves', col: 0, row: 0, theme: 'caves', bg: '#0a0a0c', dark: true },
  { id: 8, name: 'The Shoulder', col: 1, row: 0, theme: 'shoulder', bg: '#151a24', cold: true },
  { id: 9, name: 'Summit Shrine', col: 2, row: 0, theme: 'shrine', bg: '#181422', cold: true },
];

/** Which region holds each piece of equipment (the clue names these places). */
export const GEAR_REGION = {
  crampons: 3,
  rope: 5,
  lantern: 4,
  suncharm: 6,
  iceaxe: 4,
  cloak: 6,
};

const DIRS = {
  n: { dx: 0, dy: -1, opposite: 's' },
  s: { dx: 0, dy: 1, opposite: 'n' },
  e: { dx: 1, dy: 0, opposite: 'w' },
  w: { dx: -1, dy: 0, opposite: 'e' },
};

export function regionName(id) {
  return REGION_DEFS[id].name;
}

/** The region id at grid position (col, row), or 0 outside the pass. */
function regionAt(col, row) {
  const def = REGION_DEFS.find((d) => d && d.col === col && d.row === row);
  return def ? def.id : 0;
}

/** Neighbouring region ids by direction: { n: 4, e: 2, ... } (absent = no neighbour). */
export function neighboursOf(id) {
  const def = REGION_DEFS[id];
  const out = {};
  for (const [dir, d] of Object.entries(DIRS)) {
    const to = regionAt(def.col + d.dx, def.row + d.dy);
    if (to) out[dir] = to;
  }
  return out;
}

function blankGrid(fill) {
  return Array.from({ length: MAP.rows }, () => Array(MAP.cols).fill(fill));
}

function setTile(grid, x, y, ch) {
  if (x >= 0 && y >= 0 && x < MAP.cols && y < MAP.rows) grid[y][x] = ch;
}

function getTile(grid, x, y) {
  if (x < 0 || y < 0 || x >= MAP.cols || y >= MAP.rows) return '#';
  return grid[y][x];
}

/** Scatter `count` tiles of `ch` over the interior, on tiles matching `on`. */
function scatter(rng, grid, ch, count, on) {
  let placed = 0;
  for (let tries = 0; tries < count * 30 && placed < count; tries += 1) {
    const x = rng.int(1, MAP.cols - 2);
    const y = rng.int(1, MAP.rows - 2);
    if (on.includes(grid[y][x])) {
      grid[y][x] = ch;
      placed += 1;
    }
  }
}

/** Carve a jittery path from a to b, writing `ch` (or fn(x, y)) on every step. */
function carvePath(rng, grid, a, b, ch) {
  let { x, y } = a;
  const write = (px, py) => setTile(grid, px, py, typeof ch === 'function' ? ch(px, py) : ch);
  write(x, y);
  let guard = 0;
  while ((x !== b.x || y !== b.y) && guard < 400) {
    guard += 1;
    const dx = Math.sign(b.x - x);
    const dy = Math.sign(b.y - y);
    // Mostly head for the target, sometimes wander: paths that look walked, not ruled.
    if (rng.chance(0.18)) {
      if (rng.chance(0.5)) x += rng.pick([-1, 1]);
      else y += rng.pick([-1, 1]);
    } else if (dx !== 0 && (dy === 0 || rng.chance(0.6))) x += dx;
    else if (dy !== 0) y += dy;
    x = Math.max(1, Math.min(MAP.cols - 2, x));
    y = Math.max(1, Math.min(MAP.rows - 2, y));
    write(x, y);
  }
  write(b.x, b.y);
}

/** A random interior tile matching `on`, at least `away` from every point in `avoid`. */
function freeTile(rng, grid, on, avoid = [], away = 3) {
  for (let tries = 0; tries < 300; tries += 1) {
    const x = rng.int(2, MAP.cols - 3);
    const y = rng.int(2, MAP.rows - 3);
    if (!on.includes(grid[y][x])) continue;
    if (avoid.some((p) => Math.abs(p.x - x) + Math.abs(p.y - y) < away)) continue;
    return { x, y };
  }
  return { x: MAP.cols >> 1, y: MAP.rows >> 1 };
}

/**
 * Generate the whole pass for a quest. Returns { regions, spawns, gearRegion, start,
 * exit, objective } where regions[1..9] hold grids, passes, items and cairns.
 */
export function generatePass(rng, quest) {
  const regions = [null];
  // Pass opening positions, shared by both sides of each border so crossing is level.
  const passPos = new Map(); // "a-b" (a<b) -> position along the shared edge
  const passKey = (a, b) => (a < b ? `${a}-${b}` : `${b}-${a}`);

  for (let id = 1; id <= 9; id += 1) {
    const def = REGION_DEFS[id];
    const grid = blankGrid('.');
    // Rock border all round; passes are cut into it below.
    for (let x = 0; x < MAP.cols; x += 1) {
      grid[0][x] = '#';
      grid[MAP.rows - 1][x] = '#';
    }
    for (let y = 0; y < MAP.rows; y += 1) {
      grid[y][0] = '#';
      grid[y][MAP.cols - 1] = '#';
    }
    regions[id] = {
      ...def,
      grid,
      passes: {},
      items: [],
      cairn: null,
      explored: new Set(),
      flooded: false,
    };
  }

  // Cut the passes between neighbouring regions.
  for (let id = 1; id <= 9; id += 1) {
    const region = regions[id];
    for (const [dir, to] of Object.entries(neighboursOf(id))) {
      const key = passKey(id, to);
      if (!passPos.has(key)) {
        const along = dir === 'n' || dir === 's'
          ? rng.int(6, MAP.cols - 7)
          : rng.int(4, MAP.rows - 5);
        passPos.set(key, along);
      }
      const along = passPos.get(key);
      const pos = dir === 'n' ? { x: along, y: 0 }
        : dir === 's' ? { x: along, y: MAP.rows - 1 }
          : dir === 'e' ? { x: MAP.cols - 1, y: along }
            : { x: 0, y: along };
      region.grid[pos.y][pos.x] = '>';
      region.passes[dir] = { ...pos, to, blocked: false };
    }
  }

  // Theme scatter and features, region by region.
  for (let id = 1; id <= 9; id += 1) {
    const region = regions[id];
    const grid = region.grid;
    const cx = MAP.cols >> 1;
    const cy = MAP.rows >> 1;
    switch (region.theme) {
      case 'trailhead':
        scatter(rng, grid, 'T', 26, ['.']);
        scatter(rng, grid, '#', 8, ['.']);
        break;
      case 'pines':
        scatter(rng, grid, 'T', 90, ['.']);
        scatter(rng, grid, '#', 10, ['.']);
        break;
      case 'scree':
        for (let y = 1; y < MAP.rows - 1; y += 1) {
          for (let x = 1; x < MAP.cols - 1; x += 1) if (rng.chance(0.55)) grid[y][x] = ':';
        }
        scatter(rng, grid, '#', 26, ['.', ':']);
        scatter(rng, grid, '^', 10, ['.', ':']);
        break;
      case 'ice': {
        // The icefall: a broad sheet of ice across the middle, snow at the edges.
        for (let y = 1; y < MAP.rows - 1; y += 1) {
          for (let x = 1; x < MAP.cols - 1; x += 1) grid[y][x] = '*';
        }
        for (let y = 3; y < MAP.rows - 3; y += 1) {
          for (let x = 3; x < MAP.cols - 3; x += 1) {
            if (rng.chance(0.88)) grid[y][x] = '=';
          }
        }
        scatter(rng, grid, '#', 16, ['*', '=']);
        break;
      }
      case 'windgap': {
        scatter(rng, grid, '#', 34, ['.']);
        scatter(rng, grid, '^', 22, ['.']);
        scatter(rng, grid, ':', 30, ['.']);
        // The chasm: a void band across the north, one rope crossing over it.
        const bandY = rng.int(4, 6);
        region.chasmY = bandY;
        for (let y = bandY; y < bandY + 2; y += 1) {
          for (let x = 1; x < MAP.cols - 1; x += 1) grid[y][x] = ' ';
        }
        const crossX = region.passes.n ? region.passes.n.x : cx;
        region.ropeCrossing = { x: crossX, y: bandY };
        grid[bandY][crossX] = '+';
        grid[bandY + 1][crossX] = '+';
        break;
      }
      case 'tarn': {
        // The lake: deep water with a ford ring, grass shore.
        const lakeCx = cx + rng.int(2, 6);
        const lakeCy = cy + rng.int(-2, 2);
        for (let y = 1; y < MAP.rows - 1; y += 1) {
          for (let x = 1; x < MAP.cols - 1; x += 1) {
            const d = ((x - lakeCx) / 11) ** 2 + ((y - lakeCy) / 6.5) ** 2;
            if (d < 0.62) grid[y][x] = '~';
            else if (d < 1) grid[y][x] = ',';
          }
        }
        scatter(rng, grid, 'T', 22, ['.']);
        scatter(rng, grid, '#', 8, ['.']);
        region.lake = { x: lakeCx, y: lakeCy };
        break;
      }
      case 'caves': {
        for (let y = 1; y < MAP.rows - 1; y += 1) {
          for (let x = 1; x < MAP.cols - 1; x += 1) grid[y][x] = '_';
        }
        scatter(rng, grid, '#', 110, ['_']);
        scatter(rng, grid, 'f', 26, ['_']);
        break;
      }
      case 'shoulder':
        for (let y = 1; y < MAP.rows - 1; y += 1) {
          for (let x = 1; x < MAP.cols - 1; x += 1) if (rng.chance(0.5)) grid[y][x] = '*';
        }
        scatter(rng, grid, '^', 26, ['.', '*']);
        scatter(rng, grid, '#', 24, ['.', '*']);
        break;
      case 'shrine':
        for (let y = 1; y < MAP.rows - 1; y += 1) {
          for (let x = 1; x < MAP.cols - 1; x += 1) if (rng.chance(0.65)) grid[y][x] = '*';
        }
        scatter(rng, grid, '#', 18, ['.', '*']);
        scatter(rng, grid, '^', 12, ['.', '*']);
        break;
      default:
        break;
    }
  }

  // Cairns: one per region, the pass's waymarks (read the clue, rest).
  for (let id = 1; id <= 9; id += 1) {
    const region = regions[id];
    const on = region.theme === 'caves' ? ['_'] : ['.', '*', ':', '^'];
    const spot = id === 1
      ? { x: 8, y: MAP.rows - 6 }
      : freeTile(rng, region.grid, on, Object.values(region.passes), 4);
    region.cairn = spot;
    region.grid[spot.y][spot.x] = 'C';
  }

  // The hut and the trailhead gate (region 1), the altar (region 9).
  const trailhead = regions[1];
  trailhead.hut = { x: 5, y: MAP.rows - 6 };
  trailhead.grid[trailhead.hut.y][trailhead.hut.x] = 'H';
  trailhead.exit = { x: 8, y: MAP.rows - 1 };
  trailhead.grid[trailhead.exit.y][trailhead.exit.x] = '<';
  const shrine = regions[9];
  shrine.altar = { x: MAP.cols >> 1, y: 4 };
  shrine.grid[shrine.altar.y][shrine.altar.x] = 'A';
  // A small wayside shrine at the Tarn, where the sun-charm hangs.
  const tarn = regions[6];
  tarn.shrine = freeTile(rng, tarn.grid, ['.'], Object.values(tarn.passes), 5);
  tarn.grid[tarn.shrine.y][tarn.shrine.x] = 'A';

  // Carve paths so every pass, cairn and feature is reachable within its region.
  const pathTile = (region) => (x, y) => {
    const ch = region.grid[y][x];
    if (region.theme === 'ice') return '=';
    if (region.theme === 'caves') return '_';
    if (ch === '~') return ','; // a ford where the path crosses water
    if (ch === ' ') return ' '; // never carve the chasm: the rope crossing is the way
    if (region.theme === 'scree') return rng.chance(0.5) ? ':' : '.';
    return '.';
  };
  for (let id = 1; id <= 9; id += 1) {
    const region = regions[id];
    const grid = region.grid;
    const anchors = Object.values(region.passes).map((p) => ({
      x: Math.max(1, Math.min(MAP.cols - 2, p.x)),
      y: Math.max(1, Math.min(MAP.rows - 2, p.y)),
    }));
    anchors.push(region.cairn);
    if (region.hut) anchors.push({ x: region.hut.x + 1, y: region.hut.y });
    if (region.altar) anchors.push({ x: region.altar.x, y: region.altar.y + 1 });
    if (region.shrine) anchors.push({ x: region.shrine.x, y: region.shrine.y + 1 });
    if (region.ropeCrossing) {
      anchors.push({ x: region.ropeCrossing.x, y: region.ropeCrossing.y - 1 });
      anchors.push({ x: region.ropeCrossing.x, y: region.ropeCrossing.y + 2 });
    }
    // Chain the anchors together; the chain makes the whole region one walk.
    for (let i = 1; i < anchors.length; i += 1) {
      carvePath(rng, grid, anchors[i - 1], anchors[i], pathTile(region));
    }
    // Restore feature tiles the carving may have overwritten.
    grid[region.cairn.y][region.cairn.x] = 'C';
    if (region.hut) grid[region.hut.y][region.hut.x] = 'H';
    if (region.altar) grid[region.altar.y][region.altar.x] = 'A';
    if (region.shrine) grid[region.shrine.y][region.shrine.x] = 'A';
    for (const pass of Object.values(region.passes)) grid[pass.y][pass.x] = '>';
    if (region.ropeCrossing) {
      grid[region.ropeCrossing.y][region.ropeCrossing.x] = '+';
      grid[region.ropeCrossing.y + 1][region.ropeCrossing.x] = '+';
    }
  }
  trailhead.grid[trailhead.exit.y][trailhead.exit.x] = '<';
  // The trailhead path must reach the gate and the start.
  carvePath(rng, trailhead.grid, { x: 8, y: MAP.rows - 2 }, trailhead.cairn, '.');
  trailhead.grid[trailhead.cairn.y][trailhead.cairn.x] = 'C';
  trailhead.grid[trailhead.exit.y][trailhead.exit.x] = '<';

  // Items: equipment in its home region, consumables scattered where they help.
  const putItem = (regionId, kind, id, near, count = 1) => {
    const region = regions[regionId];
    const on = region.theme === 'caves' ? ['_', 'f'] : ['.', '*', ':', '^', ',', '='];
    const avoid = [...Object.values(region.passes), region.cairn, ...region.items];
    let spot = near
      ? freeTile(rng, region.grid, on, avoid, 1)
      : freeTile(rng, region.grid, on, avoid, 3);
    if (near) {
      // Prefer a tile beside the landmark it belongs to.
      outer: for (let r = 1; r <= 3; r += 1) {
        for (let dy = -r; dy <= r; dy += 1) {
          for (let dx = -r; dx <= r; dx += 1) {
            const x = near.x + dx;
            const y = near.y + dy;
            if (on.includes(getTile(region.grid, x, y))
              && !region.items.some((i) => i.x === x && i.y === y)) {
              spot = { x, y };
              break outer;
            }
          }
        }
      }
    }
    region.items.push({ kind, id, x: spot.x, y: spot.y, count });
    return spot;
  };

  putItem(GEAR_REGION.crampons, 'gear', 'crampons', regions[3].cairn);
  putItem(GEAR_REGION.rope, 'gear', 'rope', regions[5].cairn);
  putItem(GEAR_REGION.lantern, 'gear', 'lantern', regions[4].cairn);
  putItem(GEAR_REGION.iceaxe, 'gear', 'iceaxe', regions[4].cairn);
  putItem(GEAR_REGION.suncharm, 'gear', 'suncharm', tarn.shrine);
  putItem(GEAR_REGION.cloak, 'gear', 'cloak', regions[6].cairn);
  putItem(1, 'pack', 'meat', trailhead.hut);
  putItem(2, 'pack', 'meat', regions[2].cairn);
  putItem(1, 'pack', 'stones', trailhead.hut, 3);
  putItem(3, 'pack', 'stones', regions[3].cairn, 3);
  putItem(5, 'pack', 'stones', regions[5].cairn, 3);
  putItem(2, 'pack', 'berries', null, 2);
  putItem(2, 'pack', 'berries', null, 1);
  putItem(6, 'pack', 'berries', null, 2);
  putItem(7, 'pack', 'berries', regions[7].cairn, 2);
  putItem(7, 'pack', 'meat', regions[7].cairn);

  // Enemy spawns by region (the mountain's tenants; the quest adds its guardian).
  const spawnTable = {
    1: [],
    2: ['wolf', 'wolf'],
    3: ['goat', 'goat'],
    4: quest.type === 'curse' ? ['spitter', 'wraith'] : ['spitter', 'wolf'],
    5: ['eagle', 'eagle', 'goat'],
    6: ['spitter', 'spitter'],
    7: ['bear', 'spitter'],
    8: ['eagle', 'wolf', 'wolf'],
    9: quest.type === 'beast' && quest.region === 9 ? ['beast'] : ['wraith', 'wraith'],
  };
  if (quest.type === 'beast' && quest.region === 8) spawnTable[8] = ['beast', 'wolf'];
  const spawns = [];
  for (let id = 1; id <= 9; id += 1) {
    const region = regions[id];
    const on = region.theme === 'caves' ? ['_', 'f'] : ['.', '*', ':', '^', ',', '='];
    const avoid = [...Object.values(region.passes), region.cairn, ...region.items];
    for (const kind of spawnTable[id]) {
      const spot = freeTile(rng, region.grid, on, avoid, 5);
      spawns.push({ kind, region: id, x: spot.x, y: spot.y });
      avoid.push(spot);
    }
  }

  const objective = quest.type === 'beast'
    ? (() => {
        const beast = spawns.find((s) => s.kind === 'beast');
        return { region: quest.region, x: beast.x, y: beast.y };
      })()
    : { region: 9, x: shrine.altar.x, y: shrine.altar.y + 1 };

  return {
    regions,
    spawns,
    gearRegion: { ...GEAR_REGION },
    start: { region: 1, x: 8, y: MAP.rows - 3 },
    exit: { region: 1, ...trailhead.exit },
    objective,
  };
}

/**
 * Dijkstra over one region's tiles. `passable(x, y, ch)` decides what may be entered;
 * returns the path as [{x, y}...] excluding the start, or null when unreachable.
 */
export function findPath(region, from, to, passable) {
  const key = (x, y) => y * MAP.cols + x;
  const dist = new Map([[key(from.x, from.y), 0]]);
  const prev = new Map();
  // Binary heap of [distance, x, y].
  const heap = [[0, from.x, from.y]];
  const push = (d, x, y) => {
    heap.push([d, x, y]);
    let i = heap.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (heap[parent][0] <= heap[i][0]) break;
      [heap[parent], heap[i]] = [heap[i], heap[parent]];
      i = parent;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const left = i * 2 + 1;
        const right = left + 1;
        let smallest = i;
        if (left < heap.length && heap[left][0] < heap[smallest][0]) smallest = left;
        if (right < heap.length && heap[right][0] < heap[smallest][0]) smallest = right;
        if (smallest === i) break;
        [heap[smallest], heap[i]] = [heap[i], heap[smallest]];
        i = smallest;
      }
    }
    return top;
  };
  const costOf = (ch) => {
    const c = { ':': 3, ',': 2, '^': 2 }[ch];
    return c ?? 1;
  };
  while (heap.length) {
    const [d, cx, cy] = pop();
    if (d > (dist.get(key(cx, cy)) ?? Infinity)) continue;
    if (cx === to.x && cy === to.y) {
      const path = [];
      let node = { x: cx, y: cy };
      while (node && !(node.x === from.x && node.y === from.y)) {
        path.unshift({ x: node.x, y: node.y });
        node = prev.get(key(node.x, node.y));
      }
      return path;
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const x = cx + dx;
      const y = cy + dy;
      if (x < 0 || y < 0 || x >= MAP.cols || y >= MAP.rows) continue;
      const ch = region.grid[y][x];
      const isTarget = x === to.x && y === to.y;
      if (!isTarget && !passable(x, y, ch)) continue;
      if (isTarget && !isWalkable(ch) && ch !== 'C' && ch !== 'A') continue;
      const nd = d + costOf(ch) + (dx !== 0 && dy !== 0 ? 0.4 : 0);
      if (nd < (dist.get(key(x, y)) ?? Infinity)) {
        dist.set(key(x, y), nd);
        prev.set(key(x, y), { x: cx, y: cy });
        push(nd, x, y);
      }
    }
  }
  return null;
}

/** Region-level route from one region to another (BFS), honouring blocked passes. */
export function regionRoute(regions, fromId, toId) {
  if (fromId === toId) return [fromId];
  const prev = new Map([[fromId, null]]);
  const queue = [fromId];
  while (queue.length) {
    const id = queue.shift();
    for (const pass of Object.values(regions[id].passes)) {
      if (pass.blocked || prev.has(pass.to)) continue;
      prev.set(pass.to, id);
      if (pass.to === toId) {
        const route = [toId];
        let cur = id;
        while (cur !== null) {
          route.unshift(cur);
          cur = prev.get(cur);
        }
        return route;
      }
      queue.push(pass.to);
    }
  }
  return null;
}
