import { useEffect, useRef } from "react";
import type { Mic } from "./mic.ts";

const BARS = 26;
const EVERY_MS = 55;

/** Dots that rise with the voice and drift left, so it is plain the microphone is hearing you. Flat dots mean it isn't. */
export function Waveform({ mic }: { mic: Mic }) {
  const row = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const bars = [...row.current!.children] as HTMLElement[];
    const heights = new Array<number>(BARS).fill(0);
    let peak = -42; // Quieter than this is the room, not a voice.
    const timer = setInterval(() => {
      // Decibels, measured down from this voice's own peak, so loud and faint microphones both show a clear shape.
      const loudness = 20 * Math.log10(Math.max(mic.level, 1e-5));
      peak = Math.max(peak - 0.05, loudness);
      heights.shift();
      heights.push(Math.min(1, Math.max(0, (loudness - peak + 24) / 24) ** 1.4));
      bars.forEach((bar, i) => (bar.style.height = `${4 + heights[i] * 30}px`));
    }, EVERY_MS);
    return () => clearInterval(timer);
  }, [mic]);
  return <span className="waveform" ref={row} aria-hidden="true">{Array.from({ length: BARS }, (_, i) => <i key={i} />)}</span>;
}
