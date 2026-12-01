// The player: movement, the three stats, gathering, fishing, attacking and the hotbar.
// Everything here works on the shared game state; world.js calls these each step.
import { DAY_LENGTH, GATHER, PLAYER, STATS } from './config.js';
import { addItem, eatFood, onSignalHill, useBandage } from './crafting.js';
import { isNight, nearFire } from './weather.js';

/** Move the player by a normalized (mx, my) direction, with tree/rock collision and wading. */
export function movePlayer(state, dt, mx, my) {
  const p = state.player;
  if (mx === 0 && my === 0) return;
  const len = Math.hypot(mx, my) || 1;
  const inWater = inWaterAt(state, p.x, p.y);
  const speed = (inWater ? PLAYER.wadeSpeed : PLAYER.speed) * (p.hurtTimer > 0 ? 0.6 : 1);
  p.x += (mx / len) * speed * dt;
  p.y += (my / len) * speed * dt;
  p.x = Math.max(24, Math.min(state.worldW - 24, p.x));
  p.y = Math.max(24, Math.min(state.worldH - 24, p.y));
  if (Math.abs(mx) > 0.1) p.facing = mx > 0 ? 1 : -1;
  p.walking = true;
  p.walkPhase += dt * 9;
  pushOutOfSolids(state);
}

/** Push the player out of trees and rocks they walked into. */
function pushOutOfSolids(state) {
  const p = state.player;
  for (const tree of state.trees) {
    if (tree.hp <= 0) continue;
    const dx = p.x - tree.x;
    const dy = p.y - tree.y;
    const d = Math.hypot(dx, dy);
    if (d < 26 && d > 0.01) {
      p.x = tree.x + (dx / d) * 26;
      p.y = tree.y + (dy / d) * 26;
    }
  }
  for (const rock of state.rocks) {
    const dx = p.x - rock.x;
    const dy = p.y - rock.y;
    const d = Math.hypot(dx, dy);
    if (d < rock.r + PLAYER.radius && d > 0.01) {
      p.x = rock.x + (dx / d) * (rock.r + PLAYER.radius);
      p.y = rock.y + (dy / d) * (rock.r + PLAYER.radius);
    }
  }
}

/** Whether a point is in a pond or channel (the water the crocodile hunts in). */
export function inWaterAt(state, x, y) {
  for (const pond of state.ponds) {
    const dx = (x - pond.x) / pond.rx;
    const dy = (y - pond.y) / pond.ry;
    if (dx * dx + dy * dy < 1) return true;
  }
  return false;
}

/** Drain hunger and warmth, restore what fire and daylight give back, and hurt the player
 *  when a stat has hit zero. */
export function updateStats(state, dt) {
  const p = state.player;
  p.hunger = Math.max(0, p.hunger - STATS.hungerDrain * dt);
  const night = isNight(state);
  if (nearFire(state)) {
    p.warmth = Math.min(100, p.warmth + STATS.warmthFireGain * dt);
  } else if (p.torchLit) {
    p.warmth = Math.min(100, p.warmth + STATS.warmthTorchGain * dt);
  } else if (night) {
    p.warmth = Math.max(0, p.warmth - STATS.warmthNightDrain * dt);
  } else if (state.weather.rain > 0) {
    p.warmth = Math.max(0, p.warmth - STATS.warmthRainDrain * dt);
  } else {
    p.warmth = Math.min(100, p.warmth + STATS.warmthDayGain * dt);
  }
  if (p.hunger <= 0) p.hp -= STATS.healthStarveDrain * dt;
  if (p.warmth <= 0) p.hp -= STATS.healthFreezeDrain * dt;
  if (p.hurtTimer > 0) p.hurtTimer -= dt;
  if (p.swingTimer > 0) p.swingTimer -= dt;
  if (p.fishTimer > 0) {
    p.fishTimer -= dt;
    if (p.fishTimer <= 0 && p.fishing) {
      p.fishing = false;
      addItem(state, 'fish', 1);
      state.stats.fishCaught += 1;
      state.message = 'Caught a fish! Press 4 to eat food.';
      state.messageTimer = 3;
    }
  }
}

/** Hurt the player for n, with a short grace period so one bite is one bite. */
export function hurtPlayer(state, n, fromX, fromY) {
  const p = state.player;
  if (p.hurtTimer > 0 || state.over || state.won) return;
  p.hp -= n;
  p.hurtTimer = PLAYER.hurtGrace;
  const dx = p.x - fromX;
  const dy = p.y - fromY;
  const d = Math.hypot(dx, dy) || 1;
  p.x += (dx / d) * 26;
  p.y += (dy / d) * 26;
  state.audio?.hurt();
  if (p.hp <= 0) {
    p.hp = 0;
    state.over = true;
  }
}

/**
 * The nearest thing the player can use with E, within reach: a tree, rock, bush, reed,
 * driftwood, a structure, or the water's edge (fishing, with a spear). Returns a small
 * description, or null when nothing is in reach.
 */
export function interactTarget(state) {
  const p = state.player;
  let best = null;
  let bestD = PLAYER.reach + 40;
  const consider = (x, y, kind, ref) => {
    const d = Math.hypot(x - p.x, y - p.y);
    if (d < bestD) {
      bestD = d;
      best = { kind, ref, x, y, d };
    }
  };
  for (const tree of state.trees) if (tree.hp > 0) consider(tree.x, tree.y, 'tree', tree);
  for (const rock of state.rocks) if (rock.hp > 0) consider(rock.x, rock.y, 'rock', rock);
  for (const bush of state.bushes) if (bush.berries > 0) consider(bush.x, bush.y, 'bush', bush);
  for (const reed of state.reeds) if (reed.fiber > 0) consider(reed.x, reed.y, 'reed', reed);
  for (const wood of state.driftwood) consider(wood.x, wood.y, 'driftwood', wood);
  for (const s of state.structures) consider(s.x, s.y, s.kind, s);
  if (state.tools.spear && !p.fishing) {
    // Fishing: stand close to a pond's edge.
    for (const pond of state.ponds) {
      const dx = (p.x - pond.x) / (pond.rx + 30);
      const dy = (p.y - pond.y) / (pond.ry + 30);
      const edge = dx * dx + dy * dy;
      if (edge < 1 && edge > 0.55) consider(p.x + p.facing * 30, p.y, 'fish', pond);
    }
  }
  return best;
}

/** Do what E does on the nearest target. */
export function doInteract(state) {
  const p = state.player;
  const target = interactTarget(state);
  if (target === null) {
    state.message = 'Nothing to gather here — walk up to a tree, rock, bush or the water.';
    state.messageTimer = 2.5;
    return;
  }
  const audio = state.audio;
  if (target.kind === 'tree') {
    const tree = target.ref;
    const hit = state.tools.axe ? GATHER.treeHits : 1;
    tree.hp -= hit;
    tree.shake = 0.25;
    addItem(state, 'wood', GATHER.woodPerHit);
    state.stats.chopped += 1;
    audio?.chop();
    if (tree.hp <= 0) {
      addItem(state, 'wood', GATHER.woodBonus);
      state.message = 'Mangrove felled! +2 wood.';
      state.messageTimer = 2.5;
    }
    return;
  }
  if (target.kind === 'rock') {
    const rock = target.ref;
    rock.hp -= 1;
    addItem(state, 'stone', GATHER.stonePerHit);
    audio?.chop();
    if (rock.hp <= 0) state.message = 'Rock mined out.';
    return;
  }
  if (target.kind === 'bush') {
    const bush = target.ref;
    const n = bush.berries;
    bush.berries = 0;
    bush.regrow = DAY_LENGTH;
    addItem(state, 'berry', n);
    state.stats.gathered += n;
    audio?.pickup();
    state.message = `Picked ${n} berries. Press 4 to eat.`;
    state.messageTimer = 2.5;
    return;
  }
  if (target.kind === 'reed') {
    const reed = target.ref;
    const n = reed.fiber;
    reed.fiber = 0;
    reed.regrow = DAY_LENGTH;
    addItem(state, 'fiber', n);
    state.stats.gathered += n;
    audio?.pickup();
    state.message = `Gathered ${n} fiber.`;
    state.messageTimer = 2.5;
    return;
  }
  if (target.kind === 'driftwood') {
    const wood = target.ref;
    state.driftwood.splice(state.driftwood.indexOf(wood), 1);
    addItem(state, 'wood', GATHER.driftwood);
    audio?.pickup();
    state.message = `Collected driftwood (+${GATHER.driftwood} wood).`;
    state.messageTimer = 2.5;
    return;
  }
  if (target.kind === 'fish') {
    p.fishing = true;
    p.fishTimer = GATHER.fishSeconds;
    state.message = 'Fishing… hold still.';
    state.messageTimer = 2;
    return;
  }
  if (target.kind === 'campfire') {
    const fire = target.ref;
    if (fire.lit) {
      state.message = 'The campfire burns warm. It keeps the night and the crocodile away.';
      state.messageTimer = 3;
    } else if ((state.inv.wood ?? 0) >= 1) {
      state.inv.wood -= 1;
      fire.lit = true;
      fire.wet = 0;
      audio?.fire();
      state.message = 'Campfire relit.';
      state.messageTimer = 2.5;
    } else {
      state.message = 'The campfire is out — you need 1 wood to relight it.';
      state.messageTimer = 3;
    }
    return;
  }
  if (target.kind === 'shelter') {
    sleepUntilMorning(state);
    return;
  }
  if (target.kind === 'signal') {
    const fire = target.ref;
    if (fire.lit) {
      state.message = 'The Signal Fire is already burning. Watch the water.';
      state.messageTimer = 3;
    } else {
      fire.lit = true;
      fire.wet = 0;
      audio?.fire();
      if (state.time.day >= 5) {
        state.message = 'Signal Fire lit! A rescue boat is coming!';
        state.messageTimer = 4;
        startRescue(state);
      } else {
        state.message = `Signal Fire lit — but the boat only comes from Day 5 (now Day ${state.time.day}).`;
        state.messageTimer = 4;
      }
    }
    return;
  }
}

/** Sleep in the shelter: jump to the next dawn, hungry but warm and rested. */
export function sleepUntilMorning(state) {
  const p = state.player;
  state.time.day += 1;
  state.time.t = 2;
  p.hunger = Math.max(0, p.hunger - 25);
  p.warmth = 85;
  p.hp = Math.min(100, p.hp + 12);
  state.stats.daysSurvived = Math.max(state.stats.daysSurvived, state.time.day);
  state.message = `You wake at dawn of Day ${state.time.day}, rested and warm.`;
  state.messageTimer = 4;
  state.audio?.sleep();
  if (state.time.day >= 5) maybeStartRescue(state);
}

/** If the signal fire is already lit and Day 5 has come, the boat sets out. */
export function maybeStartRescue(state) {
  const lit = state.structures.some((s) => s.kind === 'signal' && s.lit);
  if (lit && !state.boat.active) startRescue(state);
}

/** Launch the rescue boat from the southern sea toward the beach. */
export function startRescue(state) {
  state.boat.active = true;
  state.boat.progress = 0;
  state.boat.x = state.player.x;
  state.boat.y = state.worldH + 60;
  state.audio?.horn();
}

/** Swing the spear (or a bare hand) in the facing direction; hits creatures in the arc. */
export function doAttack(state) {
  const p = state.player;
  if (p.swingTimer > 0) return;
  p.swingTimer = PLAYER.swingSeconds;
  const damage = state.tools.spear ? 20 : 6;
  const range = PLAYER.swingArc + 14;
  let hitAny = false;
  for (const c of state.creatures) {
    if (c.hp <= 0) continue;
    const dx = c.x - p.x;
    const dy = c.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d > range) continue;
    const facing = Math.sign(dx) || p.facing;
    if (facing !== p.facing && d > 30) continue;
    c.hp -= damage;
    c.hurtTimer = 0.3;
    c.x += (dx / (d || 1)) * 18;
    c.y += (dy / (d || 1)) * 18;
    hitAny = true;
    if (c.hp <= 0) {
      state.stats.kills += 1;
      if (c.kind === 'crab') {
        addItem(state, 'crabmeat', 1);
        state.message = 'Crab down! +1 crab meat (press 4 to eat).';
        state.messageTimer = 2.5;
      } else {
        state.message = 'Crocodile driven off!';
        state.messageTimer = 3;
      }
    }
  }
  state.audio?.swing(hitAny);
}

/** Use a hotbar slot: 1 axe, 2 torch, 3 spear, 4 eat food, 5 bandage. */
export function useHotbar(state, slot) {
  const p = state.player;
  if (slot === 2) {
    if (!state.tools.torch) {
      state.message = 'No torch yet — craft one from wood and fiber.';
      state.messageTimer = 2.5;
      return;
    }
    p.torchLit = !p.torchLit;
    state.message = p.torchLit ? 'Torch lit.' : 'Torch out.';
    state.messageTimer = 2;
    return;
  }
  if (slot === 4) {
    const eaten = eatFood(state);
    if (eaten === null) {
      state.message = 'No food — pick berries, fish, or hunt crabs.';
      state.messageTimer = 2.5;
    } else {
      state.audio?.eat();
      state.message = `Ate ${eaten}. Hunger restored.`;
      state.messageTimer = 2;
    }
    return;
  }
  if (slot === 5) {
    if (useBandage(state)) {
      state.audio?.heal();
      state.message = 'Bandage applied. +30 health.';
      state.messageTimer = 2;
    } else {
      state.message = 'No bandage — craft one from 2 fiber.';
      state.messageTimer = 2.5;
    }
    return;
  }
  if (slot === 1 && !state.tools.axe) {
    state.message = 'No axe yet — craft one from stone, wood and fiber.';
    state.messageTimer = 2.5;
    return;
  }
  if (slot === 3 && !state.tools.spear) {
    state.message = 'No spear yet — craft one from wood and stone.';
    state.messageTimer = 2.5;
  }
}

/** The current objective line for the HUD, from what the player still needs. */
export function objective(state) {
  const p = state.player;
  if (state.won) return 'Rescued! You survived the mangrove.';
  const signalLit = state.structures.some((s) => s.kind === 'signal' && s.lit);
  if (signalLit) return 'Signal Fire burning — the rescue boat is coming!';
  if (!state.tools.axe) return 'Day 1 — Gather wood and stone, craft a Stone Axe';
  const hasFire = state.structures.some((s) => s.kind === 'campfire');
  if (!hasFire) return isNight(state) ? 'Night is here — build a Campfire, fast' : 'Build a Campfire before nightfall';
  if (state.time.day < 5) return `Survive until Day 5 — now Day ${state.time.day} (Signal Hill, north-east)`;
  const built = state.structures.some((s) => s.kind === 'signal');
  if (built) return 'Light the Signal Fire on Signal Hill!';
  return 'Day 5 — Build the Signal Fire on Signal Hill (wood 5, stone 3)';
}

/** A short hint for the bottom of the screen, from the nearest target. */
export function hintFor(state) {
  const t = interactTarget(state);
  if (t === null) return 'WASD move · E gather/use · Space attack · C craft · 4 eat · 5 bandage';
  const labels = {
    tree: state.tools.axe ? 'E — Fell mangrove' : 'E — Chop mangrove (slow without an axe)',
    rock: 'E — Mine stone',
    bush: 'E — Pick berries',
    reed: 'E — Gather fiber',
    driftwood: 'E — Collect driftwood',
    fish: 'E — Fish (spear)',
    campfire: 'E — Warm up by the fire',
    shelter: 'E — Sleep until morning',
    signal: t.ref.lit ? 'The Signal Fire is burning' : 'E — Light the Signal Fire',
  };
  return labels[t.kind] ?? 'E — Use';
}
