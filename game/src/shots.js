// The screenshot scenes behind ?shot=day|dusk|night|dawn. Each one plays the real
// rules forward from a fresh world for a fixed stretch, steered by a scripted
// forager — gather, build a campfire, light a torch, stand by the fire when the
// wolves come — so every frame is what a real game looks like, and the same seed
// always gives the same frame.
import { DAY_LENGTH, STEP } from './config.js';
import { SCREEN_PLAY } from './render.js';

const DAY_SECONDS = 12;
const DUSK_SECONDS = 112;
const NIGHT_SECONDS = 130;
const DAWN_SECONDS = 192;

/** The autopilot's next input: gather what is missing, build before dusk, stand by the fire at night. */
function autopilot(world, state) {
  const p = state.player;
  const phase = (state.time % DAY_LENGTH) / DAY_LENGTH;
  const fire = state.structures.find((s) => s.kind === 'campfire');
  const walls = state.structures.filter((s) => s.kind === 'wall').length;

  if (p.hunger < 35 && p.inv.berries > 0) return { mx: 0, my: 0, swing: false, eat: 'berries' };

  // A wolf in axe range gets the axe — but near the fire the forager holds their
  // ground and lets the pack circle the light, so the night stays tense.
  const wolf = world.nearestWolf(p.x, p.y, 55);
  if (wolf) {
    return { mx: 0, my: 0, swing: true, aim: Math.atan2(wolf.y - p.y, wolf.x - p.x) };
  }

  // Build before the dark: fire first, then a torch, then walls. Walls go up at
  // arm's length from the fire, never on top of it.
  if (!fire && p.inv.wood >= 5 && p.inv.stone >= 3) return { mx: 0, my: 0, swing: false, craft: '1' };
  if (fire && !p.torch && p.inv.wood >= 2 && p.inv.fiber >= 1) return { mx: 0, my: 0, swing: false, craft: '2' };
  if (fire && phase > 0.55 && walls < 2 && p.inv.wood >= 4) {
    const df = Math.hypot(fire.x - p.x, fire.y - p.y);
    const nearWall = state.structures.find((s) => s.kind === 'wall' && Math.hypot(s.x - p.x, s.y - p.y) < 85);
    if (df < 95) {
      const a = Math.atan2(p.y - fire.y, p.x - fire.x);
      return { mx: Math.cos(a), my: Math.sin(a), swing: false, aim: a };
    }
    if (nearWall) {
      const a = Math.atan2(p.y - nearWall.y, p.x - nearWall.x);
      return { mx: Math.cos(a), my: Math.sin(a), swing: false, aim: a };
    }
    return { mx: 0, my: 0, swing: false, craft: '3' };
  }

  // After dusk, home is the fire: stand in its light and wait for the wolves.
  if (fire && phase >= 0.6) {
    const dx = fire.x - p.x;
    const dy = fire.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d > 70) return { mx: dx / d, my: dy / d, swing: false, aim: Math.atan2(dy, dx) };
    return { mx: 0, my: 0, swing: false, aim: p.facing };
  }

  // Gather what the stores still lack, staying near the fire once it is lit.
  const home = fire ? { x: fire.x, y: fire.y } : null;
  const radius = home ? 480 : 1e9;
  let target = null;
  if (p.inv.wood < 12) target = nearestKindNear(world, p, 'tree', home, radius);
  if (!target && p.inv.stone < 6) target = nearestKindNear(world, p, 'rock', home, radius);
  if (!target && p.inv.berries < 4) target = nearestKindNear(world, p, 'bush', home, radius);
  if (!target && p.inv.fiber < 2) target = nearestKindNear(world, p, 'grass', home, radius);
  if (!target && home) {
    // Nothing left to gather nearby: drift home and wait for regrowth.
    const dx = home.x - p.x;
    const dy = home.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d > 90) return { mx: dx / d, my: dy / d, swing: false, aim: Math.atan2(dy, dx) };
    return { mx: 0, my: 0, swing: false, aim: p.facing };
  }
  if (!target) target = nearestKind(world, p, 'tree');
  if (!target) return { mx: 0, my: 0, swing: false };
  const dx = target.x - p.x;
  const dy = target.y - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 58) return { mx: 0, my: 0, swing: true, aim: Math.atan2(dy, dx) };
  return { mx: dx / d, my: dy / d, swing: false, aim: Math.atan2(dy, dx) };
}

function nearestKindNear(world, p, kind, home, radius) {
  let best = null;
  let bestD = Infinity;
  for (const r of world.state.resources) {
    if (r.kind !== kind || r.hp <= 0) continue;
    if (home && Math.hypot(r.x - home.x, r.y - home.y) > radius) continue;
    const d = Math.hypot(r.x - p.x, r.y - p.y);
    if (d < bestD) { best = r; bestD = d; }
  }
  return best;
}

function nearestKind(world, p, kind) {
  let best = null;
  let bestD = Infinity;
  for (const r of world.state.resources) {
    if (r.kind !== kind || r.hp <= 0) continue;
    const d = Math.hypot(r.x - p.x, r.y - p.y);
    if (d < bestD) { best = r; bestD = d; }
  }
  return best;
}

/** Set `world` to the named scene and return the screen to draw over it. */
export function stageShot(name, world) {
  world.reset();
  const seconds = name === 'dusk' ? DUSK_SECONDS : name === 'night' ? NIGHT_SECONDS : name === 'dawn' ? DAWN_SECONDS : DAY_SECONDS;
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (world.state.over || world.state.won) break;
    world.step(STEP, autopilot(world, world.state));
  }
  return { screen: SCREEN_PLAY };
}
