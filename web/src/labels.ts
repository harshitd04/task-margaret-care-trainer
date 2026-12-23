import type { Mood } from "../../core/types.ts";

/** Observer labels in plain words, for the trainer view. */
export const PLAIN: Record<string, { text: string; good: boolean }> = {
  introduced_self: { text: "Introduced themselves", good: true },
  asked_permission: { text: "Asked permission", good: true },
  offered_choice: { text: "Offered a choice", good: true },
  explored_reason: { text: "Asked why", good: true },
  acknowledged_feeling: { text: "Acknowledged a feeling", good: true },
  reassured: { text: "Reassured", good: true },
  accepted_no: { text: "Accepted a no", good: true },
  showed_interest: { text: "Showed interest", good: true },
  apologised: { text: "Apologised", good: true },
  explained_plainly: { text: "Explained plainly", good: true },
  protected_privacy: { text: "Protected privacy", good: true },
  gave_order: { text: "Gave an order", good: false },
  rushed_her: { text: "Rushed her", good: false },
  threatened: { text: "Threatened", good: false },
  dismissed_feeling: { text: "Dismissed a feeling", good: false },
  talked_down: { text: "Talked down", good: false },
  tricked_her: { text: "Tricked her", good: false },
  touched_without_asking: { text: "Touched without asking", good: false },
  ignored_refusal: { text: "Ignored a refusal", good: false },
  insulted: { text: "Insulted her", good: false },
  "talked over her": { text: "Talked over her", good: false },
  "raised their voice": { text: "Raised their voice", good: false },
  "spoke very fast": { text: "Spoke very fast", good: false },
};

export const MOOD_WORD: Record<Mood, string> = {
  withdrawn: "Shut off",
  guarded: "Wary",
  settled: "Settling",
  warm: "At ease",
};

export const money = (usd: number) => (usd < 0.01 ? `${(usd * 100).toFixed(2)}¢` : `$${usd.toFixed(3)}`);

/** Models and transcripts write straight quotes. The rest of the page doesn't. */
export const curly = (text: string) =>
  text.replace(/(^|[\s(\[])"/g, "$1“").replace(/"/g, "”").replace(/(^|[\s(\[“])'(?=\S)/g, "$1‘").replace(/'/g, "’");
