import { EAR_SAMPLE_RATE, readyForEars, realWords, toWav } from "../core/sound.ts";
import { config } from "./config.ts";

// Speech to text for the laptop version. Groq answers in about a quarter of a second
// but slips on faint or accented speech, and says how sure it was. When it is unsure,
// OpenAI's slower and more accurate model hears the same line. In a test of 36 noisy
// lines that cut the errors from 8.9% to 6.2% while asking twice on only one in five.
const SURE_ENOUGH = -0.3;
const CONTEXT = "A care student talks with Margaret Hale, 82, in a care home, about having a shower.";
/** What Whisper tends to write when a recording holds nothing but noise. */
const NOISE = /^(thank you|thanks|thanks for watching|you|bye|okay)?[.! ]*$/i;

type Heard = { text: string; usd: number; sure: number };

async function ask(url: string, key: string, wait: number, fields: Record<string, string>, wav: Uint8Array<ArrayBuffer>) {
  const form = new FormData();
  form.set("file", new File([wav], "line.wav", { type: "audio/wav" }));
  form.set("language", "en");
  for (const [name, value] of Object.entries(fields)) form.set(name, value);
  const reply = await fetch(url, { method: "POST", headers: { Authorization: `Bearer ${key}` }, body: form, signal: AbortSignal.timeout(wait) });
  if (!reply.ok) throw new Error(`HTTP ${reply.status} ${(await reply.text()).slice(0, 200)}`);
  return (await reply.json()) as { text: string; segments?: { avg_logprob: number }[] };
}

async function groq(wav: Uint8Array<ArrayBuffer>, seconds: number): Promise<Heard> {
  const reply = await ask("https://api.groq.com/openai/v1/audio/transcriptions", config.groqKey, 3_000, {
    model: "whisper-large-v3-turbo", response_format: "verbose_json", temperature: "0", prompt: CONTEXT,
  }, wav);
  const sure = Math.min(0, ...(reply.segments ?? []).map((s) => s.avg_logprob));
  // $0.04 an hour, with every request billed as at least ten seconds.
  return { text: reply.text, sure, usd: (Math.max(10, seconds) * 0.04) / 3600 };
}

async function openai(wav: Uint8Array<ArrayBuffer>, seconds: number): Promise<Heard> {
  const reply = await ask("https://api.openai.com/v1/audio/transcriptions", config.openaiKey, 6_000, { model: "gpt-transcribe" }, wav);
  return { text: reply.text, sure: 0, usd: (seconds * 0.0045) / 60 };
}

export async function listen(samples: Float32Array): Promise<{ text: string; usd?: number }> {
  const clear = readyForEars(samples);
  if (!clear) return { text: "" };
  const wav = toWav(clear, EAR_SAMPLE_RATE);
  const seconds = samples.length / EAR_SAMPLE_RATE;
  const failed = (who: string) => (error: Error) => void console.error(`${who} transcription:`, error.message);

  const first = config.groqKey ? await groq(wav, seconds).catch(failed("Groq")) : undefined;
  if (first && (first.sure >= SURE_ENOUGH || !config.openaiKey)) return finish(first.text, first.usd);
  const second = config.openaiKey ? await openai(wav, seconds).catch(failed("OpenAI")) : undefined;
  if (!first && !second) throw new Error("No transcription service answered.");
  // Now and then the second model writes English speech in another script.
  const best = second && /[a-z]/i.test(second.text) ? second : first;
  return finish(best?.text ?? "", (first?.usd ?? 0) + (second?.usd ?? 0));
}

const finish = (text: string, usd: number) => ({ text: NOISE.test(text.trim()) ? "" : realWords(text), usd });
