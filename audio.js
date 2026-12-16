export function createAudio() {
  let context = null;
  let enabled = true;
  let lastPullAt = 0;

  function ensureContext() {
    if (!enabled || typeof window === 'undefined') return null;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    if (!context) context = new AudioContextClass();
    if (context.state === 'suspended') {
      context.resume().catch(() => {});
    }
    return context;
  }

  function tone(frequency, duration, options = {}) {
    const ctx = ensureContext();
    if (!ctx) return;
    const {
      type = 'sine',
      gain = 0.035,
      delay = 0,
      slideTo = null
    } = options;
    const start = ctx.currentTime + delay;
    const oscillator = ctx.createOscillator();
    const volume = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    if (slideTo) {
      oscillator.frequency.exponentialRampToValueAtTime(slideTo, start + duration);
    }
    volume.gain.setValueAtTime(0.0001, start);
    volume.gain.exponentialRampToValueAtTime(gain, start + 0.012);
    volume.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(volume);
    volume.connect(ctx.destination);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.03);
  }

  return {
    unlock() {
      ensureContext();
    },

    setEnabled(value) {
      enabled = Boolean(value);
    },

    isEnabled() {
      return enabled;
    },

    play(name) {
      if (!enabled) return;
      if (name === 'tap') {
        tone(520, 0.055, { type: 'sine', gain: 0.022 });
      } else if (name === 'wrap') {
        tone(440, 0.07, { type: 'triangle', gain: 0.028, slideTo: 560 });
      } else if (name === 'tie') {
        tone(660, 0.08, { type: 'sine', gain: 0.032 });
        tone(880, 0.1, { type: 'sine', gain: 0.03, delay: 0.06 });
      } else if (name === 'untie') {
        tone(360, 0.12, { type: 'sawtooth', gain: 0.022, slideTo: 220 });
      } else if (name === 'pull') {
        const now = Date.now();
        if (now - lastPullAt < 140) return;
        lastPullAt = now;
        tone(155, 0.055, { type: 'triangle', gain: 0.015, slideTo: 125 });
      } else if (name === 'success') {
        [523, 659, 784, 1046].forEach((frequency, index) => {
          tone(frequency, 0.18, { type: 'sine', gain: 0.035, delay: index * 0.08 });
        });
      } else if (name === 'fail') {
        tone(330, 0.14, { type: 'triangle', gain: 0.032, slideTo: 247 });
        tone(247, 0.16, { type: 'triangle', gain: 0.03, delay: 0.12, slideTo: 165 });
      }
    }
  };
}
