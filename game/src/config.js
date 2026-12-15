// Every tuning number, layout box and colour in one place. The page is a fixed 1280x800
// logical area (the screenshot size); the renderer scales it to the window, so no rule
// below depends on the screen size.

export const VIEW = { width: 1280, height: 800 };

/** The map: one region at a time, 38x21 tiles of chunky monospace glyphs. */
export const MAP = { cols: 38, rows: 21, cellW: 22, cellH: 29, x: 16, y: 58 };

/** The side panel: seed, region, quest, clue, gear, encounter, log, credits. */
export const PANEL = { x: 868, y: 58, width: 396, height: 726 };

export const HEADER = { height: 46 };

/** How far the adventurer sees, by circumstance (tiles, Chebyshev-ish radius). */
export const SIGHT = { day: 12, cave: 2, caveLantern: 8, storm: 6 };

export const PLAYER = {
  maxHp: 22,
  /** Equipment slots: the carry limit that makes gear a choice, not a checklist. */
  gearSlots: 3,
  /** Bump-attack damage range without a weapon. */
  fistMin: 2,
  fistMax: 4,
  /** Extra damage when striking down from high ground. */
  highGroundBonus: 2,
  /** Berries restore this much health. */
  berryHeal: 7,
  /** Stones carried at the start, and the most a pile gives. */
  startStones: 3,
  stonePile: 3,
};

/** Cold in the high regions: damage every this many turns without protection. */
export const COLD = { everyTurns: 3, damage: 1 };

/** Windgap gusts: every this many turns everything is pushed one tile east. */
export const WIND = { everyTurns: 4 };

export const PALETTE = {
  backdrop: '#1c2942',
  header: '#263656',
  panel: '#24344f',
  panelEdge: '#546e96',
  mapBg: '#2a3a58',
  text: '#f4eedc',
  muted: '#bcc9dd',
  faint: '#93a5c0',
  accent: '#f2c14e',
  accentSoft: '#e0a83e',
  danger: '#ff6b61',
  dangerBg: 'rgba(255, 107, 97, 0.42)',
  warnBg: 'rgba(242, 193, 78, 0.34)',
  good: '#93dd93',
  player: '#ffd75e',
  hpBar: '#93dd93',
  hpBarLow: '#ff6b61',
  hpTrack: '#546e96',
};

export const FONT = 'ui-monospace, "DejaVu Sans Mono", "Cascadia Mono", Menlo, Consolas, monospace';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'when-the-mountain-calls.best';

/** The credit line shown in the panel, on the title screen and on the end screen. */
export const CREDITS = 'A game by purrsicat — original ASCII art, no external assets.';
