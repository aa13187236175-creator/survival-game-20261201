// Procedural sound: every effect is a small WebAudio oscillator, so the game needs
// no audio files and stays fully offline. Created lazily on the first user gesture.
export function createAudio() {
  let ctx = null;
  let muted = false;

  function ensure() {
    if (!ctx) {
      try {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
      } catch {
        ctx = null;
      }
    }
    if (ctx && ctx.state === 'suspended') void ctx.resume();
    return ctx;
  }

  function tone(freq, dur, type, gain, slideTo) {
    const c = ensure();
    if (!c || muted) return;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, c.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, c.currentTime + dur);
    g.gain.setValueAtTime(gain, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
    osc.connect(g).connect(c.destination);
    osc.start();
    osc.stop(c.currentTime + dur);
  }

  return {
    unlock() { ensure(); },
    chop() { tone(180, 0.09, 'square', 0.08, 90); },
    pickup() { tone(660, 0.12, 'sine', 0.09, 990); },
    craft() { tone(330, 0.18, 'triangle', 0.1, 520); tone(520, 0.22, 'triangle', 0.07, 780); },
    hurt() { tone(140, 0.25, 'sawtooth', 0.12, 60); },
    wolfDie() { tone(220, 0.3, 'sawtooth', 0.09, 50); },
    howl() { tone(420, 0.9, 'sine', 0.05, 640); },
    win() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'triangle', 0.1), i * 140)); },
    toggleMute() { muted = !muted; return muted; },
  };
}
