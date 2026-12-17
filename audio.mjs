export function createAudio({ sound = true, music = true, vibration = true } = {}) {
  let ctx = null;
  let sfxGain = null;
  let bgmGain = null;
  let voices = 0;
  let bgmTimer = 0;
  let bgmStep = 0;
  let paused = false;

  const flags = {
    sound: Boolean(sound),
    music: Boolean(music),
    vibration: Boolean(vibration),
  };

  function ensureContext() {
    if (typeof window === 'undefined') return null;
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;
    if (!ctx) {
      try {
        ctx = new AudioCtor();
        sfxGain = ctx.createGain();
        sfxGain.gain.value = flags.sound ? 0.65 : 0;
        sfxGain.connect(ctx.destination);

        bgmGain = ctx.createGain();
        bgmGain.gain.value = flags.music && !paused ? 0.045 : 0;
        bgmGain.connect(ctx.destination);
      } catch {
        ctx = null;
      }
    }
    return ctx;
  }

  function syncGains() {
    if (!ctx) return;
    const now = ctx.currentTime;
    if (sfxGain) sfxGain.gain.setTargetAtTime(flags.sound ? 0.65 : 0, now, 0.02);
    if (bgmGain) bgmGain.gain.setTargetAtTime(flags.music && !paused ? 0.045 : 0, now, 0.05);
  }

  function unlock() {
    const audio = ensureContext();
    if (!audio) return;
    if (audio.state === 'suspended') {
      audio.resume().catch(() => {});
    }
    syncGains();
    if (flags.music && !bgmTimer && !paused) startMusic();
  }

  function tone(freqStart, freqEnd, dur, vol = 0.12, delay = 0, type = 'sine', dest = 'sfx') {
    if (!ctx || voices >= 18) return;
    if (dest === 'sfx' && !flags.sound) return;
    if (dest === 'bgm' && (!flags.music || paused)) return;
    const targetGain = dest === 'bgm' ? bgmGain : sfxGain;
    if (!targetGain) return;

    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    const t = ctx.currentTime + Math.max(0, delay);
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(40, freqStart), t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t + Math.max(0.01, dur));

    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(vol, t + 0.007);
    env.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.02, dur));

    osc.connect(env).connect(targetGain);
    voices++;
    osc.onended = () => {
      try { osc.disconnect(); env.disconnect(); } catch {}
      voices = Math.max(0, voices - 1);
    };
    osc.start(t);
    osc.stop(t + dur + 0.015);
  }

  // Cheerful gentle marimba progression (C major / pentatonic feel)
  const BGM_NOTES = [
    523.25, 659.25, 783.99, 659.25,
    587.33, 698.46, 880.00, 698.46,
    523.25, 659.25, 783.99, 1046.5,
    783.99, 659.25, 587.33, 493.88,
  ];

  function startMusic() {
    if (bgmTimer || typeof window === 'undefined') return;
    ensureContext();
    syncGains();
    bgmTimer = window.setInterval(() => {
      if (!ctx || ctx.state !== 'running' || !flags.music || paused || document.hidden) return;
      const note = BGM_NOTES[bgmStep % BGM_NOTES.length];
      bgmStep++;
      tone(note, note * 0.996, 0.28, 0.42, 0, 'sine', 'bgm');
      if (bgmStep % 4 === 1) {
        tone(note * 0.5, note * 0.5, 0.45, 0.28, 0, 'triangle', 'bgm');
      }
    }, 340);
  }

  function stopMusic() {
    if (bgmTimer) {
      clearInterval(bgmTimer);
      bgmTimer = 0;
    }
  }

  function setPaused(nextPaused) {
    paused = Boolean(nextPaused);
    syncGains();
  }

  function setFlags(next = {}) {
    if (typeof next.sound === 'boolean') flags.sound = next.sound;
    if (typeof next.music === 'boolean') flags.music = next.music;
    if (typeof next.vibration === 'boolean') flags.vibration = next.vibration;
    syncGains();
    if (flags.music && !bgmTimer && ctx) startMusic();
  }

  function vibrate(pattern = 14) {
    if (!flags.vibration) return;
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(pattern);
      }
    } catch {}
  }

  function playSfx(name, opts = {}) {
    if (!flags.sound) return;
    unlock();
    if (!ctx) return;

    switch (name) {
      case 'tap': {
        const c = opts.color ?? 0;
        tone(480 + 42 * c, 210, 0.095, 0.16);
        tone(1010, 740, 0.06, 0.045, 0.008);
        vibrate(10);
        break;
      }
      case 'fly':
        tone(540, 860, 0.08, 0.06, 0, 'sine');
        break;
      case 'land': {
        const slot = opts.slot ?? 0;
        tone(610 + slot * 32, 900 + slot * 38, 0.10, 0.08);
        break;
      }
      case 'match3':
        [660, 830, 988].forEach((f, i) => tone(f, f * 1.06, 0.21, 0.12, i * 0.052));
        vibrate([14, 24, 18]);
        break;
      case 'bump': {
        const s = Math.max(0.15, Math.min(1, opts.strength ?? 0.4));
        tone(176, 65, 0.072, 0.12 * s, 0, 'triangle');
        break;
      }
      case 'blocked':
        tone(188, 146, 0.10, 0.055, 0, 'triangle');
        break;
      case 'basket':
        tone(183, 96, 0.12, 0.13, 0, 'triangle');
        [524, 660, 785, 1046].forEach((f, i) => tone(f, f * 1.023, 0.20, 0.095, 0.08 + i * 0.072));
        vibrate([18, 30, 26]);
        break;
      case 'toyCatch':
        tone(152, 72, 0.13, 0.15, 0, 'triangle');
        vibrate(16);
        break;
      case 'win':
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, f * 1.015, 0.25, 0.13, i * 0.085));
        break;
      case 'fail':
        [447, 336, 244].forEach((f, i) => tone(f, f - 54, 0.18, 0.095, i * 0.093, 'triangle'));
        vibrate([22, 40, 22]);
        break;
      case 'rescue':
        tone(310, 790, 0.18, 0.12);
        tone(520, 980, 0.15, 0.08, 0.05);
        break;
      case 'coin':
        tone(988, 1318, 0.12, 0.11);
        tone(1318, 1568, 0.15, 0.09, 0.06);
        break;
      case 'popupOpen':
        tone(420, 620, 0.09, 0.07, 0, 'sine');
        break;
      case 'popupClose':
        tone(520, 340, 0.08, 0.06, 0, 'sine');
        break;
      case 'uiClick':
      default:
        tone(640, 820, 0.055, 0.075, 0, 'sine');
        break;
    }
  }

  return {
    unlock,
    setFlags,
    setPaused,
    playSfx,
    startMusic,
    stopMusic,
    vibrate,
    destroy() {
      stopMusic();
      if (ctx) {
        try { ctx.close(); } catch {}
        ctx = null;
      }
    },
  };
}
