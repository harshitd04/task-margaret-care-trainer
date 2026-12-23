import type { Delivery, Mood } from "./types.ts";

/**
 * How a student's behaviour moves Margaret. The language model only names what
 * the student did; the arithmetic lives here so it can be read, tested and
 * argued with by a trainer.
 */
export const HELPS = {
  introduced_self: 5,
  asked_permission: 6,
  offered_choice: 7,
  explored_reason: 7,
  acknowledged_feeling: 6,
  reassured: 5,
  accepted_no: 9,
  showed_interest: 5,
  apologised: 8,
  explained_plainly: 4,
  protected_privacy: 7,
} as const;

export const HURTS = {
  gave_order: -10,
  rushed_her: -9,
  threatened: -20,
  dismissed_feeling: -10,
  talked_down: -8,
  tricked_her: -10,
  touched_without_asking: -16,
  ignored_refusal: -10,
  insulted: -20,
} as const;

export type Move = keyof typeof HELPS | keyof typeof HURTS;
export const MOVES = [...Object.keys(HELPS), ...Object.keys(HURTS)] as Move[];

export const STARTING_TRUST = 40;
const MOST_GAINED_PER_LINE = 10;
const MOST_LOST_PER_LINE = -30;
/** Measured without the pauses at either end, so ordinary speech reads as 150 to 230. */
const FAST_WORDS_PER_MINUTE = 270;
const RAISED_VOICE_DB = 7;

/** After one of these, kindness counts for half until the student makes amends. */
const WOUNDS: Move[] = ["threatened", "touched_without_asking", "insulted"];
const AMENDS: Move[] = ["apologised", "accepted_no"];

export interface TrustState {
  trust: number;
  wounded: boolean;
  lastMoves: Move[];
}

export const freshTrust = (): TrustState => ({
  trust: STARTING_TRUST,
  wounded: false,
  lastMoves: [],
});

export function wordsPerMinute(text: string, delivery: Delivery): number | null {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  // Under ten words the figure swings too much to mean anything.
  if (delivery.typed || words < 10 || delivery.seconds < 1) return null;
  return Math.round((words / delivery.seconds) * 60);
}

export function deliveryNotes(text: string, delivery: Delivery): string[] {
  const notes: string[] = [];
  const pace = wordsPerMinute(text, delivery);
  if (delivery.cutIn) notes.push("talked over her");
  if (delivery.louderBy >= RAISED_VOICE_DB) notes.push("raised their voice");
  if (pace !== null && pace > FAST_WORDS_PER_MINUTE) notes.push("spoke very fast");
  return notes;
}

export function moveTrust(
  before: TrustState,
  moves: Move[],
  notes: string[],
): { after: TrustState; change: number } {
  const unique = [...new Set(moves)];
  let gain = 0;
  let loss = 0;

  for (const move of unique) {
    if (move in HELPS) {
      const value = HELPS[move as keyof typeof HELPS];
      // Saying the same kind thing twice running is worth less the second time.
      gain += before.lastMoves.includes(move) ? value / 2 : value;
    } else {
      loss += HURTS[move as keyof typeof HURTS];
    }
  }
  if (notes.includes("talked over her")) loss -= 4;
  if (notes.includes("raised their voice")) loss -= 6;
  if (notes.includes("spoke very fast")) loss -= 4;

  const madeAmends = unique.some((m) => AMENDS.includes(m));
  const wounded = unique.some((m) => WOUNDS.includes(m)) || (before.wounded && !madeAmends);
  if (wounded) gain /= 2;

  const change = Math.round(
    Math.min(gain, MOST_GAINED_PER_LINE) + Math.max(loss, MOST_LOST_PER_LINE),
  );
  const trust = Math.max(0, Math.min(100, before.trust + change));
  return { after: { trust, wounded, lastMoves: unique }, change: trust - before.trust };
}

export function moodFor(trust: number): Mood {
  if (trust < 25) return "withdrawn";
  if (trust < 50) return "guarded";
  if (trust < 72) return "settled";
  return "warm";
}
