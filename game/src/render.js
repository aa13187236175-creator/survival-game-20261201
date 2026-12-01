// Emberwood's painter: one canvas, a camera that follows the player, a ground of
// seeded tiles, hand-drawn trees, rocks and wolves, a day/night light layer, rain,
// and a HUD in the same wood-and-ember art as the world.
import { DAY_LENGTH, RECIPES, VIEW, WORLD } from './config.js';
import { hash2 } from './random.js';
import { lightLevel, phaseName } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

/** How close the camera sits: the world reads bigger and denser on screen. */
const ZOOM = 1.3;

const TAU = Math.PI * 2;
const TILE = 64;

function lerp(a, b, t) { return a + (b - a) * t; }
function mixColor(c1, c2, t) {
  return [Math.round(lerp(c1[0], c2[0], t)), Math.round(lerp(c1[1], c2[1], t)), Math.round(lerp(c1[2], c2[2], t))];
}
function css(c, a = 1) { return `rgba(${c[0]},${c[1]},${c[2]},${a})`; }
function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas) {
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  const ctx = canvas.getContext('2d');
  const lightCanvas = document.createElement('canvas');
  lightCanvas.width = VIEW.width;
  lightCanvas.height = VIEW.height;
  const lctx = lightCanvas.getContext('2d');

  function drawGround(cam, light, t) {
    const day = [74, 122, 62];
    const night = [22, 34, 44];
    const base = mixColor(day, night, 1 - light);
    ctx.fillStyle = css(base);
    ctx.fillRect(0, 0, cam.w + 2, cam.h + 2);
    const x0 = Math.max(0, Math.floor(cam.x / TILE));
    const y0 = Math.max(0, Math.floor(cam.y / TILE));
    const x1 = Math.min(Math.ceil(WORLD.width / TILE), Math.ceil((cam.x + cam.w) / TILE));
    const y1 = Math.min(Math.ceil(WORLD.height / TILE), Math.ceil((cam.y + cam.h) / TILE));
    for (let ty = y0; ty < y1; ty += 1) {
      for (let tx = x0; tx < x1; tx += 1) {
        const h = hash2(tx, ty);
        if (h < 0.72) continue;
        const shade = mixColor([96, 146, 74], [30, 44, 54], 1 - light);
        ctx.fillStyle = css(shade, 0.14 + h * 0.18);
        const px = tx * TILE - cam.x + h * 20;
        const py = ty * TILE - cam.y + ((h * 7919) % 1) * 20;
        ctx.beginPath();
        ctx.ellipse(px, py, 10 + h * 14, 7 + h * 8, 0, 0, TAU);
        ctx.fill();
        if (h > 0.93) { // a wildflower
          ctx.fillStyle = css(mixColor([232, 190, 90], [120, 110, 140], 1 - light), 0.9);
          ctx.beginPath();
          ctx.arc(px + 8, py - 4, 3, 0, TAU);
          ctx.fill();
        }
      }
    }
    // World edge: the Hollow's treeline hems the clearing in.
    ctx.strokeStyle = css(mixColor([46, 84, 44], [14, 22, 30], 1 - light), 0.9);
    ctx.lineWidth = 10;
    ctx.strokeRect(5 - cam.x, 5 - cam.y, WORLD.width - 10, WORLD.height - 10);
  }

  function drawTree(r, cam, light) {
    const x = r.x - cam.x;
    const y = r.y - cam.y;
    const sway = Math.sin(r.bob) * 2;
    ctx.fillStyle = css(mixColor([96, 64, 40], [30, 26, 34], 1 - light));
    ctx.fillRect(x - 4, y - 6, 8, 22);
    const greens = [[52, 110, 58], [40, 96, 50], [62, 124, 66]];
    for (let i = 0; i < 3; i += 1) {
      const w = 34 - i * 9;
      const top = y - 58 + i * 16;
      ctx.fillStyle = css(mixColor(greens[i], [18, 30, 38], 1 - light));
      ctx.beginPath();
      ctx.moveTo(x + sway * (i + 1) * 0.3, top);
      ctx.lineTo(x - w / 2, top + 26);
      ctx.lineTo(x + w / 2, top + 26);
      ctx.closePath();
      ctx.fill();
    }
    if (r.hp < r.maxHp) drawHpBar(x, y - 66, 30, r.hp / r.maxHp);
  }

  function drawRock(r, cam, light) {
    const x = r.x - cam.x;
    const y = r.y - cam.y;
    ctx.fillStyle = css(mixColor([128, 128, 134], [52, 56, 68], 1 - light));
    ctx.beginPath();
    ctx.moveTo(x - 20, y + 8);
    ctx.lineTo(x - 14, y - 14);
    ctx.lineTo(x + 4, y - 20);
    ctx.lineTo(x + 20, y - 6);
    ctx.lineTo(x + 16, y + 10);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = css(mixColor([168, 168, 174], [80, 84, 96], 1 - light), 0.7);
    ctx.beginPath();
    ctx.moveTo(x - 14, y - 14);
    ctx.lineTo(x + 4, y - 20);
    ctx.lineTo(x + 10, y - 8);
    ctx.lineTo(x - 6, y - 2);
    ctx.closePath();
    ctx.fill();
    if (r.hp < r.maxHp) drawHpBar(x, y - 28, 30, r.hp / r.maxHp);
  }

  function drawBush(r, cam, light, t) {
    const x = r.x - cam.x;
    const y = r.y - cam.y;
    ctx.fillStyle = css(mixColor([58, 116, 52], [20, 34, 40], 1 - light));
    ctx.beginPath();
    ctx.arc(x - 10, y, 13, 0, TAU);
    ctx.arc(x + 10, y, 13, 0, TAU);
    ctx.arc(x, y - 8, 14, 0, TAU);
    ctx.fill();
    if (r.hp > 0) {
      ctx.fillStyle = css(mixColor([214, 74, 74], [140, 60, 70], 1 - light));
      for (let i = 0; i < 5; i += 1) {
        const a = r.bob + i * 1.256;
        ctx.beginPath();
        ctx.arc(x + Math.cos(a) * 11, y - 4 + Math.sin(a) * 8, 3.4, 0, TAU);
        ctx.fill();
      }
    }
  }

  function drawGrass(r, cam, light, t) {
    const x = r.x - cam.x;
    const y = r.y - cam.y;
    ctx.strokeStyle = css(mixColor([196, 178, 92], [110, 110, 90], 1 - light));
    ctx.lineWidth = 2.5;
    for (let i = -2; i <= 2; i += 1) {
      const sway = Math.sin(t * 1.4 + r.bob + i) * 3;
      ctx.beginPath();
      ctx.moveTo(x + i * 5, y + 6);
      ctx.quadraticCurveTo(x + i * 5 + sway, y - 6, x + i * 6 + sway * 1.6, y - 14 - Math.abs(i));
      ctx.stroke();
    }
  }

  function drawHpBar(x, y, w, frac) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(x - w / 2, y, w, 5);
    ctx.fillStyle = frac > 0.5 ? '#e8b45a' : '#d95f4b';
    ctx.fillRect(x - w / 2, y, w * frac, 5);
  }

  function drawCampfire(s, cam, light, t) {
    const x = s.x - cam.x;
    const y = s.y - cam.y;
    ctx.fillStyle = css(mixColor([120, 96, 70], [40, 36, 40], 1 - light));
    ctx.beginPath();
    ctx.ellipse(x, y + 8, 26, 10, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = css(mixColor([96, 70, 44], [30, 26, 30], 1 - light));
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x - 16, y + 4); ctx.lineTo(x + 16, y + 12);
    ctx.moveTo(x + 16, y + 4); ctx.lineTo(x - 16, y + 12);
    ctx.stroke();
    const flick = 0.75 + Math.sin(t * 9 + s.x) * 0.15 + Math.sin(t * 23) * 0.1;
    for (const [r, c] of [[16, [232, 122, 40]], [10, [244, 178, 66]], [5, [250, 226, 130]]]) {
      ctx.fillStyle = css(c, 0.92);
      ctx.beginPath();
      ctx.moveTo(x, y + 8 - r * 1.7 * flick);
      ctx.quadraticCurveTo(x + r * 0.8, y - r * 0.4, x, y + 8);
      ctx.quadraticCurveTo(x - r * 0.8, y - r * 0.4, x, y + 8 - r * 1.7 * flick);
      ctx.fill();
    }
  }

  function drawWall(s, cam, light) {
    const x = s.x - cam.x;
    const y = s.y - cam.y;
    ctx.fillStyle = css(mixColor([122, 84, 52], [44, 38, 44], 1 - light));
    rr(ctx, x - 22, y - 20, 44, 40, 6);
    ctx.fill();
    ctx.strokeStyle = css(mixColor([90, 60, 36], [28, 24, 30], 1 - light));
    ctx.lineWidth = 2;
    for (let i = -1; i <= 1; i += 1) {
      ctx.beginPath();
      ctx.moveTo(x + i * 14, y - 20);
      ctx.lineTo(x + i * 14, y + 20);
      ctx.stroke();
    }
    ctx.fillStyle = css(mixColor([70, 46, 28], [22, 20, 24], 1 - light));
    ctx.beginPath();
    ctx.moveTo(x - 22, y - 20); ctx.lineTo(x + 22, y - 20); ctx.lineTo(x + 22, y - 12); ctx.lineTo(x - 22, y - 12);
    ctx.closePath();
    ctx.fill();
  }

  function drawWolf(w, cam, light, t) {
    const x = w.x - cam.x;
    const y = w.y - cam.y;
    const a = w.facing || 0;
    const run = Math.sin(t * 10 + w.x) * 2;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    const fur = mixColor([112, 116, 128], [48, 50, 60], 1 - light);
    ctx.fillStyle = css(fur);
    ctx.beginPath();
    ctx.ellipse(0, 0, 22, 11, 0, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(16, -6); ctx.lineTo(30, -12); ctx.lineTo(28, 2); ctx.closePath();
    ctx.moveTo(16, 6); ctx.lineTo(30, 12); ctx.lineTo(28, -2); ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-20, 0); ctx.lineTo(-34, -6 + run); ctx.lineTo(-32, 6 + run); ctx.closePath();
    ctx.fill();
    // Head and ears.
    ctx.beginPath();
    ctx.arc(24, 0, 9, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(20, -8); ctx.lineTo(24, -16); ctx.lineTo(28, -8); ctx.closePath();
    ctx.moveTo(26, -6); ctx.lineTo(31, -13); ctx.lineTo(33, -5); ctx.closePath();
    ctx.fill();
    // Eyes glow after dark.
    const eye = light < 0.5 ? [255, 70, 50] : [30, 20, 20];
    if (light < 0.5) {
      ctx.fillStyle = 'rgba(255, 70, 50, 0.25)';
      ctx.beginPath(); ctx.arc(28, -4, 5, 0, TAU); ctx.arc(28, 4, 5, 0, TAU); ctx.fill();
    }
    ctx.fillStyle = css(eye);
    ctx.beginPath(); ctx.arc(28, -4, 2.4, 0, TAU); ctx.arc(28, 4, 2.4, 0, TAU); ctx.fill();
    ctx.restore();
    if (w.hp < 50) drawHpBar(x, y - 26, 30, w.hp / 50);
  }

  function drawPlayer(p, cam, light, t) {
    const x = p.x - cam.x;
    const y = p.y - cam.y;
    const bob = p.sprinting ? Math.sin(t * 14) * 2 : Math.sin(t * 3) * 1;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(x, y + 14, 14, 5, 0, 0, TAU);
    ctx.fill();
    // Cloak.
    const cloak = mixColor([46, 122, 110], [30, 60, 66], 1 - light);
    ctx.fillStyle = css(cloak);
    ctx.beginPath();
    ctx.moveTo(x, y - 18 + bob);
    ctx.quadraticCurveTo(x + 15, y - 2, x + 12, y + 14);
    ctx.lineTo(x - 12, y + 14);
    ctx.quadraticCurveTo(x - 15, y - 2, x, y - 18 + bob);
    ctx.fill();
    // Hood and face.
    ctx.fillStyle = css(mixColor([34, 96, 86], [22, 46, 52], 1 - light));
    ctx.beginPath();
    ctx.arc(x, y - 12 + bob, 10, 0, TAU);
    ctx.fill();
    ctx.fillStyle = css(mixColor([232, 196, 150], [150, 130, 120], 1 - light));
    ctx.beginPath();
    ctx.arc(x + Math.cos(p.facing) * 3, y - 11 + bob + Math.sin(p.facing) * 3, 6, 0, TAU);
    ctx.fill();
    // Axe, mid-swing.
    if (p.swingAnim > 0) {
      const swing = (0.22 - p.swingAnim) / 0.22;
      const a = p.facing - 1.1 + swing * 2.2;
      ctx.save();
      ctx.translate(x, y + 2);
      ctx.rotate(a);
      ctx.strokeStyle = css(mixColor([120, 84, 50], [50, 44, 46], 1 - light));
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(30, 0); ctx.stroke();
      ctx.fillStyle = css(mixColor([190, 196, 204], [110, 112, 118], 1 - light));
      ctx.beginPath(); ctx.moveTo(30, -8); ctx.lineTo(42, 0); ctx.lineTo(30, 8); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    // Torch flame.
    if (p.torch) {
      const fx = x + Math.cos(p.facing + 0.6) * 18;
      const fy = y + Math.sin(p.facing + 0.6) * 18;
      ctx.fillStyle = css([244, 178, 66], 0.95);
      ctx.beginPath();
      ctx.arc(fx, fy - 4, 5 + Math.sin(t * 11) * 1.2, 0, TAU);
      ctx.fill();
    }
  }

  function drawDrop(d, cam, light, t) {
    const x = d.x - cam.x;
    const y = d.y - cam.y + Math.sin(t * 3 + d.x) * 2;
    ctx.fillStyle = css(mixColor([178, 74, 66], [110, 50, 52], 1 - light));
    ctx.beginPath();
    ctx.ellipse(x, y, 9, 6, 0.4, 0, TAU);
    ctx.fill();
    ctx.fillStyle = css(mixColor([232, 220, 210], [150, 140, 130], 1 - light));
    ctx.beginPath();
    ctx.ellipse(x - 2, y - 1, 4, 2.5, 0.4, 0, TAU);
    ctx.fill();
  }

  function drawLighting(state, cam, light, t) {
    const phase = (state.time % DAY_LENGTH) / DAY_LENGTH;
    const darkness = Math.max(0, 1 - light);
    lctx.clearRect(0, 0, VIEW.width, VIEW.height);
    lctx.fillStyle = `rgba(6, 10, 34, ${darkness * 0.8})`;
    lctx.fillRect(0, 0, VIEW.width, VIEW.height);
    lctx.globalCompositeOperation = 'destination-out';
    function hole(x, y, r, strength) {
      const g = lctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(0,0,0,${strength})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = g;
      lctx.beginPath();
      lctx.arc(x, y, r, 0, TAU);
      lctx.fill();
    }
    const p = state.player;
    hole((p.x - cam.x) * ZOOM, (p.y - cam.y) * ZOOM, 150 * ZOOM, 0.55);
    if (p.torch) hole((p.x - cam.x) * ZOOM, (p.y - cam.y) * ZOOM, 230 * ZOOM, 0.8);
    for (const s of state.structures) {
      if (s.kind === 'campfire') {
        const flick = 230 + Math.sin(t * 7 + s.x) * 14;
        hole((s.x - cam.x) * ZOOM, (s.y - cam.y) * ZOOM, flick * ZOOM, 0.92);
      }
    }
    lctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(lightCanvas, 0, 0);
    // Warm glow over the fires, drawn additively so the dark reads as firelight.
    if (darkness > 0.05) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const s of state.structures) {
        if (s.kind !== 'campfire') continue;
        const x = (s.x - cam.x) * ZOOM;
        const y = (s.y - cam.y) * ZOOM;
        const g = ctx.createRadialGradient(x, y, 0, x, y, 200 * ZOOM);
        g.addColorStop(0, 'rgba(255, 150, 50, 0.20)');
        g.addColorStop(1, 'rgba(255, 150, 50, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, 200 * ZOOM, 0, TAU);
        ctx.fill();
      }
      if (state.player.torch) {
        const x = (state.player.x - cam.x) * ZOOM;
        const y = (state.player.y - cam.y) * ZOOM;
        const g = ctx.createRadialGradient(x, y, 0, x, y, 150 * ZOOM);
        g.addColorStop(0, 'rgba(255, 170, 70, 0.14)');
        g.addColorStop(1, 'rgba(255, 170, 70, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, 150 * ZOOM, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }
    // Fireflies after dark.
    if (phase >= 0.62) {
      for (let i = 0; i < 26; i += 1) {
        const fx = (((hash2(i, 3) * WORLD.width + Math.sin(t * 0.7 + i * 2.1) * 30) - cam.x) * ZOOM) % VIEW.width;
        const fy = (((hash2(i, 7) * WORLD.height + Math.cos(t * 0.5 + i) * 24) - cam.y) * ZOOM) % VIEW.height;
        const glow = 0.4 + 0.6 * Math.abs(Math.sin(t * 2 + i * 1.7));
        ctx.fillStyle = `rgba(190, 255, 140, ${glow * 0.8})`;
        ctx.beginPath();
        ctx.arc((fx + VIEW.width) % VIEW.width, (fy + VIEW.height) % VIEW.height, 2, 0, TAU);
        ctx.fill();
      }
    }
  }

  function drawRain(state, cam, t) {
    if (state.rain <= 0) return;
    ctx.strokeStyle = 'rgba(170, 200, 230, 0.35)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 70; i += 1) {
      const sx = (hash2(i, 11) * VIEW.width + t * 260) % VIEW.width;
      const sy = (hash2(i, 13) * VIEW.height + t * 640) % VIEW.height;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx - 6, sy + 16);
      ctx.stroke();
    }
  }

  function bar(x, y, w, h, frac, fill, label) {
    ctx.fillStyle = 'rgba(8, 10, 14, 0.72)';
    rr(ctx, x - 2, y - 2, w + 4, h + 4, 6);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    rr(ctx, x, y, w, h, 4);
    ctx.fill();
    ctx.fillStyle = fill;
    if (frac > 0) {
      rr(ctx, x, y, Math.max(6, w * frac), h, 4);
      ctx.fill();
    }
    ctx.fillStyle = '#f4ead8';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + 8, y + h / 2 + 0.5);
  }

  function drawHud(state, score, best) {
    const p = state.player;
    const phase = (state.time % DAY_LENGTH) / DAY_LENGTH;
    const light = lightLevel(phase);
    // Top-left: health and hunger.
    bar(16, 16, 220, 18, p.health / 100, '#c94f43', `♥ ${Math.ceil(p.health)}`);
    bar(16, 42, 220, 18, p.hunger / 100, '#d99a3d', `🍖 ${Math.ceil(p.hunger)}`);
    // Top-centre: day clock.
    const cx = VIEW.width / 2;
    ctx.fillStyle = 'rgba(8, 10, 14, 0.72)';
    rr(ctx, cx - 110, 12, 220, 52, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(244, 234, 216, 0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx - 82, 38, 15, 0, TAU);
    ctx.stroke();
    const ang = -Math.PI / 2 + phase * TAU;
    const sunX = cx - 82 + Math.cos(ang) * 15;
    const sunY = 38 + Math.sin(ang) * 15;
    ctx.fillStyle = phase < 0.64 ? '#f2c14e' : '#dfe6f2';
    ctx.beginPath();
    ctx.arc(sunX, sunY, 6, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#f4ead8';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`Day ${state.day} · ${phaseName(phase)}`, cx - 58, 32);
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(244, 234, 216, 0.85)';
    const goal = state.nightsSurvived >= 5 ? 'You survived!' : `Survive ${5 - state.nightsSurvived} more night${5 - state.nightsSurvived === 1 ? '' : 's'}`;
    ctx.fillText(goal, cx - 58, 52);
    // Top-right: score.
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(8, 10, 14, 0.72)';
    rr(ctx, VIEW.width - 176, 12, 160, 52, 10);
    ctx.fill();
    ctx.fillStyle = '#f4ead8';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillText(`Score ${score}`, VIEW.width - 28, 32);
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(244, 234, 216, 0.85)';
    ctx.fillText(`Best ${best} · Wolves ${state.wolvesSlain}`, VIEW.width - 28, 52);
    // Messages under the bars.
    ctx.textAlign = 'left';
    state.messages.forEach((m, i) => {
      const a = m.t > 5 ? Math.max(0, 6 - m.t) : 1;
      ctx.fillStyle = `rgba(8, 10, 14, ${0.66 * a})`;
      const w = ctx.measureText(m.text).width + 20;
      rr(ctx, 16, 72 + i * 26, w, 22, 6);
      ctx.fill();
      ctx.fillStyle = `rgba(244, 234, 216, ${a})`;
      ctx.font = '13px system-ui, sans-serif';
      ctx.fillText(m.text, 26, 83 + i * 26);
    });
    // Bottom: inventory + crafting.
    const inv = p.inv;
    const slots = [
      ['🪵 Wood', inv.wood, '#a9804f'],
      ['🪨 Stone', inv.stone, '#9aa0aa'],
      ['🫐 Berries', inv.berries, '#c65a6e'],
      ['🌾 Fiber', inv.fiber, '#cbb45e'],
      ['🍖 Meat', inv.meat, '#b04a42'],
    ];
    const slotW = 118;
    const totalW = slots.length * slotW + (slots.length - 1) * 8;
    let sx = (VIEW.width - totalW) / 2;
    const sy = VIEW.height - 58;
    slots.forEach(([label, count, color]) => {
      ctx.fillStyle = 'rgba(8, 10, 14, 0.72)';
      rr(ctx, sx, sy, slotW, 42, 8);
      ctx.fill();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(sx + 20, sy + 21, 9, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#f4ead8';
      ctx.font = '13px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(label, sx + 34, sy + 16);
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.fillText(String(count), sx + 34, sy + 33);
      sx += slotW + 8;
    });
    // Crafting strip.
    ctx.textAlign = 'left';
    ctx.font = '12px system-ui, sans-serif';
    const crafts = Object.values(RECIPES);
    let cy = VIEW.height - 92;
    ctx.fillStyle = 'rgba(8, 10, 14, 0.6)';
    rr(ctx, 12, cy - 4, 560, 24, 6);
    ctx.fill();
    let cx2 = 22;
    ctx.fillStyle = '#f4ead8';
    ctx.fillText('Craft:', cx2, cy + 8);
    cx2 += 44;
    for (const r of crafts) {
      const cost = [r.wood ? `${r.wood}🪵` : '', r.stone ? `${r.stone}🪨` : '', r.fiber ? `${r.fiber}🌾` : '', r.berries ? `${r.berries}🫐` : '', r.meat ? `${r.meat}🍖` : ''].filter(Boolean).join(' ');
      const ok = (inv.wood >= (r.wood || 0)) && (inv.stone >= (r.stone || 0)) && (inv.fiber >= (r.fiber || 0)) && (inv.berries >= (r.berries || 0)) && (inv.meat >= (r.meat || 0));
      ctx.fillStyle = ok ? '#f2c14e' : 'rgba(244, 234, 216, 0.45)';
      ctx.fillText(`[${r.key}] ${r.name}${cost ? ` ${cost}` : ''}`, cx2, cy + 8);
      cx2 += ctx.measureText(`[${r.key}] ${r.name}${cost ? ` ${cost}` : ''}`).width + 18;
    }
    ctx.fillStyle = 'rgba(244, 234, 216, 0.6)';
    ctx.textAlign = 'right';
    ctx.fillText('WASD move · Shift run · Click/Space swing · Q eat berry · P pause', VIEW.width - 24, VIEW.height - 100);
  }

  function overlayPanel(title, lines, accent) {
    ctx.fillStyle = 'rgba(6, 8, 14, 0.62)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = 'rgba(12, 16, 22, 0.92)';
    rr(ctx, VIEW.width / 2 - 320, VIEW.height / 2 - 170, 640, 340, 16);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    rr(ctx, VIEW.width / 2 - 320, VIEW.height / 2 - 170, 640, 340, 16);
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, VIEW.width / 2, VIEW.height / 2 - 96);
    ctx.fillStyle = '#f4ead8';
    ctx.font = '17px system-ui, sans-serif';
    lines.forEach((line, i) => {
      ctx.fillText(line, VIEW.width / 2, VIEW.height / 2 - 48 + i * 30);
    });
  }

  function draw(state, screen, score, best, animTime) {
    const t = animTime;
    const p = state.player;
    const phase = (state.time % DAY_LENGTH) / DAY_LENGTH;
    const light = lightLevel(phase);
    const cam = {
      x: Math.max(0, Math.min(WORLD.width - VIEW.width / ZOOM, p.x - VIEW.width / ZOOM / 2)),
      y: Math.max(0, Math.min(WORLD.height - VIEW.height / ZOOM, p.y - VIEW.height / ZOOM / 2)),
      w: VIEW.width / ZOOM,
      h: VIEW.height / ZOOM,
    };
    ctx.save();
    ctx.scale(ZOOM, ZOOM);
    drawGround(cam, light, t);
    const drawables = [];
    for (const r of state.resources) if (r.hp > 0) drawables.push({ y: r.y, fn: () => {
      if (r.kind === 'tree') drawTree(r, cam, light);
      else if (r.kind === 'rock') drawRock(r, cam, light);
      else if (r.kind === 'bush') drawBush(r, cam, light, t);
      else drawGrass(r, cam, light, t);
    } });
    for (const s of state.structures) drawables.push({ y: s.y, fn: () => (s.kind === 'campfire' ? drawCampfire(s, cam, light, t) : drawWall(s, cam, light)) });
    for (const d of state.drops) drawables.push({ y: d.y, fn: () => drawDrop(d, cam, light, t) });
    for (const w of state.wolves) drawables.push({ y: w.y, fn: () => drawWolf(w, cam, light, t) });
    drawables.push({ y: p.y, fn: () => drawPlayer(p, cam, light, t) });
    drawables.sort((a, b) => a.y - b.y);
    for (const d of drawables) d.fn();
    ctx.restore();
    drawLighting(state, cam, light, t);
    drawRain(state, cam, t);
    if (screen === SCREEN_TITLE) {
      drawHud(state, score, best);
      overlayPanel('EMBERWOOD', [
        'A survival game in the Hollow — gather by day,',
        'build by dusk, and keep the wolves at bay by firelight.',
        '',
        'WASD / arrows move · mouse aims · click or Space swings the axe',
        '1-5 craft · Q eats a berry · survive 5 nights to win',
        '',
        'Click or press Space to begin',
      ], '#f2c14e');
    } else if (screen === SCREEN_PAUSED) {
      drawHud(state, score, best);
      overlayPanel('PAUSED', ['The Hollow waits.', '', 'Press P or click to carry on'], '#9fb6c9');
    } else if (screen === SCREEN_OVER) {
      drawHud(state, score, best);
      overlayPanel('THE HOLLOW CLAIMS YOU', [
        `You survived ${state.nightsSurvived} night${state.nightsSurvived === 1 ? '' : 's'} · Score ${score} · Best ${best}`,
        '',
        'Gather more by day. Build the fire before dusk.',
        '',
        'Click or press Space to try again',
      ], '#c94f43');
    } else if (screen === SCREEN_WIN) {
      drawHud(state, score, best);
      overlayPanel('YOU SURVIVED EMBERWOOD', [
        `Five nights by firelight · Score ${score} · Best ${best}`,
        '',
        'The wolves have learned your name — and fear it.',
        '',
        'Click or press Space to play again',
      ], '#7ec850');
    } else {
      drawHud(state, score, best);
    }
  }

  return { draw };
}
