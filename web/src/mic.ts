import { DEAD_SILENCE, loudestMoment } from "../../core/sound.ts";
import type { Delivery } from "../../core/types.ts";

const SEND_RATE = 16_000;
/** Kept from just before the button press, so the first syllable isn't clipped. */
const LEAD_IN_SECONDS = 0.3;
const LONGEST_SECONDS = 55;
/** Where the browser remembers which microphone someone switched to. */
const CHOSEN = "microphone";

export interface Recording {
  audio: Blob;
  delivery: Omit<Delivery, "cutIn">;
  /** The microphone is muted, or is a socket with nothing in it. */
  silent: boolean;
}

/**
 * The microphone stays open for the visit, but samples outside a line are
 * dropped as they arrive. Automatic gain is off because we measure loudness.
 */
export class Mic {
  level = 0;
  private context!: AudioContext;
  private stream!: MediaStream;
  private chunks: Float32Array[] = [];
  private held = 0;
  private recording = false;
  private usualLoudness: number[] = [];

  private closed = false;

  static async open(deviceId?: string): Promise<Mic> {
    const mic = new Mic();
    const usual = localStorage.getItem(CHOSEN) ?? undefined;
    if (deviceId) await mic.connect(deviceId);
    // The one picked last time may be unplugged today.
    else if (usual) await mic.connect(usual).catch(() => mic.connect());
    else await mic.connect();
    if (deviceId) localStorage.setItem(CHOSEN, deviceId);
    return mic;
  }

  private async connect(deviceId?: string): Promise<void> {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false, channelCount: 1, ...(deviceId && { deviceId: { exact: deviceId } }) },
    });
    const context = new AudioContext();
    await context.audioWorklet.addModule("/recorder.js");
    this.stream = stream;
    this.context = context;
    // Unplugging a headset ends the track. Pick up whatever microphone is there now.
    const reconnect = () => {
      if (this.closed || this.stream !== stream) return;
      void context.close();
      void this.connect().catch(() => {});
    };
    stream.getAudioTracks()[0]?.addEventListener("ended", reconnect, { once: true });
    context.addEventListener("error", reconnect, { once: true });
    const node = new AudioWorkletNode(context, "recorder", { numberOfOutputs: 0 });
    node.port.onmessage = (e: MessageEvent<Float32Array>) => this.take(e.data);
    context.createMediaStreamSource(stream).connect(node);
  }

  private take(chunk: Float32Array): void {
    let sum = 0;
    for (const v of chunk) sum += v * v;
    this.level = Math.max(Math.sqrt(sum / chunk.length), this.level * 0.92);
    this.chunks.push(chunk);
    this.held += chunk.length;
    const limit = this.context.sampleRate * (this.recording ? LONGEST_SECONDS : LEAD_IN_SECONDS);
    while (this.held - this.chunks[0].length > limit) this.held -= this.chunks.shift()!.length;
  }

  /** The other microphones on this computer, without the duplicates Windows lists. */
  async others(): Promise<{ id: string; name: string }[]> {
    const track = this.stream.getAudioTracks()[0];
    const all = await navigator.mediaDevices.enumerateDevices();
    const mine = track?.label.replace(/^(Default|Communications) - /, "");
    return all
      .filter((d) => d.kind === "audioinput" && !["default", "communications"].includes(d.deviceId) && d.label !== mine)
      .map((d) => ({ id: d.deviceId, name: d.label.replace(/ \(.*$/, "") || "other microphone" }));
  }

  start(): void {
    void this.context.resume();
    this.recording = true;
  }

  async stop(): Promise<Recording> {
    // People let go of the button on their last word, so wait a moment.
    await new Promise((r) => setTimeout(r, 180));
    const all = new Float32Array(this.held);
    let at = 0;
    for (const chunk of this.chunks) {
      all.set(chunk, at);
      at += chunk.length;
    }
    this.recording = false;
    this.chunks = [];
    this.held = 0;

    const { seconds, loudness } = measure(all, this.context.sampleRate);
    let louderBy = 0;
    if (seconds > 0.4) {
      // Two lines are enough to know what is normal for this voice and this microphone.
      if (this.usualLoudness.length >= 2) louderBy = loudness - median(this.usualLoudness);
      this.usualLoudness.push(loudness);
    }
    const samples = await resample(all, this.context.sampleRate);
    return {
      audio: new Blob([toInt16(samples)], { type: "application/octet-stream" }),
      delivery: { seconds, louderBy, typed: false },
      silent: loudestMoment(samples) < DEAD_SILENCE,
    };
  }

  cancel(): void {
    this.recording = false;
  }

  close(): void {
    this.closed = true;
    this.stream.getTracks().forEach((t) => t.stop());
    void this.context.close();
  }
}

/** Finds how long the person was actually speaking, and how loudly, ignoring silence at the ends. */
export function measure(samples: Float32Array, rate: number): { seconds: number; loudness: number } {
  const size = Math.round(rate * 0.03);
  const frames: number[] = [];
  for (let i = 0; i + size <= samples.length; i += size) {
    let sum = 0;
    for (let j = i; j < i + size; j++) sum += samples[j] ** 2;
    frames.push(Math.sqrt(sum / size));
  }
  const peak = Math.max(0, ...frames);
  const speaking = frames.map((f) => f > Math.max(0.003, peak * 0.12));
  const first = speaking.indexOf(true);
  if (first < 0) return { seconds: 0, loudness: -60 };
  const last = speaking.lastIndexOf(true);
  const voiced = frames.filter((_, i) => speaking[i]);
  const rms = Math.sqrt(voiced.reduce((a, f) => a + f * f, 0) / voiced.length);
  return { seconds: ((last - first + 1) * size) / rate, loudness: 20 * Math.log10(rms) };
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

async function resample(samples: Float32Array, from: number): Promise<Float32Array> {
  if (!samples.length) return samples;
  const length = Math.max(1, Math.ceil((samples.length * SEND_RATE) / from));
  const offline = new OfflineAudioContext(1, length, SEND_RATE);
  const buffer = offline.createBuffer(1, samples.length, from);
  buffer.getChannelData(0).set(samples);
  const source = offline.createBufferSource();
  source.buffer = buffer;
  source.connect(offline.destination);
  source.start();
  return (await offline.startRendering()).getChannelData(0);
}

function toInt16(samples: Float32Array): Int16Array<ArrayBuffer> {
  const out = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    out[i] = Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767);
  }
  return out;
}
