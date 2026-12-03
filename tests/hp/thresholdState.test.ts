import { describe, it, expect, beforeEach, vi } from 'vitest'
import { nextTick } from 'vue'

vi.mock('#src/boss/sound', () => ({ beep: vi.fn(), ensureAudio: vi.fn() }))

import { beep } from '#src/boss/sound'
import { bossId } from '#src/boss/bossId'
import { soundOn } from '#src/boss/prefs'
import { setHpNow, clearHpNow } from '#src/hp/current'
import { passed, justHit, shieldClock, finalClock, resetThresholds } from '#src/hp/thresholdState'

// 血量一次一次往下讀，跟擷取那邊餵進來的順序一樣
async function readHp(...values: number[]) {
  for (const v of values) {
    setHpNow(v, null, Date.now())
    await nextTick()
  }
}

beforeEach(() => {
  bossId.value = 'arkarium'
  soundOn.value = true
  clearHpNow()
  resetThresholds()
  vi.mocked(beep).mockClear()
})

describe('阿卡伊農的門檻判定', () => {
  it('跨過門檻記下來，並開始算護盾冷卻', async () => {
    await readHp(82, 79)
    expect(passed.value).toEqual([80])
    expect(justHit.value).toBe(80)
    expect(shieldClock.value).toBeTypeOf('number')
  })

  it('回血回到門檻上方再掉下去，不算又跨一次', async () => {
    await readHp(82, 79)
    const firstShield = shieldClock.value
    justHit.value = null
    vi.mocked(beep).mockClear()

    await readHp(81, 79)
    expect(passed.value).toEqual([80])
    expect(justHit.value).toBeNull()
    expect(shieldClock.value).toBe(firstShield)
    expect(beep).not.toHaveBeenCalled()
  })

  it('提前提示每段響一次：差 5% 一聲、差 3% 兩聲', async () => {
    await readHp(90, 85)
    expect(beep).toHaveBeenCalledTimes(1)
    await readHp(83)
    expect(beep).toHaveBeenCalledTimes(3)
  })

  it('血量在邊界上跳動，同一段不重複響', async () => {
    await readHp(90, 85, 86, 85, 84.5)
    expect(beep).toHaveBeenCalledTimes(1)
  })

  it('20% 只有開盾那段', async () => {
    await readHp(30, 24)
    expect(beep).not.toHaveBeenCalled()
    await readHp(23)
    expect(beep).toHaveBeenCalledTimes(2)
  })

  it('跨過 20% 進入固定循環', async () => {
    await readHp(21, 19)
    expect(finalClock.value).toBeTypeOf('number')
  })

  it('聲音關掉就不響，但照樣記下響過了', async () => {
    soundOn.value = false
    await readHp(90, 85)
    soundOn.value = true
    await readHp(84)
    expect(beep).not.toHaveBeenCalled()
  })
})
