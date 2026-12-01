import '@fontsource/cinzel/latin-700.css'
import '@fontsource/cinzel/latin-900.css'
import '@fontsource/nunito/latin-700.css'
import '@fontsource/nunito/latin-800.css'
import course from './assets/course-bg.jpg'
import './style.css'
import { Soundboard } from './game/audio'
import {
  BETS,
  CLUBHOUSE_START,
  GRAND_CONTRIB,
  MAJOR_CONTRIB,
  PAY_FACTOR,
  PAYING_SYMBOLS,
  PAYS,
  REFILL_AMOUNT,
  SYMBOL_NAME,
} from './game/config'
import { attractGrid, holdLocks, previewFreeGrid, previewHoldGrid, symbolMask } from './game/grids'
import { anticipationFrom, credits, grandCredits, majorCredits, miniCredits, minorCredits, playRound } from './game/math'
import { freshRng } from './game/rng'
import { loadSave, writeSave, type SaveData } from './game/storage'
import type { Cell, HoldAndSpinResult, WaysWin } from './game/types'
import { formatCredits } from './format'
import { Sparks } from './render/fx'
import { ReelView } from './render/reels'
import { clearSpriteCache } from './render/symbols'

document.body.style.setProperty('--course', `url("${course}")`)

const $ = <T extends HTMLElement>(id: string) => {
  const node = document.getElementById(id)
  if (!node) throw new Error(`Missing #${id}`)
  return node as T
}

const creditsEl = $<HTMLElement>('credits')
const winEl = $<HTMLElement>('win')
const betEl = $<HTMLElement>('bet')
const spinBtn = $<HTMLButtonElement>('spin')
const spinLabel = $<HTMLElement>('spin-label')
const autoBtn = $<HTMLButtonElement>('auto')
const autoLabel = $<HTMLElement>('auto-label')
const turboBtn = $<HTMLButtonElement>('turbo')
const menuBtn = $<HTMLButtonElement>('menu')
const soundBtn = $<HTMLButtonElement>('sound')
const banner = $<HTMLElement>('banner')
const respins = $<HTMLElement>('respins')
const reelToast = $<HTMLElement>('reel-toast')
const frame = $<HTMLElement>('frame')
const toast = $<HTMLElement>('toast')
const celebrateEl = $<HTMLElement>('celebrate')
const celeKicker = $<HTMLElement>('cele-kicker')
const celeTitle = $<HTMLElement>('cele-title')
const celeAmount = $<HTMLElement>('cele-amount')
const modal = $<HTMLElement>('modal')
const menuBody = $<HTMLElement>('menu-body')
const live = $<HTMLElement>('live')
const canvas = $<HTMLCanvasElement>('reels')
const fxCanvas = $<HTMLCanvasElement>('fx')

const state: SaveData = loadSave()
state.bet = nearestBet(state.bet)
const sounds = new Soundboard(!state.sound)
const reels = new ReelView(canvas)
const sparks = new Sparks(fxCanvas)
const rng = freshRng()

let spinning = false
let autoplay = false
let turbo = false
let hurry = false
let played = false
let shownCredits = state.credits
let shownWin = 0
let shownPools = { ...state.pools }
let creditBase = state.credits
let toastTimer = 0

function nearestBet(bet: number): number {
  return BETS.reduce((best, value) => (Math.abs(value - bet) < Math.abs(best - bet) ? value : best))
}

function renderMeters(): void {
  creditsEl.textContent = formatCredits(shownCredits)
  winEl.textContent = formatCredits(shownWin)
  betEl.textContent = formatCredits(state.bet)
}

function renderJackpots(): void {
  $<HTMLElement>('jp-mini').textContent = formatCredits(miniCredits(state.bet))
  $<HTMLElement>('jp-minor').textContent = formatCredits(minorCredits(state.bet))
  $<HTMLElement>('jp-major').textContent = formatCredits(majorCredits(state.bet, shownPools))
  $<HTMLElement>('jp-grand').textContent = formatCredits(grandCredits(state.bet, shownPools))
}

function renderChrome(): void {
  renderMeters()
  renderJackpots()
  spinLabel.textContent = spinning ? 'STOP' : 'SPIN'
  spinBtn.classList.toggle('is-busy', spinning)
  spinBtn.classList.toggle('is-broke', !spinning && state.credits < state.bet)
  spinBtn.setAttribute('aria-label', spinning ? 'Stop the reels' : 'Spin')
  autoBtn.classList.toggle('is-on', autoplay)
  autoBtn.setAttribute('aria-pressed', String(autoplay))
  autoLabel.textContent = autoplay ? 'STOP' : 'AUTO'
  turboBtn.classList.toggle('is-on', turbo)
  turboBtn.setAttribute('aria-pressed', String(turbo))
  soundBtn.classList.toggle('is-muted', !state.sound)
  soundBtn.setAttribute('aria-label', state.sound ? 'Mute sound' : 'Unmute sound')
  soundBtn.setAttribute('aria-pressed', String(!state.sound))
  $<HTMLButtonElement>('bet-minus').disabled = spinning
  $<HTMLButtonElement>('bet-plus').disabled = spinning
  menuBtn.disabled = spinning
}

function say(text: string): void {
  live.textContent = text
}

function showToast(text: string): void {
  toast.textContent = text
  toast.classList.remove('hidden')
  window.clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => toast.classList.add('hidden'), 2400)
}

function showBanner(text: string): void {
  banner.textContent = text
  banner.classList.remove('hidden')
}

function hideBanner(): void {
  banner.classList.add('hidden')
}

function showRespins(count: number | null): void {
  if (count === null) {
    respins.classList.add('hidden')
    return
  }
  respins.classList.remove('hidden')
  const pips = respins.querySelectorAll('i')
  pips.forEach((pip, index) => pip.classList.toggle('on', index < count))
}

function showReelToast(text: string): void {
  if (!text) {
    reelToast.classList.add('hidden')
    return
  }
  reelToast.textContent = text
  reelToast.classList.remove('hidden')
}

function setFrame(mode: 'base' | 'free' | 'hold'): void {
  frame.classList.toggle('is-free', mode === 'free')
  frame.classList.toggle('is-hold', mode === 'hold')
  reels.setGlow(mode)
}

function sleep(ms: number): Promise<void> {
  const scaled = turbo ? ms * 0.55 : ms
  return new Promise((resolve) => {
    const start = performance.now()
    const step = (now: number) => {
      if (hurry || now - start >= scaled) resolve()
      else requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
  })
}

function rise(from: number, to: number, ms: number): Promise<void> {
  hurry = false
  const scaled = turbo ? Math.min(ms, 420) : ms
  const start = performance.now()
  return new Promise((resolve) => {
    const step = (now: number) => {
      if (hurry) {
        shownWin = to
        shownCredits = creditBase + shownWin
        renderMeters()
        resolve()
        return
      }
      const u = Math.min(1, (now - start) / Math.max(1, scaled))
      const eased = 1 - (1 - u) ** 2
      shownWin = from + (to - from) * eased
      shownCredits = creditBase + shownWin
      renderMeters()
      if (u < 1) requestAnimationFrame(step)
      else resolve()
    }
    requestAnimationFrame(step)
  })
}

function unionMask(wins: WaysWin[]): boolean[][] {
  const mask = Array.from({ length: 5 }, () => [false, false, false])
  for (const win of wins) {
    for (let reel = 0; reel < 5; reel++) {
      for (let row = 0; row < 3; row++) {
        if (win.positions[reel]?.[row]) mask[reel][row] = true
      }
    }
  }
  return mask
}

function winLabel(wins: WaysWin[]): string {
  const top = [...wins].sort((a, b) => b.amount - a.amount)[0]
  if (!top) return ''
  const more = wins.length > 1 ? `  +${wins.length - 1}` : ''
  return `${SYMBOL_NAME[top.symbol].toUpperCase()} ×${top.count} · ${top.ways} WAY${top.ways === 1 ? '' : 'S'}${more}`
}

function cheer(mult: number, grand: boolean): { kicker: string; title: string } | null {
  if (grand) return { kicker: 'JACKPOT', title: 'GRAND' }
  if (mult >= 100) return { kicker: 'LEGENDARY', title: 'HOLE IN ONE' }
  if (mult >= 50) return { kicker: 'SOARING', title: 'EAGLE' }
  if (mult >= 25) return { kicker: 'BEAUTIFUL', title: 'BIRDIE' }
  if (mult >= 12) return { kicker: 'ON THE GREEN', title: 'NICE SHOT' }
  return null
}

async function celebrate(kind: { kicker: string; title: string }, amount: number): Promise<void> {
  hurry = false
  celeKicker.textContent = kind.kicker
  celeTitle.textContent = kind.title
  celeAmount.textContent = formatCredits(amount)
  celebrateEl.classList.remove('hidden')
  const rect = frame.getBoundingClientRect()
  sparks.burst(rect.left + rect.width / 2, rect.top + rect.height * 0.45, '#ffe08a', kind.title === 'GRAND' ? 56 : 28)
  if (kind.title === 'GRAND' || kind.title === 'MAJOR') sounds.jackpot()
  else sounds.win(amount / state.bet)
  say(`${kind.title}, ${formatCredits(amount)} credits`)
  await sleep(kind.title === 'GRAND' ? 2300 : kind.title === 'MAJOR' ? 1700 : 1400)
  celebrateEl.classList.add('hidden')
}

async function presentHold(hold: HoldAndSpinResult, grid: Cell[][], win: number): Promise<{ win: number; celebrated: boolean }> {
  setFrame('hold')
  showBanner('HOLD & SPIN')
  showRespins(3)
  sounds.freeGames()
  say('Hold and spin')
  reels.show(grid, state.bet)
  reels.setLocks(holdLocks(grid), false)
  await sleep(780)

  let celebrated = false
  if (hold.initial.some((coin) => coin.prize.kind === 'major')) shownPools.majorExtra = 0
  renderJackpots()
  const initialSum = hold.initial.reduce((sum, coin) => sum + coin.credits, 0)
  if (initialSum > 0) {
    await rise(win, win + initialSum, 700)
    win += initialSum
  }

  const working: Cell[][] = grid.map((reel) => reel.map((cell) => ({ ...cell })))
  const locks = holdLocks(grid).map((column) => column.slice())
  for (const step of hold.steps) {
    hurry = false
    for (const land of step.landed) {
      working[land.reel][land.row] = { symbol: 'coin', prize: land.prize }
    }
    await reels.spinUnlocked(working, locks, { turbo, anticipateFrom: 5, hurry: () => hurry })
    sounds.stop(0)
    for (const land of step.landed) {
      locks[land.reel][land.row] = true
      sounds.coin()
      const center = reels.cellCenter(land.reel, land.row)
      sparks.burst(center.x, center.y, land.prize.kind === 'major' ? '#e2b6ff' : '#ffe08a', 14)
      if (land.prize.kind === 'major') {
        shownPools.majorExtra = 0
        renderJackpots()
      }
    }
    reels.setLocks(locks.map((column) => column.slice()), true)
    showRespins(step.respinsLeft)
    const gained = step.landed.reduce((sum, coin) => sum + coin.credits, 0)
    if (gained > 0) {
      await rise(win, win + gained, 380)
      win += gained
    } else await sleep(140)
    if (step.landed.some((coin) => coin.prize.kind === 'major')) {
      const major = step.landed.find((coin) => coin.prize.kind === 'major')
      await celebrate({ kicker: 'JACKPOT', title: 'MAJOR' }, major?.credits ?? gained)
      celebrated = true
    }
  }

  if (hold.initial.some((coin) => coin.prize.kind === 'major') && !celebrated) {
    const major = hold.initial.find((coin) => coin.prize.kind === 'major')
    await celebrate({ kicker: 'JACKPOT', title: 'MAJOR' }, major?.credits ?? 0)
    celebrated = true
  }

  if (hold.grand) {
    shownPools.grandExtra = 0
    renderJackpots()
    await rise(win, win + hold.grandAmount, 1100)
    win += hold.grandAmount
    await celebrate({ kicker: 'FULL HOUSE', title: 'GRAND' }, hold.grandAmount)
    celebrated = true
  }

  showRespins(null)
  return { win, celebrated }
}

async function playPaidRound(): Promise<void> {
  const bet = state.bet
  const startCredits = state.credits
  state.credits -= bet
  state.stats.spins += 1
  state.stats.wagered += bet
  const poolsBefore = { majorExtra: state.pools.majorExtra, grandExtra: state.pools.grandExtra }
  const round = playRound(rng, bet, state.pools)
  state.credits += round.totalWin
  state.stats.won += round.totalWin
  if (round.totalWin > state.stats.biggestWin) state.stats.biggestWin = round.totalWin
  if (round.triggeredFree) state.stats.freeGames += 1
  let holds = 0
  for (const spin of round.spins) if (spin.hold) holds += 1
  state.stats.holdSpins += holds
  state.stats.jackpots += round.grandHits + round.majorHits
  writeSave(state)
  played = true

  creditBase = startCredits - bet
  shownWin = 0
  shownCredits = startCredits
  shownPools = poolsBefore
  renderChrome()
  await rise(0, 0, 1)
  shownCredits = creditBase
  renderMeters()
  shownPools = {
    majorExtra: poolsBefore.majorExtra + bet * MAJOR_CONTRIB,
    grandExtra: poolsBefore.grandExtra + bet * GRAND_CONTRIB,
  }
  renderJackpots()

  let win = 0
  let celebrated = false
  reels.setLabelBet(bet)
  sounds.spin()

  for (let index = 0; index < round.spins.length; index++) {
    const spin = round.spins[index]
    const isFree = index > 0
    hurry = false
    showReelToast('')
    if (isFree) {
      setFrame('free')
      showBanner(`FREE GAMES  ·  ${spin.freeLeftAtStart} LEFT  ·  ×${spin.multiplier}`)
    } else {
      setFrame('base')
      hideBanner()
    }
    await reels.spinTo(spin.grid, {
      turbo,
      anticipateFrom: anticipationFrom(spin.grid),
      hurry: () => hurry,
    })
    for (let reel = 0; reel < 5; reel++) sounds.stop(reel)

    if (spin.waysTotal > 0) {
      reels.setHighlight(unionMask(spin.wins))
      showReelToast(winLabel(spin.wins))
      sounds.win(spin.waysTotal / bet)
      await rise(win, win + spin.waysTotal, spin.waysTotal / bet > 15 ? 1100 : 650)
      win += spin.waysTotal
    }

    if (spin.freeSpinsAwarded > 0) {
      reels.setHighlight(symbolMask(spin.grid, 'scatter'))
      sounds.freeGames()
      const label = isFree ? `RETRIGGER  ·  +${spin.freeSpinsAwarded}` : `GREEN JACKET  ·  ${spin.freeSpinsAwarded} FREE GAMES`
      showBanner(label)
      say(label)
      await sleep(isFree ? 700 : 1100)
    }

    if (spin.hold) {
      const held = await presentHold(spin.hold, spin.grid, win)
      win = held.win
      celebrated = celebrated || held.celebrated
    }

    const spinCheer = cheer(spin.spinWin / bet, false)
    if (!celebrated && spinCheer && !spin.hold?.grand) {
      await celebrate(spinCheer, spin.spinWin)
      celebrated = true
    }

    if (spin.freeSpinsRemaining > 0) {
      const meter = index === 0 ? CLUBHOUSE_START : spin.meterAfter
      showBanner(`FREE GAMES  ·  ${spin.freeSpinsRemaining} LEFT  ·  ×${meter}`)
      await sleep(220)
    }
  }

  const roundCheer = cheer(round.totalWin / bet, false)
  if (!celebrated && roundCheer) await celebrate(roundCheer, round.totalWin)

  shownPools = { ...state.pools }
  shownWin = round.totalWin
  shownCredits = state.credits
  hideBanner()
  showRespins(null)
  setFrame('base')
  renderChrome()
  if (round.totalWin > 0) say(`Win ${formatCredits(round.totalWin)} play-money credits`)
}

async function onSpin(): Promise<void> {
  sounds.resume()
  if (spinning) {
    hurry = true
    return
  }
  spinning = true
  try {
    do {
      if (state.credits < state.bet) {
        autoplay = false
        showToast('Not enough play-money credits. Refill in the menu.')
        openMenu(true)
        break
      }
      renderChrome()
      await playPaidRound()
    } while (autoplay)
  } catch (error) {
    console.error(error)
    showToast('The swing got interrupted. Your credits are saved.')
    shownCredits = state.credits
    shownWin = 0
    renderMeters()
  } finally {
    spinning = false
    autoplay = false
    hurry = false
    renderChrome()
  }
}

function stepBet(direction: number): void {
  if (spinning) return
  const index = BETS.indexOf(state.bet as (typeof BETS)[number])
  const next = BETS[Math.min(BETS.length - 1, Math.max(0, index + direction))]
  if (next === undefined || next === state.bet) return
  state.bet = next
  writeSave(state)
  sounds.tap()
  if (!played) {
    reels.setLabelBet(state.bet)
    reels.show(attractGrid(), state.bet)
  }
  renderChrome()
}

function wayPay(mill: number): string {
  return formatCredits(Math.round(credits(mill, state.bet) * PAY_FACTOR))
}

function renderMenu(): void {
  const rows = PAYING_SYMBOLS.map((symbol) => {
    const pay = PAYS[symbol]
    return `<tr><td>${SYMBOL_NAME[symbol]}</td><td>${wayPay(pay[3])}</td><td>${wayPay(pay[4])}</td><td>${wayPay(pay[5])}</td></tr>`
  }).join('')
  const stats = state.stats
  menuBody.innerHTML = `
    <p class="dedication">For Shane Trahan — Shank.</p>
    <p>Play money only. Nothing here is a wager, a purchase, or a prize. Credits live in this browser.</p>
    <div class="menu-row">
      <button id="refill" class="primary" type="button">Refill +${formatCredits(REFILL_AMOUNT)} credits</button>
      <button id="menu-sound" type="button">${state.sound ? 'Sound on' : 'Sound off'}</button>
    </div>
    <h3>243 ways</h3>
    <p>Matching symbols pay left to right on adjacent reels. The trophy is wild for every paying symbol. Golf balls and green jackets do not substitute. Each way multiplies the pay.</p>
    <table class="pays">
      <thead><tr><th>Symbol</th><th>3</th><th>4</th><th>5</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <p class="fine">Pays are credits for one way at the current bet. A long session returns about 94% of the credits staked.</p>
    <h3>Green Jacket free games</h3>
    <p>3 jackets award 8 free games, 4 award 12, and 5 award 20. They can land again and add more games. The clubhouse meter starts at ×2 and climbs by 1 for every trophy wild, up to ×8.</p>
    <h3>Hold &amp; Spin</h3>
    <p>6 or more golf balls lock in place and start 3 respins. Every new ball resets the respins to 3. Balls show credit prizes, or the MINI, MINOR, and — rarely — MAJOR jackpots. Filling all 15 positions also awards the GRAND.</p>
    <p>MINI is ${formatCredits(miniCredits(state.bet))} and MINOR is ${formatCredits(minorCredits(state.bet))} at this bet. MAJOR and GRAND grow a little on every paid spin, then reseed when they hit.</p>
    <h3>Your round</h3>
    <p>Spins ${formatCredits(stats.spins)} · Biggest win ${formatCredits(stats.biggestWin)}<br/>
    Wagered ${formatCredits(stats.wagered)} · Won ${formatCredits(stats.won)}<br/>
    Free games ${formatCredits(stats.freeGames)} · Hold &amp; Spin ${formatCredits(stats.holdSpins)} · Jackpots ${formatCredits(stats.jackpots)}</p>
  `
  $<HTMLButtonElement>('refill').onclick = () => {
    state.credits += REFILL_AMOUNT
    shownCredits = state.credits
    creditBase = state.credits
    writeSave(state)
    sounds.coin()
    showToast('Added 25,000 play-money credits.')
    renderChrome()
    renderMenu()
  }
  $<HTMLButtonElement>('menu-sound').onclick = () => {
    toggleSound()
    renderMenu()
  }
}

function openMenu(force = false): void {
  if (spinning && !force) return
  renderMenu()
  modal.classList.remove('hidden')
}

function closeMenu(): void {
  modal.classList.add('hidden')
}

function toggleSound(): void {
  state.sound = !state.sound
  sounds.setMuted(!state.sound)
  if (state.sound) {
    sounds.resume()
    sounds.tap()
  }
  writeSave(state)
  renderChrome()
}

function bootBoard(): void {
  const shot = new URLSearchParams(location.search).get('shot')
  reels.setLabelBet(state.bet)
  if (shot === 'hold') {
    const grid = previewHoldGrid()
    reels.show(grid, state.bet)
    reels.setLocks(holdLocks(grid), false)
    setFrame('hold')
    showBanner('HOLD & SPIN')
    showRespins(3)
    return
  }
  if (shot === 'free') {
    const grid = previewFreeGrid()
    reels.show(grid, state.bet)
    reels.setHighlight(symbolMask(grid, 'scatter'))
    setFrame('free')
    showBanner('GREEN JACKET  ·  8 FREE GAMES  ·  ×2')
    return
  }
  reels.show(attractGrid(), state.bet)
  setFrame('base')
}

spinBtn.addEventListener('click', () => void onSpin())
autoBtn.addEventListener('click', () => {
  sounds.resume()
  if (spinning) {
    autoplay = !autoplay
    if (!autoplay) hurry = true
    renderChrome()
    return
  }
  autoplay = true
  void onSpin()
})
turboBtn.addEventListener('click', () => {
  turbo = !turbo
  sounds.tap()
  renderChrome()
})
menuBtn.addEventListener('click', () => (modal.classList.contains('hidden') ? openMenu() : closeMenu()))
$<HTMLButtonElement>('close-menu').addEventListener('click', closeMenu)
modal.addEventListener('click', (event) => {
  if (event.target === modal) closeMenu()
})
soundBtn.addEventListener('click', () => {
  sounds.resume()
  toggleSound()
})
$<HTMLButtonElement>('bet-minus').addEventListener('click', () => stepBet(-1))
$<HTMLButtonElement>('bet-plus').addEventListener('click', () => stepBet(1))

window.addEventListener('keydown', (event) => {
  if (event.repeat) return
  if (event.key === 'Escape') closeMenu()
  if (event.key === ' ' || event.key === 'Enter') {
    if (!modal.classList.contains('hidden')) return
    event.preventDefault()
    void onSpin()
  }
  if (event.key === 'ArrowLeft') stepBet(-1)
  if (event.key === 'ArrowRight') stepBet(1)
  if (event.key === 't' || event.key === 'T') {
    turbo = !turbo
    renderChrome()
  }
  if (event.key === 'm' || event.key === 'M') {
    if (modal.classList.contains('hidden')) openMenu()
    else closeMenu()
  }
})

const resize = () => {
  reels.resize()
  sparks.resize()
}
new ResizeObserver(resize).observe(frame)
window.addEventListener('resize', resize)

async function start(): Promise<void> {
  if (document.fonts?.load) {
    await document.fonts.load('900 64px Cinzel')
    await document.fonts.load('700 28px Cinzel')
  }
  clearSpriteCache()
  resize()
  bootBoard()
  renderChrome()
}

void start()
