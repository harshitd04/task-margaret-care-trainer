import { useEffect, useRef, useState } from "react";
import type { DebriefReply, FeedbackPoint } from "../../core/types.ts";
import { feedbackVoice, forgetVisit } from "./backend.ts";
import { curly, MOOD_WORD } from "./labels.ts";
import type { Player } from "./player.ts";
import type { Said } from "./Visit.tsx";

interface Props {
  id: string;
  reply: DebriefReply;
  said: Said[];
  player: Player;
  onAgain: () => void;
}

export function Feedback({ id, reply, said, player, onAgain }: Props) {
  const { debrief, journey } = reply;
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    let here = true;
    heading.current?.focus();
    feedbackVoice(id)
      .then((clip) => (here ? player.say(clip.audio, clip.rate, "app") : undefined))
      .catch(() => {}) // Everything it says is already on the page.
      .finally(() => void forgetVisit(id));
    return () => {
      here = false;
      player.hush();
    };
  }, [id, player]);

  return (
    <main className="feedback">
      <article>
        <h1 ref={heading} tabIndex={-1}>{curly(debrief.opening)}</h1>
        <Journey journey={journey} />
        <Point name="Communication" point={debrief.communication} />
        <Point name="Consent" point={debrief.consent} />
        <Point name="Dignity" point={debrief.dignity} />
        <p className="practise"><span className="sr">Practise this next: </span>{curly(debrief.practise)}</p>
        <details>
          <summary>Conversation</summary>
          <ol className="transcript">
            {said.map((line, i) => (
              <li key={i} className={line.who}><b>{line.who === "you" ? "You" : "Margaret"}</b> {curly(line.text)}</li>
            ))}
          </ol>
        </details>
        <footer>
          <p>Written by a language model.</p>
          <div className="row">
            <button className="primary" onClick={onAgain}>Visit Margaret again</button>
            <button onClick={() => window.print()}>Print</button>
          </div>
        </footer>
      </article>
    </main>
  );
}

function Point({ name, point }: { name: string; point: FeedbackPoint }) {
  return (
    <section className="point">
      <h2>{name}</h2>
      <div>
        {point.quote && <blockquote><span className="sr">You said: </span>“{curly(point.quote)}”</blockquote>}
        <p>{curly(point.went)}</p>
        <p className="next"><span className="sr">Next time: </span>{curly(point.tryNext)}</p>
      </div>
    </section>
  );
}

const H = 172;
const PAD = { left: 84, right: 20, top: 4, bottom: 4 };
const BANDS = [
  { mood: "warm", from: 72, to: 100 },
  { mood: "settled", from: 50, to: 72 },
  { mood: "guarded", from: 25, to: 50 },
  { mood: "withdrawn", from: 0, to: 25 },
] as const;

function Journey({ journey }: { journey: DebriefReply["journey"] }) {
  const biggest = journey.reduce(
    (best, step, i) => {
      const shift = i ? Math.abs(step.trust - journey[i - 1].trust) : 0;
      return shift > best.shift ? { i, shift } : best;
    },
    { i: Math.min(1, journey.length - 1), shift: 0 },
  ).i;
  const [picked, setPicked] = useState(biggest);
  // Drawn narrower on a phone, not shrunk, so the words stay readable.
  const [W] = useState(() => (window.innerWidth < 600 ? 330 : 760));
  const gap = (W - PAD.left - PAD.right - 28) / Math.max(1, journey.length - 1);
  const reach = Math.min(36, gap);
  const x = (i: number) => PAD.left + 14 + i * gap;
  const y = (trust: number) => PAD.top + ((100 - trust) * (H - PAD.top - PAD.bottom)) / 100;
  const step = journey[picked];
  const change = picked ? step.trust - journey[picked - 1].trust : 0;

  return (
    <figure className="journey">
      <svg viewBox={`0 0 ${W} ${H}`} role="group" aria-label="How Margaret felt after each thing you said">
        {BANDS.map((b, i) => (
          <g key={b.mood}>
            <rect x={PAD.left} y={y(b.to)} width={W - PAD.left - PAD.right} height={y(b.from) - y(b.to)} className={i % 2 ? "band" : "band alt"} />
            <text x={PAD.left - 12} y={(y(b.from) + y(b.to)) / 2 + 5} textAnchor="end">{MOOD_WORD[b.mood]}</text>
          </g>
        ))}
        <line x1={x(picked)} x2={x(picked)} y1={PAD.top} y2={H - PAD.bottom} className="crosshair" />
        <polyline points={journey.map((s, i) => `${x(i)},${y(s.trust)}`).join(" ")} />
        {journey.map((s, i) => (
          <g
            key={i}
            role="button"
            tabIndex={0}
            aria-label={`${i ? `Line ${i}: ${s.line}` : "Before you spoke"}. ${MOOD_WORD[s.mood]}.`}
            aria-pressed={i === picked}
            onPointerEnter={() => setPicked(i)}
            onFocus={() => setPicked(i)}
            onClick={() => setPicked(i)}
          >
            <rect x={x(i) - reach / 2} y={PAD.top} width={reach} height={H - PAD.top - PAD.bottom} fill="transparent" />
            <circle cx={x(i)} cy={y(s.trust)} r={i === picked ? 8 : 5} />
          </g>
        ))}
      </svg>
      <p className="picked" aria-live="polite">
        {picked === 0 ? "When you knocked" : (
          <>
            <b>{change > 0 ? "She eased a little" : change < 0 ? "She pulled back" : "No change"}</b> when you said “{curly(step.line)}”
          </>
        )}
      </p>
    </figure>
  );
}
