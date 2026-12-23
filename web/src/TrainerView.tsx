import type { BehindTheScenes, Mood } from "../../core/types.ts";
import { money, MOOD_WORD, PLAIN } from "./labels.ts";

interface Props {
  behind: BehindTheScenes | null;
  mood: Mood;
  startingTrust: number;
}

/** What the app is thinking. Off by default, because a student should be reading Margaret, not a number. */
export function TrainerView({ behind, mood, startingTrust }: Props) {
  const trust = behind?.trust ?? startingTrust;
  return (
    <aside className="trainer-view" aria-label="Trainer view">
      <div className="trust">
        <strong>{MOOD_WORD[mood]}</strong>
        <span>{trust}{behind && behind.change !== 0 && <b> {behind.change > 0 ? `+${behind.change}` : `−${-behind.change}`}</b>}</span>
        <div className="bar" role="meter" aria-label="Trust" aria-valuemin={0} aria-valuemax={100} aria-valuenow={trust}><i style={{ width: `${trust}%` }} /></div>
      </div>
      {behind && <LastLine behind={behind} />}
    </aside>
  );
}

function LastLine({ behind }: { behind: BehindTheScenes }) {
  const { approach, why, remembers, wordsPerMinute, timings, meter } = behind;
  return (
    <>
      {approach.length > 0 && (
        <ul className="moves">
          {approach.map((a) => <li key={a} className={PLAIN[a]?.good ? "good" : "bad"}>{PLAIN[a]?.text ?? a}</li>)}
        </ul>
      )}
      {why && <p className="why">{why}</p>}
      {remembers.length > 0 && (
        <>
          <h2>She remembers</h2>
          <ul>{remembers.map((r) => <li key={r}>{r}</li>)}</ul>
        </>
      )}
      <dl>
        {wordsPerMinute && <><dt>Pace</dt><dd>{wordsPerMinute} words a minute</dd></>}
        {timings.firstSound > 0 && <><dt>Reply</dt><dd>{(timings.firstSound / 1000).toFixed(1)} s</dd></>}
        <dt>Cost</dt><dd>{money(meter.usd)}</dd>
      </dl>
    </>
  );
}
