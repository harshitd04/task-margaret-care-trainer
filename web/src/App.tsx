import { useEffect, useRef, useState } from "react";
import type { DebriefReply, Health, StepOut } from "../../core/types.ts";
import { getHealth, startVisit } from "./backend.ts";
import { Door } from "./Door.tsx";
import { Feedback } from "./Feedback.tsx";
import { KeySettings } from "./KeySettings.tsx";
import { Mic } from "./mic.ts";
import { Player } from "./player.ts";
import { Stopped } from "./Stopped.tsx";
import { Visit, type Said } from "./Visit.tsx";

type Opening = Awaited<ReturnType<typeof startVisit>>;
type Stage =
  | { at: "door" }
  | { at: "visit"; opening: Opening }
  | { at: "stopped"; card: StepOut; audio: string; rate: number }
  | { at: "feedback"; id: string; reply: DebriefReply; said: Said[] };

export function App() {
  const [stage, setStage] = useState<Stage>({ at: "door" });
  const [health, setHealth] = useState<Health | "waiting" | "unreachable">("waiting");
  const [settings, setSettings] = useState(false);
  const [knocking, setKnocking] = useState(false);
  const [doorOpen, setDoorOpen] = useState(false);
  const [problem, setProblem] = useState("");
  const player = useRef<Player | null>(null);
  const mic = useRef<Mic | null>(null);

  useEffect(() => {
    let timer = 0;
    const check = async () => {
      const next = await getHealth().catch(() => "unreachable" as const);
      setHealth(next);
      if (next === "unreachable" || next.speech === "loading") timer = window.setTimeout(check, 1200);
    };
    void check();
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    // The one place that says which screen is showing, for tests, scripts and assistive tools.
    document.documentElement.dataset.screen = stage.at;
    window.scrollTo(0, 0);
  }, [stage.at]);

  const knock = async () => {
    setKnocking(true);
    setProblem("");
    player.current ??= new Player();
    await player.current.unlock();
    try {
      mic.current ??= await Mic.open();
    } catch {
      mic.current = null; // They can still type.
    }
    try {
      const [opening] = await Promise.all([startVisit(), player.current.knock()]);
      setDoorOpen(true);
      setTimeout(() => setStage({ at: "visit", opening }), 850);
    } catch (error) {
      setProblem((error as Error).message);
      setKnocking(false);
    }
  };

  const leave = () => {
    player.current?.hush();
    mic.current?.close();
    mic.current = null;
    setKnocking(false);
    setDoorOpen(false);
  };
  const backToDoor = () => {
    leave();
    setStage({ at: "door" });
  };

  if (stage.at === "visit") {
    return (
      <Visit
        opening={stage.opening}
        player={player.current!}
        mic={mic.current}
        onMic={(opened) => { mic.current = opened; }}
        trainer={typeof health === "string" ? "your trainer" : health.trainer}
        onStopped={(card, audio, rate) => {
          leave();
          setStage({ at: "stopped", card, audio, rate });
        }}
        onFeedback={(reply, said) => {
          leave();
          setStage({ at: "feedback", id: stage.opening.id, reply, said });
        }}
      />
    );
  }
  if (stage.at === "stopped") return <Stopped {...stage} player={player.current!} onDone={backToDoor} />;
  if (stage.at === "feedback") {
    return <Feedback id={stage.id} reply={stage.reply} said={stage.said} player={player.current!} onAgain={backToDoor} />;
  }

  const online = typeof health !== "string" && health.online;
  const ready = typeof health !== "string" && health.ready;
  const trouble = problem || whyNotReady(health);

  return (
    <main className={`corridor ${doorOpen ? "is-leaving" : ""}`}>
      {online && <button className="settings" onClick={() => setSettings(true)}>API key</button>}
      {settings && <KeySettings onClose={() => { setSettings(false); setProblem(""); void getHealth().then(setHealth); }} />}
      <section className="handover">
        <h1>Margaret doesn’t want a shower. Find out why.</h1>
        <ul className="notes">
          <li>82, with mild memory loss.</li>
          <li>Likes tea with one sugar, the bird table and the quiz before lunch.</li>
          <li>Last showered on Friday. Has said no twice since.</li>
        </ul>
        {online && !ready ? (
          <button className="primary knock" onClick={() => setSettings(true)}>Add your key</button>
        ) : (
          <button className="primary knock" onClick={knock} disabled={!ready || knocking} aria-busy={!ready && !trouble}>
            {knocking ? "Knocking" : ready || trouble ? "Knock on the door" : "Getting ready"}
          </button>
        )}
        {trouble && <p className="problem" role="alert">{trouble}</p>}
        {typeof health !== "string" && (
          <p className="small">Margaret and her voice aren’t real. {health.privacy}, so never mention a real resident.</p>
        )}
      </section>
      <Door open={doorOpen} />
    </main>
  );
}

/** Only what someone has to act on. Ordinary loading shows on the button. */
function whyNotReady(health: Health | "waiting" | "unreachable"): string {
  if (health === "waiting") return "";
  if (health === "unreachable") return "The app’s server isn’t running. Start it with npm start.";
  if (!health.hasKey && !health.online) return "Add the keys listed in .env.example to .env and restart.";
  if (health.speech === "failed") return `The speech models did not load: ${health.detail}`;
  return "";
}
