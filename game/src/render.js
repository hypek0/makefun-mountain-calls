// Drawing the mountain: the ASCII map with sight and memory, the side panel that
// names the seed, region, quest, clue and gear at a glance, the 3x3 pass minimap,
// and the title and end screens. Pure drawing from state — no rules live here.

import { CREDITS, FONT, HEADER, MAP, PALETTE, PANEL, SIGHT, VIEW } from './config.js';
import { tileDef } from './tiles.js';
import { GEAR, PACK_ITEMS, hasGear } from './gear.js';
import { describeIntent, hasLineOfSight } from './creatures.js';
import { currentRegion, enemiesHere } from './game.js';
import { REGION_DEFS } from './world.js';

const TILE_BG = {
  '#': '#344664', T: '#235233', '.': '#2c4f33', ',': '#256078', '~': '#23507e',
  '=': '#35608a', ':': '#4a3f28', '*': '#42597a', '^': '#54451f', ' ': '#3d4f6e',
  '+': '#5c471c', '>': '#5c471c', '<': '#5c471c', C: '#54451f', H: '#5c3d20',
  A: '#463a6e', _: '#3a3226', f: '#25604f',
};

/** The one-line pitch: the true clue, the counts, and the changed way home. */
const MECHANISM_BANNER = '1 TRUE CLUE · 9 REGIONS · 3 GEAR SLOTS · THE PASS CHANGES HOME';

const SHORT_NAME = {
  1: 'Trailhead', 2: 'Pine Hollow', 3: 'Scree Fields',
  4: 'Icefall', 5: 'Windgap', 6: 'The Tarn',
  7: 'Echo Caves', 8: 'The Shoulder', 9: 'Summit Shrine',
};

/** How far the player can see right now. */
export function sightRadius(state) {
  const region = currentRegion(state);
  if (region.dark) return hasGear(state.player, 'lantern') ? SIGHT.caveLantern : SIGHT.cave;
  if (state.storm) return SIGHT.storm;
  return SIGHT.day;
}

/** The set of "x,y" tiles currently visible from the player's position. */
export function visibleTiles(state) {
  const region = currentRegion(state);
  const player = state.player;
  const radius = sightRadius(state);
  const visible = new Set();
  for (let y = Math.max(0, player.y - radius); y <= Math.min(MAP.rows - 1, player.y + radius); y += 1) {
    for (let x = Math.max(0, player.x - radius); x <= Math.min(MAP.cols - 1, player.x + radius); x += 1) {
      const d = Math.hypot(x - player.x, y - player.y);
      if (d > radius + 0.5) continue;
      if (d <= 1.5 || hasLineOfSight(region, player, { x, y })) visible.add(`${x},${y}`);
    }
  }
  return visible;
}

function wrapText(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = trial;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function heading(ctx, text, x, y) {
  ctx.fillStyle = PALETTE.accent;
  ctx.font = `bold 13px ${FONT}`;
  try { ctx.letterSpacing = '2px'; } catch { /* older engines */ }
  ctx.fillText(text, x, y);
  try { ctx.letterSpacing = '0px'; } catch { /* older engines */ }
  return y + 8;
}

function drawHeader(ctx, state) {
  ctx.fillStyle = PALETTE.header;
  ctx.fillRect(0, 0, VIEW.width, HEADER.height);
  ctx.fillStyle = PALETTE.accent;
  ctx.font = `bold 21px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('WHEN THE MOUNTAIN CALLS', 16, HEADER.height / 2 + 1);
  const titleEnd = 16 + ctx.measureText('WHEN THE MOUNTAIN CALLS').width;
  const region = currentRegion(state);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `16px ${FONT}`;
  ctx.textAlign = 'right';
  const weather = state.storm ? ' · storm' : state.flooded ? ' · meltwater' : state.packHunts ? ' · the pack hunts' : '';
  const regionLabel = `Region ${region.id}/9 · ${region.name}${weather}`;
  ctx.fillText(regionLabel, VIEW.width - 16, HEADER.height / 2 + 1);
  const regionStart = VIEW.width - 16 - ctx.measureText(regionLabel).width;
  // The mechanism banner, centred in the gap between title and region label.
  // It shrinks to fit that gap, so a long region/weather label never collides.
  const gap = regionStart - titleEnd - 32;
  let bannerSize = 15;
  ctx.font = `bold ${bannerSize}px ${FONT}`;
  while (bannerSize > 10 && ctx.measureText(MECHANISM_BANNER).width > gap) {
    bannerSize -= 1;
    ctx.font = `bold ${bannerSize}px ${FONT}`;
  }
  const bannerW = ctx.measureText(MECHANISM_BANNER).width;
  const bannerCx = (titleEnd + regionStart) / 2;
  ctx.fillStyle = '#16233c';
  ctx.fillRect(bannerCx - bannerW / 2 - 10, HEADER.height / 2 - 13, bannerW + 20, 26);
  ctx.strokeStyle = PALETTE.accentSoft;
  ctx.strokeRect(bannerCx - bannerW / 2 - 9.5, HEADER.height / 2 - 12.5, bannerW + 19, 25);
  ctx.fillStyle = PALETTE.accent;
  ctx.textAlign = 'center';
  ctx.fillText(MECHANISM_BANNER, bannerCx, HEADER.height / 2 + 1);
  ctx.textAlign = 'left';
}

function drawMap(ctx, state) {
  const region = currentRegion(state);
  const player = state.player;
  const visible = visibleTiles(state);
  for (const key of visible) region.explored.add(key);

  ctx.fillStyle = region.bg;
  ctx.fillRect(MAP.x - 4, MAP.y - 4, MAP.cols * MAP.cellW + 8, MAP.rows * MAP.cellH + 8);
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.strokeRect(MAP.x - 4.5, MAP.y - 4.5, MAP.cols * MAP.cellW + 9, MAP.rows * MAP.cellH + 9);

  // Telegraphs first, under the glyphs: red ground where death is scheduled.
  const danger = new Map();
  for (const enemy of enemiesHere(state)) {
    if (enemy.intent && enemy.intent.tiles) {
      for (const t of enemy.intent.tiles) danger.set(`${t.x},${t.y}`, enemy.intent.type);
    }
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let y = 0; y < MAP.rows; y += 1) {
    for (let x = 0; x < MAP.cols; x += 1) {
      const key = `${x},${y}`;
      const px = MAP.x + x * MAP.cellW;
      const py = MAP.y + y * MAP.cellH;
      if (!region.explored.has(key)) {
        // Unexplored ground shows as a faint silhouette outdoors — the shape of
        // the region, never its creatures or gear. The caves stay truly dark:
        // that is what the lantern is for.
        if (region.dark) {
          ctx.fillStyle = '#05080d';
          ctx.fillRect(px, py, MAP.cellW, MAP.cellH);
          continue;
        }
        const ch = region.grid[y][x];
        ctx.globalAlpha = 0.4;
        ctx.fillStyle = TILE_BG[ch] || PALETTE.mapBg;
        ctx.fillRect(px, py, MAP.cellW, MAP.cellH);
        const glyph = tileDef(ch).glyph;
        if (glyph !== ' ') {
          ctx.fillStyle = tileDef(ch).fg;
          ctx.font = `bold 23px ${FONT}`;
          ctx.fillText(glyph, px + MAP.cellW / 2, py + MAP.cellH / 2 + 1);
        }
        ctx.globalAlpha = 1;
        continue;
      }
      const ch = region.grid[y][x];
      const seen = visible.has(key);
      ctx.globalAlpha = seen ? 1 : 0.65;
      ctx.fillStyle = TILE_BG[ch] || PALETTE.mapBg;
      ctx.fillRect(px, py, MAP.cellW, MAP.cellH);
      if (seen && danger.has(key)) {
        ctx.fillStyle = PALETTE.dangerBg;
        ctx.fillRect(px, py, MAP.cellW, MAP.cellH);
        ctx.strokeStyle = PALETTE.danger;
        ctx.strokeRect(px + 0.5, py + 0.5, MAP.cellW - 1, MAP.cellH - 1);
      }
      if (seen && state.lightning && state.lightning.region === region.id
        && state.lightning.x === x && state.lightning.y === y) {
        ctx.fillStyle = PALETTE.warnBg;
        ctx.fillRect(px, py, MAP.cellW, MAP.cellH);
      }
      let glyph = tileDef(ch).glyph;
      let fg = tileDef(ch).fg;
      // The objective waits on the altar: show it, not the stone.
      if (ch === 'A' && region.id === 9 && !state.quest.done && state.quest.type !== 'beast') {
        glyph = state.quest.def.objectiveGlyph;
        fg = state.quest.def.objectiveFg;
      }
      if (glyph !== ' ') {
        ctx.fillStyle = fg;
        ctx.font = `bold 23px ${FONT}`;
        ctx.fillText(glyph, px + MAP.cellW / 2, py + MAP.cellH / 2 + 1);
      }
      ctx.globalAlpha = 1;
    }
  }

  const drawGlyph = (x, y, glyph, fg, size = 24) => {
    const px = MAP.x + x * MAP.cellW;
    const py = MAP.y + y * MAP.cellH;
    ctx.fillStyle = fg;
    ctx.font = `bold ${size}px ${FONT}`;
    ctx.fillText(glyph, px + MAP.cellW / 2, py + MAP.cellH / 2 + 1);
  };

  // Items and bait.
  for (const item of region.items) {
    if (!visible.has(`${item.x},${item.y}`)) continue;
    const def = item.kind === 'gear' ? GEAR[item.id] : PACK_ITEMS[item.id];
    drawGlyph(item.x, item.y, def.glyph, def.fg, 21);
  }
  if (state.bait && state.bait.region === region.id && visible.has(`${state.bait.x},${state.bait.y}`)) {
    drawGlyph(state.bait.x, state.bait.y, '%', PACK_ITEMS.meat.fg, 21);
  }

  // Creatures, with a health pip when hurt and a mark when they telegraph.
  for (const enemy of enemiesHere(state)) {
    if (!visible.has(`${enemy.x},${enemy.y}`)) continue;
    drawGlyph(enemy.x, enemy.y, enemy.def.glyph, enemy.asleep ? PALETTE.faint : enemy.def.fg, 24);
    const px = MAP.x + enemy.x * MAP.cellW;
    const py = MAP.y + enemy.y * MAP.cellH;
    if (enemy.intent) {
      ctx.fillStyle = PALETTE.danger;
      ctx.font = `bold 15px ${FONT}`;
      ctx.fillText('!', px + MAP.cellW - 4, py + 7);
    }
    if (enemy.asleep) {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `13px ${FONT}`;
      ctx.fillText('z', px + MAP.cellW - 4, py + 7);
    }
    if (enemy.hp < enemy.maxHp) {
      ctx.fillStyle = PALETTE.hpTrack;
      ctx.fillRect(px + 2, py + MAP.cellH - 4, MAP.cellW - 4, 3);
      ctx.fillStyle = PALETTE.danger;
      ctx.fillRect(px + 2, py + MAP.cellH - 4, (MAP.cellW - 4) * (enemy.hp / enemy.maxHp), 3);
    }
  }

  // The adventurer, with a soft pool of light.
  const px = MAP.x + player.x * MAP.cellW + MAP.cellW / 2;
  const py = MAP.y + player.y * MAP.cellH + MAP.cellH / 2;
  const glow = ctx.createRadialGradient(px, py, 2, px, py, 30);
  glow.addColorStop(0, 'rgba(255, 215, 94, 0.30)');
  glow.addColorStop(1, 'rgba(255, 215, 94, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(px - 30, py - 30, 60, 60);
  drawGlyph(player.x, player.y, '@', PALETTE.player, 26);
  ctx.textAlign = 'left';
}

function drawMinimap(ctx, state, x, y) {
  const cellW = 117;
  const cellH = 36;
  for (let row = 0; row < 3; row += 1) {
    for (let col = 0; col < 3; col += 1) {
      const def = REGION_DEFS.find((d) => d && d.col === col && d.row === row);
      const bx = x + col * (cellW + 6);
      const by = y + row * (cellH + 6);
      const here = state.player.region === def.id;
      const visited = state.visited.has(def.id);
      ctx.fillStyle = here ? '#5c471c' : '#1d2c47';
      ctx.fillRect(bx, by, cellW, cellH);
      ctx.strokeStyle = here ? PALETTE.accent : PALETTE.panelEdge;
      ctx.lineWidth = here ? 2 : 1;
      ctx.strokeRect(bx + 0.5, by + 0.5, cellW - 1, cellH - 1);
      ctx.lineWidth = 1;
      ctx.fillStyle = visited || here ? PALETTE.text : PALETTE.faint;
      ctx.font = `bold 12px ${FONT}`;
      ctx.fillText(`${def.id} ${SHORT_NAME[def.id]}`, bx + 7, by + 15);
      ctx.font = `12px ${FONT}`;
      let mark = '';
      if (here) mark = '@ you';
      else if (!state.quest.done && state.quest.region === def.id) mark = '★ quest';
      else if (def.id === 1) mark = '< gate';
      else if (visited) mark = 'crossed';
      ctx.fillStyle = here ? PALETTE.accent : PALETTE.muted;
      ctx.fillText(mark, bx + 7, by + 30);
    }
  }
  return y + 3 * (cellH + 6);
}

function drawPanel(ctx, state) {
  const { x, y, width, height } = PANEL;
  ctx.fillStyle = PALETTE.panel;
  ctx.fillRect(x, y, width, height);
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.strokeRect(x + 0.5, y + 0.5, width - 1, height - 1);
  const px = x + 16;
  const inner = width - 32;
  let cy = y + 14;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';

  cy = heading(ctx, 'THE PASS — NINE REGIONS', px, cy + 6);
  cy = drawMinimap(ctx, state, px, cy + 4) + 8;

  ctx.fillStyle = PALETTE.muted;
  ctx.font = `14px ${FONT}`;
  ctx.fillText(`Seed ${state.seed} · Turn ${state.turn} · Region ${state.player.region} of 9`, px, cy + 6);
  cy += 26;

  cy = heading(ctx, 'QUEST', px, cy + 8);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `bold 16px ${FONT}`;
  ctx.fillText(state.quest.title, px, cy + 14);
  cy += 22;
  ctx.font = `14px ${FONT}`;
  ctx.fillStyle = state.quest.done ? PALETTE.good : PALETTE.muted;
  const status = state.quest.done
    ? `${state.quest.def.returnName} — get back to the Trailhead gate.`
    : `It waits in ${REGION_DEFS[state.quest.region].name} (region ${state.quest.region}).`;
  for (const line of wrapText(ctx, status, inner)) {
    ctx.fillText(line, px, cy + 12);
    cy += 18;
  }
  cy += 4;

  cy = heading(ctx, 'THE CAIRN\'S CLUE (TRUE)', px, cy + 8);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `italic 14px ${FONT}`;
  const clue = state.clueRead ? state.quest.clue : 'Unread — bump the cairn (C) by the hut.';
  for (const line of wrapText(ctx, clue, inner)) {
    ctx.fillText(line, px, cy + 13);
    cy += 18;
  }
  cy += 6;

  // Health.
  const player = state.player;
  ctx.fillStyle = PALETTE.text;
  ctx.font = `bold 14px ${FONT}`;
  ctx.fillText(`Health ${player.hp}/${player.maxHp}`, px, cy + 12);
  const barW = inner - 130;
  ctx.fillStyle = PALETTE.hpTrack;
  ctx.fillRect(px + 130, cy + 2, barW, 11);
  ctx.fillStyle = player.hp <= 7 ? PALETTE.hpBarLow : PALETTE.hpBar;
  ctx.fillRect(px + 130, cy + 2, barW * Math.max(0, player.hp / player.maxHp), 11);
  cy += 26;

  cy = heading(ctx, 'GEAR (3 SLOTS — CHOOSE)', px, cy + 8);
  for (let i = 0; i < 3; i += 1) {
    const id = player.gear[i];
    const bx = px + i * ((inner - 12) / 3 + 6);
    const bw = (inner - 12) / 3;
    ctx.fillStyle = '#1d2c47';
    ctx.fillRect(bx, cy + 4, bw, 40);
    ctx.strokeStyle = id ? PALETTE.accentSoft : PALETTE.panelEdge;
    ctx.strokeRect(bx + 0.5, cy + 4.5, bw - 1, 39);
    if (id) {
      ctx.fillStyle = GEAR[id].fg;
      ctx.font = `bold 19px ${FONT}`;
      ctx.fillText(GEAR[id].glyph, bx + 8, cy + 28);
      ctx.fillStyle = PALETTE.text;
      ctx.font = `12px ${FONT}`;
      const words = GEAR[id].name.split(' ');
      ctx.fillText(words[0], bx + 30, cy + 20);
      if (words[1]) ctx.fillText(words.slice(1).join(' '), bx + 30, cy + 34);
    } else {
      ctx.fillStyle = PALETTE.faint;
      ctx.font = `12px ${FONT}`;
      ctx.fillText('— empty —', bx + 8, cy + 28);
    }
  }
  cy += 52;
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `13px ${FONT}`;
  ctx.fillText(`Stones ×${player.pack.stones} (t) · Meat ×${player.pack.meat} (m) · Berries ×${player.pack.berries} (b)`, px, cy + 12);
  cy += 24;

  // Encounter: what is about to happen, and the choice it offers.
  const visible = visibleTiles(state);
  const foes = enemiesHere(state).filter((e) => visible.has(`${e.x},${e.y}`));
  cy = heading(ctx, foes.length ? 'ENCOUNTER — YOUR MOVE' : 'THE WAY IS QUIET', px, cy + 8);
  ctx.font = `14px ${FONT}`;
  if (state.swapOffer) {
    ctx.fillStyle = PALETTE.accent;
    for (const line of wrapText(ctx, `Pack full. Press 1-3 to swap out a piece for the ${GEAR[state.swapOffer.id].name}, Esc to keep yours.`, inner)) {
      ctx.fillText(line, px, cy + 13);
      cy += 18;
    }
  } else if (foes.length) {
    for (const foe of foes.slice(0, 3)) {
      ctx.fillStyle = foe.intent ? PALETTE.danger : PALETTE.text;
      for (const line of wrapText(ctx, describeIntent(foe), inner)) {
        ctx.fillText(line, px, cy + 13);
        cy += 18;
      }
    }
    ctx.fillStyle = PALETTE.muted;
    for (const line of wrapText(ctx, 'Step aside, bait it, throw a stone (t), or strike.', inner)) {
      ctx.fillText(line, px, cy + 13);
      cy += 18;
    }
  } else {
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('No creature in sight. Cross the pass.', px, cy + 13);
    cy += 18;
  }
  cy += 6;

  cy = heading(ctx, 'LOG', px, cy + 8);
  ctx.font = `13.5px ${FONT}`;
  const logLines = [];
  for (const entry of state.log.slice(-6)) logLines.push(...wrapText(ctx, entry, inner));
  ctx.fillStyle = PALETTE.muted;
  // Never draw past the credits pinned at the panel foot.
  const logRoom = Math.max(0, Math.floor((y + height - 52 - cy) / 17));
  for (const line of logLines.slice(-Math.min(5, logRoom))) {
    ctx.fillText(line, px, cy + 12);
    cy += 17;
  }

  // Credits pinned to the panel foot.
  ctx.fillStyle = PALETTE.faint;
  ctx.font = `12px ${FONT}`;
  const creditLines = wrapText(ctx, CREDITS, inner);
  creditLines.forEach((line, i) => {
    ctx.fillText(line, px, y + height - 14 - (creditLines.length - 1 - i) * 15);
  });
}

function drawLegend(ctx) {
  const y = MAP.y + MAP.rows * MAP.cellH + 26;
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `13.5px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText('@ you  w wolf  g goat  s spitter  B bear  e eagle  W wraith  & Beast  C cairn  > pass  < gate', MAP.x, y);
  ctx.fillText('= ice (slides)  : scree (noisy)  ~ deep water  , ford  ^ high ground  + rope  red = danger', MAP.x, y + 20);
  ctx.fillStyle = PALETTE.faint;
  ctx.fillText('Move: arrows / WASD / vi-keys (bump fights) · . wait · t stone · m meat · b berries · g take · Enter', MAP.x, y + 42);
}

/** Draw the play screen. */
export function drawGame(ctx, state) {
  ctx.fillStyle = PALETTE.backdrop;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  drawHeader(ctx, state);
  drawMap(ctx, state);
  drawPanel(ctx, state);
  drawLegend(ctx);
}

const MOUNTAIN_ART = [
  '                    /\\',
  '                   /  \\        /\\',
  '                  / /\\ \\      /  \\',
  '                 / /  \\ \\    / /\\ \\',
  '                / /    \\ \\  / /  \\ \\',
  '               /_/      \\_\\/_/    \\_\\',
  '          ~ ~ ~      @  .  .  .       ~ ~ ~',
];

/** Draw the title screen for a fresh run of `state` (not yet started). */
export function drawTitle(ctx, state, ui) {
  ctx.fillStyle = PALETTE.backdrop;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  ctx.font = `bold 25px ${FONT}`;
  MOUNTAIN_ART.forEach((line, i) => {
    ctx.fillStyle = i < 6 ? '#aec6e6' : PALETTE.muted;
    ctx.fillText(line, VIEW.width / 2, 92 + i * 32);
  });

  ctx.fillStyle = PALETTE.accent;
  ctx.font = `bold 54px ${FONT}`;
  ctx.fillText('WHEN THE MOUNTAIN CALLS', VIEW.width / 2, 392);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `19px ${FONT}`;
  ctx.fillText('An ASCII roguelike of nine regions, one quest, and the way back changed.', VIEW.width / 2, 428);
  ctx.fillStyle = PALETTE.accent;
  ctx.font = `bold 18px ${FONT}`;
  ctx.fillText(MECHANISM_BANNER, VIEW.width / 2, 460);

  ctx.font = `17px ${FONT}`;
  ctx.fillStyle = PALETTE.muted;
  const lines = [
    `Seed ${ui.seedText} sets the quest: ${state.quest.title}.`,
    'Read the cairn\'s true clue. Carry three pieces of gear — no more.',
    'Creatures telegraph their worst: step aside, bait them, or strike first.',
    'Do the quest, then come home through a pass that has changed.',
    '',
    'Move: arrows / WASD / vi-keys (bump to fight) · . wait · t stone · m meat · b berries · g take',
    'Type digits to set the seed, then press Enter to climb.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, 494 + i * 27));

  ctx.fillStyle = PALETTE.accent;
  ctx.font = `bold 22px ${FONT}`;
  ctx.fillText('— Press Enter to climb —', VIEW.width / 2, 712);
  ctx.fillStyle = PALETTE.faint;
  ctx.font = `13px ${FONT}`;
  ctx.fillText(CREDITS, VIEW.width / 2, 762);
  ctx.textAlign = 'left';
}

/** Draw the end screen: the run's outcome, in full. */
export function drawEnd(ctx, state, ui) {
  ctx.fillStyle = PALETTE.backdrop;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const { outcome } = state;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  ctx.font = `bold 25px ${FONT}`;
  MOUNTAIN_ART.forEach((line, i) => {
    ctx.fillStyle = outcome.win ? '#a8cc96' : '#93a5c0';
    ctx.fillText(line, VIEW.width / 2, 84 + i * 32);
  });

  ctx.fillStyle = outcome.win ? PALETTE.good : PALETTE.danger;
  ctx.font = `bold 48px ${FONT}`;
  ctx.fillText(outcome.win ? 'YOU CAME HOME' : 'THE MOUNTAIN KEEPS YOU', VIEW.width / 2, 384);

  ctx.fillStyle = PALETTE.text;
  ctx.font = `19px ${FONT}`;
  const story = outcome.win
    ? `${state.quest.title} — done, and home through ${state.quest.def.returnName.toLowerCase()}.`
    : `Slain by ${outcome.cause}, ${state.quest.done ? 'on the way home' : 'with the quest undone'}.`;
  ctx.fillText(story, VIEW.width / 2, 424);
  ctx.fillStyle = PALETTE.accent;
  ctx.font = `bold 18px ${FONT}`;
  ctx.fillText(MECHANISM_BANNER, VIEW.width / 2, 456);

  ctx.font = `17px ${FONT}`;
  ctx.fillStyle = PALETTE.muted;
  const gearNames = state.player.gear.length
    ? state.player.gear.map((id) => GEAR[id].name.toLowerCase()).join(', ')
    : 'nothing but your coat';
  const rows = [
    `Seed ${state.seed} · Quest: ${state.quest.title}`,
    `Turns ${state.turn} · Regions crossed ${state.visited.size} of 9 · Creatures slain ${state.stats.kills}`,
    `Health left ${state.player.hp}/${state.player.maxHp} · Carried home: ${gearNames}`,
    `Score ${outcome.score}${ui.best ? ` · Best ${ui.best}` : ''}`,
  ];
  rows.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, 492 + i * 30));

  ctx.fillStyle = PALETTE.accent;
  ctx.font = `bold 21px ${FONT}`;
  ctx.fillText('Enter: climb this seed again · R: a new seed', VIEW.width / 2, 648);
  ctx.fillStyle = PALETTE.faint;
  ctx.font = `13px ${FONT}`;
  ctx.fillText(CREDITS, VIEW.width / 2, 762);
  ctx.textAlign = 'left';
}
