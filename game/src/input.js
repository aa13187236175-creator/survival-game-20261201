// Keyboard and mouse, read once a frame: movement keys, the axe swing, crafting
// keys, eating, and the mouse's aim point in world space.
export const ACTION_CONFIRM = 1 << 0;
export const ACTION_PAUSE = 1 << 1;

const MOVE_KEYS = {
  KeyW: [0, -1], ArrowUp: [0, -1],
  KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
};

export function createInput(canvas, camera) {
  const keys = new Set();
  let swingQueued = false;
  let actions = 0;
  let craftKey = null;
  let eatQueued = false;
  let mouse = { x: 0, y: 0, down: false };

  function onKeyDown(e) {
    if (e.repeat) return;
    keys.add(e.code);
    if (e.code === 'Space') { swingQueued = true; actions |= ACTION_CONFIRM; e.preventDefault(); }
    if (e.code === 'KeyP' || e.code === 'Escape') actions |= ACTION_PAUSE;
    if (e.code === 'Enter') actions |= ACTION_CONFIRM;
    if (e.code >= 'Digit1' && e.code <= 'Digit5') craftKey = e.code.slice(-1);
    if (e.code === 'KeyQ') eatQueued = true;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  }

  function onKeyUp(e) {
    keys.delete(e.code);
  }

  function onMouseMove(e) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = e.clientX - rect.left;
    mouse.y = e.clientY - rect.top;
  }

  function onMouseDown(e) {
    onMouseMove(e);
    mouse.down = true;
    swingQueued = true;
    if (e.target === canvas) actions |= ACTION_CONFIRM;
  }

  function onMouseUp() {
    mouse.down = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);

  return {
    /** Movement and actions for this frame; aim is the mouse's world-space angle. */
    read(player) {
      let mx = 0;
      let my = 0;
      for (const code of keys) {
        const d = MOVE_KEYS[code];
        if (d) { mx += d[0]; my += d[1]; }
      }
      const worldX = camera.x + (mouse.x / canvas.clientWidth) * camera.w;
      const worldY = camera.y + (mouse.y / canvas.clientHeight) * camera.h;
      const aim = Math.atan2(worldY - player.y, worldX - player.x);
      const out = {
        mx, my,
        sprint: keys.has('ShiftLeft') || keys.has('ShiftRight'),
        swing: swingQueued || mouse.down,
        aim: mouse.x !== 0 || mouse.y !== 0 ? aim : null,
        craft: craftKey,
        eat: eatQueued ? 'berries' : null,
      };
      swingQueued = false;
      craftKey = null;
      eatQueued = false;
      return out;
    },
    takeActions() {
      const a = actions;
      actions = 0;
      return a;
    },
  };
}
