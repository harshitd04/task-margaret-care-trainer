import OpenAI from "openai";
import { cachedTokens, type Model } from "./llm.ts";
import { PROVIDERS, type ProviderName } from "./keys.ts";
import { EAR_SAMPLE_RATE, PACE, readyForEars, realWords, toBase64, toWav } from "./sound.ts";
import type { Clip, Speech } from "./types.ts";

// The hosted version: everything Margaret needs, from one key the visitor brings.
// Prices are USD list prices, read on 23 December 2026.

const clientFor = (provider: ProviderName, apiKey: string) =>
  new OpenAI({
    apiKey,
    baseURL: PROVIDERS[provider].url,
    timeout: 20_000,
    maxRetries: 1,
    // Safe here because it is the visitor's own key in the visitor's own browser.
    dangerouslyAllowBrowser: true,
  });

export function modelFor(provider: ProviderName, apiKey: string): Model {
  const client = clientFor(provider, apiKey);
  if (provider === "openrouter") {
    return {
      client,
      name: "deepseek/deepseek-v4.1-flash-1214",
      settings: { reasoning: { enabled: false }, usage: { include: true }, provider: { data_collection: "deny", sort: "latency" } },
      limit: "max_tokens",
      cost: (usage) => (usage as { cost?: number }).cost ?? 0,
    };
  }
  return {
    client,
    name: "gpt-6-luna",
    settings: { reasoning_effort: "none" },
    limit: "max_completion_tokens",
    cost: (u) => ((u.prompt_tokens - cachedTokens(u)) * 0.1 + cachedTokens(u) * 0.01 + u.completion_tokens * 0.5) / 1e6,
  };
}

/** OpenRouter can reach a much quicker model for reading each line. OpenAI's is quick already. */
export function readerFor(provider: ProviderName, apiKey: string): Model | undefined {
  if (provider !== "openrouter") return undefined;
  return {
    ...modelFor(provider, apiKey),
    name: "openai/gpt-oss-120b",
    settings: { reasoning: { effort: "low" }, usage: { include: true }, provider: { data_collection: "deny", order: ["groq", "cerebras"] } },
  };
}

export function speechFor(provider: ProviderName, apiKey: string): Speech {
  const client = clientFor(provider, apiKey);
  return provider === "openrouter" ? openRouterSpeech(client) : openAISpeech(client);
}

function openRouterSpeech(client: OpenAI): Speech {
  return {
    async listen(samples) {
      const clear = readyForEars(samples);
      if (!clear) return { text: "" };
      const ask = async (model: string, provider?: object) => {
        const reply = await client.post<{ text: string; usage?: { cost?: number } }>("/audio/transcriptions", {
          body: { model, provider, language: "en", input_audio: { data: toBase64(toWav(clear, EAR_SAMPLE_RATE)), format: "wav" } },
        });
        return { text: realWords(reply.text), usd: reply.usage?.cost };
      };
      // The accurate model usually takes a second but now and then stalls for six.
      return backedUp(
        () => ask("openai/gpt-transcribe"),
        () => ask("openai/whisper-large-v3-turbo", { order: ["groq"] }),
        2_000,
      );
    },
    // Kokoro, the same voice the laptop version runs locally.
    async speak(text, who, mood = "guarded"): Promise<Clip> {
      const reply = await client.post<Response>("/audio/speech", {
        body: {
          model: "hexgrad/kokoro-82m",
          input: text,
          voice: who === "margaret" ? "bf_emma" : "bm_george",
          speed: who === "margaret" ? PACE[mood] : 0.98,
          response_format: "mp3",
          // The same voice in under a second. The default host took nearly five.
          provider: { order: ["together"] },
        },
        __binaryResponse: true,
      });
      return {
        audio: toBase64(new Uint8Array(await reply.arrayBuffer())),
        rate: who === "margaret" ? 0.93 : 1,
        usd: text.length * 4e-6,
      };
    },
  };
}

/** Starts the second way if the first fails or is slow, and takes whichever answers first. */
export async function backedUp<T>(first: () => Promise<T>, second: () => Promise<T>, patience: number): Promise<T> {
  let begin = () => {};
  const turn = new Promise<void>((resolve) => (begin = resolve));
  const timer = setTimeout(begin, patience);
  let settled = false;
  const main = first().finally(() => clearTimeout(timer));
  main.then(() => (settled = true), begin);
  const spare = turn.then(() => (settled ? main : second()));
  return Promise.any([main, spare]).catch(() => main);
}

const READ_ALOUD = "You are a voice actor reading a script. Say the user's text aloud exactly as written, word for word. Never answer it, change it or add to it.";
const MANNER = {
  margaret: "Voice: an 82-year-old woman from the north of England, a little frail and unhurried.",
  app: "Voice: a calm, kind trainer with a British accent.",
};
const MOOD_MANNER = { withdrawn: "Flat and hurt.", guarded: "Wary.", settled: "Easier now.", warm: "Warm and fond." };

function openAISpeech(client: OpenAI): Speech {
  return {
    async listen(samples) {
      const clear = readyForEars(samples);
      if (!clear) return { text: "" };
      const file = new File([toWav(clear, EAR_SAMPLE_RATE)], "line.wav", { type: "audio/wav" });
      const reply = await client.audio.transcriptions.create({ model: "gpt-transcribe", file, language: "en" });
      return { text: realWords(reply.text), usd: (samples.length / EAR_SAMPLE_RATE / 60) * 0.0045 };
    },
    // OpenAI's plain text-to-speech models close on 6 January 2027, so this asks its
    // audio chat model to read the line, and checks that it did.
    async speak(text, who, mood = "guarded"): Promise<Clip> {
      let usd = 0;
      for (let attempt = 0; attempt < 2; attempt++) {
        const reply = await client.chat.completions.create({
          model: "gpt-audio-1.5",
          modalities: ["text", "audio"],
          audio: { voice: who === "margaret" ? "sage" : "cedar", format: "mp3" },
          messages: [
            { role: "system", content: `${READ_ALOUD} ${MANNER[who]} ${who === "margaret" ? MOOD_MANNER[mood] : ""}` },
            { role: "user", content: `Read aloud: ${text}` },
          ],
        });
        const out = reply.usage?.completion_tokens_details;
        usd += ((reply.usage?.prompt_tokens ?? 0) * 2.5 + (out?.audio_tokens ?? 0) * 64 + 40 * 10) / 1e6;
        const clip = reply.choices[0]?.message.audio;
        if (clip && sameWords(clip.transcript, text)) return { audio: clip.data, rate: 1, usd };
      }
      return { audio: "", rate: 1, usd }; // Better silent, with the right words on screen, than saying the wrong ones.
    },
  };
}

export function sameWords(a: string, b: string): boolean {
  const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  return words(a) === words(b);
}
