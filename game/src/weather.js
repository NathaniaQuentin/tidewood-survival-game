// The day/night cycle and the weather: rain showers that can douse a campfire, dawn fog,
// and clouds drifting over the island. All of it is driven by the seeded random function,
// so the same seed always rains at the same hour.
import { DAWN_AT, DAY_LENGTH, DUSK_AT, NIGHT_AT } from './config.js';

/** Advance the clock and the weather by dt seconds. */
export function updateWeather(state, dt) {
  state.time.t += dt;
  if (state.time.t >= DAY_LENGTH) {
    state.time.t -= DAY_LENGTH;
    state.time.day += 1;
    state.stats.daysSurvived = Math.max(state.stats.daysSurvived, state.time.day);
  }

  // Rain: a shower starts at random (seeded) intervals and lasts a while.
  state.weather.rainTimer -= dt;
  if (state.weather.rainTimer <= 0) {
    if (state.weather.rain > 0) {
      state.weather.rain = 0;
      state.weather.rainTimer = 25 + state.rng() * 40;
    } else {
      state.weather.rain = 0.5 + state.rng() * 0.5;
      state.weather.rainTimer = 8 + state.rng() * 10;
    }
  }

  // Dawn fog: thick just after dawn, gone by mid-morning.
  const t = state.time.t;
  if (t >= DAWN_AT && t < DAWN_AT + 18) state.weather.fog = Math.min(0.55, (t - DAWN_AT) / 6 * 0.55);
  else if (t >= DAWN_AT + 18 && t < DAWN_AT + 30) state.weather.fog = Math.max(0, 0.55 - (t - DAWN_AT - 18) / 12 * 0.55);
  else state.weather.fog = 0;

  // Clouds drift across the island and wrap around.
  for (const cloud of state.weather.clouds) {
    cloud.x += cloud.speed * dt;
    if (cloud.x - cloud.r > state.worldW + 100) cloud.x = -cloud.r;
  }

  // Rain soaks an unprotected campfire; after a few seconds of rain it goes out.
  if (state.weather.rain > 0) {
    for (const s of state.structures) {
      if (s.kind === 'campfire' && s.lit) {
        s.wet += dt;
        if (s.wet > 6) {
          s.lit = false;
          s.wet = 0;
          state.message = 'The rain doused your campfire! Press E beside it with 1 wood to relight it.';
          state.messageTimer = 5;
        }
      }
    }
  }
}

/** True while the sun is down: from nightfall until the dawn hours (112-120) begin. */
export function isNight(state) {
  return state.time.t >= NIGHT_AT && state.time.t < DAWN_AT;
}

/** Daylight as 0..1: 1 at noon, 0 in the deep night, easing through dusk and dawn. */
export function daylight(state) {
  const t = state.time.t;
  if (t < DUSK_AT) return 1;
  if (t < NIGHT_AT) return 1 - (t - DUSK_AT) / (NIGHT_AT - DUSK_AT);
  if (t < DAWN_AT) return 0;
  return Math.min(1, (t - DAWN_AT) / 8);
}

/** A clock-face angle for the HUD sun/moon dial: 0 is dawn, half a turn is dusk. */
export function dialAngle(state) {
  return (state.time.t / DAY_LENGTH) * Math.PI * 2 - Math.PI / 2;
}

/** The air temperature in Celsius, for the HUD readout. */
export function temperature(state) {
  let temp = 26 - (1 - daylight(state)) * 12;
  if (state.weather.rain > 0) temp -= 5;
  if (nearFire(state)) temp += 9;
  return Math.round(temp);
}

/** Whether the player stands close enough to a lit fire to feel it. */
export function nearFire(state) {
  for (const s of state.structures) {
    if ((s.kind === 'campfire' || s.kind === 'signal') && s.lit) {
      if (Math.hypot(s.x - state.player.x, s.y - state.player.y) < 130) return true;
    }
  }
  return state.player.torchLit;
}
