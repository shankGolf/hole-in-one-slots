import { DEFAULT_BET, START_CREDITS } from './config'
import type { Pools } from './types'

const KEY = 'hole-in-one-riches-v1'

export interface Stats {
  spins: number
  biggestWin: number
  wagered: number
  won: number
  freeGames: number
  holdSpins: number
  jackpots: number
}

export interface SaveData {
  credits: number
  bet: number
  pools: Pools
  sound: boolean
  stats: Stats
}

export function freshSave(): SaveData {
  return {
    credits: START_CREDITS,
    bet: DEFAULT_BET,
    pools: { majorExtra: 0, grandExtra: 0 },
    sound: true,
    stats: {
      spins: 0,
      biggestWin: 0,
      wagered: 0,
      won: 0,
      freeGames: 0,
      holdSpins: 0,
      jackpots: 0,
    },
  }
}

export function loadSave(): SaveData {
  const blank = freshSave()
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return blank
    const data = JSON.parse(raw) as Partial<SaveData>
    return {
      credits: typeof data.credits === 'number' && data.credits >= 0 ? data.credits : blank.credits,
      bet: typeof data.bet === 'number' ? data.bet : blank.bet,
      pools: {
        majorExtra: typeof data.pools?.majorExtra === 'number' ? data.pools.majorExtra : 0,
        grandExtra: typeof data.pools?.grandExtra === 'number' ? data.pools.grandExtra : 0,
      },
      sound: typeof data.sound === 'boolean' ? data.sound : true,
      stats: { ...blank.stats, ...data.stats },
    }
  } catch {
    return blank
  }
}

export function writeSave(data: SaveData): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(data))
  } catch {
    /* private mode and full storage still leave the session playable */
  }
}
