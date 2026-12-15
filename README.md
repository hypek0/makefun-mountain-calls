# When the Mountain Calls

[![Competition](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=bounty)
[![Rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/hypek0/makefun-mountain-calls/rank.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=bounty)
[![Reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/hypek0/makefun-mountain-calls/reward.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=bounty)

**1 true clue · 9 regions · 3 quests · 3 gear slots · the pass changes home.**
A seeded ASCII roguelike for the desktop browser, drawn in plain characters and
played one keyboard turn at a time. You are the `@`. The cairn at the trailhead
carries one clue that never lies; ahead of you is a mountain pass of **nine
connected regions** — Trailhead, Pine Hollow, the Scree Fields, the Icefall,
Windgap, the Tarn, the Echo Caves, the Shoulder and the Summit Shrine — one of
**three quests** to finish, and only **three gear slots** to carry what the pass
demands. The mountain does not stay as you left it: finish the quest and the way
home is a different, meaner walk — storm, meltwater, or the pack hunting you.
Die, and the run ends with its outcome written out plainly.

No build step, no downloads, no network requests — just static files.

## One seed, one quest, one true clue

Every seed deals exactly **one** of three quests, and the cairn at the trailhead
carries a **true clue**: it names where the objective lies, what guards it, and
where the gear for it waits. Read it before you climb; it never lies.

- **Recover the Bell of Dawn** from the altar at the Summit Shrine. Lift it and a
  storm closes over the pass — sight shrinks, gusts shove you around the high
  regions, and lightning marks its target tile before it strikes.
- **Break the curse** on the summit curse-stone. Nothing but a sun-charm will do
  it. Afterwards the meltwater floods the Tarn, the Scree Fields and Pine Hollow,
  while the Icefall thaws into fords and loose scree.
- **Drive out the Beast** from its lair on the Shoulder or up at the Shrine. Wound
  it enough and it flees the pass for good — but its pack hunts you all the way
  home.

Whichever quest you draw, a rockfall seals the pass you entered the objective
region by, whenever another road home exists. Doing the quest is only half the
win: you must also walk back to the trailhead gate alive.

## Gear: three slots, hard choices

The pass is gated by equipment, and you can carry only **three** pieces of it.
Bringing the lantern means leaving something else behind, and that trade is the
game's central decision.

| Gear | Found | What it buys you |
| --- | --- | --- |
| Crampons `[` | Scree Fields | Grip on ice; bare boots slide. |
| Rope `(` | Windgap | The only way across the chasm crossing. |
| Lantern `!` | The Icefall | Sight in the dark of the Echo Caves. |
| Sun-charm `"` | The Tarn shrine | Breaks the curse, blunts the summit cold, keeps cold wraiths at bay. |
| Ice axe `)` | The Icefall | Heavier blows and surer footing in a fight. |
| Warm cloak `]` | The Tarn | Halves the summit cold. |

Your pack is separate: **stones** to throw (sting an enemy, break its aim, or make
noise to draw it off), **salted meat** as bait (wolves and the Beast cannot refuse
it), and **berries** to eat and mend.

## Encounters you can read, then outplay

Nothing here is a dice roll you cannot see coming. Every creature **telegraphs**
its intent on the map and in the side panel, so an ordinary fight is a small
tactical problem with more than one right answer:

- **Wolf** `w` — circles to flank you. Timid alone, bold in a pack; meat pulls it
  off your heels.
- **Scree goat** `g` — paws the ground, then charges a straight line it cannot
  turn from. Sidestep and it smashes into rock and staggers; lure it onto scree
  and the charge dies in loose stone.
- **Spitter** `s` — keeps its distance and spits at the tile you are standing on.
  Move, or close the gap while it reloads.
- **Cave bear** `B` — sleeps deep. Cross on soft ground and it never wakes; wake
  it from afar with a stone; or fight it head-on and regret it.
- **Eagle** `e` — folds its wings and dives at where you stand. Step aside and it
  ends up grounded and vulnerable.
- **Cold wraith** `W` — drifts through rock, drinking your warmth. A sun-charm
  keeps it off you.
- **The Beast** `&` — charges like a goat, swipes in an arc, roars you still where
  you stand — and cannot refuse salted meat.

The ground fights too: ice slides you, scree crackles and wakes sleepers, high
ground hits harder downhill, fords slow you, Windgap's gusts shove everything,
and the summit cold drains you without a charm or a cloak. Waiting a turn is
often the strongest move on the board.

## Controls

| Keys | Action |
| --- | --- |
| Arrows, `WASD`, or vi-keys (`hjklyubn`, `z` for south-west) | Move; bump into a creature to attack. Diagonals included. |
| `.` or `Space` | Wait a turn — let the telegraphed attack whiff. |
| `t` | Throw a stone. |
| `m` | Drop salted meat as bait. |
| `b` | Eat berries. |
| `g` | Take what lies underfoot; swap with `1`–`3` when your hands are full. |
| `Enter` | Read a cairn, rest at one, work the altar. |

On the title screen, type a seed and press `Enter` to climb, or share a run with
`?seed=12345` in the address. Same seed, same pass, same quest, same clue.

## Running it

Serve the game locally with Node 22:

```
node serve.ts
```

then open <http://localhost:8080> in a desktop browser. Opening
`game/index.html` directly works too.

## How it is put together

The game's own source is split into small files, one job each, under `game/src/`:

- `config.js` — view, tuning, palette, credits.
- `random.js` — the seeded RNG; same seed, same mountain.
- `tiles.js` — terrain definitions and what each tile does.
- `gear.js` — equipment and pack items; three slots, hard choices.
- `quest.js` — the three quests and the true clue.
- `world.js` — generating the nine-region pass.
- `creatures.js` — creature behaviours and telegraphed intents.
- `game.js` — run state.
- `combat.js` — taking a turn: movement, fighting, the changed return.
- `autopilot.js` — a climber that plays by the real rules (screenshot staging).
- `render.js` — ASCII drawing, side panel, title and end screens.
- `input.js` — keyboard translation.
- `shots.js` — deterministic screenshot scenes (`?shot=cover&seed=1`).
- `main.js` — wiring: canvas, keys, seed and shot parameters.

Around it: `game/index.html` is the page (a canvas plus a screen-reader status
line), `main.ts` hands the entry in by copying `game/` and `screenshots/` out and
writing the dossier with the vendored make.fun library, and `serve.ts` is the tiny
local server above.

## Credits and licence

Original ASCII art and design by **purrsicat** — no external assets, no asset
packs, nothing borrowed. MIT licence; see `LICENSE`.
