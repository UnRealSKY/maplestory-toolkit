// 血量門檻的共用狀態（已過哪些門檻、剛跨過哪個、護盾冷卻、最後一段的固定循環）。
// 面板會同時開在主視窗與抬頭顯示，狀態與響鈴都集中在這裡，元件只負責畫。

import { ref, watch } from 'vue'
import { bossById } from '../boss/bosses'
import type { HpBoss } from '../boss/bosses'
import { crossedThresholds, finalCycleAt, thresholdState } from './thresholds'
import { hpNow } from './current'
import { triggerAt, nudgeClock, type CycleClock } from '../boss/cycle'
import { beep } from '../boss/sound'
import { soundOn } from '../boss/prefs'
import { bossId } from '../boss/bossId'
import { touchNow } from '../boss/clock'

export const passed = ref<number[]>([])
/** 剛跨過的門檻，過幾秒自動消掉（面板用它閃一下） */
export const justHit = ref<number | null>(null)
/** 護盾冷卻從這一刻開始算：每跨過一個門檻自動重來 */
export const shieldClock = ref<CycleClock>(undefined)
/** 過了最後一個門檻之後的固定循環，從那一刻開始數 */
export const finalClock = ref<CycleClock>(undefined)

let hitTimer: ReturnType<typeof setTimeout> | undefined
let rungFinal = 0
// 已經響過的提前提示（門檻:段落）。血量在邊界上跳動時同一段只響第一次
const rungWarnings = new Set<string>()

export function resetThresholds(): void {
  passed.value = []
  justHit.value = null
  shieldClock.value = undefined
  finalClock.value = undefined
  rungFinal = 0
  rungWarnings.clear()
  clearTimeout(hitTimer)
}

export function startFinalCycle(now: number): void {
  finalClock.value = triggerAt(now)
  rungFinal = 0
}

export function nudgeFinalCycle(deltaSec: number): void {
  finalClock.value = nudgeClock(finalClock.value, deltaSec)
}

export function nudgeShield(deltaSec: number): void {
  shieldClock.value = nudgeClock(shieldClock.value, deltaSec)
}

/**
 * 跨門檻是血量驅動的：血量一更新就判，不必等下一幀。
 * 判定與響鈴都在這裡做一次——面板會同時開在主視窗與抬頭顯示。
 */
const hp = hpNow()
watch(
  () => hp.percent,
  (percent) => {
    const boss = bossById(bossId.value)
    if (boss.mechanic !== 'hp') return
    if (percent == null || hp.prevPercent == null) return
    // 過過的門檻回血再掉下去不算：那次的招已經出過了
    const hits = crossedThresholds(hp.prevPercent, percent, boss.thresholds).filter(
      (t) => !passed.value.includes(t),
    )
    if (!hits.length) {
      const { next, warning } = thresholdState(percent, boss.thresholds, boss.warnings, passed.value)
      if (next == null || !warning) return
      const key = `${next}:${warning.lead}`
      if (rungWarnings.has(key)) return
      rungWarnings.add(key)
      if (!soundOn.value) return
      for (let i = 0; i < warning.beeps; i++) beep(1250, 140, i * 200)
      return
    }
    const now = touchNow()
    passed.value = [...passed.value, ...hits]
    justHit.value = hits[hits.length - 1]
    if (boss.shieldCooldown) shieldClock.value = triggerAt(now)
    clearTimeout(hitTimer)
    hitTimer = setTimeout(() => (justHit.value = null), 4000)
    // 跨過最後一個門檻就進入固定循環
    const last = boss.thresholds[boss.thresholds.length - 1]
    if (boss.finalCycle && hits.includes(last)) startFinalCycle(now)
    if (soundOn.value) {
      beep(1250, 140)
      beep(1250, 140, 200)
      beep(1250, 220, 400)
    }
  },
)

/** 最後那段固定循環是時間驅動的，每一幀問一次出招了沒 */
export function tickFinalCycle(boss: HpBoss, now: number): boolean {
  if (!boss.finalCycle || finalClock.value == null) return false
  const { done } = finalCycleAt(boss.finalCycle, now - finalClock.value)
  if (done <= rungFinal) return false
  rungFinal = done
  return true
}
