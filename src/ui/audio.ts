import type { Finish } from '../content/types.ts';

export const SOUND_PREF_KEY = 'jianghu.sound.v1';

let audioCtx: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;

export function isSoundEnabled(): boolean {
  try {
    return window.localStorage.getItem(SOUND_PREF_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function setSoundEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(SOUND_PREF_KEY, enabled ? 'on' : 'off');
  } catch {
    // Ignore storage failures for optional sound preference.
  }
}

export function toggleSound(): boolean {
  const next = !isSoundEnabled();
  setSoundEnabled(next);
  return next;
}

function getContext(): AudioContext | null {
  if (!isSoundEnabled() || typeof window === 'undefined') return null;
  try {
    if (!audioCtx) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      audioCtx = new Ctor();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  } catch {
    return null;
  }
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) {
    return noiseBuffer;
  }
  const length = Math.floor(ctx.sampleRate * 0.45);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    data[i] = Math.random() * 2 - 1;
  }
  noiseBuffer = buffer;
  return buffer;
}

function playTone(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  gainPeak: number,
  type: OscillatorType = 'triangle',
): void {
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playTap(): void {
  try {
    const ctx = getContext();
    if (!ctx) return;
    playTone(ctx, 520, 0, 0.065, 0.055, 'triangle');
    playTone(ctx, 780, 0.008, 0.045, 0.025, 'sine');
  } catch {
    // Graceful no-op.
  }
}

export function playTear(): void {
  try {
    const ctx = getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = getNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(1.8, now);
    filter.frequency.setValueAtTime(1350, now);
    filter.frequency.exponentialRampToValueAtTime(3400, now + 0.22);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.16, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.3);

    // Subtle crisp snap at the end of the tear seam.
    playTone(ctx, 660, 0.16, 0.09, 0.045, 'triangle');
  } catch {
    // Graceful no-op.
  }
}

export function playFlip(finish: Finish, isFirst = false): void {
  try {
    const ctx = getContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Soft parchment flick noise.
    const src = ctx.createBufferSource();
    src.buffer = getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(1.2, now);
    filter.frequency.setValueAtTime(900, now);
    filter.frequency.exponentialRampToValueAtTime(1800, now + 0.09);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.06, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.12);

    // Pentatonic chimes scaled by finish (D-major pentatonic: D E F# A B).
    if (finish === 'gold') {
      [587.33, 659.25, 880, 1174.66].forEach((freq, i) => {
        playTone(ctx, freq, 0.06 + i * 0.055, 0.52, 0.068, 'sine');
      });
    } else if (finish === 'silver') {
      playTone(ctx, 739.99, 0.06, 0.36, 0.055, 'sine');
      playTone(ctx, 987.77, 0.125, 0.42, 0.05, 'sine');
    } else if (isFirst) {
      playTone(ctx, 587.33, 0.06, 0.32, 0.048, 'triangle');
      playTone(ctx, 880, 0.14, 0.36, 0.038, 'sine');
    }
  } catch {
    // Graceful no-op.
  }
}

export function playCoin(count = 2): void {
  try {
    const ctx = getContext();
    if (!ctx) return;
    const hits = Math.max(1, Math.min(3, count));
    for (let i = 0; i < hits; i += 1) {
      const offset = i * 0.085;
      playTone(ctx, 1318.51 + i * 65, offset, 0.24, 0.048, 'sine');
      playTone(ctx, 2637.02 + i * 110, offset, 0.14, 0.018, 'sine');
    }
  } catch {
    // Graceful no-op.
  }
}

export function playSpread(cardCount = 5): void {
  try {
    const ctx = getContext();
    if (!ctx) return;
    const hits = Math.max(1, Math.min(5, cardCount));
    for (let i = 0; i < hits; i += 1) {
      playTone(ctx, 420 + i * 52, i * 0.045, 0.07, 0.03, 'triangle');
    }
  } catch {
    // Graceful no-op.
  }
}

export function playUnlock(): void {
  try {
    const ctx = getContext();
    if (!ctx) return;
    [587.33, 739.99, 880].forEach((freq, i) => {
      playTone(ctx, freq, i * 0.08, 0.45, 0.055, 'sine');
    });
  } catch {
    // Graceful no-op.
  }
}
