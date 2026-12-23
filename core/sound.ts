import type { Mood } from "./types.ts";

export const EAR_SAMPLE_RATE = 16_000;
/** How fast she speaks in each mood. */
export const PACE: Record<Mood, number> = { withdrawn: 0.92, guarded: 0.92, settled: 0.94, warm: 0.92 };

/** Below this a microphone is muted or not really there. */
export const DEAD_SILENCE = 0.0008;
const CLEARLY_LOUD = 0.02;
const COMFORTABLE = 0.1;

/**
 * Speech models invent words when given silence, so recordings with nobody in them
 * stop here. Quiet microphones are common, so a voice counts if it stands out from
 * the room behind it, and is then turned up before the model hears it.
 */
export function readyForEars(samples: Float32Array): Float32Array | null {
  if (samples.length < EAR_SAMPLE_RATE * 0.3) return null;
  const levels = levelsOf(samples).sort((a, b) => a - b);
  const loudest = levels[levels.length - 1];
  const room = levels[Math.floor(levels.length * 0.1)];
  if (loudest < DEAD_SILENCE || (loudest < CLEARLY_LOUD && loudest < room * 1.8)) return null;
  const gain = Math.min(60, COMFORTABLE / loudest);
  return gain > 1 ? samples.map((v) => Math.max(-1, Math.min(1, v * gain))) : samples;
}

export const realWords = (text: string): string => (/[a-z0-9]/i.test(text) ? text.trim() : "");

/** RMS of each tenth of a second. */
function levelsOf(samples: Float32Array): number[] {
  const size = EAR_SAMPLE_RATE / 10;
  const levels: number[] = [];
  for (let start = 0; start + size <= samples.length; start += size) {
    let sum = 0;
    for (let i = start; i < start + size; i++) sum += samples[i] ** 2;
    levels.push(Math.sqrt(sum / size));
  }
  return levels;
}

export const loudestMoment = (samples: Float32Array): number => Math.max(0, ...levelsOf(samples));

export const fromInt16 = (pcm: ArrayBuffer): Float32Array => Float32Array.from(new Int16Array(pcm), (v) => v / 32768);

/** 16-bit mono WAV. */
export function toWav(samples: Float32Array, rate: number): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(44 + samples.length * 2);
  const view = new DataView(bytes.buffer);
  const word = (at: number, text: string) => bytes.set(new TextEncoder().encode(text), at);
  word(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  word(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  word(36, "data");
  view.setUint32(40, samples.length * 2, true);
  samples.forEach((s, i) => view.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, s)) * 32767), true));
  return bytes;
}

/** In pieces, because a long clip is too many arguments for one call. */
export function toBase64(bytes: Uint8Array): string {
  let text = "";
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
}
