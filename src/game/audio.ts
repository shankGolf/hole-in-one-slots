/** Original synthesized effects. No samples, no third-party stingers. */
export class Soundboard {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  muted: boolean

  constructor(muted = false) {
    this.muted = muted
  }

  setMuted(muted: boolean): void {
    this.muted = muted
    if (this.master) this.master.gain.value = muted ? 0 : 0.22
  }

  resume(): void {
    const ctx = this.ensure()
    if (ctx?.state === 'suspended') void ctx.resume()
  }

  tap(): void {
    this.tone(640, 0.035, 'square', 0.04)
  }

  spin(): void {
    this.noise(0.18, 900, 0.05)
    this.tone(220, 0.12, 'sine', 0.04)
  }

  stop(reel: number): void {
    this.tone(150 + reel * 28, 0.055, 'triangle', 0.09)
    this.noise(0.03, 400, 0.03)
  }

  coin(): void {
    this.tone(880, 0.07, 'sine', 0.07)
    this.tone(1320, 0.1, 'sine', 0.05, 0.04)
  }

  win(mult: number): void {
    const notes = mult >= 25 ? [523, 659, 784, 1046] : mult >= 8 ? [523, 659, 784] : [659, 784]
    notes.forEach((freq, i) => this.tone(freq, 0.12, 'triangle', 0.06, i * 0.07))
  }

  freeGames(): void {
    ;[392, 523, 659, 784].forEach((freq, i) => this.tone(freq, 0.16, 'triangle', 0.07, i * 0.09))
  }

  jackpot(): void {
    ;[523, 659, 784, 1046, 784, 1046].forEach((freq, i) => this.tone(freq, 0.18, 'triangle', 0.07, i * 0.11))
  }

  private ensure(): AudioContext | null {
    if (this.muted) return null
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctx) return null
    if (!this.ctx) {
      this.ctx = new Ctx()
      this.master = this.ctx.createGain()
      this.master.gain.value = 0.22
      this.master.connect(this.ctx.destination)
    }
    return this.ctx
  }

  private tone(freq: number, dur: number, type: OscillatorType, gain: number, delay = 0): void {
    const ctx = this.ensure()
    if (!ctx || !this.master) return
    const osc = ctx.createOscillator()
    const amp = ctx.createGain()
    osc.type = type
    osc.frequency.value = freq
    const t = ctx.currentTime + delay
    amp.gain.setValueAtTime(0.0001, t)
    amp.gain.exponentialRampToValueAtTime(gain, t + 0.015)
    amp.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    osc.connect(amp)
    amp.connect(this.master)
    osc.start(t)
    osc.stop(t + dur + 0.02)
  }

  private noise(dur: number, freq: number, gain: number): void {
    const ctx = this.ensure()
    if (!ctx || !this.master) return
    const length = Math.max(1, Math.floor(ctx.sampleRate * dur))
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length)
    const src = ctx.createBufferSource()
    src.buffer = buffer
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = freq
    const amp = ctx.createGain()
    amp.gain.value = gain
    src.connect(filter)
    filter.connect(amp)
    amp.connect(this.master)
    src.start()
  }
}
