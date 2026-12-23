// Downloads the two speech models once (about 200 MB) so the first visit starts quickly.
import { loadSpeech } from "../server/speech.ts";

console.log("Fetching the speech models. This happens once and needs an internet connection.");
await loadSpeech((line) => console.log("  " + line));
console.log("Done. Start the app with: npm start");
process.exit(0);
