/** Plays Margaret's sentences back to back and reports when each one starts. */
export class Player {
  private context!: AudioContext;
  private room!: AudioNode;
  private meter!: AnalyserNode;
  private samples = new Uint8Array(512);
  private chain: Promise<void> = Promise.resolve();
  private playing: AudioBufferSourceNode | null = null;
  private round = 0;
  private waiting = 0;

  constructor() {
    this.build();
  }

  /** Runs again if the sound device disappears, for example when headphones are unplugged. */
  private build(): void {
    this.context = new AudioContext();
    this.context.addEventListener("error", () => this.build(), { once: true });
    this.meter = this.context.createAnalyser();
    this.meter.fftSize = 512;
    this.meter.connect(this.context.destination);

    // A little of the room around her, so she isn't speaking from inside the laptop.
    const input = this.context.createGain();
    const soften = this.context.createBiquadFilter();
    soften.type = "highshelf";
    soften.frequency.value = 4500;
    soften.gain.value = -4;
    const echo = this.context.createConvolver();
    echo.buffer = this.smallRoom();
    const echoLevel = this.context.createGain();
    echoLevel.gain.value = 0.16;
    input.connect(soften);
    soften.connect(this.meter);
    soften.connect(echo).connect(echoLevel).connect(this.meter);
    this.room = input;
  }

  get speaking(): boolean {
    return this.waiting > 0;
  }

  /** 0 to 1, for moving her mouth. */
  loudness(): number {
    if (!this.playing) return 0;
    this.meter.getByteTimeDomainData(this.samples);
    let sum = 0;
    for (const v of this.samples) sum += ((v - 128) / 128) ** 2;
    return Math.min(1, Math.sqrt(sum / this.samples.length) * 7);
  }

  unlock(): Promise<void> {
    return this.context.resume();
  }

  /** Resolves when this clip has finished, or was cut off. */
  say(audio: string, rate: number, who: "margaret" | "app", onStart?: () => void): Promise<void> {
    const round = this.round;
    this.waiting++;
    const turn = this.chain.then(async () => {
      if (round !== this.round) return;
      onStart?.();
      if (!audio) return;
      const bytes = Uint8Array.from(atob(audio), (c) => c.charCodeAt(0));
      const buffer = await this.context.decodeAudioData(bytes.buffer);
      if (round !== this.round) return;
      await this.play(buffer, rate, who);
    });
    const settled = turn.catch(() => {}).finally(() => {
      if (round === this.round) this.waiting--;
    });
    this.chain = settled;
    return settled;
  }

  private play(buffer: AudioBuffer, rate: number, who: "margaret" | "app"): Promise<void> {
    return new Promise((resolve) => {
      const source = this.context.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = rate;
      if (who === "margaret") {
        // The slight waver of an older voice: under a fifth of a semitone, five times a second.
        const waver = this.context.createOscillator();
        waver.frequency.value = 5.1;
        const depth = this.context.createGain();
        depth.gain.value = 16;
        waver.connect(depth).connect(source.detune);
        waver.start();
        source.addEventListener("ended", () => waver.stop());
        source.connect(this.room);
      } else {
        source.connect(this.meter);
      }
      const finished = () => {
        clearTimeout(overdue);
        if (this.playing === source) this.playing = null;
        resolve();
      };
      source.addEventListener("ended", finished);
      // "ended" never comes if the sound device fails, and the visit must not hang on it.
      const overdue = setTimeout(finished, (buffer.duration / rate) * 1000 + 1500);
      this.playing = source;
      source.start();
    });
  }

  /** Stops at once and drops anything queued. True if she was cut off. */
  hush(): boolean {
    const wasSpeaking = this.speaking;
    this.round++;
    this.waiting = 0;
    this.playing?.stop();
    this.playing = null;
    this.chain = Promise.resolve();
    return wasSpeaking;
  }

  /** Three knocks on a wooden door, made from two short tones and a puff of noise. */
  async knock(): Promise<void> {
    await this.unlock();
    const now = this.context.currentTime + 0.05;
    for (const offset of [0, 0.21, 0.45]) {
      for (const [pitch, level] of [[165, 0.5], [390, 0.16]]) {
        const tone = this.context.createOscillator();
        const envelope = this.context.createGain();
        tone.frequency.setValueAtTime(pitch, now + offset);
        tone.frequency.exponentialRampToValueAtTime(pitch * 0.6, now + offset + 0.09);
        envelope.gain.setValueAtTime(level, now + offset);
        envelope.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.13);
        tone.connect(envelope).connect(this.room);
        tone.start(now + offset);
        tone.stop(now + offset + 0.15);
      }
    }
    await new Promise((r) => setTimeout(r, 950));
  }

  private smallRoom(): AudioBuffer {
    const { sampleRate } = this.context;
    const buffer = this.context.createBuffer(2, sampleRate * 0.35, sampleRate);
    for (let side = 0; side < 2; side++) {
      const data = buffer.getChannelData(side);
      for (let i = 0; i < data.length; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 4;
      }
    }
    return buffer;
  }
}
