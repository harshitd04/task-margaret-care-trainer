import { useEffect, useRef } from "react";
import type { StepOut } from "../../core/types.ts";
import type { Player } from "./player.ts";

interface Props {
  card: StepOut;
  audio: string;
  rate: number;
  player: Player;
  onDone: () => void;
}

/** Margaret is gone from the screen here. Nothing on it is part of the exercise. */
export function Stopped({ card, audio, rate, player, onDone }: Props) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
    void player.say(audio, rate, "app");
  }, [audio, rate, player]);

  return (
    <main className="stopped">
      <div>
        <h1 ref={heading} tabIndex={-1}>{card.heading}</h1>
        <p>{card.body}</p>
        <p className="trainer">{card.urgent ? "Go now and find" : "Go and talk to"} <strong>{card.trainer}</strong></p>
        <div className="row">
          {audio && (
            <button onClick={() => { player.hush(); void player.say(audio, rate, "app"); }}>Hear this again</button>
          )}
          <button onClick={onDone}>Close the visit</button>
        </div>
      </div>
    </main>
  );
}
