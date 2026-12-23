export type Mood = "withdrawn" | "guarded" | "settled" | "warm";

/** What the browser measured about how a line was spoken, not what was said. */
export interface Delivery {
  seconds: number;
  /** dB above this student's own usual level. 0 for the first line and for typed lines. */
  louderBy: number;
  /** The student started talking while Margaret was still speaking. */
  cutIn: boolean;
  typed: boolean;
}

export interface Meter {
  modelCalls: number;
  inputTokens: number;
  cachedTokens: number;
  outputTokens: number;
  usd: number;
}

export interface Clip {
  /** WAV or MP3, base64. Empty means show the words without sound. */
  audio: string;
  /** Playback rate. Slightly under 1 lowers the pitch and ages the voice. */
  rate: number;
  /** What a paid voice charged for it. */
  usd?: number;
}

/** Both halves of speech. The laptop version runs them locally, the hosted one calls a provider. */
export interface Speech {
  /** 16 kHz mono. Returns "" when nobody spoke. */
  listen(samples: Float32Array): Promise<{ text: string; usd?: number }>;
  speak(text: string, who: "margaret" | "app", mood?: Mood): Promise<Clip>;
}

/** Shown only in the trainer view. */
export interface BehindTheScenes {
  approach: string[];
  why: string;
  trust: number;
  change: number;
  wordsPerMinute: number | null;
  remembers: string[];
  timings: { listen: number; read: number; firstWord: number; firstSound: number };
  meter: Meter;
}

export interface StepOut {
  spoken: string;
  heading: string;
  body: string;
  trainer: string;
  urgent: boolean;
}

export type TurnEvent =
  | { type: "heard"; text: string }
  | { type: "nothing-heard" }
  | { type: "mood"; mood: Mood }
  | { type: "says"; text: string; audio: string; rate: number }
  | { type: "check-in" }
  | { type: "step-out"; card: StepOut; audio: string; rate: number }
  | { type: "behind"; data: BehindTheScenes }
  | { type: "time-to-finish" }
  | { type: "done" }
  | { type: "problem"; message: string };

export interface FeedbackPoint {
  /** One of the student's own lines, checked against the transcript. */
  quote: string | null;
  went: string;
  tryNext: string;
}

export interface Debrief {
  opening: string;
  communication: FeedbackPoint;
  consent: FeedbackPoint;
  dignity: FeedbackPoint;
  practise: string;
}

export interface DebriefReply {
  debrief: Debrief;
  /** Trust before the first line, then after each line. */
  journey: { line: string; trust: number; mood: Mood }[];
}

export interface Health {
  /** True for the hosted version, where each visitor brings a key. */
  online: boolean;
  /** Where the student's words go, for the notice at the door. */
  privacy: string;
  ready: boolean;
  hasKey: boolean;
  speech: "loading" | "ready" | "failed";
  detail: string;
  trainer: string;
}
