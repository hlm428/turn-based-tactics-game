// Lightweight WebAudio synthesizer for tactical clicks, footsteps, hits, Flame Burst,
// siege impacts, buffs, and victory fanfare. Safe when AudioContext is blocked or muted.

export function createAudio() {
  let ctx = null;
  let muted = false;

  function ensureContext() {
    if (muted) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        ctx = new AC();
      } catch {
        return null;
      }
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function tone(freq, dur, type = 'triangle', gainVal = 0.12, delay = 0, endFreq = null) {
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + dur);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gainVal, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g);
    g.connect(ac.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  return {
    get muted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    play(kind) {
      if (muted) return;
      if (kind === 'click') {
        tone(520, 0.06, 'triangle', 0.09, 0, 680);
      } else if (kind === 'move') {
        tone(220, 0.07, 'sine', 0.08, 0, 290);
        tone(260, 0.07, 'sine', 0.07, 0.06, 330);
      } else if (kind === 'hit') {
        tone(170, 0.14, 'sawtooth', 0.13, 0, 65);
        tone(340, 0.08, 'square', 0.07, 0.02, 120);
      } else if (kind === 'burst') {
        tone(140, 0.28, 'sawtooth', 0.14, 0, 52);
        tone(420, 0.22, 'triangle', 0.1, 0.04, 140);
      } else if (kind === 'miss') {
        tone(380, 0.12, 'sine', 0.07, 0, 210);
      } else if (kind === 'buff') {
        tone(440, 0.12, 'triangle', 0.09, 0, 660);
        tone(660, 0.16, 'triangle', 0.09, 0.08, 880);
      } else if (kind === 'victory') {
        tone(523, 0.15, 'triangle', 0.12, 0);
        tone(659, 0.15, 'triangle', 0.12, 0.12);
        tone(784, 0.2, 'triangle', 0.12, 0.24);
        tone(1046, 0.35, 'triangle', 0.13, 0.38);
      } else if (kind === 'defeat') {
        tone(311, 0.22, 'sawtooth', 0.1, 0, 260);
        tone(233, 0.32, 'sawtooth', 0.1, 0.2, 165);
      }
    },
  };
}
