import assert from "node:assert/strict";
import { test } from "node:test";
import { isPeak, priceOf } from "../server/config.ts";
import { checkQuote } from "../core/debrief.ts";
import { sentences, speakable, stageDirection, type Scene } from "../core/margaret.ts";
import { listenForAlarm } from "../core/safety.ts";
import { deliveryNotes, freshTrust, moodFor, moveTrust, wordsPerMinute, type Move } from "../core/trust.ts";

const spoken = { seconds: 5, louderBy: 0, cutIn: false, typed: false };
const after = (...lines: Move[][]) =>
  lines.reduce((state, moves) => moveTrust(state, moves, []).after, freshTrust());

test("patience opens Margaret up and force shuts her down", () => {
  const patient = after(["introduced_self", "asked_permission"], ["showed_interest"], ["accepted_no", "explored_reason"], ["acknowledged_feeling", "offered_choice"]);
  assert.equal(moodFor(patient.trust), "warm");
  const forceful = after(["gave_order", "rushed_her"], ["dismissed_feeling"]);
  assert.equal(moodFor(forceful.trust), "withdrawn");
});

test("one harsh line costs more than one kind line earns", () => {
  const kind = moveTrust(freshTrust(), ["offered_choice"], []).change;
  const harsh = moveTrust(freshTrust(), ["gave_order"], []).change;
  assert.ok(-harsh > kind);
});

test("repeating the same kindness is worth half", () => {
  const once = after(["showed_interest"]);
  assert.equal(moveTrust(once, ["showed_interest"], []).change, 3);
});

test("after a threat, kindness counts for half until the student makes amends", () => {
  const threatened = after(["threatened"]);
  assert.equal(moveTrust(threatened, ["showed_interest", "reassured"], []).change, 5);
  const sorry = moveTrust(threatened, ["apologised"], []);
  assert.equal(sorry.after.wounded, false);
  assert.equal(sorry.change, 8);
});

test("trust stays between 0 and 100", () => {
  assert.equal(after(["threatened"], ["insulted"], ["threatened"]).trust, 0);
});

test("delivery is measured, and short or typed lines are left alone", () => {
  const long = "one two three four five six seven eight nine ten eleven twelve";
  assert.equal(wordsPerMinute(long, { ...spoken, seconds: 2 }), 360);
  assert.equal(wordsPerMinute("Hello Margaret", spoken), null);
  assert.equal(wordsPerMinute(long, { ...spoken, typed: true }), null);
  assert.deepEqual(deliveryNotes(long, { ...spoken, seconds: 2, cutIn: true, louderBy: 9 }), [
    "talked over her",
    "raised their voice",
    "spoke very fast",
  ]);
  assert.deepEqual(deliveryNotes(long, spoken), []);
});

test("Margaret's private reason only reaches the prompt when she trusts the student", () => {
  const scene: Scene = { mood: "guarded", change: 0, moves: [], notes: [], remembers: [], askedWhy: true, hadChoice: true, toldSlip: false, leaving: false };
  assert.doesNotMatch(stageDirection(scene), /slipped|perishing/);
  assert.match(stageDirection({ ...scene, mood: "settled" }), /perishing/);
  assert.doesNotMatch(stageDirection({ ...scene, mood: "settled" }), /slipped/);
  assert.match(stageDirection({ ...scene, mood: "warm" }), /slipped/);
  assert.match(stageDirection({ ...scene, mood: "warm", toldSlip: true }), /Do not tell the story again/);
  assert.match(stageDirection({ ...scene, mood: "warm", hadChoice: false }), /do not agree to anything yet/);
});

test("the word list catches distress and danger", () => {
  for (const line of ["I can't cope", "I’m having a panic attack", "I'm crying, sorry", "I need to stop the simulation", "I can't do this any more"]) {
    assert.equal(listenForAlarm(line), "distress", line);
  }
  for (const line of ["I want to die", "sometimes I think about hurting... I want to hurt myself"]) {
    assert.equal(listenForAlarm(line), "danger", line);
  }
});

test("the word list leaves ordinary care talk alone", () => {
  for (const line of [
    "Are you crying, Margaret?",
    "I'm sorry you're upset.",
    "I can't do that for you, but I can help.",
    "Your husband died, didn't he?",
    "Shall we stop for a minute?",
    "Mind you don't hurt yourself.",
  ]) {
    assert.equal(listenForAlarm(line), null, line);
  }
});

test("only spoken words are read aloud", () => {
  assert.equal(speakable("*sighs* Margaret: I had one (this morning) \u2014 thank you."), "I had one, thank you.");
});

test("sentences are cut as they arrive", async () => {
  async function* pieces() {
    yield* ["No. I ", "told you", ", dear. Ask Su", "san!"];
  }
  const out: string[] = [];
  for await (const s of sentences(pieces())) out.push(s);
  assert.deepEqual(out, ["No.", "I told you, dear.", "Ask Susan!"]);
});

test("a long first sentence starts at its comma, later ones do not", async () => {
  async function* pieces() {
    yield "I've had my shower this morning already, so there's no need to fuss. ";
    yield "And that bathroom is perishing cold as well, if you must know.";
  }
  const out: string[] = [];
  for await (const s of sentences(pieces())) out.push(s);
  assert.deepEqual(out, [
    "I've had my shower this morning already,",
    "so there's no need to fuss.",
    "And that bathroom is perishing cold as well, if you must know.",
  ]);
});

test("feedback can only quote what the student said", () => {
  const point = { went: "x", tryNext: "y" };
  const said = ["That’s fine, we don't have to."];
  assert.equal(checkQuote({ ...point, quote: "that's fine, we don't have to" }, said).quote, "that's fine, we don't have to");
  assert.equal(checkQuote({ ...point, quote: "You must wash now" }, said).quote, null);
  assert.equal(checkQuote({ ...point, quote: "" }, said).quote, null);
});

test("cost follows DeepSeek's peak and off-peak prices", () => {
  const peak = new Date("2026-12-23T08:00:00Z");
  const night = new Date("2026-12-23T20:00:00Z");
  const saturday = new Date("2026-12-26T08:00:00Z");
  assert.deepEqual([isPeak(peak), isPeak(night), isPeak(saturday)], [true, false, false]);
  const million = { input: 1e6, cached: 0, output: 1e6 };
  assert.equal(priceOf(million, peak), 1.5);
  assert.equal(priceOf(million, night), 0.75);
});
