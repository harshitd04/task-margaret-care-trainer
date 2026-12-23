export type ProviderName = "openrouter" | "openai";

/** `perVisit` is roughly what a full 14-line visit costs, measured on 23 December 2026. */
export const PROVIDERS = {
  openrouter: { title: "OpenRouter", url: "https://openrouter.ai/api/v1", check: "/key", getKey: "https://openrouter.ai/settings/keys", perVisit: "$0.02" },
  openai: { title: "OpenAI", url: "https://api.openai.com/v1", check: "/models", getKey: "https://platform.openai.com/api-keys", perVisit: "$0.20" },
} as const;

/** The two providers' keys start differently, so nobody has to say which one they have. */
export function providerOf(key: string): ProviderName | null {
  if (/^sk-or-[\w-]{20,}$/.test(key)) return "openrouter";
  if (/^sk-(?!or-|ant-)[\w-]{20,}$/.test(key)) return "openai";
  return null;
}
