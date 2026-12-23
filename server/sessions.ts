import { newSession, type Session } from "../core/session.ts";
import { config, deepseek, quickReader } from "./config.ts";

const sessions = new Map<string, Session>();
const ONE_HOUR = 3_600_000;

setInterval(() => {
  for (const [id, s] of sessions) if (Date.now() - s.lastUsed > ONE_HOUR) sessions.delete(id);
}, 60_000).unref();

export function openSession(): Session {
  const session = newSession(deepseek, config.trainer, quickReader);
  sessions.set(session.id, session);
  return session;
}

export const findSession = (id: string) => sessions.get(id);
export const forgetSession = (id: string) => sessions.delete(id);
