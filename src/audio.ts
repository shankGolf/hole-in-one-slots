/**
 * Original synthesized effects. Nothing here is sampled from another game.
 * A golf-ball tick, a short club knock for reel stops, and a small brass
 * arpeggio for wins — all built from oscillators.
 */
export class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  muted = false;
  private anticipateAt = 0;

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.35;
  }

  async unlock(): Promise<void> {
    const ctx = this.ensure();
    if (ctx.state === "suspended") await ctx.resume();
  }

  click(): void {
    this.tone(620, 0.04, "triangle", 0.15);
  }

  spin(): void {
    this.noiseBurst(0.12, 900, 0.08);
    this.tone(180, 0.1, "sine", 0.08, 80);
  }

  reelStop(index: number): void {
    this.tone(140 + index * 18, 0.07, "sine", 0.2);
    this.noiseBurst(0.045, 400, 0.12);
  }

  coin(): void {
    this.tone(880, 0.08, "sine", 0.18);
    this.tone(1320, 0.1, "sine", 0.1, 40);
  }

  anticipate(): void {
    const now = performance.now();
    if (now - this.anticipateAt < 140) return;
    this.anticipateAt = now;
    this.tone(520 + (now % 180), 0.06, "square", 0.05);
  }

  win(mult: number): void {
    const notes = mult >= 20 ? [523, 659, 784, 1046] : mult >= 8 ? [523, 659, 784] : [659, 784];
    notes.forEach((freq, i) => this.tone(freq, 0.16, "triangle", 0.12, i * 90));
  }

  freeGames(): void {
    [392, 494, 587, 784].forEach((freq, i) => this.tone(freq, 0.2, "triangle", 0.12, i * 110));
  }

  jackpot(): void {
    [392, 523, 659, 784, 1046].forEach((freq, i) => this.tone(freq, 0.28, "sawtooth", 0.07, i * 120));
  }

  private ensure(): AudioContext {
    if (!this.ctx) {
      const ctx = new AudioContext();
      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.35;
      master.connect(ctx.destination);
      const seconds = 1;
      const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      this.ctx = ctx;
      this.master = master;
      this.noise = buffer;
    }
    return this.ctx;
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType,
    gain: number,
    delayMs = 0,
  ): void {
    if (this.muted) return;
    const ctx = this.ensure();
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    const t = ctx.currentTime + delayMs / 1000;
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.exponentialRampToValueAtTime(gain, t + 0.015);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(amp);
    amp.connect(this.master!);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  private noiseBurst(duration: number, freq: number, gain: number): void {
    if (this.muted || !this.noise) {
      if (!this.muted) this.ensure();
    }
    if (!this.ctx || !this.noise || !this.master || this.muted) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = freq;
    filter.Q.value = 0.7;
    const amp = this.ctx.createGain();
    const t = this.ctx.currentTime;
    amp.gain.setValueAtTime(gain, t);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    src.connect(filter);
    filter.connect(amp);
    amp.connect(this.master);
    src.start(t);
    src.stop(t + duration);
  }
}
