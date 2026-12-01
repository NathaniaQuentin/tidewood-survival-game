// Keyboard and mouse input, read as a command object each frame.
// Keys: WASD/arrows move, E gather/use, Space attack, C or Tab craft, 1-5 hotbar,
// P pause, M mute, Enter/Space confirm on the title and end screens.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;
export const ACTION_INTERACT = 8;
export const ACTION_ATTACK = 16;
export const ACTION_CRAFT = 32;

const MOVE_KEYS = {
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
};

export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set();
  const mouse = { x: 0, y: 0, clicked: false, clickX: 0, clickY: 0 };

  function codeOf(event) {
    return event.code;
  }

  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(event.code)) {
      event.preventDefault();
    }
    if (!event.repeat) pressed.add(event.code);
    held.add(event.code);
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
  });
  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = (event.clientX - rect.left) * (canvas.width / rect.width);
    mouse.y = (event.clientY - rect.top) * (canvas.height / rect.height);
  });
  canvas.addEventListener('mousedown', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouse.clickX = (event.clientX - rect.left) * (canvas.width / rect.width);
    mouse.clickY = (event.clientY - rect.top) * (canvas.height / rect.height);
    mouse.clicked = true;
    pressed.add('MouseClick');
  });
  window.addEventListener('blur', () => held.clear());

  return {
    mouse,
    /** The movement direction this frame, normalized (-1..1 on each axis). */
    move() {
      let x = 0;
      let y = 0;
      if (held.has('KeyA') || held.has('ArrowLeft')) x -= 1;
      if (held.has('KeyD') || held.has('ArrowRight')) x += 1;
      if (held.has('KeyW') || held.has('ArrowUp')) y -= 1;
      if (held.has('KeyS') || held.has('ArrowDown')) y += 1;
      return { x, y };
    },
    /** The hotbar slot pressed this frame (1-5), or 0. */
    hotbar() {
      for (let slot = 1; slot <= 5; slot++) {
        if (pressed.has(`Digit${slot}`)) return slot;
      }
      return 0;
    },
    /** One-shot actions pressed since the last call, as a bitmask. */
    takeActions() {
      let actions = 0;
      if (pressed.has('Enter') || pressed.has('Space')) actions |= ACTION_CONFIRM;
      if (pressed.has('KeyP') || pressed.has('Escape')) actions |= ACTION_PAUSE;
      if (pressed.has('KeyM')) actions |= ACTION_MUTE;
      if (pressed.has('KeyE')) actions |= ACTION_INTERACT;
      if (pressed.has('KeyJ') || pressed.has('MouseClick')) actions |= ACTION_ATTACK;
      if (pressed.has('KeyC') || pressed.has('Tab')) actions |= ACTION_CRAFT;
      pressed.clear();
      mouse.clicked = false;
      return actions;
    },
    /** Whether Space is held (it is both confirm and attack; the screen decides). */
    spaceHeld() {
      return held.has('Space');
    },
    codeOf,
  };
}
