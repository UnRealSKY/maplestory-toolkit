// 「血量門檻」機制模板的核心（純函式）。
// 有些王的關鍵不是時間而是血量：每掉到某個百分比就會出招，
// 所以要在快到門檻時先喊，跨過去的當下再確認一次。

import type { FinalCycle, HpWarning } from '../boss/bosses'

export interface ThresholdState {
  /** 下一個會碰到的門檻（%）；全部過完就是 null */
  next: number | null
  /** 距離下一個門檻還有幾個百分點；沒有下一個就是 null */
  gap: number | null
  /** near＝進到某段提前提示，hit＝剛跨過去 */
  level: 'none' | 'near' | 'hit'
  /** 目前這段提前提示；不在任何一段裡是 null */
  warning: HpWarning | null
}

/**
 * 血量往下掉，所以「下一個」是比目前血量低的那些門檻裡最大的那個。
 * 已經過過的門檻不算：王回血回到門檻上方，那個門檻的招已經出過了。
 */
export function nextThreshold(percent: number, thresholds: number[], passed: number[] = []): number | null {
  const below = thresholds.filter((t) => t < percent && !passed.includes(t))
  return below.length ? Math.max(...below) : null
}

/** 這一次更新跨過了哪幾個門檻（血量可能一次掉很多，一口氣跨兩個也要抓到） */
export function crossedThresholds(
  prevPercent: number,
  percent: number,
  thresholds: number[],
): number[] {
  if (!(prevPercent > percent)) return []
  return thresholds.filter((t) => prevPercent > t && percent <= t).sort((a, b) => b - a)
}

/**
 * 目前該不該提醒。下一個門檻有好幾段提前提示時，取離門檻最近、已經進去的那一段。
 */
export function thresholdState(
  percent: number,
  thresholds: number[],
  warnings: HpWarning[] = [],
  passed: number[] = [],
  justCrossed = false,
): ThresholdState {
  const next = nextThreshold(percent, thresholds, passed)
  const gap = next == null ? null : Math.round((percent - next) * 10) / 10
  if (justCrossed) return { next, gap, level: 'hit', warning: null }
  if (next == null || gap == null) return { next, gap, level: 'none', warning: null }
  const entered = warnings.filter((w) => w.thresholds.includes(next) && gap <= w.lead)
  if (!entered.length) return { next, gap, level: 'none', warning: null }
  const warning = entered.reduce((a, b) => (b.lead < a.lead ? b : a))
  return { next, gap, level: 'near', warning }
}

export interface FinalCyclePhase {
  /** animation＝出招後的動畫，還沒開始倒數 */
  phase: 'animation' | 'countdown'
  /** 倒數還剩幾秒（無條件進位，落在 1 ~ interval）；動畫中是 null */
  left: number | null
  /** 已經出過幾次招，響鈴用（數字變大就是剛出招） */
  done: number
}

/** 從跨過最後一個門檻到現在經過 elapsedMs，固定循環走到哪 */
export function finalCycleAt(c: FinalCycle, elapsedMs: number): FinalCyclePhase {
  const t = elapsedMs / 1000 - c.firstDelay
  if (t < 0) return { phase: 'animation', left: null, done: 0 }
  if (t < c.interval) return { phase: 'countdown', left: Math.ceil(c.interval - t), done: 0 }
  const sinceFirst = t - c.interval
  const period = c.delay + c.interval
  const done = 1 + Math.floor(sinceFirst / period)
  const inPeriod = sinceFirst % period
  if (inPeriod < c.delay) return { phase: 'animation', left: null, done }
  return { phase: 'countdown', left: Math.ceil(c.interval - (inPeriod - c.delay)), done }
}

/** 經過時間 mm:ss */
export function elapsedText(ms: number): string {
  const sec = Math.max(0, Math.floor(ms / 1000))
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`
}
