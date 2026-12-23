// Records the safety messages for the hosted version. Run again if their wording
// in core/safety.ts changes: npm test fails until you do. Needs ffmpeg.
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { stepOutCard, TRAINER } from "../core/safety.ts";
import { loadSpeech, speak } from "../server/speech.ts";

await loadSpeech();
const clips: Record<string, string> = {};
for (const danger of [false, true]) {
  const { spoken } = stepOutCard(danger, TRAINER);
  const wav = Buffer.from((await speak(spoken, "app")).audio, "base64");
  const mp3 = spawnSync("ffmpeg", ["-loglevel", "error", "-i", "-", "-b:a", "64k", "-f", "mp3", "-"], { input: wav, maxBuffer: 1e7 });
  if (mp3.status !== 0) throw new Error(`ffmpeg: ${mp3.stderr}`);
  clips[spoken] = mp3.stdout.toString("base64");
}
writeFileSync("web/public/safety-voice.json", JSON.stringify(clips));
console.log("Saved", Object.values(clips).map((c) => `${Math.round(c.length / 1370)} KB`).join(" and "));
process.exit(0);
