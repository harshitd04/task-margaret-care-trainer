import { providerOf, PROVIDERS, type ProviderName } from "../../core/keys.ts";

// The visitor's key lives in this tab only. Closing the tab forgets it, and it is
// sent nowhere except to the provider it belongs to.
const SLOT = "provider-key";

export function savedKey(): { key: string; provider: ProviderName } | null {
  const key = sessionStorage.getItem(SLOT) ?? "";
  const provider = providerOf(key);
  return provider && { key, provider };
}

export const forgetKey = () => sessionStorage.removeItem(SLOT);

/** Asks the provider about the key, which is free, and keeps it only if it works. */
export async function saveKey(typed: string): Promise<void> {
  const key = typed.trim();
  const provider = providerOf(key);
  if (!provider) throw new Error("That isn’t an OpenRouter or OpenAI key.");
  const { title, url, check } = PROVIDERS[provider];
  const reply = await fetch(url + check, { headers: { Authorization: `Bearer ${key}` } }).catch(() => {
    throw new Error(`Couldn’t reach ${title}. Check the internet and try again.`);
  });
  // A restricted OpenAI key may not list models (403) and still work for a visit.
  if (reply.status === 401) throw new Error(`${title} didn’t accept that key.`);
  if (provider === "openrouter" && reply.ok) {
    const left = (await reply.json())?.data?.limit_remaining;
    if (typeof left === "number" && left <= 0) throw new Error("That key has no credit left.");
  }
  sessionStorage.setItem(SLOT, key);
}
