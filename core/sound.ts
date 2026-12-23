import type { Mood } from "./types.ts";

export const EAR_SAMPLE_RATE = 16_000;
/** How fast she speaks in each mood. */
export const PACE: Record<Mood, number> = { withdrawn: 0.92, guarded: 0.92, settled: 0.94, warm: 0.92 };

/** Speech models invent words when given silence, so quiet recordings stop here. */
const QUIETEST_SPEECH = 0.004;
export const someoneSpoke = (samples: Float32Array): boolean =>
  samples.length >= EAR_SAMPLE_RATE * 0.3 && loudestMoment(samples) >= QUIETEST_SPEECH;

export const realWords = (text: string): string => (/[a-z0-9]/i.test(text) ? text.trim() : "");

/** RMS of the loudest tenth of a second. */
export function loudestMoment(samples: Float32Array): number {
  const size = EAR_SAMPLE_RATE / 10;
  let loudest = 0;
  for (let start = 0; start < samples.length; start += size) {
    let sum = 0;
    const end = Math.min(start + size, samples.length);
    for (let i = start; i < end; i++) sum += samples[i] ** 2;
    loudest = Math.max(loudest, Math.sqrt(sum / (end - start)));
  }
  return loudest;
}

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
