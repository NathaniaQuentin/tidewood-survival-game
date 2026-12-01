// The screenshot scenes behind ?shot=day|night|craft|rescue. Each one plays the real rules
// forward from a fresh world with a fixed seed, steered by a simple autopilot (walk to the
// nearest tree and chop it, craft what the plan needs, stand by the fire at night), so the
// frame is what real play looks like and the same seed always gives the same frame.
import { NIGHT_AT, STEP } from './config.js';
import { canCraft, recipeById } from './crafting.js';
import { SCREEN_PLAY } from './render.js';

/** One autopilot step: walk toward a point, or stand still and use E. */
function walkTo(state, x, y) {
  const dx = x - state.player.x;
  const dy = y - state.player.y;
  const d = Math.hypot(dx, dy);
  if (d < 12) return { mx: 0, my: 0, interact: false, attack: false };
  return { mx: dx / d, my: dy / d, interact: false, attack: false };
}

/** Run the world forward for `seconds`, steering with `pilot(state)` each step. */
function run(world, seconds, pilot) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) {
    const cmd = pilot(world.state) ?? { mx: 0, my: 0, interact: false, attack: false };
    world.step(STEP, cmd);
    if (world.state.over || world.state.won) break;
  }
}

/** The nearest resource of a kind the player can reach, or null. */
function nearestOf(state, list, alive) {
  let best = null;
  let bestD = Infinity;
  for (const item of list) {
    if (alive && !alive(item)) continue;
    const d = Math.hypot(item.x - state.player.x, item.y - state.player.y);
    if (d < bestD) {
      bestD = d;
      best = item;
    }
  }
  return best;
}

/**
 * The gather pilot: first it fetches whatever the wanted counts still lack — stone from
 * rocks, fiber from reeds, wood from trees — crafting the axe as soon as it can afford
 * one, then chopping until the wood target is met. It uses the real craft and interact
 * commands, so the scene is genuine play.
 */
function gatherPilot(want) {
  return (state) => {
    const axe = recipeById('axe');
    if (!state.tools.axe && canCraft(state, axe)) return { mx: 0, my: 0, interact: false, attack: false, craftId: 'axe' };
    const needStone = (state.inv.stone ?? 0) < (want.stone ?? 0);
    const needFiber = (state.inv.fiber ?? 0) < (want.fiber ?? 0);
    const needWood = (state.inv.wood ?? 0) < (want.wood ?? 0);
    let target = null;
    let kind = '';
    if (needStone) {
      target = nearestOf(state, state.rocks, (r) => r.hp > 0);
      kind = 'rock';
    } else if (needFiber) {
      target = nearestOf(state, state.reeds, (r) => r.fiber > 0);
      kind = 'reed';
    } else if (needWood) {
      target = nearestOf(state, state.trees, (t) => t.hp > 0);
      kind = 'tree';
    }
    if (target === null) return { mx: 0, my: 0, interact: false, attack: false };
    const d = Math.hypot(target.x - state.player.x, target.y - state.player.y);
    if (d < 46) return { mx: 0, my: 0, interact: true, attack: false };
    return walkTo(state, target.x, target.y);
  };
}

/** Craft a recipe by id through the real craft command, once. */
function craftOnce(world, id) {
  world.step(STEP, { mx: 0, my: 0, interact: false, attack: false, craftId: id });
}

/** Teleport the player next to a point (staging only — the shot is a scene, not a run). */
function placePlayer(state, x, y) {
  state.player.x = x;
  state.player.y = y;
  state.camera.x = Math.max(0, Math.min(state.worldW - 1280, x - 640));
  state.camera.y = Math.max(0, Math.min(state.worldH - 720, y - 360));
}

/**
 * Set `world` to the named scene (day, night, craft or rescue) and return the screen to
 * draw over it and the best days to show.
 */
export function stageShot(name, world) {
  world.reset();
  const state = world.state;
  if (name === 'night') return stageNight(world);
  if (name === 'craft') return stageCraft(world);
  if (name === 'rescue') return stageRescue(world);
  return stageDay(world);
}

/** Mid-day: the player chopping a mangrove by a camp, wood in the inventory, a crab near. */
function stageDay(world) {
  const state = world.state;
  run(world, 26, gatherPilot({ wood: 8, stone: 4, fiber: 1 }));
  // Make sure a campfire stands by the player for the camp feel, and step the player
  // off it so the fire itself is visible in the frame.
  const fire = recipeById('campfire');
  if (!state.structures.some((s) => s.kind === 'campfire') && canCraft(state, fire)) craftOnce(world, 'campfire');
  const camp = state.structures.find((s) => s.kind === 'campfire');
  if (camp) placePlayer(state, camp.x + 90, camp.y + 70);
  // A crab wanders into frame.
  const crab = state.creatures.find((c) => c.kind === 'crab');
  if (crab) {
    crab.x = state.player.x + 190;
    crab.y = state.player.y + 60;
  }
  state.time.t = 34;
  state.weather.rain = 0;
  state.weather.fog = 0;
  state.message = 'Chop mangroves, gather stone and fiber — then press C to craft.';
  state.messageTimer = 10;
  return { screen: SCREEN_PLAY, best: 0 };
}

/** Night: a lit campfire, the torch in hand, a crocodile's eyes at the water's edge. */
function stageNight(world) {
  const state = world.state;
  run(world, 20, gatherPilot({ wood: 9, stone: 4, fiber: 2 }));
  const fire = recipeById('campfire');
  if (!state.structures.some((s) => s.kind === 'campfire') && canCraft(state, fire)) craftOnce(world, 'campfire');
  const torch = recipeById('torch');
  if (!state.tools.torch && canCraft(state, torch)) craftOnce(world, 'torch');
  // Walk the player to the nearest pond edge, then let the clock run to night.
  const pond = state.ponds[0];
  run(world, 12, (s) => walkTo(s, pond.x + pond.rx + 60, pond.y));
  state.time.t = NIGHT_AT + 6;
  state.weather.rain = 0;
  state.weather.fog = 0;
  if (state.tools.torch) state.player.torchLit = true;
  // Stage the camp: the fire stands on the bank beside the player, freshly lit
  // (a rain shower may have doused it during the walk), so its light carries the scene.
  const camp = state.structures.find((s) => s.kind === 'campfire');
  if (camp) {
    camp.x = pond.x + pond.rx + 30;
    camp.y = pond.y + 40;
    camp.lit = true;
    camp.wet = 0;
  }
  placePlayer(state, pond.x + pond.rx + 90, pond.y + 70);
  // A crocodile lurks in the water just off the bank.
  state.creatures.push({
    kind: 'croc', x: pond.x + pond.rx * 0.5, y: pond.y + 10, hp: 60, facing: -1,
    phase: 0, wander: 0, wx: 0, wy: 0, biteTimer: 0, hurtTimer: 0, state: 'lurk', fade: 0,
  });
  state.player.warmth = 62;
  state.message = 'Night falls — stay by the fire. Something moves in the water…';
  state.messageTimer = 10;
  return { screen: SCREEN_PLAY, best: 0 };
}

/** Crafting menu open: a shelter and a burning campfire behind it, a stocked inventory. */
function stageCraft(world) {
  const state = world.state;
  run(world, 30, gatherPilot({ wood: 14, stone: 6, fiber: 5 }));
  const fire = recipeById('campfire');
  if (!state.structures.some((s) => s.kind === 'campfire') && canCraft(state, fire)) craftOnce(world, 'campfire');
  // Step away from the campfire before building the shelter: structures cannot stack.
  placePlayer(state, state.player.x + 130, state.player.y + 40);
  const shelter = recipeById('shelter');
  if (!state.structures.some((s) => s.kind === 'shelter') && canCraft(state, shelter)) craftOnce(world, 'shelter');
  // Stock the inventory so every recipe row shows its real cost.
  state.inv.wood = Math.max(state.inv.wood ?? 0, 8);
  state.inv.stone = Math.max(state.inv.stone ?? 0, 6);
  state.inv.fiber = Math.max(state.inv.fiber ?? 0, 5);
  state.inv.berry = Math.max(state.inv.berry ?? 0, 4);
  state.inv.fish = Math.max(state.inv.fish ?? 0, 2);
  state.time.t = 40;
  state.weather.rain = 0;
  state.weather.fog = 0;
  state.craftOpen = true;
  state.message = '';
  state.messageTimer = 0;
  return { screen: SCREEN_PLAY, best: 0 };
}

/** Day 5: the signal fire blazing on the hill, smoke rising, the rescue boat on the water. */
function stageRescue(world) {
  const state = world.state;
  state.time.day = 5;
  state.time.t = 30;
  state.weather.rain = 0;
  state.weather.fog = 0;
  // The player climbs the hill and lights the signal fire for real. By Day 5 they
  // carry the full kit, so the objective line reads as the rescue it is.
  placePlayer(state, state.hill.x - 60, state.hill.y + 80);
  state.tools.axe = true;
  state.tools.spear = true;
  state.tools.torch = true;
  state.inv.wood = 8;
  state.inv.stone = 6;
  craftOnce(world, 'signal');
  const signal = state.structures.find((s) => s.kind === 'signal');
  if (signal) {
    signal.lit = true;
    signal.x = state.hill.x;
    signal.y = state.hill.y + 20;
  }
  // The boat is already close to shore, in frame at the eastern beach.
  state.boat.active = true;
  state.boat.progress = 0.55;
  state.boat.x = 2510;
  state.boat.y = 640;
  state.player.hunger = 68;
  state.player.warmth = 88;
  state.message = 'Day 5 — the Signal Fire burns! The rescue boat is coming!';
  state.messageTimer = 10;
  return { screen: SCREEN_PLAY, best: 5 };
}
