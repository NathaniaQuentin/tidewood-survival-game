// Crafting and the inventory: recipes, costs, and placing structures in the world.
// The inventory is a plain object of item id -> count on the game state.
import { RECIPES } from './config.js';

/** Every recipe, in menu order. */
export function recipeList() {
  return RECIPES;
}

/** The recipe with this id, or null. */
export function recipeById(id) {
  return RECIPES.find((r) => r.id === id) ?? null;
}

/** How many of an item the state holds (0 when it has none). */
export function countOf(state, id) {
  return state.inv[id] ?? 0;
}

/** Add n of an item to the inventory. */
export function addItem(state, id, n) {
  state.inv[id] = (state.inv[id] ?? 0) + n;
}

/** Take n of an item; returns false when the state does not hold enough. */
export function takeItem(state, id, n) {
  if ((state.inv[id] ?? 0) < n) return false;
  state.inv[id] -= n;
  if (state.inv[id] === 0) delete state.inv[id];
  return true;
}

/** Whether the state can afford a recipe's cost right now. */
export function canCraft(state, recipe) {
  return Object.entries(recipe.cost).every(([id, n]) => (state.inv[id] ?? 0) >= n);
}

/** Which cost entries the state cannot afford (for the menu's greyed-out rows). */
export function missingCost(state, recipe) {
  return Object.entries(recipe.cost).filter(([id, n]) => (state.inv[id] ?? 0) < n);
}

/** Pay a recipe's cost. Call only after canCraft returned true. */
function payCost(state, recipe) {
  for (const [id, n] of Object.entries(recipe.cost)) takeItem(state, id, n);
}

/**
 * Craft a recipe. Tools go to the hotbar, bandages stack in the inventory, and structures
 * (campfire, shelter, signal fire) are placed at the player's feet. A signal fire may only be
 * placed on Signal Hill. Returns a short result string for the message line, or null when the
 * craft cannot happen.
 */
export function craft(state, id) {
  const recipe = recipeById(id);
  if (recipe === null) return null;
  if (!canCraft(state, recipe)) return 'Not enough materials.';
  if (recipe.kind === 'tool' && state.tools[recipe.id]) return `You already have a ${recipe.name}.`;
  if (recipe.kind === 'place') {
    if (recipe.id === 'signal' && !onSignalHill(state)) return 'The Signal Fire must be built on Signal Hill.';
    if (tooCloseToStructure(state, state.player.x, state.player.y)) return 'Too close to another structure.';
  }
  payCost(state, recipe);
  if (recipe.kind === 'tool') {
    state.tools[recipe.id] = true;
    if (recipe.id === 'axe') state.tools.axe = true;
    if (recipe.id === 'spear') state.tools.spear = true;
    if (recipe.id === 'torch') state.tools.torch = true;
    state.stats.crafted += 1;
    return `Crafted a ${recipe.name}.`;
  }
  if (recipe.kind === 'use') {
    addItem(state, 'bandage', 1);
    state.stats.crafted += 1;
    return 'Crafted a Bandage. Press 5 to use it.';
  }
  const placed = placeStructure(state, recipe.id);
  state.stats.crafted += 1;
  return placed;
}

/** Whether the player stands on Signal Hill (the raised circle in the north-east). */
export function onSignalHill(state) {
  const dx = state.player.x - state.hill.x;
  const dy = state.player.y - state.hill.y;
  return Math.hypot(dx, dy) < state.hill.radius;
}

/** Whether a structure already stands within 70 px of a point. */
function tooCloseToStructure(state, x, y) {
  for (const s of state.structures) {
    if (Math.hypot(s.x - x, s.y - y) < 70) return true;
  }
  return false;
}

/** Drop a structure at the player's feet and describe it. */
function placeStructure(state, id) {
  const x = state.player.x;
  const y = state.player.y + 26;
  if (id === 'campfire') {
    state.structures.push({ kind: 'campfire', x, y, lit: true, wet: 0, flicker: 0 });
    return 'Campfire built — it is burning. Stay close to stay warm.';
  }
  if (id === 'shelter') {
    state.structures.push({ kind: 'shelter', x, y, lit: false, wet: 0, flicker: 0 });
    return 'Lean-to built. Press E beside it to sleep until morning.';
  }
  state.structures.push({ kind: 'signal', x, y, lit: false, wet: 0, flicker: 0 });
  return 'Signal Fire built. Press E beside it to light it.';
}

/** Eat the best food the player carries; returns what was eaten, or null when there is none. */
export function eatFood(state) {
  for (const id of ['fish', 'crabmeat', 'berry']) {
    if ((state.inv[id] ?? 0) > 0) {
      takeItem(state, id, 1);
      const food = { fish: 30, crabmeat: 25, berry: 12 }[id];
      state.player.hunger = Math.min(100, state.player.hunger + food);
      return id;
    }
  }
  return null;
}

/** Use a bandage; returns true when one was used. */
export function useBandage(state) {
  if (!takeItem(state, 'bandage', 1)) return false;
  state.player.hp = Math.min(100, state.player.hp + 30);
  return true;
}
