interface Spark {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  age: number
  color: string
  size: number
}

export class Sparks {
  private ctx: CanvasRenderingContext2D | null
  private parts: Spark[] = []
  private raf = 0
  private dpr = 1

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')
    this.raf = requestAnimationFrame(this.frame)
  }

  destroy(): void {
    cancelAnimationFrame(this.raf)
  }

  resize(): void {
    const rect = this.canvas.getBoundingClientRect()
    this.dpr = Math.min(window.devicePixelRatio || 1, 2)
    this.canvas.width = Math.max(1, Math.round(rect.width * this.dpr))
    this.canvas.height = Math.max(1, Math.round(rect.height * this.dpr))
    this.ctx?.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
  }

  burst(x: number, y: number, color = '#ffe08a', count = 18): void {
    const rect = this.canvas.getBoundingClientRect()
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2
      const s = 1.5 + Math.random() * 4.5
      this.parts.push({
        x: x - rect.left,
        y: y - rect.top,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s - 1.2,
        life: 30 + Math.random() * 20,
        age: 0,
        color,
        size: 2 + Math.random() * 3,
      })
    }
  }

  private frame = (): void => {
    const ctx = this.ctx
    if (ctx) {
      const rect = this.canvas.getBoundingClientRect()
      ctx.clearRect(0, 0, rect.width, rect.height)
      this.parts = this.parts.filter((part) => part.age < part.life)
      for (const part of this.parts) {
        part.age += 1
        part.vy += 0.12
        part.x += part.vx
        part.y += part.vy
        ctx.globalAlpha = 1 - part.age / part.life
        ctx.fillStyle = part.color
        ctx.beginPath()
        ctx.arc(part.x, part.y, part.size, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.globalAlpha = 1
    }
    this.raf = requestAnimationFrame(this.frame)
  }
}
