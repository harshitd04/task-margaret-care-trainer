// Records the lines that never change for the hosted version: the safety messages and
// Margaret's first words. Run again if their wording
// in core/safety.ts changes: npm test fails until you do. Needs ffmpeg.
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { OPENING } from "../core/margaret.ts";
import { stepOutCard, TRAINER } from "../core/safety.ts";
import { loadSpeech, speak } from "../server/speech.ts";

await loadSpeech();
const clips: Record<string, string> = {};
const lines = [
  ...[false, true].map((danger) => ({ spoken: stepOutCard(danger, TRAINER).spoken, who: "app" as const })),
  { spoken: OPENING, who: "margaret" as const },
];
for (const { spoken, who } of lines) {
  const wav = Buffer.from((await speak(spoken, who, "guarded")).audio, "base64");
  const mp3 = spawnSync("ffmpeg", ["-loglevel", "error", "-i", "-", "-b:a", "64k", "-f", "mp3", "-"], { input: wav, maxBuffer: 1e7 });
  if (mp3.status !== 0) throw new Error(`ffmpeg: ${mp3.stderr}`);
  clips[spoken] = mp3.stdout.toString("base64");
}
writeFileSync("web/public/recorded-lines.json", JSON.stringify(clips));
console.log("Saved", Object.values(clips).map((c) => `${Math.round(c.length / 1370)} KB`).join(" and "));
process.exit(0);
