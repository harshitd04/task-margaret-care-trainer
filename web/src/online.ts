// The hosted version. The whole visit runs in this tab with the visitor's own key,
// so there is no server to trust with it. Mirrors the functions in api.ts.
import OpenAI from "openai";
import { PROVIDERS, type ProviderName } from "../../core/keys.ts";
import { OPENING } from "../../core/margaret.ts";
import { modelFor, readerFor, speechFor } from "../../core/providers.ts";
import { stepOutCard, TRAINER } from "../../core/safety.ts";
import { checkCanSpeak, finishSession, newSession, Refusal, takeTurn, type Session } from "../../core/session.ts";
import { fromInt16 } from "../../core/sound.ts";
import type { Clip, DebriefReply, Delivery, Health, Speech, StepOut, TurnEvent } from "../../core/types.ts";
import { savedKey } from "./key.ts";

/** Recorded ahead of time, so a distressed student never waits on a provider. */
const recorded = fetch("/recorded-lines.json")
  .then((r) => r.json() as Promise<Record<string, string>>)
  .catch(() => ({}) as Record<string, string>);

let session: Session | undefined;
let speech: Speech | undefined;
const openings = new Map<string, Promise<Clip>>();

/** Margaret's recorded first words are in OpenRouter's voice, so with OpenAI she says them live. */
function withRecordings(live: Speech, provider: ProviderName): Speech {
  return {
    listen: live.listen,
    async speak(text, who, mood) {
      const audio = who === "app" || provider === "openrouter" ? (await recorded)[text] : undefined;
      return audio ? { audio, rate: who === "margaret" ? 0.93 : 1 } : live.speak(text, who, mood);
    },
  };
}

/** Turns a provider's refusal into something the visitor can act on. */
function explain(error: unknown): Error {
  if (error instanceof Refusal) return error;
  const title = PROVIDERS[savedKey()?.provider ?? "openrouter"].title;
  console.error((error as Error).message);
  if (error instanceof OpenAI.APIError) {
    if (error.status === 401) return new Error(`${title} didn’t accept your key.`);
    if (error.status === 402 || error.code === "insufficient_quota") return new Error(`Your ${title} account is out of credit.`);
    if (error.status === 403 || error.status === 404) return new Error(`Your ${title} key isn’t allowed to use one of the models this needs.`);
    if (error.status === 429) return new Error(`${title} is busy. Wait a moment, then say that again.`);
  }
  return new Error("I lost the connection to Margaret. Check the internet, then say that again.");
}

export async function getHealth(): Promise<Health> {
  const saved = savedKey();
  const to = saved ? PROVIDERS[saved.provider].title : "OpenRouter or OpenAI";
  return { ready: !!saved, hasKey: !!saved, speech: "ready", detail: "", trainer: TRAINER, online: true, privacy: `Your voice goes to ${to}` };
}

export async function startVisit() {
  const saved = savedKey();
  if (!saved) throw new Error("Add your key first.");
  const { key, provider } = saved;
  speech = withRecordings(speechFor(provider, key), provider);
  session = newSession(modelFor(provider, key), TRAINER, readerFor(provider, key));
  if (!openings.has(key)) openings.set(key, speech.speak(OPENING, "margaret", "guarded"));
  try {
    const { audio, rate, usd } = await openings.get(key)!;
    session.meter.usd += usd ?? 0;
    return { id: session.id, text: OPENING, trust: session.trust.trust, audio, rate };
  } catch (error) {
    openings.delete(key);
    throw explain(error);
  }
}

const find = (id: string) => (session?.id === id ? session : undefined);

export async function sendLine(
  id: string,
  line: { audio?: Blob; text?: string; delivery: Delivery },
  onEvent: (event: TurnEvent) => void,
  signal: AbortSignal,
): Promise<void> {
  const visit = find(id);
  checkCanSpeak(visit);
  // After an interruption her last sentence may still be on its way, so let it land first.
  for (let waited = 0; visit.busy && waited < 10_000; waited += 50) await new Promise((r) => setTimeout(r, 50));
  if (visit.busy) throw new Refusal(409, "Margaret is still answering.");
  visit.busy = true;
  try {
    const samples = line.audio && fromInt16(await line.audio.arrayBuffer());
    for await (const event of takeTurn(visit, { samples, text: line.text, delivery: line.delivery }, signal, speech!)) {
      if (!signal.aborted) onEvent(event);
    }
  } catch (error) {
    if (!signal.aborted) throw explain(error);
  } finally {
    visit.busy = false;
  }
}

export async function stopVisit(id: string): Promise<Clip & { card: StepOut }> {
  const visit = find(id);
  if (visit) visit.stopped = true;
  const card = stepOutCard(false, TRAINER);
  return { card, audio: (await recorded)[card.spoken] ?? "", rate: 1 };
}

export async function finishVisit(id: string): Promise<DebriefReply> {
  try {
    return await finishSession(find(id));
  } catch (error) {
    throw explain(error);
  }
}

export async function feedbackVoice(id: string): Promise<Clip> {
  const text = find(id)?.spokenFeedback;
  if (!text) throw new Error("No feedback yet.");
  return speech!.speak(text, "app");
}

export async function forgetVisit(id: string): Promise<void> {
  if (find(id)) session = undefined;
}
