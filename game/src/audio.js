// Synthesized sound only: every effect is built from Web Audio oscillators and noise,
// no audio files. The AudioContext is created lazily on the first user gesture, and every
// method is guarded so the game never crashes in a headless screenshot run.
export function createAudio() {
  let ctx = null;
  let muted = false;
  let ambientTimer = null;

  function ensure() {
    if (ctx !== null) return ctx;
    try {
      const AC = window.AudioContext ?? window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    } catch {
      ctx = null;
    }
    return ctx;
  }

  /** Resume (or create) the context from a user gesture. Safe to call any time. */
  function unlock() {
    const c = ensure();
    if (c !== null && c.state === 'suspended') c.resume().catch(() => {});
  }

  /** A short tone: frequency slides from f0 to f1 over seconds, with a gain envelope. */
  function tone(f0, f1, seconds, type, volume) {
    const c = ensure();
    if (c === null || muted) return;
    try {
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(f0, c.currentTime);
      osc.frequency.exponentialRampToValueAtTime(Math.max(1, f1), c.currentTime + seconds);
      gain.gain.setValueAtTime(volume, c.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + seconds);
      osc.connect(gain).connect(c.destination);
      osc.start();
      osc.stop(c.currentTime + seconds + 0.02);
    } catch {
      // Sound is garnish: a failed note never stops the game.
    }
  }

  /** A burst of filtered noise, for thunks, splashes and crackles. */
  function noise(seconds, volume, filterFreq) {
    const c = ensure();
    if (c === null || muted) return;
    try {
      const len = Math.max(1, Math.floor(c.sampleRate * seconds));
      const buffer = c.createBuffer(1, len, c.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = c.createBufferSource();
      src.buffer = buffer;
      const filter = c.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = filterFreq;
      const gain = c.createGain();
      gain.gain.setValueAtTime(volume, c.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + seconds);
      src.connect(filter).connect(gain).connect(c.destination);
      src.start();
    } catch {
      // See tone(): sound never stops the game.
    }
  }

  return {
    unlock,
    get muted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    chop() {
      noise(0.09, 0.35, 900);
      tone(140, 70, 0.1, 'triangle', 0.25);
    },
    pickup() {
      tone(520, 880, 0.12, 'sine', 0.2);
    },
    craft() {
      tone(660, 660, 0.09, 'sine', 0.18);
      setTimeout(() => tone(880, 880, 0.12, 'sine', 0.18), 90);
    },
    fire() {
      noise(0.4, 0.2, 2400);
      tone(220, 330, 0.15, 'sine', 0.12);
    },
    swing(hit) {
      noise(0.12, hit ? 0.3 : 0.12, 1800);
      if (hit) tone(180, 90, 0.12, 'square', 0.15);
    },
    hurt() {
      tone(220, 110, 0.25, 'sawtooth', 0.2);
    },
    growl() {
      tone(90, 55, 0.7, 'sawtooth', 0.22);
      noise(0.5, 0.1, 300);
    },
    eat() {
      tone(400, 600, 0.1, 'sine', 0.18);
      setTimeout(() => tone(500, 700, 0.1, 'sine', 0.15), 110);
    },
    heal() {
      tone(523, 784, 0.25, 'sine', 0.15);
    },
    sleep() {
      tone(392, 262, 0.5, 'sine', 0.12);
      setTimeout(() => tone(330, 220, 0.5, 'sine', 0.1), 250);
    },
    horn() {
      tone(220, 220, 0.5, 'triangle', 0.2);
      setTimeout(() => tone(277, 277, 0.6, 'triangle', 0.2), 350);
    },
    win() {
      const notes = [523, 659, 784, 1047];
      notes.forEach((f, i) => setTimeout(() => tone(f, f, 0.3, 'sine', 0.2), i * 160));
    },
    click() {
      tone(700, 700, 0.05, 'sine', 0.12);
    },
    /** Gentle ambient birdsong and waves, started once after the first gesture. */
    startAmbient() {
      if (ambientTimer !== null) return;
      ambientTimer = setInterval(() => {
        if (muted || ctx === null || ctx.state !== 'running') return;
        if (Math.random() < 0.5) tone(1800 + Math.random() * 1200, 2400, 0.18, 'sine', 0.04);
        else noise(0.8, 0.03, 500);
      }, 2600);
    },
  };
}
