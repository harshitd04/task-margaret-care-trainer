import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { stream } from "hono/streaming";
import { z } from "zod";
import { OPENING } from "../core/margaret.ts";
import { stepOutCard } from "../core/safety.ts";
import { checkCanSpeak, finishSession, Refusal, takeTurn } from "../core/session.ts";
import { EAR_SAMPLE_RATE, fromInt16 } from "../core/sound.ts";
import { STARTING_TRUST } from "../core/trust.ts";
import type { Clip, Health, TurnEvent } from "../core/types.ts";
import { config } from "./config.ts";
import { findSession, forgetSession, openSession } from "./sessions.ts";
import { loadSpeech, laptopSpeech, prepare, speak } from "./speech.ts";

const app = new Hono();
let speech: Health["speech"] = "loading";
let detail = "Starting up";
const ableToRun = config.apiKey !== "" && (config.groqKey !== "" || config.openaiKey !== "");
let opening: Clip | null = null;

loadSpeech((line) => {
  detail = `Loading ${line}`;
  console.log(detail);
})
  .then(async () => {
    opening = await speak(OPENING, "margaret", "guarded");
    await prepare(stepOutCard(false, config.trainer).spoken, "app");
    await prepare(stepOutCard(true, config.trainer).spoken, "app");
    speech = "ready";
    detail = "";
    console.log(`Margaret is ready: http://localhost:${config.port}`);
  })
  .catch((error: Error) => {
    speech = "failed";
    detail = error.message;
    console.error("Speech models failed to load:", error);
  });

app.onError((error, c) => {
  if (error instanceof Refusal) return c.json({ message: error.message }, error.status);
  console.error(error);
  return c.json({ message: "Something went wrong. Try again." }, 500);
});

app.get("/api/health", (c) =>
  c.json<Health>({
    ready: speech === "ready" && ableToRun,
    hasKey: ableToRun,
    speech,
    detail,
    trainer: config.trainer,
    online: false,
    privacy: "What you say goes to online speech and language models",
  }),
);

app.post("/api/visit", (c) => {
  if (!opening) return c.json({ message: "Speech is still loading." }, 503);
  return c.json({ id: openSession().id, text: OPENING, trust: STARTING_TRUST, ...opening });
});

const DeliveryShape = z.object({
  seconds: z.number().min(0).max(120),
  louderBy: z.number().min(-60).max(60),
  cutIn: z.boolean(),
  typed: z.boolean(),
});
const LONGEST_AUDIO = EAR_SAMPLE_RATE * 2 * 60;
const LONGEST_TEXT = 600;

app.post("/api/visit/:id/line", async (c) => {
  const session = findSession(c.req.param("id"));
  checkCanSpeak(session);
  // After an interruption the last sentence may still be finishing, so allow it a moment.
  for (let waited = 0; session.busy && waited < 4000; waited += 50) await new Promise((r) => setTimeout(r, 50));
  if (session.busy) return c.json({ message: "Margaret is still answering." }, 409);

  const form = await c.req.formData();
  const delivery = DeliveryShape.safeParse(JSON.parse(String(form.get("delivery") ?? "{}")));
  const audio = form.get("audio");
  const text = form.get("text");
  if (!delivery.success) return c.json({ message: "Bad request." }, 400);
  if (audio instanceof Blob && audio.size > LONGEST_AUDIO) {
    return c.json({ message: "That was over a minute. Try a shorter line." }, 413);
  }
  if (typeof text === "string" && text.length > LONGEST_TEXT) {
    return c.json({ message: "That line is too long. Try a shorter one." }, 413);
  }

  const samples = audio instanceof Blob ? fromInt16(await audio.arrayBuffer()) : undefined;

  session.busy = true;
  session.lastUsed = Date.now();
  const stop = new AbortController();
  c.header("Content-Type", "application/x-ndjson");
  c.header("Cache-Control", "no-store");

  return stream(c, async (out) => {
    out.onAbort(() => stop.abort());
    const send = (event: TurnEvent) => out.write(JSON.stringify(event) + "\n");
    try {
      const input = { samples, text: typeof text === "string" ? text : undefined, delivery: delivery.data };
      for await (const event of takeTurn(session, input, stop.signal, laptopSpeech)) await send(event);
    } catch (error) {
      console.error("Line failed:", (error as Error).message);
      await send({
        type: "problem",
        message: "I lost the connection to Margaret. Check the internet, then say that again.",
      });
    } finally {
      session.busy = false;
    }
  });
});

/** The "I need to stop" button. Works without the model and without the network. */
app.post("/api/visit/:id/stop", async (c) => {
  const session = findSession(c.req.param("id"));
  if (session) session.stopped = true;
  const card = stepOutCard(false, config.trainer);
  const clip = await speak(card.spoken, "app").catch(() => ({ audio: "", rate: 1 }));
  return c.json({ card, ...clip });
});

app.post("/api/visit/:id/finish", async (c) => {
  try {
    return c.json(await finishSession(findSession(c.req.param("id"))));
  } catch (error) {
    if (error instanceof Refusal) throw error;
    console.error("Feedback failed:", (error as Error).message);
    return c.json({ message: "The feedback did not come through. Your visit is still here, so try again." }, 502);
  }
});

/** Fetched after the page is showing, so reading never waits for the voice. */
app.get("/api/visit/:id/feedback-voice", async (c) => {
  const text = findSession(c.req.param("id"))?.spokenFeedback;
  if (!text) return c.json({ message: "No feedback yet." }, 404);
  return c.json(await speak(text, "app"));
});

app.delete("/api/visit/:id", (c) => {
  forgetSession(c.req.param("id"));
  return c.body(null, 204);
});

app.use("/*", serveStatic({ root: "./dist" }));

// Local only: the microphone needs localhost or https, and nothing here has a login.
serve({ fetch: app.fetch, port: config.port, hostname: "127.0.0.1" });
if (!ableToRun) console.warn("A key is missing. Copy .env.example to .env and fill it in.");
