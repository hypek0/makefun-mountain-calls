// Wiring: canvas, keyboard, seed and screenshot parameters. The rules live in
// combat.js, the drawing in render.js; this file only connects them to the page.

import { BEST_KEY, VIEW } from './config.js';
import { createGame } from './game.js';
import { act } from './combat.js';
import { drawEnd, drawGame, drawTitle } from './render.js';
import { translateKey } from './input.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const ctx = canvas.getContext('2d');
canvas.width = VIEW.width;
canvas.height = VIEW.height;

const params = new URLSearchParams(location.search);
const shot = params.get('shot');

let seedText = params.get('seed') || String(Math.floor(Math.random() * 90000) + 10000);
let state = createGame(seedText);
let screen = 'title'; // 'title' | 'play' | 'over'
let best = Number(localStorage.getItem(BEST_KEY) || 0) || 0;

if (shot) {
  const staged = stageShot(shot, seedText);
  state = staged.state;
  screen = staged.screen;
}

function draw() {
  if (screen === 'title') drawTitle(ctx, state, { seedText });
  else if (screen === 'over') drawEnd(ctx, state, { best });
  else drawGame(ctx, state);
  const region = state.world.regions[state.player.region];
  status.textContent = screen === 'play'
    ? `Region ${region.id} of 9, ${region.name}. Health ${state.player.hp}. Quest: ${state.quest.title}.`
    : `When the Mountain Calls. Seed ${seedText}.`;
}

function startRun(seed) {
  seedText = seed;
  state = createGame(seedText);
  screen = 'play';
  draw();
}

window.addEventListener('keydown', (event) => {
  if (shot) return;
  const intent = translateKey(event, screen, seedText);
  if (!intent) return;
  event.preventDefault();
  if (intent.kind === 'seed') {
    seedText = intent.text || '1';
    state = createGame(seedText);
    draw();
  } else if (intent.kind === 'start') {
    startRun(seedText);
  } else if (intent.kind === 'retry') {
    startRun(seedText);
  } else if (intent.kind === 'newSeed') {
    startRun(String((Number(seedText) || 0) + 1));
  } else if (intent.kind === 'action') {
    act(state, intent.action);
    if (state.phase === 'over') {
      screen = 'over';
      if (state.outcome.score > best) {
        best = state.outcome.score;
        localStorage.setItem(BEST_KEY, String(best));
      }
    }
    draw();
  }
});

draw();
