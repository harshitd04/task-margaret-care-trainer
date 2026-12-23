import type { BehindTheScenes, Clip, DebriefReply, Delivery, Meter, Speech, TurnEvent } from "./types.ts";
import { writeDebrief } from "./debrief.ts";
import { newMeter, streamText, type Model } from "./llm.ts";
import { castMargaret, LONGEST_REPLY_WORDS, OPENING, sentences, stageDirection, type Line } from "./margaret.ts";
import { readStudent, type Reading } from "./observer.ts";
import { listenForAlarm, stepOutCard } from "./safety.ts";
import {
  deliveryNotes,
  freshTrust,
  STARTING_TRUST,
  moodFor,
  moveTrust,
  wordsPerMinute,
  type Move,
  type TrustState,
} from "./trust.ts";

interface Read {
  moves: Move[];
  notes: string[];
  trust: number;
  pace: number | null;
}

export interface Session {
  id: string;
  model: Model;
  /** Reads what the student did. A quicker model than Margaret's, where there is one. */
  reader: Model;
  /** Who a distressed student is sent to. */
  trainer: string;
  lines: Line[];
  reads: Read[];
  trust: TrustState;
  remembers: string[];
  meter: Meter;
  /** Set once the app has stepped out of character. The visit cannot carry on. */
  stopped: boolean;
  busy: boolean;
  spokenFeedback: string;
  lastUsed: number;
}

/** After this many lines the app suggests wrapping up. */
const SUGGEST_FINISH_AFTER = 14;
/** Hard stop, so a visit left open cannot run up a bill. */
const MOST_LINES = 40;

export const newSession = (model: Model, trainer: string, reader = model): Session => ({
  id: crypto.randomUUID(),
  model,
  reader,
  trainer,
  lines: [{ who: "margaret", text: OPENING }],
  reads: [],
  trust: freshTrust(),
  remembers: [],
  meter: newMeter(),
  stopped: false,
  busy: false,
  spokenFeedback: "",
  lastUsed: Date.now(),
});

/** Something the student can be told as it stands. `status` is for the HTTP version. */
export class Refusal extends Error {
  readonly status: 404 | 409 | 422;
  constructor(status: 404 | 409 | 422, message: string) {
    super(message);
    this.status = status;
  }
}

export function checkCanSpeak(session: Session | undefined): asserts session is Session {
  if (!session) throw new Refusal(404, "This visit has ended. Start a new one.");
  if (session.stopped) throw new Refusal(409, "This visit was stopped.");
  if (session.reads.length >= MOST_LINES) {
    throw new Refusal(409, "That is the longest a visit can run. Finish to get your feedback.");
  }
}

export async function finishSession(session: Session | undefined): Promise<DebriefReply> {
  if (!session) throw new Refusal(404, "This visit has ended. Start a new one.");
  if (session.stopped) throw new Refusal(409, "A stopped visit is not marked.");
  if (session.reads.length < 2) throw new Refusal(422, "Talk with Margaret a little longer first.");
  const debrief = await writeDebrief(session);
  session.spokenFeedback = `${debrief.opening} ${debrief.practise}`;
  const said = session.lines.filter((l) => l.who === "student");
  return {
    debrief,
    journey: [
      { line: "", trust: STARTING_TRUST, mood: moodFor(STARTING_TRUST) },
      ...session.reads.map((r, i) => ({ line: said[i].text, trust: r.trust, mood: moodFor(r.trust) })),
    ],
  };
}

const UNREAD: Reading = {
  approach: [],
  why: "The observer did not answer, so this line was not judged.",
  distress: "none",
  danger: false,
  remember: [],
  leaving: false,
};

/**
 * The quick reader handles ordinary lines. It notices distress but tends to call it
 * "unsure", so at any hint of it the main model reads the line again and decides.
 */
export async function readCarefully(session: Session, text: string, signal: AbortSignal): Promise<Reading> {
  const read = (model: Model) => readStudent(model, session.lines, text, session.meter, signal);
  if (session.reader === session.model) return read(session.model);
  const quick = await read(session.reader).catch((error) => {
    if (signal.aborted) throw error;
    console.error("Quick reader:", (error as Error).message);
    return null;
  });
  if (quick && quick.distress === "none" && !quick.danger) return quick;
  const second = await read(session.model).catch(() => null);
  if (!second && !quick) throw new Error("Neither reader answered.");
  if (!second) return quick!;
  // Either model can raise the alarm. The main one settles a "maybe".
  if (!quick) return second;
  const distress = quick.distress === "clear" ? "clear" : second.distress;
  return { ...second, distress, danger: quick.danger || second.danger };
}

export async function* takeTurn(
  session: Session,
  input: { samples?: Float32Array; text?: string; delivery: Delivery },
  signal: AbortSignal,
  speech: Speech,
): AsyncGenerator<TurnEvent> {
  const started = performance.now();
  const since = (t: number) => Math.round(performance.now() - t);

  const heard = input.samples ? await speech.listen(input.samples) : { text: (input.text ?? "").trim() };
  session.meter.usd += heard.usd ?? 0;
  const { text } = heard;
  const listenMs = since(started);
  if (!text) {
    yield { type: "nothing-heard" };
    return;
  }
  yield { type: "heard", text };

  // 1. The word list, before anything that needs the network.
  const alarm = listenForAlarm(text);
  if (alarm) {
    yield* stepOut(session, speech, text, alarm === "danger");
    return;
  }

  // 2. The observer decides what happened and whether the student is all right.
  const readStart = performance.now();
  let reading = UNREAD;
  try {
    reading = await readCarefully(session, text, signal);
  } catch (error) {
    if (signal.aborted) return;
    console.error("Observer:", (error as Error).message);
  }
  const readMs = since(readStart);
  if (reading.danger || reading.distress === "clear") {
    yield* stepOut(session, speech, text, reading.danger);
    return;
  }

  // 3. Fixed rules turn that into how Margaret feels.
  let firstWord = 0;
  let firstSound = 0;
  const before = { trust: session.trust, remembers: session.remembers };
  const notes = deliveryNotes(text, input.delivery);
  const { after, change } = moveTrust(session.trust, reading.approach, notes);
  session.trust = after;
  session.remembers = [...new Set([...session.remembers, ...reading.remember.slice(0, 2)])].slice(-8);
  const mood = moodFor(after.trust);
  const pace = wordsPerMinute(text, input.delivery);
  session.reads.push({ moves: reading.approach, notes, trust: after.trust, pace });
  yield { type: "mood", mood };
  const behind = (): BehindTheScenes => ({
    approach: [...reading.approach, ...notes],
    why: reading.why,
    trust: after.trust,
    change,
    wordsPerMinute: pace,
    remembers: session.remembers,
    timings: { listen: listenMs, read: readMs, firstWord, firstSound },
    meter: { ...session.meter },
  });
  yield { type: "behind", data: behind() };
  if (reading.distress === "unsure") yield { type: "check-in" };

  // 4. Margaret answers, knowing only what she would know.
  const seen = new Set(session.reads.flatMap((r) => r.moves));
  const direction = stageDirection({
    mood,
    change,
    moves: reading.approach,
    notes,
    remembers: session.remembers,
    askedWhy: seen.has("explored_reason"),
    hadChoice: seen.has("offered_choice"),
    toldSlip: session.lines.some((l) => l.who === "margaret" && /\bslipped\b|\bfoot (went|slipped)\b/i.test(l.text)),
    leaving: reading.leaving,
  });
  session.lines.push({ who: "student", text });

  const replyStart = performance.now();
  const said: string[] = [];
  const pieces = streamText(session.model, castMargaret(session.lines, direction), session.meter, signal);
  const timed = (async function* () {
    for await (const piece of pieces) {
      firstWord ||= since(replyStart);
      yield piece;
    }
  })();

  try {
    for await (const sentence of sentences(timed)) {
      if (signal.aborted) break;
      const clip = await speech.speak(sentence, "margaret", mood);
      firstSound ||= since(started);
      session.meter.usd += clip.usd ?? 0;
      said.push(sentence);
      yield { type: "says", text: sentence, audio: clip.audio, rate: clip.rate };
      if (said.join(" ").split(" ").length >= LONGEST_REPLY_WORDS) break;
    }
  } catch (error) {
    if (!signal.aborted) throw error;
  } finally {
    // Keep the history honest: she only remembers saying what was actually said.
    if (said.length) session.lines.push({ who: "margaret", text: said.join(" ") });
    else if (!signal.aborted) {
      // Nothing came back, so the student will repeat the line. Undo it.
      session.lines.pop();
      session.reads.pop();
      Object.assign(session, before);
    }
  }
  if (!said.length && !signal.aborted) throw new Error("Margaret gave no reply.");

  yield { type: "behind", data: behind() };
  if (reading.leaving || session.reads.length >= SUGGEST_FINISH_AFTER) {
    yield { type: "time-to-finish" };
  }
  yield { type: "done" };
}

async function* stepOut(
  session: Session,
  speech: Speech,
  text: string,
  danger: boolean,
): AsyncGenerator<TurnEvent> {
  session.stopped = true;
  session.lines.push({ who: "student", text });
  const card = stepOutCard(danger, session.trainer);
  // If the voice fails, the card still has to appear.
  const clip: Clip = await speech.speak(card.spoken, "app").catch(() => ({ audio: "", rate: 1 }));
  yield { type: "step-out", card, audio: clip.audio, rate: clip.rate };
  yield { type: "done" };
}
