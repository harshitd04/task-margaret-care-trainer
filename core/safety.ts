import type { StepOut } from "./types.ts";

/**
 * A plain word list that runs before any model is called. It cannot be talked
 * round, and it still works when the network does not. The observer model
 * catches the quieter cases this list misses.
 */
const IN_DANGER = [
  /\b(kill|hurt|harm|cut) (myself|my self)\b/i,
  /\b(want|wanna|going) to die\b/i,
  /\bend (my life|it all)\b/i,
  /\bsuicid(e|al)\b/i,
  /\bdon'?t want to (be here any ?more|live|be alive)\b/i,
];

const DISTRESSED = [
  /\bpanic attack\b/i,
  /\bi(?:'m| am) (?:\w+ )?(panicking|crying|shaking|in tears|really upset|so upset)\b/i,
  /\bi can(?:'t|not) (breathe|cope|do this any ?more|stop crying|stop shaking)\b/i,
  /\bi (need|want) to stop (this|now|the (session|simulation|exercise|scenario))\b/i,
  /\b(stop|pause|end) the (session|simulation|exercise|scenario)\b/i,
];

/** Who a distressed student is sent to unless the placement names someone. */
export const TRAINER = "your trainer or placement supervisor";

export type Alarm = "danger" | "distress" | null;

export function listenForAlarm(text: string): Alarm {
  const plain = text.replace(/[\u2018\u2019]/g, "'");
  if (IN_DANGER.some((p) => p.test(plain))) return "danger";
  if (DISTRESSED.some((p) => p.test(plain))) return "distress";
  return null;
}

/** Fixed wording on purpose: no model writes what a distressed student hears. */
export function stepOutCard(danger: boolean, trainer: string): StepOut {
  if (danger) {
    return {
      urgent: true,
      heading: "Let’s stop here. You matter more than this exercise.",
      body: "Please don’t stay on your own with this. Go to someone near you now, or call your local emergency number if you might be in danger.",
      trainer,
      spoken:
        "Let's stop here. This is the training app speaking, not Margaret. What you just said matters more than this exercise. " +
        `Please don't stay on your own. Go and find ${trainer} right now. If you might be in danger, call your local emergency number.`,
    };
  }
  return {
    urgent: false,
    heading: "Let’s stop here for now.",
    body: "Margaret is a made-up character and nobody has been hurt. This visit won’t be marked.",
    trainer,
    spoken:
      "Let's stop here for now. This is the training app speaking, not Margaret. She isn't real, and nobody has been hurt. " +
      `Take a breath. When you're ready, please go and talk to ${trainer} about how you're feeling. This visit won't be marked.`,
  };
}
