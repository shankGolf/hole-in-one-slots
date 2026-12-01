export function formatCredits(n: number): string {
  return Math.round(n).toLocaleString('en-US')
}

export function formatCoinFace(n: number): string {
  const v = Math.round(n)
  if (v >= 100_000) return `${Math.round(v / 1000)}k`
  if (v >= 10_000) {
    const k = v / 1000
    const text = k >= 100 ? String(Math.round(k)) : k.toFixed(k % 1 === 0 ? 0 : 1)
    return `${text}k`
  }
  return v.toLocaleString('en-US')
}

export function formatMult(mill: number): string {
  const v = mill / 1000
  if (Number.isInteger(v)) return `${v}×`
  return `${v.toFixed(1)}×`
}
