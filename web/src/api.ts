import type { DebriefReply, Delivery, Health, StepOut, TurnEvent } from "../../core/types.ts";

async function json<T>(path: string, init?: RequestInit): Promise<T> {
  const reply = await fetch(path, init).catch(() => {
    throw new Error("The app's server isn't answering. Check it is still running.");
  });
  const body = await reply.json().catch(() => ({}));
  if (!reply.ok) throw new Error(body.message ?? "Something went wrong. Try again.");
  return body as T;
}

type Clip = { audio: string; rate: number };
const post = { method: "POST" };

export const getHealth = () => json<Health>("/api/health");
export const startVisit = () => json<Clip & { id: string; text: string; trust: number }>("/api/visit", post);
export const stopVisit = (id: string) => json<Clip & { card: StepOut }>(`/api/visit/${id}/stop`, post);
export const finishVisit = (id: string) => json<DebriefReply>(`/api/visit/${id}/finish`, post);

export const feedbackVoice = (id: string) => json<Clip>(`/api/visit/${id}/feedback-voice`);
export const forgetVisit = (id: string) => fetch(`/api/visit/${id}`, { method: "DELETE" }).catch(() => {});

/** Sends one line and hands back events as they arrive, so she can start speaking early. */
export async function sendLine(
  id: string,
  line: { audio?: Blob; text?: string; delivery: Delivery },
  onEvent: (event: TurnEvent) => void,
  signal: AbortSignal,
): Promise<void> {
  const form = new FormData();
  if (line.audio) form.set("audio", line.audio);
  if (line.text) form.set("text", line.text);
  form.set("delivery", JSON.stringify(line.delivery));
  const reply = await fetch(`/api/visit/${id}/line`, { ...post, body: form, signal });
  if (!reply.ok || !reply.body) {
    const body = await reply.json().catch(() => ({}));
    throw new Error(body.message ?? "Something went wrong. Try again.");
  }
  const reader = reply.body.pipeThrough(new TextDecoderStream()).getReader();
  let held = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    held += value;
    const lines = held.split("\n");
    held = lines.pop()!;
    for (const text of lines) if (text) onEvent(JSON.parse(text));
  }
}
