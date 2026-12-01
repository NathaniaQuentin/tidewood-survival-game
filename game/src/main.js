// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between five screens: title, play, paused, game over and win.
//
// ?seed=N fixes the island. ?shot=day|night|craft|rescue (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, daysSurvived } from './world.js';
import { createAudio } from './audio.js';
import {
  ACTION_ATTACK,
  ACTION_CONFIRM,
  ACTION_CRAFT,
  ACTION_INTERACT,
  ACTION_MUTE,
  ACTION_PAUSE,
  createInput,
} from './input.js';
import { CRAFT_ROWS, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN, createRenderer } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const audio = createAudio();
world.attachAudio(audio);
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Survive five days and light the Signal Fire.');
  }

  function endGame(won) {
    screen = won ? SCREEN_WIN : SCREEN_OVER;
    const days = daysSurvived(world.state);
    if (days > best) {
      best = days;
      saveBest(best);
    }
    announce(won ? `Rescued after ${days} days.` : `Game over after ${days} days. Best ${best}.`);
  }

  /** A click inside the open craft menu crafts that recipe. */
  function handleCraftClick(x, y) {
    for (const row of CRAFT_ROWS) {
      if (x >= row.x && x <= row.x + row.w && y >= row.y && y <= row.y + row.h) {
        world.step(STEP, { mx: 0, my: 0, interact: false, attack: false, craftId: row.id });
        return true;
      }
    }
    return false;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    // Read this frame's input exactly once; the same actions feed every step below.
    const clicked = input.mouse.clicked;
    const clickX = input.mouse.clickX;
    const clickY = input.mouse.clickY;
    const actions = input.takeActions();
    const move = input.move();
    const hotbar = input.hotbar();

    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN) {
      if (actions & ACTION_CONFIRM) {
        audio.unlock();
        audio.startAmbient();
        startGame();
      }
      renderer.draw(world.state, screen, best);
      return;
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
      accumulator = 0;
      renderer.draw(world.state, screen, best);
      return;
    }
    if (screen !== SCREEN_PLAY) {
      accumulator = 0;
      renderer.draw(world.state, screen, best);
      return;
    }
    if (clicked && world.state.craftOpen) handleCraftClick(clickX, clickY);
    let firstStep = true;
    while (accumulator >= STEP) {
      const cmd = {
        mx: move.x,
        my: move.y,
        interact: firstStep && Boolean(actions & ACTION_INTERACT),
        attack: firstStep && (Boolean(actions & ACTION_ATTACK) || input.spaceHeld()),
        hotbar: firstStep ? hotbar : 0,
        toggleCraft: firstStep && Boolean(actions & ACTION_CRAFT),
      };
      firstStep = false;
      const running = world.step(STEP, cmd);
      accumulator -= STEP;
      if (!running || world.state.over) {
        endGame(false);
        break;
      }
      if (world.state.won) {
        endGame(true);
        break;
      }
    }
    renderer.draw(world.state, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting hunger drain unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Tidewood. Press Enter or click to play.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
