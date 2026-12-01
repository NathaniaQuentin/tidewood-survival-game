// The island: a seeded mangrove world — trees, rocks, berry bushes, reeds, ponds and
// channels, a sandy beach rim, driftwood, and Signal Hill in the north-east. createWorld
// owns the whole game state and advances it one fixed step at a time.
import { DAY_LENGTH, GATHER, RECIPES, WORLD } from './config.js';
import { between, createRandom, intBetween } from './random.js';
import { doAttack, doInteract, maybeStartRescue, movePlayer, updateStats, useHotbar } from './player.js';
import { craft } from './crafting.js';
import { updateCreatures } from './creatures.js';
import { updateWeather } from './weather.js';

/** Build a fresh state from a seeded random function. */
function generateState(rng, seed) {
  const state = {
    seed,
    rng,
    worldW: WORLD.width,
    worldH: WORLD.height,
    time: { day: 1, t: 8 },
    weather: { rain: 0, rainTimer: 20 + rng() * 30, fog: 0, clouds: [] },
    player: {
      x: WORLD.width / 2, y: WORLD.height - 260, facing: 1,
      hp: 100, hunger: 100, warmth: 100,
      torchLit: false, fishing: false, fishTimer: 0,
      hurtTimer: 0, swingTimer: 0, walking: false, walkPhase: 0,
    },
    inv: {},
    tools: { axe: false, spear: false, torch: false },
    trees: [],
    rocks: [],
    bushes: [],
    reeds: [],
    ponds: [],
    driftwood: [],
    structures: [],
    creatures: [],
    spawn: { crab: 6, croc: 20 },
    hill: { x: WORLD.width - 420, y: 300, radius: 150 },
    boat: { active: false, progress: 0, x: 0, y: 0 },
    camera: { x: 0, y: 0 },
    stats: { chopped: 0, gathered: 0, crafted: 0, fishCaught: 0, kills: 0, daysSurvived: 1 },
    message: 'Welcome to Tidewood. Gather wood and stone, then press C to craft.',
    messageTimer: 6,
    craftOpen: false,
    over: false,
    won: false,
    audio: null,
  };

  // Ponds and water channels: three winding ellipses across the island.
  const pondSpots = [
    { x: 560, y: 620, rx: 220, ry: 110 },
    { x: 1500, y: 900, rx: 260, ry: 120 },
    { x: 950, y: 1350, rx: 200, ry: 100 },
    { x: 2050, y: 1250, rx: 190, ry: 95 },
  ];
  for (const spot of pondSpots) state.ponds.push(spot);

  const inPond = (x, y, pad) => state.ponds.some((p) => {
    const dx = (x - p.x) / (p.rx + pad);
    const dy = (y - p.y) / (p.ry + pad);
    return dx * dx + dy * dy < 1;
  });
  const onHill = (x, y) => Math.hypot(x - state.hill.x, y - state.hill.y) < state.hill.radius + 40;
  const nearSpawn = (x, y) => Math.hypot(x - state.player.x, y - state.player.y) < 160;

  // Mangrove trees: dense in the interior, sparse on the beach rim and the hill.
  for (let i = 0; i < 150; i++) {
    const x = between(rng, 90, WORLD.width - 90);
    const y = between(rng, 90, WORLD.height - 90);
    if (inPond(x, y, 30) || onHill(x, y) || nearSpawn(x, y)) continue;
    state.trees.push({ x, y, hp: GATHER.treeHits, size: between(rng, 0.8, 1.25), shake: 0, sway: rng() * Math.PI * 2 });
  }
  // Rocks: scattered, a few in clusters.
  for (let i = 0; i < 42; i++) {
    const x = between(rng, 90, WORLD.width - 90);
    const y = between(rng, 90, WORLD.height - 90);
    if (inPond(x, y, 10) || nearSpawn(x, y)) continue;
    state.rocks.push({ x, y, hp: GATHER.rockHits, r: between(rng, 14, 26) });
  }
  // Berry bushes: near trees, never in the water.
  for (let i = 0; i < 26; i++) {
    const x = between(rng, 90, WORLD.width - 90);
    const y = between(rng, 90, WORLD.height - 90);
    if (inPond(x, y, 20) || onHill(x, y) || nearSpawn(x, y)) continue;
    state.bushes.push({ x, y, berries: GATHER.berriesPerBush, regrow: 0 });
  }
  // Reeds: ringing the ponds, where fiber grows.
  for (let i = 0; i < 60; i++) {
    const pond = pondSpots[Math.floor(rng() * pondSpots.length)];
    const angle = rng() * Math.PI * 2;
    const x = pond.x + Math.cos(angle) * (pond.rx + between(rng, 6, 40));
    const y = pond.y + Math.sin(angle) * (pond.ry + between(rng, 6, 40));
    if (x < 60 || x > WORLD.width - 60 || y < 60 || y > WORLD.height - 60) continue;
    state.reeds.push({ x, y, fiber: GATHER.fiberPerReed, regrow: 0, lean: between(rng, -0.2, 0.2) });
  }
  // Driftwood on the sandy beach rim.
  for (let i = 0; i < 18; i++) {
    const edge = Math.floor(rng() * 4);
    let x;
    let y;
    if (edge === 0) { x = between(rng, 60, WORLD.width - 60); y = between(rng, 55, 110); }
    else if (edge === 1) { x = between(rng, 60, WORLD.width - 60); y = between(rng, WORLD.height - 110, WORLD.height - 55); }
    else if (edge === 2) { x = between(rng, 55, 110); y = between(rng, 60, WORLD.height - 60); }
    else { x = between(rng, WORLD.width - 110, WORLD.width - 55); y = between(rng, 60, WORLD.height - 60); }
    if (nearSpawn(x, y)) continue;
    state.driftwood.push({ x, y, angle: rng() * Math.PI });
  }
  // Clouds drifting over the island.
  for (let i = 0; i < 7; i++) {
    state.weather.clouds.push({
      x: between(rng, -100, WORLD.width), y: between(rng, 40, 500),
      r: between(rng, 60, 130), speed: between(rng, 6, 14),
    });
  }
  // A couple of crabs are already out when the game starts.
  for (let i = 0; i < 2; i++) {
    const angle = rng() * Math.PI * 2;
    state.creatures.push({
      kind: 'crab',
      x: state.player.x + Math.cos(angle) * (220 + rng() * 120),
      y: state.player.y + Math.sin(angle) * (180 + rng() * 100),
      hp: 20, facing: 1, phase: 0, wander: 0, wx: 0, wy: 0,
      biteTimer: 0, hurtTimer: 0, state: 'wander', fade: 0,
    });
  }
  return state;
}

/** Create a world bound to one seed. */
export function createWorld(seed) {
  const rng = createRandom(seed);
  const world = {
    state: generateState(rng, seed),
    seed,
    /** Start over with the same seed: the same island, the same game. */
    reset() {
      const freshRng = createRandom(seed);
      world.state = generateState(freshRng, seed);
      world.state.audio = world.audio;
    },
    audio: null,
    /** Attach the (lazily created) audio object so the sim can play sounds. */
    attachAudio(audio) {
      world.audio = audio;
      world.state.audio = audio;
    },
    /**
     * Advance the world one fixed step. cmd is the frame's input:
     * { mx, my, interact, attack, craftId, toggleCraft, hotbar, clickX, clickY }.
     * Returns true while the game is still running.
     */
    step(dt, cmd) {
      const state = world.state;
      if (state.over || state.won) return false;
      if (cmd.toggleCraft) {
        state.craftOpen = !state.craftOpen;
        state.audio?.click();
      }
      if (cmd.craftId) {
        const result = craft(state, cmd.craftId);
        if (result) {
          state.message = result;
          state.messageTimer = 3.5;
          state.audio?.craft();
        }
      }
      if (cmd.hotbar) {
        if (state.craftOpen) {
          // Number keys craft while the menu is open (recipes are listed 1-7).
          const recipe = RECIPES[cmd.hotbar - 1];
          if (recipe) {
            const result = craft(state, recipe.id);
            if (result) {
              state.message = result;
              state.messageTimer = 3.5;
              state.audio?.craft();
            }
          }
        } else {
          useHotbar(state, cmd.hotbar);
        }
      }
      if (!state.craftOpen) {
        if (cmd.mx !== 0 || cmd.my !== 0) movePlayer(state, dt, cmd.mx, cmd.my);
        else state.player.walking = false;
        if (cmd.interact) doInteract(state);
        if (cmd.attack) doAttack(state);
      } else {
        state.player.walking = false;
      }
      updateWeather(state, dt);
      updateStats(state, dt);
      updateCreatures(state, dt);
      // Bushes and reeds regrow a day after being picked bare.
      for (const bush of state.bushes) {
        if (bush.berries === 0 && bush.regrow > 0) {
          bush.regrow -= dt;
          if (bush.regrow <= 0) bush.berries = GATHER.berriesPerBush;
        }
      }
      for (const reed of state.reeds) {
        if (reed.fiber === 0 && reed.regrow > 0) {
          reed.regrow -= dt;
          if (reed.regrow <= 0) reed.fiber = GATHER.fiberPerReed;
        }
      }
      for (const tree of state.trees) if (tree.shake > 0) tree.shake -= dt;
      // The rescue boat sails in from the southern sea.
      if (state.boat.active && !state.won) {
        state.boat.progress += dt / 16;
        state.boat.y = state.worldH + 60 - state.boat.progress * (state.worldH + 60 - (state.player.y + 130));
        state.boat.x += (state.player.x - state.boat.x) * dt * 0.5;
        if (state.boat.progress >= 1) {
          state.won = true;
          state.audio?.win();
        }
      }
      if (state.messageTimer > 0) state.messageTimer -= dt;
      // Day 5 dawn with a lit signal fire sends the boat even if it was lit earlier.
      if (state.time.day >= 5 && state.time.t < dt * 2) maybeStartRescue(state);
      // Camera follows the player, clamped to the island.
      const cam = state.camera;
      cam.x = Math.max(0, Math.min(state.worldW - 1280, state.player.x - 640));
      cam.y = Math.max(0, Math.min(state.worldH - 720, state.player.y - 360));
      return true;
    },
  };
  return world;
}

/** How many game days the state has survived (for the best-days record). */
export function daysSurvived(state) {
  return Math.max(1, state.time.day);
}
