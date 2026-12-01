// Emberwood: tuning constants. One place for every number the design leans on,
// so balancing the day/night rhythm never means hunting through the update code.
export const STEP = 1 / 60;
export const WORLD = { width: 2600, height: 1900 };
export const VIEW = { width: 1280, height: 800 };

export const DAY_LENGTH = 180; // seconds per full day: 100 day, 15 dusk, 65 night
export const DAY_END = 100 / DAY_LENGTH;
export const DUSK_END = 115 / DAY_LENGTH;

export const PLAYER = {
  radius: 16,
  speed: 210,
  sprintSpeed: 285,
  swingRange: 78,
  swingArc: 1.15,
  swingCooldown: 0.38,
  gatherHits: { tree: 3, rock: 3, bush: 1, grass: 1 },
  maxHealth: 100,
  maxHunger: 100,
  hungerDrain: 100 / 260, // seconds of play before an empty belly
  starveDrain: 4, // health per second while hungry
  campfireHeal: 2.5, // health per second near a lit campfire
};

export const WOLF = {
  radius: 15,
  health: 50,
  speed: 168,
  chaseSpeed: 205,
  biteDamage: 11,
  biteCooldown: 1.1,
  attackDamage: 25, // what the player's axe does per hit
  campfireFear: 150, // wolves will not come closer than this to a lit campfire
  peltMeat: 2,
};

export const RECIPES = {
  campfire: { name: 'Campfire', key: '1', wood: 5, stone: 3, fiber: 0, desc: 'Light + warmth. Wolves keep their distance.' },
  torch: { name: 'Torch', key: '2', wood: 2, stone: 0, fiber: 1, desc: 'Carry light with you into the dark.' },
  wall: { name: 'Palisade Wall', key: '3', wood: 4, stone: 0, fiber: 0, desc: 'A stout log wall. Wolves cannot pass.' },
  stew: { name: 'Berry Stew', key: '4', wood: 0, stone: 0, fiber: 0, berries: 3, meat: 0, needsFire: true, desc: 'Cooked at a campfire. +45 hunger, +12 health.' },
  roast: { name: 'Roast Meat', key: '5', wood: 0, stone: 0, fiber: 0, berries: 0, meat: 2, needsFire: true, desc: 'Cooked at a campfire. +55 hunger, +8 health.' },
};

export const WIN_DAYS = 5; // survive this many nights to win
export const BEST_KEY = 'emberwood-best';
