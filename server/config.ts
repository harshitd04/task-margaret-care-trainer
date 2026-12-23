import OpenAI from "openai";
import { cachedTokens, type Model } from "../core/llm.ts";
import { TRAINER } from "../core/safety.ts";

const env = process.env;

export const config = {
  port: Number(env.PORT ?? 5180),
  apiKey: env.DEEPSEEK_API_KEY ?? "",
  baseURL: env.DEEPSEEK_BASE_URL ?? "https://api.deepseek.com",
  model: env.DEEPSEEK_MODEL ?? "deepseek-flash",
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

export const deepseek: Model = {
  // The SDK refuses an empty key, and the page explains a missing one better than a crash does.
  client: new OpenAI({ apiKey: config.apiKey || "missing", baseURL: config.baseURL, timeout: 20_000, maxRetries: 1 }),
  name: config.model,
  settings: { thinking: { type: "disabled" } },
  limit: "max_tokens",
  cost: (u) => priceOf({ input: u.prompt_tokens, cached: cachedTokens(u), output: u.completion_tokens }),
};
