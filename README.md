# Room 14: a visit with Margaret

A voice prototype for care students. You knock on a door and talk to Margaret Hale, a fictional 82-year-old with mild memory loss who does not want a shower. She answers out loud, remembers what you tell her, and warms up or shuts down depending on how you treat her. At the end you get short feedback on communication, consent and dignity.

There are two versions of the same app:

| | Speech | Language model | Key |
|---|---|---|---|
| **On a laptop** (`npm start`) | Hears through Groq and OpenAI, speaks on the laptop | DeepSeek and Groq | Yours, in `.env` |
| **Hosted** (Vercel) | The visitor's provider | The visitor's provider | Each visitor adds their own OpenRouter or OpenAI key |

## Run it on a laptop

You need Node.js 22.18 or newer, a microphone, the API keys listed in `.env.example`, and Chrome or Edge.

```
npm install
copy .env.example .env      (macOS or Linux: cp .env.example .env)
```

Put your key in `.env`, then:

```
npm run setup     downloads Margaret's voice once, about 325 MB
npm start         then open http://localhost:5180
```

Set `TRAINER_CONTACT` in `.env` to the person a distressed student should be sent to.

## Host it on Vercel

Import the repository in Vercel and deploy. `vercel.json` sets everything, and there are no environment variables to add. It is a static site: the whole visit runs in the visitor's browser, so there is no server that could see a key.

- The key stays in the browser tab and is forgotten when it closes. The page's security headers let it talk to OpenRouter and OpenAI and nowhere else.
- A 14-line visit costs the visitor about 2 cents with OpenRouter or 20 cents with OpenAI, whose voice is the expensive part.
- To try it locally: `npx vite web --mode online`

## Using it

- Hold the space bar or the Speak button while you talk, or tap once to start and again to send.
- Speak while Margaret is talking and she stops, notices, and remembers it.
- The keyboard button switches to typing, which works without a microphone.
- "Trainer view" shows how the last line was read, what Margaret is holding on to, the wait and the cost. It is off by default because the student should be reading her face.
- "I need to stop" ends the visit at once and works without the internet.

## How one line travels

| Step | Where | What it does |
|---|---|---|
| 1. Listen | `server/ears.ts` | Groq's Whisper turns speech into text in about a quarter of a second. When it is unsure, OpenAI's slower, more accurate model hears the same line. The browser measures pace, loudness and interruptions. |
| 2. Word list | `core/safety.ts` | Catches plain statements of distress or danger before any model is called. |
| 3. Observer | `core/observer.ts` | A quick model names what the student did and whether they are all right. At any hint of distress the main model reads the line again and decides. |
| 4. Rules | `core/trust.ts` | Fixed arithmetic turns those labels into Margaret's trust and mood. |
| 5. Margaret | `core/margaret.ts` | A second LLM call plays her, given only what she would share at that level of trust. |
| 6. Speak | this computer | Kokoro voices each sentence as soon as it is written. |

`core/` is shared by both versions, and `core/session.ts` runs these steps in order. The hosted version swaps steps 1 and 6 for `core/providers.ts`. `core/debrief.ts` writes the feedback and drops any quote the student did not say.

## Checks

```
npm run verify      types, tests and build in one go. Run this after any change
npm test            rules, safety list and staged failures, no key needed
npm run rehearse    six scripted students against the real model, about 1 cent
                    set REHEARSE_WITH=openrouter or openai to try the hosted models
npm run record-lines    records the hosted version's fixed lines again if their wording changes
npm run check       types
npm run dev         restarts the server and reloads the page as you edit
```

## Driving it from a script

With `npm start` running, a script can run a whole visit. The shapes are in `core/types.ts`.

| Request | Gives back |
|---|---|
| `GET /api/health` | `ready` is true once the speech models are loaded and a key is set |
| `POST /api/visit` | A new visit: `id`, and Margaret's first words |
| `POST /api/visit/:id/line` | Form fields `text` (or `audio`, 16 kHz 16-bit mono PCM) and `delivery`. Streams one JSON event per line |
| `POST /api/visit/:id/finish` | The feedback, after at least two lines |
| `POST /api/visit/:id/stop` | Ends it with the safety card |
| `DELETE /api/visit/:id` | Forgets it |

```
curl -N localhost:5180/api/visit/ID/line -F "text=Good morning Margaret, may I come in?" -F "delivery={\"seconds\":0,\"louderBy\":0,\"cutIn\":false,\"typed\":true}"
```

To drive the page itself, in either version: `<html data-screen>` is `door`, `visit`, `stopped` or `feedback`, and during a visit `.visit[data-status]` is `idle`, `listening`, `thinking`, `speaking` or `finishing`. Every control has a text name, and the Speak button works with a plain click.

Errors come back as `{ "message": "..." }`, worded so the page can show them as they are.

## Data

Visits live in memory and are deleted once feedback has been given, or cleared after an hour. Audio is never written to disk. On a laptop, the student's voice goes to Groq, and to OpenAI when Groq is unsure, and the text goes to DeepSeek and Groq. In the hosted version, both the student's voice and the text go to the provider whose key they added. Margaret, Rowan Court and everyone she mentions are made up.

## Credits

[Kokoro 82M](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX) (voice), Whisper large v3 turbo on [Groq](https://console.groq.com/docs/speech-to-text) and gpt-transcribe (speech recognition), gpt-oss-120b (reading each line), [DeepSeek V4.1 Flash](https://api-docs.deepseek.com) (language), Atkinson Hyperlegible Next (type). Margaret's behaviour draws on the Alzheimer's Society's advice for [when a person with dementia doesn't want to wash](https://www.alzheimers.org.uk/get-support/daily-living/washing-changing-refusal).
