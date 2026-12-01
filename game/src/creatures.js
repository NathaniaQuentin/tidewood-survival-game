// The mangrove's threats: mud crabs that nip by day, and a crocodile that lurks in the
// water channels and charges after dark. Both are simple state machines driven by the
// seeded random function, so the same seed hunts the same way.
import { STATS } from './config.js';
import { hurtPlayer, inWaterAt } from './player.js';
import { isNight } from './weather.js';

const CRAB_SPAWN_SECONDS = 14;
const CROC_SPAWN_SECONDS = 40;

/** Advance every creature and run the spawn timers. */
export function updateCreatures(state, dt) {
  state.spawn.crab -= dt;
  state.spawn.croc -= dt;
  const crabs = state.creatures.filter((c) => c.kind === 'crab' && c.hp > 0).length;
  if (state.spawn.crab <= 0) {
    state.spawn.crab = CRAB_SPAWN_SECONDS;
    if (crabs < 4 && !isNight(state)) spawnCrab(state);
  }
  const crocs = state.creatures.filter((c) => c.kind === 'croc' && c.hp > 0).length;
  if (state.spawn.croc <= 0) {
    state.spawn.croc = CROC_SPAWN_SECONDS;
    if (crocs < 2 && isNight(state)) spawnCroc(state);
  }
  for (const c of state.creatures) {
    if (c.hp <= 0) continue;
    if (c.hurtTimer > 0) c.hurtTimer -= dt;
    if (c.biteTimer > 0) c.biteTimer -= dt;
    if (c.kind === 'crab') updateCrab(state, c, dt);
    else updateCroc(state, c, dt);
  }
  state.creatures = state.creatures.filter((c) => c.hp > 0 || c.fade > 0);
  for (const c of state.creatures) if (c.hp <= 0) c.fade -= dt;
}

/** A mud crab: wanders the beach, sidesteps toward the player when close, nips when it touches. */
function updateCrab(state, crab, dt) {
  const p = state.player;
  const dx = p.x - crab.x;
  const dy = p.y - crab.y;
  const d = Math.hypot(dx, dy);
  crab.wander -= dt;
  if (d < 240 && !state.over && !state.won) {
    crab.x += (dx / (d || 1)) * STATS.crabSpeed * dt;
    crab.y += (dy / (d || 1)) * STATS.crabSpeed * dt;
    crab.facing = dx >= 0 ? 1 : -1;
  } else if (crab.wander <= 0) {
    crab.wander = 1 + state.rng() * 2;
    crab.wx = (state.rng() - 0.5) * 2;
    crab.wy = (state.rng() - 0.5) * 2;
  } else {
    crab.x += crab.wx * 40 * dt;
    crab.y += crab.wy * 40 * dt;
  }
  crab.x = Math.max(20, Math.min(state.worldW - 20, crab.x));
  crab.y = Math.max(20, Math.min(state.worldH - 20, crab.y));
  crab.phase += dt * 8;
  if (d < 30 && crab.biteTimer <= 0) {
    crab.biteTimer = 1.2;
    hurtPlayer(state, STATS.crabBite, crab.x, crab.y);
    state.message = 'A mud crab nipped you! Fight back with Space (a spear helps).';
    state.messageTimer = 2.5;
  }
}

/**
 * A crocodile: by day it waits in the water, only its eyes showing; after dark it charges
 * any player who comes near the channels, then drags back to the water when driven off.
 */
function updateCroc(state, croc, dt) {
  const p = state.player;
  const dx = p.x - croc.x;
  const dy = p.y - croc.y;
  const d = Math.hypot(dx, dy);
  const night = isNight(state);
  if (croc.state === 'lurk') {
    croc.phase += dt * 2;
    if (night && d < 300 && !state.over && !state.won) {
      croc.state = 'charge';
      state.audio?.growl();
      state.message = 'A crocodile is charging! Run or fight with your spear!';
      state.messageTimer = 3;
    }
  } else if (croc.state === 'charge') {
    croc.x += (dx / (d || 1)) * STATS.crocSpeed * dt;
    croc.y += (dy / (d || 1)) * STATS.crocSpeed * dt;
    croc.facing = dx >= 0 ? 1 : -1;
    croc.phase += dt * 10;
    if (d > 520 || !night) croc.state = 'return';
    if (d < 34 && croc.biteTimer <= 0) {
      croc.biteTimer = 1.4;
      hurtPlayer(state, STATS.crocBite, croc.x, croc.y);
      state.message = 'The crocodile bit you! Get to the campfire — it keeps its distance.';
      state.messageTimer = 3;
    }
  } else {
    // Return to the nearest pond and lurk there again.
    const pond = nearestPond(state, croc.x, croc.y);
    const px = pond.x - croc.x;
    const py = pond.y - croc.y;
    const pd = Math.hypot(px, py) || 1;
    croc.x += (px / pd) * 140 * dt;
    croc.y += (py / pd) * 140 * dt;
    croc.phase += dt * 6;
    if (inWaterAt(state, croc.x, croc.y)) croc.state = 'lurk';
  }
  croc.x = Math.max(20, Math.min(state.worldW - 20, croc.x));
  croc.y = Math.max(20, Math.min(state.worldH - 20, croc.y));
}

/** A crab appears on the sand near the player, at the beach's edge. */
export function spawnCrab(state) {
  const angle = state.rng() * Math.PI * 2;
  const dist = 260 + state.rng() * 220;
  const x = Math.max(40, Math.min(state.worldW - 40, state.player.x + Math.cos(angle) * dist));
  const y = Math.max(40, Math.min(state.worldH - 40, state.player.y + Math.sin(angle) * dist));
  state.creatures.push({
    kind: 'crab', x, y, hp: STATS.crabHealth, facing: 1, phase: 0,
    wander: 0, wx: 0, wy: 0, biteTimer: 0, hurtTimer: 0, state: 'wander', fade: 0,
  });
}

/** A crocodile surfaces in a water channel, never far from the player. */
export function spawnCroc(state) {
  const pond = state.ponds[Math.floor(state.rng() * state.ponds.length)];
  const angle = state.rng() * Math.PI * 2;
  const x = pond.x + Math.cos(angle) * pond.rx * 0.6;
  const y = pond.y + Math.sin(angle) * pond.ry * 0.6;
  state.creatures.push({
    kind: 'croc', x, y, hp: STATS.crocHealth, facing: 1, phase: 0,
    wander: 0, wx: 0, wy: 0, biteTimer: 0, hurtTimer: 0, state: 'lurk', fade: 0,
  });
  state.audio?.growl();
}

/** The pond nearest a point. */
function nearestPond(state, x, y) {
  let best = state.ponds[0];
  let bestD = Infinity;
  for (const pond of state.ponds) {
    const d = Math.hypot(pond.x - x, pond.y - y);
    if (d < bestD) {
      bestD = d;
      best = pond;
    }
  }
  return best;
}
