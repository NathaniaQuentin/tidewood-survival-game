// The canvas renderer: the mangrove island, its creatures and structures, the night
// lighting, and every screen — title, play, crafting menu, pause, game over and win.
// Everything is drawn from the shared state, so the screenshots are the real game.
import { FIELD, FONT, PALETTE } from './config.js';
import { countOf, missingCost, recipeList } from './crafting.js';
import { dialAngle, daylight, isNight, temperature } from './weather.js';
import { hintFor, interactTarget, objective } from './player.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

/** The craft menu's clickable rows, in canvas coordinates (for main.js hit-testing). */
export const CRAFT_ROWS = [];

function circle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function ellipse(ctx, x, y, rx, ry) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = FIELD.width;
  canvas.height = FIELD.height;
  // One off-screen canvas for the night overlay, reused every frame.
  const overlay = document.createElement('canvas');
  overlay.width = FIELD.width;
  overlay.height = FIELD.height;
  const octx = overlay.getContext('2d');

  function draw(state, screen, best) {
    ctx.clearRect(0, 0, FIELD.width, FIELD.height);
    if (screen === SCREEN_TITLE) {
      drawTitle(state, best);
      return;
    }
    drawWorld(state);
    drawEntities(state);
    drawLighting(state);
    drawHud(state, screen);
    if (state.craftOpen && (screen === SCREEN_PLAY || screen === SCREEN_PAUSED)) drawCraftMenu(state);
    if (screen === SCREEN_PAUSED) drawPaused();
    if (screen === SCREEN_OVER) drawEnd(state, false, best);
    if (screen === SCREEN_WIN) drawEnd(state, true, best);
  }

  // ------------------------------------------------------------ the island

  function drawWorld(state) {
    const cam = state.camera;
    ctx.save();
    ctx.translate(-cam.x, -cam.y);
    // Sand first: the whole island is a beach, the green interior sits on top.
    ctx.fillStyle = PALETTE.sand;
    ctx.fillRect(cam.x - 20, cam.y - 20, FIELD.width + 40, FIELD.height + 40);
    // Muddy green interior, inset from the rim.
    ctx.fillStyle = PALETTE.grass;
    roundRect(ctx, 70, 70, state.worldW - 140, state.worldH - 140, 90);
    ctx.fill();
    // Darker mangrove patches for texture.
    ctx.fillStyle = PALETTE.grassDark;
    for (let i = 0; i < 26; i++) {
      const x = 140 + ((i * 379) % (state.worldW - 280));
      const y = 140 + ((i * 251) % (state.worldH - 280));
      ellipse(ctx, x, y, 120 + (i % 5) * 22, 80 + (i % 3) * 18);
    }
    // Ponds and channels.
    for (const pond of state.ponds) {
      ctx.fillStyle = PALETTE.waterDeep;
      ellipse(ctx, pond.x, pond.y, pond.rx + 10, pond.ry + 10);
      ctx.fillStyle = PALETTE.water;
      ellipse(ctx, pond.x, pond.y, pond.rx, pond.ry);
      ctx.fillStyle = PALETTE.waterShallow;
      ellipse(ctx, pond.x - pond.rx * 0.2, pond.y - pond.ry * 0.25, pond.rx * 0.55, pond.ry * 0.5);
    }
    // Signal Hill: raised ground in the north-east, with a contour ring.
    ctx.fillStyle = PALETTE.hill;
    circle(ctx, state.hill.x, state.hill.y, state.hill.radius + 26);
    ctx.fillStyle = PALETTE.hillTop;
    circle(ctx, state.hill.x, state.hill.y, state.hill.radius);
    ctx.strokeStyle = 'rgba(60,48,28,0.5)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(state.hill.x, state.hill.y, state.hill.radius - 34, 0, Math.PI * 2);
    ctx.stroke();
    // A small flag marks the hill from afar.
    ctx.strokeStyle = '#5a4632';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(state.hill.x, state.hill.y - 10);
    ctx.lineTo(state.hill.x, state.hill.y - 64);
    ctx.stroke();
    ctx.fillStyle = '#e05a4e';
    ctx.beginPath();
    ctx.moveTo(state.hill.x, state.hill.y - 64);
    ctx.lineTo(state.hill.x + 30, state.hill.y - 54);
    ctx.lineTo(state.hill.x, state.hill.y - 44);
    ctx.closePath();
    ctx.fill();
    // Clouds drift over the island, soft white blobs.
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    for (const cloud of state.weather.clouds) {
      ellipse(ctx, cloud.x, cloud.y, cloud.r, cloud.r * 0.42);
      ellipse(ctx, cloud.x - cloud.r * 0.5, cloud.y + 6, cloud.r * 0.55, cloud.r * 0.3);
      ellipse(ctx, cloud.x + cloud.r * 0.5, cloud.y + 6, cloud.r * 0.55, cloud.r * 0.3);
    }
    ctx.restore();
  }

  function drawEntities(state) {
    const cam = state.camera;
    ctx.save();
    ctx.translate(-cam.x, -cam.y);
    const items = [];
    for (const wood of state.driftwood) items.push({ y: wood.y, draw: () => drawDriftwood(wood) });
    for (const reed of state.reeds) items.push({ y: reed.y, draw: () => drawReed(reed) });
    for (const bush of state.bushes) items.push({ y: bush.y, draw: () => drawBush(bush) });
    for (const rock of state.rocks) items.push({ y: rock.y, draw: () => drawRock(rock) });
    for (const s of state.structures) items.push({ y: s.y, draw: () => drawStructure(state, s) });
    for (const c of state.creatures) items.push({ y: c.y, draw: () => drawCreature(state, c) });
    for (const tree of state.trees) items.push({ y: tree.y, draw: () => drawTree(tree) });
    items.push({ y: state.player.y, draw: () => drawPlayer(state) });
    if (state.boat.active) items.push({ y: state.boat.y, draw: () => drawBoat(state) });
    items.sort((a, b) => a.y - b.y);
    for (const item of items) item.draw();
    // The interact target gets a soft ring so the player can see what E will do.
    const target = interactTarget(state);
    if (target !== null && !state.craftOpen) {
      ctx.strokeStyle = 'rgba(238,245,233,0.85)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.arc(target.x, target.y, 34, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // Rain streaks.
    if (state.weather.rain > 0) {
      ctx.strokeStyle = `rgba(180,210,225,${0.35 * state.weather.rain})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 90; i++) {
        const x = cam.x + ((i * 137) % FIELD.width);
        const y = cam.y + ((i * 211 + state.time.t * 900) % FIELD.height);
        ctx.moveTo(x, y);
        ctx.lineTo(x - 4, y + 16);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawTree(tree) {
    if (tree.hp <= 0) return;
    const sway = Math.sin(tree.sway + tree.hp) * 2;
    const shake = tree.shake > 0 ? Math.sin(tree.shake * 40) * 3 : 0;
    const x = tree.x + shake;
    const s = tree.size;
    // Prop roots: the mangrove's stilt legs.
    ctx.strokeStyle = PALETTE.root;
    ctx.lineWidth = 5 * s;
    for (const leg of [-1, -0.4, 0.4, 1]) {
      ctx.beginPath();
      ctx.moveTo(x, tree.y);
      ctx.lineTo(x + leg * 14 * s, tree.y + 16 * s);
      ctx.stroke();
    }
    // Trunk.
    ctx.strokeStyle = PALETTE.trunk;
    ctx.lineWidth = 9 * s;
    ctx.beginPath();
    ctx.moveTo(x, tree.y + 12 * s);
    ctx.lineTo(x + sway, tree.y - 26 * s);
    ctx.stroke();
    // Canopy: three overlapping leaf blobs.
    ctx.fillStyle = PALETTE.leafDark;
    circle(ctx, x + sway - 16 * s, tree.y - 34 * s, 20 * s);
    circle(ctx, x + sway + 16 * s, tree.y - 34 * s, 20 * s);
    ctx.fillStyle = PALETTE.leaf;
    circle(ctx, x + sway, tree.y - 44 * s, 24 * s);
    ctx.fillStyle = PALETTE.leafLight;
    circle(ctx, x + sway - 8 * s, tree.y - 50 * s, 12 * s);
    // A felled tree's stump shows how much is left.
    if (tree.hp < 3) {
      ctx.fillStyle = PALETTE.text;
      ctx.font = 'bold 13px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillText('x'.repeat(tree.hp), x, tree.y - 62 * s);
    }
  }

  function drawRock(rock) {
    if (rock.hp <= 0) return;
    ctx.fillStyle = PALETTE.rockDark;
    ellipse(ctx, rock.x + 3, rock.y + 4, rock.r, rock.r * 0.7);
    ctx.fillStyle = PALETTE.rock;
    ellipse(ctx, rock.x, rock.y, rock.r, rock.r * 0.72);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ellipse(ctx, rock.x - rock.r * 0.3, rock.y - rock.r * 0.3, rock.r * 0.4, rock.r * 0.25);
  }

  function drawBush(bush) {
    ctx.fillStyle = PALETTE.leafDark;
    circle(ctx, bush.x - 12, bush.y - 6, 14);
    circle(ctx, bush.x + 12, bush.y - 6, 14);
    ctx.fillStyle = PALETTE.leaf;
    circle(ctx, bush.x, bush.y - 10, 17);
    if (bush.berries > 0) {
      ctx.fillStyle = PALETTE.berry;
      for (let i = 0; i < bush.berries; i++) {
        circle(ctx, bush.x - 10 + i * 10, bush.y - 16 + (i % 2) * 8, 4);
      }
    }
  }

  function drawReed(reed) {
    ctx.strokeStyle = PALETTE.reed;
    ctx.lineWidth = 3;
    for (const off of [-6, 0, 6]) {
      ctx.beginPath();
      ctx.moveTo(reed.x + off, reed.y);
      ctx.quadraticCurveTo(reed.x + off + reed.lean * 20, reed.y - 20, reed.x + off + reed.lean * 30, reed.y - 34);
      ctx.stroke();
    }
  }

  function drawDriftwood(wood) {
    ctx.save();
    ctx.translate(wood.x, wood.y);
    ctx.rotate(wood.angle);
    ctx.strokeStyle = PALETTE.trunkDark;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(-22, 0);
    ctx.quadraticCurveTo(0, -6, 22, 2);
    ctx.stroke();
    ctx.strokeStyle = PALETTE.trunk;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-14, -2);
    ctx.lineTo(10, -4);
    ctx.stroke();
    ctx.restore();
  }

  function drawStructure(state, s) {
    if (s.kind === 'campfire' || s.kind === 'signal') {
      const big = s.kind === 'signal';
      const r = big ? 26 : 18;
      // Stone ring.
      ctx.fillStyle = PALETTE.rock;
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        circle(ctx, s.x + Math.cos(a) * r, s.y + Math.sin(a) * r * 0.6, big ? 7 : 5);
      }
      // Crossed logs.
      ctx.strokeStyle = PALETTE.trunkDark;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(s.x - 12, s.y - 4);
      ctx.lineTo(s.x + 12, s.y + 4);
      ctx.moveTo(s.x + 12, s.y - 4);
      ctx.lineTo(s.x - 12, s.y + 4);
      ctx.stroke();
      if (s.lit) {
        s.flicker += 0.12;
        const fl = 1 + Math.sin(s.flicker * 3) * 0.15 + Math.sin(s.flicker * 7) * 0.08;
        ctx.fillStyle = PALETTE.fire;
        ellipse(ctx, s.x, s.y - 8, (big ? 16 : 11) * fl, (big ? 26 : 18) * fl);
        ctx.fillStyle = PALETTE.fireCore;
        ellipse(ctx, s.x, s.y - 6, (big ? 9 : 6) * fl, (big ? 15 : 10) * fl);
        // Smoke rising.
        ctx.fillStyle = 'rgba(184,196,196,0.5)';
        for (let i = 0; i < 3; i++) {
          const sy = s.y - 30 - i * 18 - ((s.flicker * 20 + i * 40) % 40);
          circle(ctx, s.x + Math.sin(s.flicker + i * 2) * 8, sy, 5 + i * 2);
        }
      }
      return;
    }
    // Lean-to shelter: two poles and a leaf roof.
    ctx.strokeStyle = PALETTE.trunkDark;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(s.x - 26, s.y + 8);
    ctx.lineTo(s.x - 20, s.y - 26);
    ctx.moveTo(s.x + 26, s.y + 8);
    ctx.lineTo(s.x + 20, s.y - 26);
    ctx.stroke();
    ctx.fillStyle = PALETTE.leaf;
    ctx.beginPath();
    ctx.moveTo(s.x - 32, s.y - 22);
    ctx.lineTo(s.x + 32, s.y - 22);
    ctx.lineTo(s.x + 20, s.y - 44);
    ctx.lineTo(s.x - 20, s.y - 44);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.leafLight;
    ctx.beginPath();
    ctx.moveTo(s.x - 20, s.y - 44);
    ctx.lineTo(s.x + 20, s.y - 44);
    ctx.lineTo(s.x, s.y - 56);
    ctx.closePath();
    ctx.fill();
  }

  function drawCreature(state, c) {
    if (c.kind === 'crab') {
      const bob = Math.sin(c.phase) * 2;
      ctx.fillStyle = PALETTE.crab;
      ellipse(ctx, c.x, c.y + bob, 16, 11);
      // Claws.
      circle(ctx, c.x - 18 * c.facing, c.y - 4 + bob, 6);
      circle(ctx, c.x + 18 * c.facing, c.y - 4 + bob, 6);
      ctx.fillStyle = '#8a3d28';
      circle(ctx, c.x - 18 * c.facing, c.y - 6 + bob, 2.5);
      circle(ctx, c.x + 18 * c.facing, c.y - 6 + bob, 2.5);
      // Eyes on stalks.
      ctx.strokeStyle = PALETTE.crab;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(c.x - 5, c.y - 8 + bob);
      ctx.lineTo(c.x - 5, c.y - 14 + bob);
      ctx.moveTo(c.x + 5, c.y - 8 + bob);
      ctx.lineTo(c.x + 5, c.y - 14 + bob);
      ctx.stroke();
      ctx.fillStyle = '#1c1c1c';
      circle(ctx, c.x - 5, c.y - 15 + bob, 2);
      circle(ctx, c.x + 5, c.y - 15 + bob, 2);
      // Legs scuttling.
      ctx.strokeStyle = '#8a3d28';
      ctx.lineWidth = 2;
      for (const side of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          const lx = c.x + side * (8 + i * 4);
          ctx.beginPath();
          ctx.moveTo(lx, c.y + 4);
          ctx.lineTo(lx + side * 5, c.y + 10 + Math.sin(c.phase + i) * 2);
          ctx.stroke();
        }
      }
      return;
    }
    // Crocodile: a long body, a snout full of teeth, a ridged tail.
    const wiggle = Math.sin(c.phase) * 3;
    ctx.fillStyle = PALETTE.croc;
    ellipse(ctx, c.x, c.y, 34, 13);
    // Tail.
    ctx.beginPath();
    ctx.moveTo(c.x - 30 * c.facing, c.y - 4);
    ctx.quadraticCurveTo(c.x - 58 * c.facing, c.y + wiggle, c.x - 72 * c.facing, c.y + wiggle * 1.5);
    ctx.quadraticCurveTo(c.x - 56 * c.facing, c.y + 8, c.x - 30 * c.facing, c.y + 6);
    ctx.closePath();
    ctx.fill();
    // Snout.
    ellipse(ctx, c.x + 34 * c.facing, c.y + 1, 20, 8);
    ctx.fillStyle = '#e8e8d8';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(c.x + (24 + i * 5) * c.facing, c.y + 6);
      ctx.lineTo(c.x + (26 + i * 5) * c.facing, c.y + 11);
      ctx.lineTo(c.x + (28 + i * 5) * c.facing, c.y + 6);
      ctx.closePath();
      ctx.fill();
    }
    // Back ridges.
    ctx.fillStyle = PALETTE.crocBelly;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(c.x - 18 + i * 12, c.y - 11);
      ctx.lineTo(c.x - 13 + i * 12, c.y - 18);
      ctx.lineTo(c.x - 8 + i * 12, c.y - 11);
      ctx.closePath();
      ctx.fill();
    }
    // Eyes: glowing at night, plain by day.
    const night = isNight(state);
    ctx.fillStyle = night ? '#ffe08a' : '#1c1c1c';
    circle(ctx, c.x + 26 * c.facing, c.y - 8, night ? 3.5 : 2.5);
    circle(ctx, c.x + 16 * c.facing, c.y - 9, night ? 3.5 : 2.5);
    if (c.state === 'lurk') {
      ctx.fillStyle = 'rgba(30,127,134,0.35)';
      ellipse(ctx, c.x, c.y + 4, 46, 16);
    }
  }

  function drawPlayer(state) {
    const p = state.player;
    const bob = p.walking ? Math.sin(p.walkPhase) * 2 : 0;
    const blink = p.hurtTimer > 0 && Math.floor(p.hurtTimer * 12) % 2 === 0;
    ctx.save();
    if (blink) ctx.globalAlpha = 0.45;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ellipse(ctx, p.x, p.y + 14, 14, 5);
    // Legs.
    ctx.strokeStyle = '#3a2e22';
    ctx.lineWidth = 5;
    const legSwing = p.walking ? Math.sin(p.walkPhase) * 5 : 0;
    ctx.beginPath();
    ctx.moveTo(p.x - 4, p.y + 4);
    ctx.lineTo(p.x - 4 + legSwing, p.y + 14);
    ctx.moveTo(p.x + 4, p.y + 4);
    ctx.lineTo(p.x + 4 - legSwing, p.y + 14);
    ctx.stroke();
    // Body.
    ctx.fillStyle = PALETTE.playerShirt;
    roundRect(ctx, p.x - 10, p.y - 12, 20, 20, 6);
    ctx.fill();
    // Arms; one holds the torch or spear when equipped.
    ctx.strokeStyle = PALETTE.playerShirt;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(p.x - 9, p.y - 6);
    ctx.lineTo(p.x - 14, p.y + 2);
    ctx.moveTo(p.x + 9, p.y - 6);
    ctx.lineTo(p.x + 14 * p.facing, p.y + 2);
    ctx.stroke();
    if (p.torchLit) {
      ctx.strokeStyle = '#6b4a2f';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(p.x + 14 * p.facing, p.y + 2);
      ctx.lineTo(p.x + 18 * p.facing, p.y - 10);
      ctx.stroke();
      ctx.fillStyle = PALETTE.fire;
      circle(ctx, p.x + 18 * p.facing, p.y - 14, 6);
      ctx.fillStyle = PALETTE.fireCore;
      circle(ctx, p.x + 18 * p.facing, p.y - 14, 3);
    } else if (state.tools.spear) {
      ctx.strokeStyle = '#8a6a42';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(p.x + 12 * p.facing, p.y + 10);
      ctx.lineTo(p.x + 22 * p.facing, p.y - 16);
      ctx.stroke();
      ctx.fillStyle = '#c8c8c8';
      ctx.beginPath();
      ctx.moveTo(p.x + 22 * p.facing, p.y - 16);
      ctx.lineTo(p.x + 27 * p.facing, p.y - 8);
      ctx.lineTo(p.x + 19 * p.facing, p.y - 9);
      ctx.closePath();
      ctx.fill();
    }
    // Head and sun hat.
    ctx.fillStyle = '#e8b98a';
    circle(ctx, p.x, p.y - 18, 9);
    ctx.fillStyle = PALETTE.player;
    ellipse(ctx, p.x, p.y - 24, 13, 4);
    ctx.fillStyle = PALETTE.player;
    circle(ctx, p.x, p.y - 26, 7);
    // Spear swing arc.
    if (p.swingTimer > 0) {
      const a = 1 - p.swingTimer / 0.32;
      ctx.strokeStyle = 'rgba(238,245,233,0.8)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 52, p.facing === 1 ? -1.2 + a * 1.6 : Math.PI - 1.2 + a * 1.6, p.facing === 1 ? -0.4 + a * 1.6 : Math.PI - 0.4 + a * 1.6);
      ctx.stroke();
    }
    // Fishing line.
    if (p.fishing) {
      ctx.strokeStyle = 'rgba(238,245,233,0.7)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(p.x + 20 * p.facing, p.y - 12);
      ctx.lineTo(p.x + 52 * p.facing, p.y + 6 + Math.sin(p.fishTimer * 6) * 2);
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = '12px ' + FONT;
      ctx.textAlign = 'center';
      ctx.fillText('...', p.x + 52 * p.facing, p.y - 4);
    }
    ctx.restore();
  }

  function drawBoat(state) {
    const b = state.boat;
    const bob = Math.sin(state.time.t * 2) * 3;
    ctx.save();
    ctx.translate(b.x, b.y + bob);
    // Hull.
    ctx.fillStyle = PALETTE.boat;
    ctx.beginPath();
    ctx.moveTo(-44, 0);
    ctx.lineTo(44, 0);
    ctx.lineTo(34, 14);
    ctx.lineTo(-34, 14);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#b8a888';
    ctx.fillRect(-44, -2, 88, 4);
    // Mast and sail.
    ctx.strokeStyle = '#6b4a2f';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -52);
    ctx.stroke();
    ctx.fillStyle = '#f2ead2';
    ctx.beginPath();
    ctx.moveTo(0, -50);
    ctx.lineTo(0, -8);
    ctx.lineTo(34, -8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#e05a4e';
    ctx.beginPath();
    ctx.moveTo(0, -52);
    ctx.lineTo(18, -47);
    ctx.lineTo(0, -42);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // ------------------------------------------------------------ night light

  function drawLighting(state) {
    const light = daylight(state);
    const darkness = (1 - light) * 0.62 + (state.weather.rain > 0 ? 0.08 : 0);
    if (darkness <= 0.01 && state.weather.fog <= 0.01) return;
    octx.globalCompositeOperation = 'source-over';
    octx.clearRect(0, 0, FIELD.width, FIELD.height);
    octx.fillStyle = `rgba(6,13,36,${Math.min(0.78, darkness)})`;
    octx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Cut warm holes of light around fires, the torch and the player.
    octx.globalCompositeOperation = 'destination-out';
    const holes = [];
    for (const s of state.structures) {
      if ((s.kind === 'campfire' || s.kind === 'signal') && s.lit) {
        holes.push({ x: s.x - state.camera.x, y: s.y - state.camera.y, r: s.kind === 'signal' ? 260 : 170 });
      }
    }
    if (state.player.torchLit) holes.push({ x: state.player.x - state.camera.x, y: state.player.y - state.camera.y, r: 130 });
    holes.push({ x: state.player.x - state.camera.x, y: state.player.y - state.camera.y, r: 70 });
    for (const h of holes) {
      const grad = octx.createRadialGradient(h.x, h.y, 10, h.x, h.y, h.r);
      grad.addColorStop(0, 'rgba(0,0,0,0.95)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      octx.fillStyle = grad;
      octx.beginPath();
      octx.arc(h.x, h.y, h.r, 0, Math.PI * 2);
      octx.fill();
    }
    ctx.drawImage(overlay, 0, 0);
    // Dawn fog: a soft pale wash.
    if (state.weather.fog > 0.01) {
      ctx.fillStyle = `rgba(210,225,220,${state.weather.fog * 0.45})`;
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    }
  }

  // ------------------------------------------------------------ HUD

  function bar(x, y, w, h, frac, color, label) {
    ctx.fillStyle = PALETTE.barBg;
    roundRect(ctx, x, y, w, h, 5);
    ctx.fill();
    if (frac > 0) {
      ctx.fillStyle = color;
      roundRect(ctx, x + 2, y + 2, Math.max(6, (w - 4) * frac), h - 4, 4);
      ctx.fill();
    }
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 12px ' + FONT;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + 6, y + h / 2 + 0.5);
    ctx.textAlign = 'right';
    ctx.fillText(`${Math.round(frac * 100)}`, x + w - 6, y + h / 2 + 0.5);
    ctx.textAlign = 'left';
  }

  function drawHud(state, screen) {
    const p = state.player;
    // Top-left panel: the three stats.
    ctx.fillStyle = 'rgba(18,41,31,0.82)';
    roundRect(ctx, 14, 14, 250, 108, 10);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1.5;
    roundRect(ctx, 14, 14, 250, 108, 10);
    ctx.stroke();
    bar(26, 26, 226, 20, p.hp / 100, PALETTE.health, 'Health');
    bar(26, 54, 226, 20, p.hunger / 100, PALETTE.hunger, 'Hunger');
    bar(26, 82, 226, 20, p.warmth / 100, PALETTE.warmth, 'Warmth');
    // Top-right: day counter and the sun/moon dial.
    ctx.fillStyle = 'rgba(18,41,31,0.82)';
    roundRect(ctx, FIELD.width - 218, 14, 204, 108, 10);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    roundRect(ctx, FIELD.width - 218, 14, 204, 108, 10);
    ctx.stroke();
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 20px ' + FONT;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(`Day ${state.time.day} / ${5}`, FIELD.width - 204, 42);
    ctx.font = '13px ' + FONT;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(isNight(state) ? 'Night' : state.time.t < 78 ? 'Daytime' : 'Dusk', FIELD.width - 204, 62);
    ctx.fillText(`${temperature(state)}°C${state.weather.rain > 0 ? ' · rain' : ''}`, FIELD.width - 204, 80);
    // The dial: a circle, the sun by day and the moon by night.
    const cx = FIELD.width - 52;
    const cy = 78;
    ctx.strokeStyle = PALETTE.muted;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 24, 0, Math.PI * 2);
    ctx.stroke();
    const a = dialAngle(state);
    const ox = cx + Math.cos(a) * 24;
    const oy = cy + Math.sin(a) * 24;
    if (!isNight(state)) {
      ctx.fillStyle = '#ffd76a';
      circle(ctx, ox, oy, 8);
      ctx.strokeStyle = '#ffd76a';
      ctx.lineWidth = 2;
      for (let i = 0; i < 8; i++) {
        const ra = (i / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(ox + Math.cos(ra) * 10, oy + Math.sin(ra) * 10);
        ctx.lineTo(ox + Math.cos(ra) * 13, oy + Math.sin(ra) * 13);
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = '#e8ecf5';
      circle(ctx, ox, oy, 7);
      ctx.fillStyle = 'rgba(6,13,36,0.8)';
      circle(ctx, ox + 3, oy - 2, 6);
    }
    // Objective line, top centre.
    ctx.fillStyle = 'rgba(18,41,31,0.82)';
    const obj = objective(state);
    ctx.font = 'bold 15px ' + FONT;
    const ow = ctx.measureText(obj).width + 28;
    roundRect(ctx, (FIELD.width - ow) / 2, 14, ow, 32, 9);
    ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.textAlign = 'center';
    ctx.fillText(obj, FIELD.width / 2, 35);
    ctx.textAlign = 'left';
    // Message toast.
    if (state.messageTimer > 0 && state.message) {
      ctx.font = '14px ' + FONT;
      const mw = Math.min(760, ctx.measureText(state.message).width + 28);
      ctx.fillStyle = 'rgba(18,41,31,0.85)';
      roundRect(ctx, (FIELD.width - mw) / 2, 56, mw, 30, 9);
      ctx.fill();
      ctx.fillStyle = '#ffe08a';
      ctx.textAlign = 'center';
      ctx.fillText(state.message, FIELD.width / 2, 76);
      ctx.textAlign = 'left';
    }
    // Bottom-left: inventory counts.
    const items = [
      ['wood', 'Wood'], ['stone', 'Stone'], ['fiber', 'Fiber'],
      ['berry', 'Berries'], ['fish', 'Fish'], ['crabmeat', 'Crab meat'], ['bandage', 'Bandage'],
    ];
    ctx.fillStyle = 'rgba(18,41,31,0.82)';
    roundRect(ctx, 14, FIELD.height - 52, 470, 38, 9);
    ctx.fill();
    ctx.font = '13px ' + FONT;
    ctx.fillStyle = PALETTE.text;
    let ix = 26;
    for (const [id, label] of items) {
      const n = countOf(state, id);
      ctx.fillStyle = n > 0 ? PALETTE.text : PALETTE.muted;
      ctx.fillText(`${label} ${n}`, ix, FIELD.height - 28);
      ix += ctx.measureText(`${label} ${n}`).width + 18;
    }
    // Bottom-right: hotbar.
    const slots = [
      { key: '1', label: 'Axe', have: state.tools.axe },
      { key: '2', label: 'Torch', have: state.tools.torch, on: p.torchLit },
      { key: '3', label: 'Spear', have: state.tools.spear },
      { key: '4', label: `Eat (${(state.inv.berry ?? 0) + (state.inv.fish ?? 0) + (state.inv.crabmeat ?? 0)})`, have: true },
      { key: '5', label: `Bandage ${countOf(state, 'bandage')}`, have: countOf(state, 'bandage') > 0 },
    ];
    let hx = FIELD.width - 14;
    for (let i = slots.length - 1; i >= 0; i--) {
      const slot = slots[i];
      const w = ctx.measureText(slot.label).width + 34;
      hx -= w + 8;
      ctx.fillStyle = slot.on ? 'rgba(255,179,71,0.9)' : 'rgba(18,41,31,0.85)';
      roundRect(ctx, hx, FIELD.height - 52, w, 38, 9);
      ctx.fill();
      ctx.strokeStyle = slot.have ? PALETTE.panelEdge : 'rgba(120,130,120,0.5)';
      ctx.lineWidth = 1.5;
      roundRect(ctx, hx, FIELD.height - 52, w, 38, 9);
      ctx.stroke();
      ctx.fillStyle = slot.on ? '#1c2f26' : (slot.have ? PALETTE.text : PALETTE.muted);
      ctx.font = 'bold 13px ' + FONT;
      ctx.fillText(`${slot.key} ${slot.label}`, hx + 10, FIELD.height - 28);
    }
    // Hint line, above the inventory.
    ctx.font = '13px ' + FONT;
    ctx.fillStyle = 'rgba(238,245,233,0.75)';
    ctx.textAlign = 'center';
    ctx.fillText(hintFor(state), FIELD.width / 2, FIELD.height - 62);
    ctx.textAlign = 'left';
    if (screen === SCREEN_PLAY) {
      ctx.fillStyle = 'rgba(238,245,233,0.55)';
      ctx.font = '12px ' + FONT;
      ctx.fillText('C craft · P pause · M mute', 14, FIELD.height - 62);
    }
  }

  function drawCraftMenu(state) {
    CRAFT_ROWS.length = 0;
    ctx.fillStyle = 'rgba(6,13,20,0.6)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    const w = 560;
    const h = 520;
    const x = (FIELD.width - w) / 2;
    const y = (FIELD.height - h) / 2;
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, x, y, w, h, 14);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    roundRect(ctx, x, y, w, h, 14);
    ctx.stroke();
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 22px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText('Crafting', FIELD.width / 2, y + 38);
    ctx.font = '13px ' + FONT;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Click a recipe or press its number key · C to close', FIELD.width / 2, y + 60);
    ctx.textAlign = 'left';
    const recipes = recipeList();
    let ry = y + 84;
    recipes.forEach((recipe, index) => {
      const affordable = missingCost(state, recipe).length === 0;
      const owned = recipe.kind === 'tool' && state.tools[recipe.id];
      const rowH = 52;
      ctx.fillStyle = affordable && !owned ? 'rgba(44,90,68,0.55)' : 'rgba(28,47,38,0.55)';
      roundRect(ctx, x + 20, ry, w - 40, rowH, 9);
      ctx.fill();
      ctx.fillStyle = owned ? PALETTE.muted : affordable ? PALETTE.text : 'rgba(238,245,233,0.55)';
      ctx.font = 'bold 16px ' + FONT;
      ctx.fillText(`${index + 1}. ${recipe.name}${owned ? ' — owned' : ''}`, x + 34, ry + 21);
      ctx.font = '12px ' + FONT;
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText(recipe.desc, x + 34, ry + 40);
      const cost = Object.entries(recipe.cost).map(([id, n]) => `${id} ${n}`).join(' · ');
      ctx.fillStyle = affordable ? '#ffe08a' : '#e05a4e';
      ctx.font = 'bold 13px ' + FONT;
      ctx.textAlign = 'right';
      ctx.fillText(cost, x + w - 34, ry + 21);
      ctx.textAlign = 'left';
      CRAFT_ROWS.push({ id: recipe.id, x: x + 20, y: ry, w: w - 40, h: rowH });
      ry += rowH + 8;
    });
  }

  // ------------------------------------------------------------ screens

  function drawTitle(state, best) {
    // A mangrove backdrop: the island at dawn, painted once per frame.
    const fake = { ...state, camera: { x: state.worldW / 2 - 640, y: state.worldH - 720 }, time: { day: 1, t: 6 } };
    drawWorld(fake);
    ctx.fillStyle = 'rgba(6,20,16,0.55)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 64px ' + FONT;
    ctx.fillText('TIDEWOOD', FIELD.width / 2, 190);
    ctx.font = 'bold 26px ' + FONT;
    ctx.fillStyle = '#8fd0a8';
    ctx.fillText('Survive the Mangrove', FIELD.width / 2, 232);
    ctx.font = '16px ' + FONT;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText('Five days in a mangrove island. Gather, craft, keep the fire lit —', FIELD.width / 2, 292);
    ctx.fillText('and light the Signal Fire on the hill when Day 5 comes.', FIELD.width / 2, 316);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '15px ' + FONT;
    ctx.fillText('WASD / arrows — move      E — gather & use      Space — attack', FIELD.width / 2, 372);
    ctx.fillText('C — crafting      1–5 — hotbar      P — pause      M — mute', FIELD.width / 2, 398);
    if (best > 0) {
      ctx.fillStyle = '#ffe08a';
      ctx.font = 'bold 16px ' + FONT;
      ctx.fillText(`Best: ${best} day${best === 1 ? '' : 's'} survived`, FIELD.width / 2, 448);
    }
    ctx.fillStyle = PALETTE.fire;
    roundRect(ctx, FIELD.width / 2 - 130, 500, 260, 54, 12);
    ctx.fill();
    ctx.fillStyle = '#1c2f26';
    ctx.font = 'bold 20px ' + FONT;
    ctx.fillText('Press Enter to play', FIELD.width / 2, 535);
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '13px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText('Beware the mud crabs by day — and the crocodile after dark.', FIELD.width / 2, 610);
    ctx.textAlign = 'left';
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(6,13,20,0.65)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 44px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText('Paused', FIELD.width / 2, FIELD.height / 2 - 10);
    ctx.font = '16px ' + FONT;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Press P or Esc to keep surviving', FIELD.width / 2, FIELD.height / 2 + 26);
    ctx.textAlign = 'left';
  }

  function drawEnd(state, won, best) {
    ctx.fillStyle = won ? 'rgba(10,40,24,0.72)' : 'rgba(30,10,8,0.72)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 52px ' + FONT;
    ctx.fillText(won ? 'RESCUED!' : 'The mangrove wins…', FIELD.width / 2, 250);
    ctx.font = '20px ' + FONT;
    ctx.fillStyle = '#ffe08a';
    if (won) {
      ctx.fillText(`You survived ${state.time.day} days on Tidewood. The boat carried you home.`, FIELD.width / 2, 310);
    } else {
      ctx.fillText(`You survived ${Math.max(1, state.time.day)} day${state.time.day === 1 ? '' : 's'} before the mangrove took you.`, FIELD.width / 2, 310);
    }
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '16px ' + FONT;
    ctx.fillText(`Chopped ${state.stats.chopped} · gathered ${state.stats.gathered} · crafted ${state.stats.crafted} · fish ${state.stats.fishCaught} · creatures beaten ${state.stats.kills}`, FIELD.width / 2, 350);
    if (best > 0) {
      ctx.fillStyle = PALETTE.text;
      ctx.fillText(`Best: ${best} day${best === 1 ? '' : 's'} survived`, FIELD.width / 2, 382);
    }
    ctx.fillStyle = PALETTE.fire;
    roundRect(ctx, FIELD.width / 2 - 130, 430, 260, 54, 12);
    ctx.fill();
    ctx.fillStyle = '#1c2f26';
    ctx.font = 'bold 20px ' + FONT;
    ctx.fillText('Press Enter to try again', FIELD.width / 2, 465);
    ctx.textAlign = 'left';
  }

  return { draw };
}
