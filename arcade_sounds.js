(() => {
  "use strict";

  const STORAGE_KEY = "guess0011.arcade.sound.enabled";
  let enabled = true;
  let audioContext = null;

  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved !== null) enabled = saved === "true";
  } catch (_) {}

  function updateToggle() {
    const button = document.getElementById("arcade-sound-toggle");
    if (!button) return;
    button.textContent = enabled ? "🔊 صدا: روشن" : "🔇 صدا: خاموش";
    button.setAttribute("aria-pressed", String(enabled));
    button.setAttribute("aria-label", enabled ? "خاموش کردن افکت‌های صوتی" : "روشن کردن افکت‌های صوتی");
    button.title = enabled ? "افکت‌های صوتی روشن‌اند" : "افکت‌های صوتی خاموش‌اند";
  }

  function getContext() {
    if (!enabled) return null;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    if (!audioContext) audioContext = new AudioContextClass();
    if (audioContext.state === "suspended") audioContext.resume().catch(() => {});
    return audioContext;
  }

  function tone(ctx, frequency, duration, options = {}) {
    const startAt = ctx.currentTime + (options.delay || 0);
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    const peak = options.volume ?? 0.045;
    oscillator.type = options.type || "triangle";
    oscillator.frequency.setValueAtTime(Math.max(40, frequency), startAt);
    if (options.endFrequency) {
      oscillator.frequency.exponentialRampToValueAtTime(Math.max(40, options.endFrequency), startAt + duration);
    }
    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), startAt + Math.min(0.012, duration * 0.22));
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
    oscillator.connect(gain);
    gain.connect(ctx.destination);
    oscillator.start(startAt);
    oscillator.stop(startAt + duration + 0.025);
  }

  const effects = {
    "chess-move": ctx => tone(ctx, 245, 0.075, { endFrequency: 155, type: "triangle", volume: 0.035 }),
    "chess-capture": ctx => {
      tone(ctx, 310, 0.11, { endFrequency: 105, type: "triangle", volume: 0.055 });
      tone(ctx, 150, 0.09, { delay: 0.035, endFrequency: 90, type: "sine", volume: 0.035 });
    },
    "chess-check": ctx => {
      tone(ctx, 520, 0.12, { type: "sine", volume: 0.04 });
      tone(ctx, 690, 0.14, { delay: 0.105, type: "sine", volume: 0.045 });
    },
    "chess-end": ctx => {
      tone(ctx, 440, 0.16, { endFrequency: 370, volume: 0.04 });
      tone(ctx, 330, 0.23, { delay: 0.16, endFrequency: 220, volume: 0.045 });
    },
    "snake-step": ctx => tone(ctx, 235, 0.035, { endFrequency: 205, type: "sine", volume: 0.012 }),
    "snake-eat": ctx => {
      tone(ctx, 520, 0.075, { type: "square", volume: 0.025 });
      tone(ctx, 790, 0.095, { delay: 0.065, type: "triangle", volume: 0.035 });
    },
    "snake-over": ctx => {
      tone(ctx, 300, 0.14, { endFrequency: 185, type: "triangle", volume: 0.045 });
      tone(ctx, 155, 0.23, { delay: 0.12, endFrequency: 85, type: "sine", volume: 0.04 });
    },
    "pacman-dot": ctx => tone(ctx, 700, 0.045, { endFrequency: 520, type: "square", volume: 0.018 }),
    "pacman-power": ctx => {
      tone(ctx, 390, 0.11, { type: "square", volume: 0.035 });
      tone(ctx, 590, 0.12, { delay: 0.085, type: "square", volume: 0.035 });
      tone(ctx, 880, 0.17, { delay: 0.17, type: "triangle", volume: 0.04 });
    },
    "pacman-ghost": ctx => {
      tone(ctx, 480, 0.08, { endFrequency: 760, type: "triangle", volume: 0.04 });
      tone(ctx, 980, 0.11, { delay: 0.075, endFrequency: 1240, type: "sine", volume: 0.035 });
    },
    "pacman-hit": ctx => {
      tone(ctx, 175, 0.17, { endFrequency: 75, type: "sawtooth", volume: 0.04 });
    },
    "pacman-level": ctx => {
      tone(ctx, 440, 0.1, { volume: 0.035 });
      tone(ctx, 554, 0.1, { delay: 0.09, volume: 0.035 });
      tone(ctx, 659, 0.18, { delay: 0.18, volume: 0.04 });
    },
    "pacman-over": ctx => {
      tone(ctx, 420, 0.13, { endFrequency: 300, volume: 0.04 });
      tone(ctx, 280, 0.16, { delay: 0.12, endFrequency: 175, volume: 0.04 });
      tone(ctx, 155, 0.22, { delay: 0.26, endFrequency: 80, volume: 0.035 });
    }
  };

  function play(name) {
    if (!enabled || !effects[name]) return;
    const ctx = getContext();
    if (!ctx) return;
    try { effects[name](ctx); } catch (_) {}
  }

  function setEnabled(value) {
    enabled = Boolean(value);
    try { localStorage.setItem(STORAGE_KEY, String(enabled)); } catch (_) {}
    if (enabled) getContext();
    updateToggle();
  }

  document.addEventListener("pointerdown", () => { if (enabled) getContext(); }, { passive: true });
  document.addEventListener("keydown", () => { if (enabled) getContext(); }, { passive: true });
  document.getElementById("arcade-sound-toggle")?.addEventListener("click", () => {
    setEnabled(!enabled);
    if (enabled) play("chess-move");
  });
  document.addEventListener("DOMContentLoaded", updateToggle);
  updateToggle();

  window.ArcadeSFX = Object.freeze({ play, setEnabled, isEnabled: () => enabled });
})();
