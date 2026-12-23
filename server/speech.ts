import { env, pipeline } from "@huggingface/transformers";
import { KokoroTTS } from "kokoro-js";
import { EAR_SAMPLE_RATE, PACE, readyForEars, realWords, toBase64, toWav } from "../core/sound.ts";
import type { Clip, Mood, Speech } from "../core/types.ts";

// Both directions of speech run on this machine. Audio is never saved or sent out.
env.cacheDir = "./models";

const VOICE_MODEL = "onnx-community/Kokoro-82M-v1.0-ONNX";
const EAR_MODEL = "onnx-community/moonshine-base-ONNX";

let voice: KokoroTTS | null = null;
type Ear = (samples: Float32Array, options: object) => Promise<{ text: string }>;
let ear: Ear | null = null;

export async function loadSpeech(say: (line: string) => void = () => {}): Promise<void> {
  say("Margaret's voice (325 MB on first run)");
  // Full precision is about three times faster than the 8-bit file on a laptop CPU.
  voice = await KokoroTTS.from_pretrained(VOICE_MODEL, { dtype: "fp32", device: "cpu" });
  say("speech recognition (64 MB on first run)");
  // The library types this too widely for TypeScript to resolve, so it is narrowed here.
  const load = pipeline as unknown as (task: string, model: string, options: object) => Promise<Ear>;
  ear = await load("automatic-speech-recognition", EAR_MODEL, { dtype: "q8", device: "cpu" });
  await speak("Hello.", "margaret", "guarded");
}

const prepared = new Map<string, Clip>();

/** Records a fixed line ahead of time, so a distressed student never waits for it. */
export async function prepare(text: string, who: "margaret" | "app"): Promise<void> {
  prepared.set(text, await speak(text, who));
}

/** The app's own voice is a different person, so nobody mistakes it for Margaret. */
export async function speak(
  text: string,
  who: "margaret" | "app",
  mood: Mood = "guarded",
): Promise<Clip> {
  const ready = prepared.get(text);
  if (ready) return ready;
  if (!voice) throw new Error("The voice model is still loading.");
  const clip = await voice.generate(text, {
    voice: who === "margaret" ? "bf_emma" : "bm_george",
    speed: who === "margaret" ? PACE[mood] : 0.98,
  });
  return {
    audio: toBase64(toWav(clip.audio as Float32Array, clip.sampling_rate)),
    rate: who === "margaret" ? 0.93 : 1,
  };
}

async function listen(samples: Float32Array): Promise<{ text: string }> {
  if (!ear) throw new Error("Speech recognition is still loading.");
  const clear = readyForEars(samples);
  if (!clear) return { text: "" };
  const result = await ear(clear, {
    // About six tokens a second is the most real speech needs. Stops runaway repeats.
    max_new_tokens: Math.min(400, 12 + Math.ceil((samples.length / EAR_SAMPLE_RATE) * 6.5)),
  });
  return { text: realWords(result.text) };
}

export const localSpeech: Speech = { listen, speak };
