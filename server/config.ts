import OpenAI from "openai";
import { cachedTokens, type Model } from "../core/llm.ts";
import { TRAINER } from "../core/safety.ts";

const env = process.env;

export const config = {
  port: Number(env.PORT ?? 5180),
  apiKey: env.DEEPSEEK_API_KEY ?? "",
  baseURL: env.DEEPSEEK_BASE_URL ?? "https://api.deepseek.com",
  model: env.DEEPSEEK_MODEL ?? "deepseek-flash",
  /** Transcription, and the quick model that reads each line. */
  groqKey: env.GROQ_API_KEY ?? "",
  /** A second opinion on lines the first transcription was unsure of. */
  openaiKey: env.OPENAI_API_KEY ?? "",
  /** Who a distressed student is sent to. Change it for each placement. */
  trainer: env.TRAINER_CONTACT ?? TRAINER,
};

/**
 * DeepSeek list prices in USD per million tokens, read on 23 December 2026 from
 * https://api-docs.deepseek.com/quick_start/pricing
 * Peak is 01:00-04:00 and 06:00-10:00 UTC, Monday to Friday. Off-peak is half.
 */
const PEAK = { fresh: 0.3, cached: 0.006, output: 1.2 };

export function isPeak(at: Date): boolean {
  const day = at.getUTCDay();
  const hour = at.getUTCHours();
  if (day === 0 || day === 6) return false;
  return (hour >= 1 && hour < 4) || (hour >= 6 && hour < 10);
}

export function priceOf(
  tokens: { input: number; cached: number; output: number },
  at = new Date(),
): number {
  const fresh = tokens.input - tokens.cached;
  const usd = (fresh * PEAK.fresh + tokens.cached * PEAK.cached + tokens.output * PEAK.output) / 1e6;
  return isPeak(at) ? usd : usd / 2;
}

/** gpt-oss-120b, USD per million tokens, read on 23 December 2026 from https://console.groq.com/docs/model/openai/gpt-oss-120b */
const GROQ = { fresh: 0.33, cached: 0.17, output: 0.71 };

export const deepseek: Model = {
  // The SDK refuses an empty key, and the page explains a missing one better than a crash does.
  client: new OpenAI({ apiKey: config.apiKey || "missing", baseURL: config.baseURL, timeout: 20_000, maxRetries: 1 }),
  name: config.model,
  settings: { thinking: { type: "disabled" } },
  limit: "max_tokens",
  cost: (u) => priceOf({ input: u.prompt_tokens, cached: cachedTokens(u), output: u.completion_tokens }),
};

/** Reads each student line. Half the wait of the main model, which steps in if this one fails. */
export const quickReader: Model | undefined = config.groqKey
  ? {
      client: new OpenAI({ apiKey: config.groqKey, baseURL: "https://api.groq.com/openai/v1", timeout: 3_000, maxRetries: 0 }),
      name: "openai/gpt-oss-120b",
      settings: { reasoning_effort: "low" },
      limit: "max_completion_tokens",
      cost: (u) => ((u.prompt_tokens - cachedTokens(u)) * GROQ.fresh + cachedTokens(u) * GROQ.cached + u.completion_tokens * GROQ.output) / 1e6,
    }
  : undefined;
