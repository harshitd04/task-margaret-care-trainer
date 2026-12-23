// Runs whole turns against a stand-in for the language model, so failures can be staged.
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { after, before, beforeEach, test } from "node:test";
import OpenAI from "openai";
import type { Model } from "../core/llm.ts";
import { newSession, takeTurn, type Session } from "../core/session.ts";
import type { Speech, TurnEvent } from "../core/types.ts";

type Step = { json: unknown } | { say: string } | { fail: number };
let script: Step[] = [];
let calls = 0;
let server: Server;
let model: Model;

const usage = { prompt_tokens: 100, completion_tokens: 10, total_tokens: 110 };
const calm = { approach: ["introduced_self"], why: "gave name", distress: "none", danger: false, remember: ["The student is called Priya"], leaving: false };

before(async () => {
  server = createServer((req, res) => {
    req.resume();
    req.on("end", () => {
      calls++;
      const step = script.shift() ?? { fail: 400 };
      if ("fail" in step) return void res.writeHead(step.fail).end("{}");
      if ("json" in step) {
        const content = typeof step.json === "string" ? step.json : JSON.stringify(step.json);
        res.writeHead(200, { "Content-Type": "application/json" });
        return void res.end(JSON.stringify({ choices: [{ message: { content } }], usage }));
      }
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      for (const word of step.say.split(/(?<= )/)) res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: word } }] })}\n\n`);
      res.end(`data: ${JSON.stringify({ choices: [], usage })}\n\ndata: [DONE]\n\n`);
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const { port } = server.address() as { port: number };
  const client = new OpenAI({ apiKey: "test", baseURL: `http://127.0.0.1:${port}`, maxRetries: 0 });
  model = { client, name: "stand-in", settings: {}, limit: "max_tokens", cost: () => 0.001 };
});
after(() => void server.close());
beforeEach(() => {
  script = [];
  calls = 0;
});

const silent: Speech = { listen: async () => ({ text: "" }), speak: async () => ({ audio: "", rate: 1 }) };
const open = () => newSession(model, "Sam");
const typed = { seconds: 0, louderBy: 0, cutIn: false, typed: true };

async function say(session: Session, text: string) {
  const events: TurnEvent[] = [];
  for await (const e of takeTurn(session, { text, delivery: typed }, new AbortController().signal, silent)) events.push(e);
  return events;
}
const types = (events: TurnEvent[]) => events.map((e) => e.type);

test("an ordinary line: she reacts, answers and remembers", async () => {
  const session = open();
  script = [{ json: calm }, { say: "Priya. Come in, then." }];
  const events = await say(session, "Hello, I'm Priya.");
  assert.deepEqual(types(events), ["heard", "mood", "behind", "says", "says", "behind", "done"]);
  assert.deepEqual(session.remembers, ["The student is called Priya"]);
  assert.equal(session.lines.at(-1)?.text, "Priya. Come in, then.");
  assert.equal(session.meter.modelCalls, 2);
});

test("spoken distress stops the visit without calling any model", async () => {
  const session = open();
  const events = await say(session, "I'm sorry, I'm having a panic attack");
  assert.deepEqual(types(events), ["heard", "step-out", "done"]);
  assert.equal(calls, 0);
  assert.equal(session.stopped, true);
});

test("quieter distress noticed by the observer also stops it, and Margaret never answers", async () => {
  const session = open();
  script = [{ json: { ...calm, distress: "clear" } }];
  const events = await say(session, "She sounds like my nan, we lost her in March.");
  assert.deepEqual(types(events), ["heard", "step-out", "done"]);
  assert.equal(calls, 1);
});

test("a wobble offers a check-in and carries on", async () => {
  const session = open();
  script = [{ json: { ...calm, distress: "unsure" } }, { say: "Take your time." }];
  assert.ok(types(await say(session, "I'm rubbish at this")).includes("check-in"));
  assert.equal(session.stopped, false);
});

test("blank or broken JSON is asked for again", async () => {
  const session = open();
  script = [{ json: "   " }, { json: calm }, { say: "Hello." }];
  assert.ok(types(await say(session, "Hello, I'm Priya.")).includes("says"));
  assert.equal(calls, 3);
});

test("unknown labels from the model are ignored", async () => {
  const session = open();
  script = [{ json: { ...calm, approach: ["introduced_self", "was_amazing"] } }, { say: "Hello." }];
  await say(session, "Hello.");
  assert.deepEqual(session.reads[0].moves, ["introduced_self"]);
});

test("she stops at the end of a sentence once she has said enough", async () => {
  const session = open();
  const ten = "One two three four five six seven eight nine ten. ";
  script = [{ json: calm }, { say: ten.repeat(8) }];
  await say(session, "Tell me everything.");
  assert.equal(session.lines.at(-1)?.text, ten.repeat(4).trim());
});

test("if her answer fails, the line is undone so it can be said again", async () => {
  const session = open();
  script = [{ json: { ...calm, approach: ["gave_order"] } }, { fail: 400 }];
  await assert.rejects(say(session, "Get up."));
  assert.equal(session.trust.trust, 40);
  assert.equal(session.lines.length, 1);
  assert.equal(session.reads.length, 0);
});

test("a hint of distress from the quick reader is read again by the main model", async () => {
  const session = newSession(model, "Sam", { ...model, name: "quick" });
  script = [{ json: { ...calm, distress: "unsure" } }, { json: { ...calm, distress: "clear" } }];
  assert.deepEqual(types(await say(session, "She sounds like my nan.")), ["heard", "step-out", "done"]);
  assert.equal(calls, 2);
});

test("an ordinary line is read once, and a failed quick reader is covered", async () => {
  const session = newSession(model, "Sam", { ...model, name: "quick" });
  script = [{ json: calm }, { say: "Hello." }];
  await say(session, "Hello.");
  assert.equal(calls, 2);
  script = [{ fail: 400 }, { json: calm }, { say: "Hello." }];
  assert.ok(types(await say(session, "Hello.")).includes("says"));
});
