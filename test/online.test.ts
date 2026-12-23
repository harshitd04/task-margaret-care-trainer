import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { providerOf } from "../core/keys.ts";
import { OPENING } from "../core/margaret.ts";
import { backedUp, sameWords } from "../core/providers.ts";
import { stepOutCard, TRAINER } from "../core/safety.ts";
import { curly } from "../web/src/labels.ts";
import { fromInt16, loudestMoment, readyForEars, toBase64, toWav } from "../core/sound.ts";

const long = "a1B2".repeat(10);

test("a key says which provider it belongs to", () => {
  assert.equal(providerOf(`sk-or-v1-${long}`), "openrouter");
  assert.equal(providerOf(`sk-proj-${long}`), "openai");
  for (const other of [`sk-ant-api03-${long}`, "sk-", "hello", "", `sk-proj-${long} x`]) assert.equal(providerOf(other), null);
});

test("the recorded lines still match the words on screen", () => {
  const recorded = JSON.parse(readFileSync("web/public/recorded-lines.json", "utf8"));
  for (const danger of [false, true]) assert.ok(recorded[stepOutCard(danger, TRAINER).spoken]?.length > 10_000);
  assert.ok(recorded[OPENING]?.length > 5_000);
});

test("a voice that changes her words is caught, punctuation is not", () => {
  assert.ok(sameWords("I'm fine, thank you.", "I’m fine — thank you!"));
  assert.ok(!sameWords("I'm fine, thank you.", "I'm fine, thank you. Anything else?"));
});

test("a quiet voice is turned up, an empty room is not", () => {
  const make = (level: (i: number) => number) => Float32Array.from({ length: 16_000 }, (_, i) => level(i) * Math.sin(i * 0.3));
  const quiet = readyForEars(make((i) => (i > 5000 ? 0.003 : 0.0003)));
  assert.ok(quiet && loudestMoment(quiet) > 0.05);
  assert.equal(readyForEars(make(() => 0.0002)), null);
  assert.equal(readyForEars(make(() => 0.004)), null);
});

test("quotes are curled the right way round", () => {
  assert.equal(curly(`It's "fine", she said: 'No.'`), "It’s “fine”, she said: ‘No.’");
});

test("a slow or failed service is backed up, a quick one is not", async () => {
  const after = (ms: number, value: string) => new Promise<string>((r) => setTimeout(r, ms, value));
  let asked = 0;
  const spare = () => (asked++, after(5, "spare"));
  assert.equal(await backedUp(() => after(5, "main"), spare, 40), "main");
  assert.equal(asked, 0);
  assert.equal(await backedUp(() => after(200, "main"), spare, 20), "spare");
  assert.equal(await backedUp(() => Promise.reject(new Error("down")), spare, 1000), "spare");
  await assert.rejects(backedUp(() => Promise.reject(new Error("first")), () => Promise.reject(new Error("second")), 10), /first/);
});

test("sound survives the trip to WAV", () => {
  const wav = toWav(Float32Array.from([0, 0.5, -1, 1]), 16_000);
  assert.equal(new TextDecoder().decode(wav.subarray(0, 4)), "RIFF");
  assert.deepEqual([...fromInt16(wav.buffer.slice(44))].map((v) => Math.round(v * 10) / 10), [0, 0.5, -1, 1]);
  assert.equal(toBase64(wav), Buffer.from(wav).toString("base64"));
});
