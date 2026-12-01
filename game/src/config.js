// Tidewood — Survive the Mangrove: every tuning number, colour and recipe in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the window, so no
// rule below depends on the screen size. The island itself is larger (WORLD) and the camera
// scrolls over it.

/** The logical viewport, in pixels. */
export const FIELD = { width: 1280, height: 720 };

/** The island the player walks on, in pixels. */
export const WORLD = { width: 2560, height: 1800 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Seconds in one full day (dawn to dawn). */
export const DAY_LENGTH = 120;
/** Seconds into the day when dusk starts, night starts, and dawn starts again. */
export const DUSK_AT = 78;
export const NIGHT_AT = 88;
export const DAWN_AT = 112;
/** How many days the player must survive before the rescue boat will come. */
export const RESCUE_DAY = 5;

export const PLAYER = {
  speed: 215,
  wadeSpeed: 110,
  radius: 14,
  /** Seconds of mercy after taking a hit. */
  hurtGrace: 1.0,
  /** Reach, in pixels, for gathering, placing and swinging. */
  reach: 62,
  swingArc: 78,
  swingSeconds: 0.32,
};

/** Stat drains and restores, per second unless noted. */
export const STATS = {
  hungerDrain: 100 / 260,
  warmthNightDrain: 100 / 150,
  warmthRainDrain: 100 / 240,
  warmthFireGain: 100 / 40,
  warmthTorchGain: 100 / 300,
  warmthDayGain: 100 / 600,
  healthStarveDrain: 2.2,
  healthFreezeDrain: 2.2,
  sleepHungerCost: 25,
  sleepWarmth: 85,
  sleepHeal: 12,
  berryFood: 12,
  fishFood: 30,
  crabFood: 25,
  bandageHeal: 30,
  crabBite: 5,
  crocBite: 14,
  spearDamage: 20,
  punchDamage: 6,
  crabHealth: 20,
  crocHealth: 60,
  crocSpeed: 265,
  crabSpeed: 95,
};

export const GATHER = {
  treeHits: 3,
  woodPerHit: 1,
  woodBonus: 2,
  rockHits: 2,
  stonePerHit: 1,
  berriesPerBush: 3,
  fiberPerReed: 2,
  driftwood: 2,
  fishSeconds: 1.4,
};

/** Crafting recipes. kind 'tool' goes to the hotbar, 'place' drops a structure at the
 *  player's feet, 'use' is consumed from the inventory. */
export const RECIPES = [
  {
    id: 'axe',
    name: 'Stone Axe',
    kind: 'tool',
    cost: { stone: 2, wood: 1, fiber: 1 },
    desc: 'Fells a mangrove in one swing. Without it, chopping takes three.',
  },
  {
    id: 'spear',
    name: 'Fishing Spear',
    kind: 'tool',
    cost: { wood: 2, stone: 1 },
    desc: 'A weapon for crabs and crocodiles — and the only way to fish.',
  },
  {
    id: 'torch',
    name: 'Torch',
    kind: 'tool',
    cost: { wood: 1, fiber: 1 },
    desc: 'Light for the night. Press 2 to carry it lit; it keeps you a little warm.',
  },
  {
    id: 'campfire',
    name: 'Campfire',
    kind: 'place',
    cost: { wood: 3, stone: 2 },
    desc: 'Warmth and light. Rain can douse it — relight it with E and 1 wood.',
  },
  {
    id: 'shelter',
    name: 'Lean-to Shelter',
    kind: 'place',
    cost: { wood: 4, fiber: 3 },
    desc: 'Press E beside it to sleep until morning (costs 25 hunger, restores warmth).',
  },
  {
    id: 'bandage',
    name: 'Bandage',
    kind: 'use',
    cost: { fiber: 2 },
    desc: 'Press 5 to use: restores 30 health.',
  },
  {
    id: 'signal',
    name: 'Signal Fire',
    kind: 'place',
    cost: { wood: 5, stone: 3 },
    desc: 'Only on Signal Hill. Light it on Day 5 and the rescue boat will come.',
  },
];

/** The mangrove palette: teal-green water and leaves, sand, mud — never ember red. */
export const PALETTE = {
  backdrop: '#0d1f1c',
  sand: '#d9c48f',
  sandWet: '#bfa76e',
  mud: '#5d4a33',
  grass: '#4a7a3f',
  grassDark: '#38602f',
  leaf: '#2f7a44',
  leafLight: '#57a85a',
  leafDark: '#1f5c33',
  trunk: '#6b4a2f',
  trunkDark: '#4e3520',
  root: '#7d5a38',
  water: '#1e7f86',
  waterDeep: '#14606b',
  waterShallow: '#3fa8a0',
  rock: '#8d8d94',
  rockDark: '#6a6a72',
  berry: '#c94f6d',
  reed: '#7fae4e',
  hill: '#7a6a45',
  hillTop: '#9c8a58',
  fire: '#ffb347',
  fireCore: '#ffe08a',
  smoke: '#b8c4c4',
  player: '#e8b34b',
  playerShirt: '#3f7d5a',
  crab: '#c96a4a',
  croc: '#4a6b3a',
  crocBelly: '#8a9a5b',
  boat: '#e8dcc0',
  panel: '#12291f',
  panelEdge: '#2c5a44',
  text: '#eef5e9',
  muted: '#9db8a4',
  barBg: '#1c2f26',
  health: '#e05a4e',
  hunger: '#e8a13c',
  warmth: '#5ab8d9',
  night: '#060d24',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best days survived are kept between visits (this browser only). */
export const BEST_KEY = 'tidewood.best.days';
