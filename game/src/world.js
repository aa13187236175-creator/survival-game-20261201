// Emberwood's world: the day/night clock, the gatherable wilds, the structures the
// player builds, and the wolves that come out after dark. Everything the game simulates
// lives here; rendering and input only read it.
import { DAY_LENGTH, DAY_END, DUSK_END, PLAYER, WOLF, RECIPES, WIN_DAYS, WORLD } from './config.js';

export const EVENT_NONE = 0;
export const EVENT_HIT = 1 << 0; // player was bitten
export const EVENT_GATHER = 1 << 1; // a resource broke and paid out
export const EVENT_CRAFT = 1 << 2;
export const EVENT_WOLF_DIE = 1 << 3;
export const EVENT_DAY = 1 << 4; // a new day dawned
export const EVENT_OVER = 1 << 5;
export const EVENT_WIN = 1 << 6;

const TAU = Math.PI * 2;

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Light level 0..1 across the day: full sun, a short dusk, a long dark night. */
export function lightLevel(phase) {
  if (phase < DAY_END) return 1;
  if (phase < DUSK_END) return 1 - (0.78 * (phase - DAY_END)) / (DUSK_END - DAY_END);
  if (phase < 0.97) return 0.22;
  return 0.22 + (0.78 * (phase - 0.97)) / 0.03;
}

export function phaseName(phase) {
  if (phase < DAY_END) return 'Day';
  if (phase < DUSK_END) return 'Dusk';
  return 'Night';
}

export function createWorld(random) {
  const state = freshState();

  function freshState() {
    return {
      time: 0,
      day: 1,
      player: {
        x: WORLD.width / 2, y: WORLD.height / 2, facing: -Math.PI / 2,
        health: PLAYER.maxHealth, hunger: PLAYER.maxHunger,
        swingTimer: 0, swingAnim: 0, torch: false, sprinting: false,
        inv: { wood: 0, stone: 0, berries: 0, fiber: 0, meat: 0 },
      },
      resources: [],
      structures: [],
      wolves: [],
      drops: [],
      rain: 0, // 0..1, how hard it is raining
      nextRainAt: 45 + random() * 60,
      rainUntil: 0,
      gathered: 0,
      wolvesSlain: 0,
      nightsSurvived: 0,
      messages: [],
      over: false,
      won: false,
      score: 0,
    };
  }

  function scatter(kind, count, minR) {
    for (let i = 0; i < count; i += 1) {
      let x = 0;
      let y = 0;
      let ok = false;
      for (let tries = 0; tries < 24 && !ok; tries += 1) {
        x = 60 + random() * (WORLD.width - 120);
        y = 60 + random() * (WORLD.height - 120);
        ok = dist(x, y, state.player.x, state.player.y) > 220;
        if (ok) {
          for (const r of state.resources) if (dist(x, y, r.x, r.y) < minR) { ok = false; break; }
        }
      }
      if (!ok) continue;
      const hp = PLAYER.gatherHits[kind];
      state.resources.push({ kind, x, y, hp, maxHp: hp, regrow: 0, bob: random() * TAU });
    }
  }

  function reset() {
    const keep = state;
    const next = freshState();
    Object.assign(keep, next);
    scatter('tree', 46, 90);
    scatter('rock', 26, 110);
    scatter('bush', 20, 120);
    scatter('grass', 30, 80);
    pushMessage('Day 1 — gather wood and stone before nightfall.');
    pushMessage('WASD move · click / Space swing · 1-5 craft · Q eat berries');
  }

  function pushMessage(text) {
    state.messages.push({ text, t: 0 });
    if (state.messages.length > 4) state.messages.shift();
  }

  function nearestResource(x, y, maxDist) {
    let best = null;
    let bestD = maxDist;
    for (const r of state.resources) {
      if (r.hp <= 0) continue;
      const d = dist(x, y, r.x, r.y);
      if (d < bestD) { best = r; bestD = d; }
    }
    return best;
  }

  function nearestWolf(x, y, maxDist) {
    let best = null;
    let bestD = maxDist;
    for (const w of state.wolves) {
      if (w.hp <= 0) continue;
      const d = dist(x, y, w.x, w.y);
      if (d < bestD) { best = w; bestD = d; }
    }
    return best;
  }

  function nearCampfire(x, y, range) {
    for (const s of state.structures) {
      if (s.kind === 'campfire' && dist(x, y, s.x, s.y) < range) return s;
    }
    return null;
  }

  function canAfford(recipe) {
    const inv = state.player.inv;
    return (inv.wood >= (recipe.wood || 0)) && (inv.stone >= (recipe.stone || 0))
      && (inv.fiber >= (recipe.fiber || 0)) && (inv.berries >= (recipe.berries || 0))
      && (inv.meat >= (recipe.meat || 0));
  }

  function pay(recipe) {
    const inv = state.player.inv;
    inv.wood -= recipe.wood || 0;
    inv.stone -= recipe.stone || 0;
    inv.fiber -= recipe.fiber || 0;
    inv.berries -= recipe.berries || 0;
    inv.meat -= recipe.meat || 0;
  }

  function craft(key) {
    const recipe = Object.values(RECIPES).find((r) => r.key === key);
    const p = state.player;
    if (!recipe) return EVENT_NONE;
    if (recipe.needsFire && !nearCampfire(p.x, p.y, 130)) {
      pushMessage('You need to stand by a campfire to cook that.');
      return EVENT_NONE;
    }
    if (!canAfford(recipe)) {
      pushMessage(`Not enough to make ${recipe.name}.`);
      return EVENT_NONE;
    }
    pay(recipe);
    if (key === '1') {
      const x = p.x + Math.cos(p.facing) * 52;
      const y = p.y + Math.sin(p.facing) * 52;
      if (state.structures.some((s) => dist(x, y, s.x, s.y) < 70)) {
        p.inv.wood += recipe.wood; p.inv.stone += recipe.stone;
        pushMessage('Too crowded here for a campfire.');
        return EVENT_NONE;
      }
      state.structures.push({ kind: 'campfire', x, y, lit: true });
      pushMessage('Campfire lit. Its light keeps the wolves back.');
    } else if (key === '2') {
      p.torch = true;
      pushMessage('Torch lit. The dark feels smaller now.');
    } else if (key === '3') {
      const x = p.x + Math.cos(p.facing) * 56;
      const y = p.y + Math.sin(p.facing) * 56;
      if (state.structures.some((s) => dist(x, y, s.x, s.y) < 56)) {
        p.inv.wood += recipe.wood;
        pushMessage('Too crowded here for a wall.');
        return EVENT_NONE;
      }
      state.structures.push({ kind: 'wall', x, y, hp: 60 });
      pushMessage('Palisade raised. Wolves cannot pass it.');
    } else if (key === '4') {
      p.hunger = Math.min(PLAYER.maxHunger, p.hunger + 45);
      p.health = Math.min(PLAYER.maxHealth, p.health + 12);
      pushMessage('Berry stew: warm, sweet, and filling.');
    } else if (key === '5') {
      p.hunger = Math.min(PLAYER.maxHunger, p.hunger + 55);
      p.health = Math.min(PLAYER.maxHealth, p.health + 8);
      pushMessage('Roast meat, eaten by the firelight.');
    }
    return EVENT_CRAFT;
  }

  function swing() {
    const p = state.player;
    if (p.swingTimer > 0) return EVENT_NONE;
    p.swingTimer = PLAYER.swingCooldown;
    p.swingAnim = 0.22;
    const ax = p.x + Math.cos(p.facing) * 40;
    const ay = p.y + Math.sin(p.facing) * 40;
    // Wolves first: an axe is for defence as much as for wood.
    const wolf = nearestWolf(ax, ay, PLAYER.swingRange + 10);
    if (wolf) {
      wolf.hp -= WOLF.attackDamage;
      wolf.flee = 1.6;
      if (wolf.hp <= 0) {
        state.wolvesSlain += 1;
        state.drops.push({ kind: 'meat', x: wolf.x, y: wolf.y, amount: WOLF.peltMeat });
        pushMessage('Wolf down! It left meat behind — cook it at a fire.');
        return EVENT_WOLF_DIE;
      }
      return EVENT_GATHER;
    }
    const res = nearestResource(ax, ay, PLAYER.swingRange + 26);
    if (!res) return EVENT_NONE;
    res.hp -= 1;
    if (res.hp > 0) return EVENT_NONE;
    const inv = p.inv;
    if (res.kind === 'tree') { inv.wood += 3; state.gathered += 3; res.regrow = 60; }
    if (res.kind === 'rock') { inv.stone += 2; state.gathered += 2; res.regrow = 75; }
    if (res.kind === 'bush') { inv.berries += 4; state.gathered += 4; res.regrow = 45; }
    if (res.kind === 'grass') { inv.fiber += 2; state.gathered += 2; res.regrow = 30; }
    return EVENT_GATHER;
  }

  function spawnWolves(count) {
    for (let i = 0; i < count; i += 1) {
      const edge = Math.floor(random() * 4);
      const m = 70;
      const x = edge === 0 ? 60 + random() * (WORLD.width - 120)
        : edge === 1 ? WORLD.width - m
        : edge === 2 ? 60 + random() * (WORLD.width - 120)
        : m;
      const y = edge === 0 ? m
        : edge === 1 ? 60 + random() * (WORLD.height - 120)
        : edge === 2 ? WORLD.height - m
        : 60 + random() * (WORLD.height - 120);
      state.wolves.push({ x, y, hp: WOLF.health, biteTimer: 0, flee: 0, howl: random() * 0.5 });
    }
    pushMessage(count > 1 ? 'Howls in the dark — wolves are hunting.' : 'A howl in the dark — a wolf is hunting.');
  }

  function stepWolves(dt) {
    const p = state.player;
    const phase = (state.time % DAY_LENGTH) / DAY_LENGTH;
    const isNight = phase >= DUSK_END;
    const wanted = isNight ? Math.min(3 + state.day, 6) : 0;
    if (state.wolves.length < wanted && isNight && random() < dt * 0.55) spawnWolves(1);
    for (const w of state.wolves) {
      if (w.hp <= 0) continue;
      w.biteTimer = Math.max(0, w.biteTimer - dt);
      w.flee = Math.max(0, (w.flee || 0) - dt);
      const fire = nearCampfire(w.x, w.y, WOLF.campfireFear);
      const d = dist(w.x, w.y, p.x, p.y);
      let tx = p.x;
      let ty = p.y;
      let speed = WOLF.speed;
      if (w.flee > 0 || fire) {
        // Flee away from the player / the fire.
        const fx = fire ? fire.x : p.x;
        const fy = fire ? fire.y : p.y;
        const a = Math.atan2(w.y - fy, w.x - fx);
        tx = w.x + Math.cos(a) * 100;
        ty = w.y + Math.sin(a) * 100;
        speed = WOLF.chaseSpeed;
      } else if (d < 420 || isNight) {
        speed = d < 260 ? WOLF.chaseSpeed : WOLF.speed;
      } else {
        continue; // daylight: wolves keep their distance
      }
      const a = Math.atan2(ty - w.y, tx - w.x);
      let nx = w.x + Math.cos(a) * speed * dt;
      let ny = w.y + Math.sin(a) * speed * dt;
      // Walls stop wolves.
      for (const s of state.structures) {
        if (s.kind !== 'wall') continue;
        const sd = dist(nx, ny, s.x, s.y);
        if (sd < WOLF.radius + 20) { nx = w.x; ny = w.y; break; }
      }
      w.x = Math.max(20, Math.min(WORLD.width - 20, nx));
      w.y = Math.max(20, Math.min(WORLD.height - 20, ny));
      w.facing = a;
      if (d < WOLF.radius + PLAYER.radius + 6 && w.biteTimer <= 0 && w.flee <= 0 && !fire) {
        w.biteTimer = WOLF.biteCooldown;
        p.health -= WOLF.biteDamage;
        return EVENT_HIT;
      }
    }
    state.wolves = state.wolves.filter((w) => w.hp > 0);
    return EVENT_NONE;
  }

  /** Advance the world one fixed step. `input` carries movement, swing, craft and eat. */
  function step(dt, input) {
    if (state.over || state.won) return EVENT_NONE;
    let events = EVENT_NONE;
    const p = state.player;
    state.time += dt;
    const phase = (state.time % DAY_LENGTH) / DAY_LENGTH;
    const newDay = Math.floor(state.time / DAY_LENGTH) + 1;
    if (newDay !== state.day) {
      state.day = newDay;
      state.nightsSurvived = newDay - 1;
      state.wolves = [];
      events |= EVENT_DAY;
      if (state.nightsSurvived >= WIN_DAYS) {
        state.won = true;
        state.score = score();
        return events | EVENT_WIN;
      }
      pushMessage(`Day ${state.day} dawns. You survived the night.`);
    }

    // Weather: occasional rain, seeded so a replay matches.
    if (state.time > state.nextRainAt && state.rain <= 0) {
      state.rain = 1;
      state.rainUntil = state.time + 18 + random() * 20;
      pushMessage('Rain moves in — the fire still burns.');
    }
    if (state.rain > 0 && state.time > state.rainUntil) {
      state.rain = 0;
      state.nextRainAt = state.time + 50 + random() * 80;
    }

    // Movement.
    const mx = input.mx || 0;
    const my = input.my || 0;
    const moving = mx !== 0 || my !== 0;
    if (moving) {
      const len = Math.hypot(mx, my);
      const speed = (input.sprint ? PLAYER.sprintSpeed : PLAYER.speed) * (p.hunger <= 0 ? 0.7 : 1);
      let nx = p.x + (mx / len) * speed * dt;
      let ny = p.y + (my / len) * speed * dt;
      for (const s of state.structures) {
        if (s.kind !== 'wall') continue;
        if (dist(nx, ny, s.x, s.y) < PLAYER.radius + 20) { nx = p.x; ny = p.y; break; }
      }
      p.x = Math.max(24, Math.min(WORLD.width - 24, nx));
      p.y = Math.max(24, Math.min(WORLD.height - 24, ny));
      p.facing = Math.atan2(my, mx);
      p.sprinting = !!input.sprint;
    } else {
      p.sprinting = false;
    }
    if (input.aim !== undefined && input.aim !== null) p.facing = input.aim;
    p.swingTimer = Math.max(0, p.swingTimer - dt);
    p.swingAnim = Math.max(0, p.swingAnim - dt);

    if (input.swing) events |= swing();
    if (input.craft) events |= craft(input.craft);
    if (input.eat === 'berries' && p.inv.berries > 0 && p.hunger < PLAYER.maxHunger) {
      p.inv.berries -= 1;
      p.hunger = Math.min(PLAYER.maxHunger, p.hunger + 22);
      pushMessage('Berries: tart, but they keep you going.');
    }

    // Hunger, starvation, and the campfire's warmth.
    p.hunger = Math.max(0, p.hunger - PLAYER.hungerDrain * dt * (p.sprinting ? 1.5 : 1));
    if (p.hunger <= 0) p.health -= PLAYER.starveDrain * dt;
    if (nearCampfire(p.x, p.y, 150)) p.health = Math.min(PLAYER.maxHealth, p.health + PLAYER.campfireHeal * dt);

    // Pick up drops by walking over them.
    for (const d of state.drops) {
      if (dist(p.x, p.y, d.x, d.y) < 34) {
        p.inv.meat += d.amount;
        d.taken = true;
        pushMessage(`Picked up ${d.amount} raw meat. Cook it at a campfire.`);
      }
    }
    state.drops = state.drops.filter((d) => !d.taken);

    // Regrowth keeps the wilds generous.
    for (const r of state.resources) {
      if (r.hp <= 0 && r.regrow > 0) {
        r.regrow -= dt;
        if (r.regrow <= 0) r.hp = r.maxHp;
      }
    }
    if (random() < dt * 0.02 && state.resources.filter((r) => r.hp > 0).length < 110) {
      scatter('tree', 1, 60);
    }

    events |= stepWolves(dt);

    for (const m of state.messages) m.t += dt;
    state.messages = state.messages.filter((m) => m.t < 6);

    if (p.health <= 0) {
      p.health = 0;
      state.over = true;
      state.score = score();
      return events | EVENT_OVER;
    }
    return events;
  }

  function score() {
    return state.nightsSurvived * 100 + state.gathered * 2 + state.wolvesSlain * 25 + Math.floor(state.time / 10);
  }

  reset();
  return { state, reset, step, score, pushMessage, nearestResource, nearestWolf, nearCampfire };
}
