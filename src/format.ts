export function credits(n: number): string {
  return Math.max(0, Math.round(n)).toLocaleString("en-US");
}
