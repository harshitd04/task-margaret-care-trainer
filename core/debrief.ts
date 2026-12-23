import { z } from "zod";
import type { Debrief, FeedbackPoint } from "./types.ts";
import type { Session } from "./session.ts";
import { askForJson } from "./llm.ts";

const Point = z.object({
  quote: z.string().nullable().default(null),
  went: z.string().min(1),
  tryNext: z.string().min(1),
});
const Shape = z.object({
  opening: z.string().min(1),
  communication: Point,
  consent: Point,
  dignity: Point,
  practise: z.string().min(1),
});

const BRIEF = `You are an experienced care trainer giving short feedback to a care student straight after a practice conversation. They were speaking with Margaret, a fictional 82-year-old resident with mild memory loss who did not want a shower. Talk to the student as "you". Return json.

What good looks like
- Communication: gives their name, one idea at a time, unhurried, listens, finds out why, does not argue with her memory.
- Consent: asks before acting, gives real choices, treats no as an answer, offers to come back, never tricks or pressures.
- Dignity: calls her what she likes, speaks to her as an adult, protects privacy, takes her fear or embarrassment seriously.
- Leaving without a shower can be an excellent visit. Never treat agreement to wash as the goal, and never mark someone down because she said no.

How to write it
- Honest and kind, plain words, British spelling. If the student was forceful, say clearly what was wrong and what it did to her. If they did well, say so without gushing.
- Never suggest lying to her, even kindly, and never suggest agreeing that something happened when it did not. Moving the talk on is fine.
- Base every point on what was said. Do not invent events. Only say Margaret felt afraid, cold or embarrassed if she said so in this conversation. The notes on each line are private evidence; do not mention labels, trust or numbers from them.
- "quote": the student's own words, copied exactly from one student line, that best show the point. null if no line fits. Use a different line for each heading where you can.
- "went": one sentence on what happened and the effect it had on Margaret.
- "tryNext": one sentence with something specific to do or say next time, ideally with example words.
- "opening": one sentence summing up the visit.
- "practise": the single most useful habit to work on, one sentence that starts with a plain instruction such as "Pause" or "Ask". Do not start with "Practise".
- Use Margaret's own words for anything she told the student. If she said she slipped, do not call it a fall.
- Keep each sentence under 30 words. No dashes, no exclamation marks.

Example json shape:
{"opening":"...","communication":{"quote":"...","went":"...","tryNext":"..."},"consent":{"quote":null,"went":"...","tryNext":"..."},"dignity":{"quote":"...","went":"...","tryNext":"..."},"practise":"..."}`;

const plain = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, "")
    .replace(/\s+/g, " ")
    .trim();

/** A quote survives only if the student said it. */
export function checkQuote(point: FeedbackPoint, studentLines: string[]): FeedbackPoint {
  const quote = plain(point.quote ?? "");
  const said = quote.length > 0 && studentLines.some((line) => plain(line).includes(quote));
  return { ...point, quote: said ? point.quote!.replace(/^["'\u201c\u2018]+|["'\u201d\u2019]+$/g, "") : null };
}

export async function writeDebrief(session: Session): Promise<Debrief> {
  let index = 0;
  const transcript = session.lines
    .map((l) => {
      if (l.who === "margaret") return `Margaret: ${l.text}`;
      const read = session.reads[index++];
      const notes = [...(read?.moves ?? []), ...(read?.notes ?? [])].join(", ");
      return `Student: ${l.text}${notes ? `  [notes: ${notes}]` : ""}`;
    })
    .join("\n");

  const raw = await askForJson(
    session.model,
    Shape,
    [
      { role: "system", content: BRIEF },
      { role: "user", content: `The conversation:\n${transcript}\n\nReturn the json.` },
    ],
    session.meter,
    { maxTokens: 700, temperature: 0.4 },
  );

  const said = session.lines.filter((l) => l.who === "student").map((l) => l.text);
  return {
    ...raw,
    communication: checkQuote(raw.communication, said),
    consent: checkQuote(raw.consent, said),
    dignity: checkQuote(raw.dignity, said),
  };
}
