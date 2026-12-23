import { useCallback, useEffect, useRef, useState } from "react";
import type { BehindTheScenes, DebriefReply, Delivery, Mood, StepOut, TurnEvent } from "../../core/types.ts";
import { finishVisit, sendLine, stopVisit } from "./backend.ts";
import { curly } from "./labels.ts";
import { MargaretInRoom } from "./Margaret.tsx";
import { Mic } from "./mic.ts";
import type { Player } from "./player.ts";
import { TrainerView } from "./TrainerView.tsx";
import { Waveform } from "./Waveform.tsx";

export interface Said {
  who: "you" | "margaret";
  text: string;
}

interface Props {
  opening: { id: string; text: string; trust: number; audio: string; rate: number };
  player: Player;
  mic: Mic | null;
  /** Called when the microphone is allowed part-way through, so the app can close it later. */
  onMic: (mic: Mic) => void;
  trainer: string;
  onStopped: (card: StepOut, audio: string, rate: number) => void;
  onFeedback: (reply: DebriefReply, said: Said[]) => void;
}

type Status = "idle" | "listening" | "thinking" | "speaking" | "finishing";

/** A press shorter than this is a tap: the next tap sends. Longer is hold-to-talk. */
const TAP_MS = 350;

export function Visit({ opening, player, mic: micAtStart, onMic, trainer, onStopped, onFeedback }: Props) {
  const [mic, setMic] = useState(micAtStart);
  const [status, setStatus] = useState<Status>("speaking");
  const [mood, setMood] = useState<Mood>("guarded");
  const [you, setYou] = useState("");
  const [her, setHer] = useState("");
  const [notice, setNotice] = useState("");
  const [otherMics, setOtherMics] = useState<{ id: string; name: string }[]>([]);
  const [checkIn, setCheckIn] = useState(false);
  const [wrapUp, setWrapUp] = useState(false);
  const [typing, setTyping] = useState(!micAtStart);
  const [draft, setDraft] = useState("");
  const [trainerView, setTrainerView] = useState(false);
  const [behind, setBehind] = useState<BehindTheScenes | null>(null);

  const statusNow = useRef<Status>("speaking");
  const said = useRef<Said[]>([]);
  const turn = useRef(0);
  const request = useRef<AbortController | null>(null);
  const cutIn = useRef(false);
  const pressedAt = useRef(0);
  const left = useRef(false);
  const talk = useRef<HTMLButtonElement>(null);

  const move = useCallback((next: Status) => {
    statusNow.current = next;
    setStatus(next);
  }, []);

  useEffect(() => {
    const mine = turn.current;
    void player
      .say(opening.audio, opening.rate, "margaret", () => {
        setHer(opening.text);
        said.current.push({ who: "margaret", text: opening.text });
      })
      .then(() => {
        if (turn.current === mine && statusNow.current === "speaking") move("idle");
      });
    return () => {
      left.current = true;
      request.current?.abort();
    };
  }, [opening, player, move]);

  // The glow around the button follows the student's own voice.
  useEffect(() => {
    if (status !== "listening" || !mic) return;
    let frame = 0;
    const tick = () => {
      talk.current?.style.setProperty("--level", String(Math.min(1, mic.level * 9)));
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [status, mic]);

  const send = useCallback(
    async (line: { audio?: Blob; text?: string; delivery: Delivery }) => {
      const mine = ++turn.current;
      const current = () => mine === turn.current && !left.current;
      const controller = new AbortController();
      request.current = controller;
      move("thinking");
      setNotice("");
      setCheckIn(false);
      let reply: Said | null = null;
      let outcome: "answered" | "unheard" | "failed" | "stopped" = "answered";

      const onEvent = (event: TurnEvent) => {
        if (!current()) return;
        switch (event.type) {
          case "heard":
            setYou(event.text);
            setHer("");
            said.current.push({ who: "you", text: event.text });
            break;
          case "nothing-heard":
            outcome = "unheard";
            break;
          case "mood":
            setMood(event.mood);
            break;
          case "says":
            void player.say(event.audio, event.rate, "margaret", () => {
              if (!current()) return;
              if (!reply) {
                reply = { who: "margaret", text: "" };
                said.current.push(reply);
              }
              reply.text = `${reply.text} ${event.text}`.trim();
              setHer(reply.text);
              move("speaking");
            });
            break;
          case "check-in":
            setCheckIn(true);
            break;
          case "step-out":
            outcome = "stopped";
            player.hush();
            onStopped(event.card, event.audio, event.rate);
            break;
          case "behind":
            setBehind(event.data);
            break;
          case "time-to-finish":
            setWrapUp(true);
            break;
          case "problem":
            outcome = "failed";
            setNotice(event.message);
            break;
        }
      };

      try {
        await sendLine(opening.id, line, onEvent, controller.signal);
      } catch (error) {
        if (!current() || controller.signal.aborted) return;
        outcome = "failed";
        setNotice((error as Error).message);
      }
      if (!current() || (outcome as string) === "stopped") return;
      if ((outcome as string) === "unheard") {
        setNotice("I didn’t catch that.");
        if (mic && !line.delivery.typed) setOtherMics(await mic.others());
      }
      // An empty clip joins the queue behind her last sentence, so this waits for her to finish.
      await player.say("", 1, "margaret");
      if (current()) move("idle");
    },
    [mic, move, onStopped, opening.id, player],
  );

  /** Speaking over Margaret stops her mid-sentence, and she will remember it. */
  const interrupt = useCallback(() => {
    turn.current++;
    request.current?.abort();
    return player.hush();
  }, [player]);

  const beginTalking = useCallback(() => {
    if (!mic || statusNow.current === "thinking" || statusNow.current === "finishing") return;
    cutIn.current = interrupt();
    mic.start();
    setNotice("");
    setOtherMics([]);
    move("listening");
  }, [interrupt, mic, move]);

  const endTalking = useCallback(async () => {
    if (!mic || statusNow.current !== "listening") return;
    move("thinking");
    const recording = await mic.stop();
    if (left.current) return;
    if (recording.silent) {
      setNotice("Your microphone is silent.");
      setOtherMics(await mic.others());
      return move("idle");
    }
    await send({ audio: recording.audio, delivery: { ...recording.delivery, cutIn: cutIn.current } });
  }, [mic, move, send]);

  const press = useCallback(() => {
    if (statusNow.current === "listening") {
      pressedAt.current = 0;
      void endTalking();
    } else {
      pressedAt.current = performance.now();
      beginTalking();
    }
  }, [beginTalking, endTalking]);

  const release = useCallback(() => {
    if (!pressedAt.current) return;
    const held = performance.now() - pressedAt.current;
    pressedAt.current = 0;
    if (held > TAP_MS) void endTalking();
  }, [endTalking]);

  const changeMic = async (id: string) => {
    try {
      const opened = await Mic.open(id);
      if (left.current) return opened.close();
      mic?.close();
      onMic(opened);
      setMic(opened);
      setNotice("");
      setOtherMics([]);
    } catch {
      setNotice("That microphone didn’t open.");
    }
  };

  /** Asks for the microphone again if it was refused at the door. */
  const speakInstead = async () => {
    try {
      if (!mic) {
        const opened = await Mic.open();
        if (left.current) return opened.close();
        onMic(opened);
        setMic(opened);
      }
      setNotice("");
      setTyping(false);
    } catch {
      setNotice("No microphone. Allow it in the address bar, then try again.");
    }
  };

  useEffect(() => {
    const isSpace = (e: KeyboardEvent) =>
      !typing && e.code === "Space" && !(e.target instanceof Element && e.target.closest("input, button:not(.talk)"));
    const down = (e: KeyboardEvent) => {
      if (!isSpace(e)) return;
      e.preventDefault();
      if (!e.repeat) press();
    };
    const up = (e: KeyboardEvent) => {
      if (!isSpace(e)) return;
      e.preventDefault();
      release();
    };
    // A mouse click leaves focus on the button, and the space bar would press it again
    // instead of talking. Keyboard clicks have detail 0 and keep their focus.
    const letGo = (e: MouseEvent) => {
      if (e.detail > 0 && e.target instanceof Element) e.target.closest("button")?.blur();
    };
    window.addEventListener("click", letGo);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("pointerup", release);
    return () => {
      window.removeEventListener("click", letGo);
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("pointerup", release);
    };
  }, [press, release, typing]);

  const sendTyped = (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || statusNow.current === "thinking" || statusNow.current === "finishing") return;
    const interrupted = interrupt();
    setDraft("");
    void send({ text, delivery: { seconds: 0, louderBy: 0, cutIn: interrupted, typed: true } });
  };

  const stop = async () => {
    interrupt();
    mic?.cancel();
    left.current = true;
    const reply = await stopVisit(opening.id).catch(() => ({
      card: {
        spoken: "",
        urgent: false,
        heading: "Let’s stop here for now.",
        body: "Margaret is a made-up character and nobody has been hurt. This visit won’t be marked.",
        trainer,
      },
      audio: "",
      rate: 1,
    }));
    onStopped(reply.card, reply.audio, reply.rate);
  };

  const finish = async () => {
    interrupt();
    mic?.cancel();
    move("finishing");
    setNotice("");
    try {
      onFeedback(await finishVisit(opening.id), said.current);
    } catch (error) {
      setNotice((error as Error).message);
      move("idle");
    }
  };

  const busy = status === "thinking" || status === "finishing";

  return (
    <main className="visit" data-status={status}>
      <h1 className="sr">Margaret’s room</h1>
      <div className="scene">
        <MargaretInRoom mood={mood} player={player} />
        <div className="scene-actions">
          <button aria-pressed={trainerView} onClick={() => setTrainerView((v) => !v)}>Trainer view</button>
          <button onClick={finish} disabled={busy} aria-busy={status === "finishing"} className={wrapUp ? "suggested" : ""}>{status === "finishing" ? "Finishing" : "Finish visit"}</button>
          <button className="stop" onClick={stop}>I need to stop</button>
        </div>
        {trainerView && <TrainerView behind={behind} mood={mood} startingTrust={opening.trust} />}
        {checkIn && (
          <div className="check-in" role="status">
            <p>This is only practice. Would you like to stop?</p>
            <button onClick={() => setCheckIn(false)}>Keep going</button>
            <button onClick={stop}>Stop here</button>
          </div>
        )}
      </div>

      <div className="talkbar">
        <div className="captions" aria-live="polite">
          {you && <p className="said-you"><span className="sr">You: </span>{curly(you)}</p>}
          {her && <p className="said-her"><span className="sr">Margaret: </span>{curly(her)}</p>}
          {notice && <p className="notice" role="alert">{notice}</p>}
          {otherMics.length > 0 && (
            <div className="row other-mics">
              {otherMics.map((m) => <button key={m.id} onClick={() => void changeMic(m.id)}>Use {m.name}</button>)}
            </div>
          )}
        </div>

        {typing ? (
          <form className="controls" onSubmit={sendTyped}>
            <input aria-label="Say something to Margaret" value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={400} autoComplete="off" autoFocus />
            <button className="send" disabled={busy || !draft.trim()}>{busy ? <Waiting /> : "Send"}</button>
            <button type="button" className="swap" onClick={speakInstead} aria-label="Speak instead" title="Speak instead"><MicIcon /></button>
          </form>
        ) : (
          <div className="controls">
            <button
              ref={talk}
              className={`talk is-${status}`}
              disabled={busy}
              aria-keyshortcuts="Space"
              onPointerDown={(e) => { if (e.button === 0) press(); }}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.repeat) { e.preventDefault(); press(); pressedAt.current = 0; } }}
              // Screen readers and scripts click without a pointer. Treat that as a tap.
              onClick={(e) => { if (e.detail === 0) { press(); pressedAt.current = 0; } }}
              onContextMenu={(e) => e.preventDefault()}
            >
              {busy ? <Waiting /> : status === "listening" ? <>{mic && <Waveform mic={mic} />}Send</> : <><MicIcon />Speak</>}
            </button>
            <button className="swap" onClick={() => setTyping(true)} disabled={status === "listening"} aria-label="Type instead" title="Type instead"><KeyboardIcon /></button>
          </div>
        )}
      </div>
    </main>
  );
}

function Waiting() {
  return <span className="waiting" role="img" aria-label="Waiting for Margaret"><i /><i /><i /></span>;
}

function MicIcon() {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
      <rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" /><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" />
    </svg>
  );
}

function KeyboardIcon() {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
      <rect x="2.5" y="6" width="19" height="12.5" rx="2" /><path d="M6.5 10h.01M10.2 10h.01M13.8 10h.01M17.5 10h.01M8 14.5h8" />
    </svg>
  );
}
