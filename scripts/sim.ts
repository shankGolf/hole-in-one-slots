import { simulate } from '../src/game/math'

const spins = Number(process.argv[2] ?? 1_000_000)
const seed = Number(process.argv[3] ?? 20261201)
const bet = Number(process.argv[4] ?? 50)

if (!Number.isFinite(spins) || spins <= 0) {
  throw new Error('Usage: npm run sim -- [spins] [seed] [bet]')
}

const report = simulate(spins, bet, seed, (done) => {
  console.log(`  …${done.toLocaleString('en-US')} spins`)
})

const rate = (hits: number) => (hits <= 0 ? 'none' : `1 in ${Math.round(spins / hits).toLocaleString('en-US')}`)
const pct = (n: number) => `${(n * 100).toFixed(2)}%`

console.log('')
console.log('Hole In One Riches — math simulation')
console.log('------------------------------------')
console.log(`Spins            ${report.spins.toLocaleString('en-US')}`)
console.log(`Seed             ${report.seed}`)
console.log(`Bet              ${report.bet}`)
console.log(`Wagered          ${report.wagered.toLocaleString('en-US')}`)
console.log(`Won              ${Math.round(report.won).toLocaleString('en-US')}`)
console.log(`RTP              ${pct(report.rtp)}`)
console.log(`  Base ways      ${pct(report.baseWaysRtp)}`)
console.log(`  Base hold      ${pct(report.baseHoldRtp)}`)
console.log(`  Free ways      ${pct(report.freeWaysRtp)}`)
console.log(`  Free hold      ${pct(report.freeHoldRtp)}`)
console.log(`Free games       ${report.freeTriggers.toLocaleString('en-US')}  (${rate(report.freeTriggers)})`)
console.log(`  Retriggers     ${report.retriggers.toLocaleString('en-US')}`)
console.log(`  Free spins     ${report.freeSpins.toLocaleString('en-US')}`)
console.log(`Hold & Spin      ${report.holdFeatures.toLocaleString('en-US')} features (${rate(report.holdFeatures)})`)
console.log(`  On the buy-in  ${report.holdRounds.toLocaleString('en-US')} rounds (${rate(report.holdRounds)})`)
console.log(`Mini coins       ${report.miniHits.toLocaleString('en-US')}  (${rate(report.miniHits)})`)
console.log(`Minor coins      ${report.minorHits.toLocaleString('en-US')}  (${rate(report.minorHits)})`)
console.log(`Major            ${report.majorHits.toLocaleString('en-US')}  (${rate(report.majorHits)})`)
console.log(`Grand            ${report.grandHits.toLocaleString('en-US')}  (${rate(report.grandHits)})`)
console.log(`Any win          ${report.winningRounds.toLocaleString('en-US')}  (${((report.winningRounds / report.spins) * 100).toFixed(1)}% of spins)`)
console.log(`Biggest round    ${report.maxWin.toLocaleString('en-US')} credits  (${(report.maxWin / report.bet).toFixed(1)}×)`)
console.log(`Truncated rounds ${report.truncated}`)
console.log(`Elapsed          ${(report.elapsedMs / 1000).toFixed(2)}s`)

if (report.rtp < 0.92 || report.rtp > 0.96) {
  console.error(`\nRTP ${pct(report.rtp)} is outside the 92%–96% target.`)
  process.exitCode = 1
}
