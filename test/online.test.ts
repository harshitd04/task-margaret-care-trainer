import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { providerOf } from "../core/keys.ts";
import { sameWords } from "../core/providers.ts";
import { stepOutCard, TRAINER } from "../core/safety.ts";
import { fromInt16, toBase64, toWav } from "../core/sound.ts";

const long = "a1B2".repeat(10);

test("a key says which provider it belongs to", () => {
  assert.equal(providerOf(`sk-or-v1-${long}`), "openrouter");
  assert.equal(providerOf(`sk-proj-${long}`), "openai");
  for (const other of [`sk-ant-api03-${long}`, "sk-", "hello", "", `sk-proj-${long} x`]) assert.equal(providerOf(other), null);
});

test("the recorded safety messages still match the words on screen", () => {
  const recorded = JSON.parse(readFileSync("web/public/safety-voice.json", "utf8"));
  for (const danger of [false, true]) assert.ok(recorded[stepOutCard(danger, TRAINER).spoken]?.length > 10_000);
});

test("a voice that changes her words is caught, punctuation is not", () => {
  assert.ok(sameWords("I'm fine, thank you.", "I’m fine — thank you!"));
  assert.ok(!sameWords("I'm fine, thank you.", "I'm fine, thank you. Anything else?"));
});

test("sound survives the trip to WAV", () => {
  const wav = toWav(Float32Array.from([0, 0.5, -1, 1]), 16_000);
  assert.equal(new TextDecoder().decode(wav.subarray(0, 4)), "RIFF");
  assert.deepEqual([...fromInt16(wav.buffer.slice(44))].map((v) => Math.round(v * 10) / 10), [0, 0.5, -1, 1]);
  assert.equal(toBase64(wav), Buffer.from(wav).toString("base64"));
});
