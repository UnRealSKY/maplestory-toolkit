import { describe, it, expect } from 'vitest'
import { nextThreshold, crossedThresholds, thresholdState, finalCycleAt, elapsedText } from '#src/hp/thresholds'
import type { HpWarning } from '#src/boss/bosses'

const T = [80, 60, 40, 20]

describe('下一個門檻', () => {
  it('血量往下掉，下一個就是比現在低的那些裡最高的', () => {
    expect(nextThreshold(100, T)).toBe(80)
    expect(nextThreshold(80.1, T)).toBe(80)
    expect(nextThreshold(80, T)).toBe(60) // 剛好在門檻上，下一個是再下面那個
    expect(nextThreshold(35, T)).toBe(20)
  })

  it('全部過完就沒有下一個', () => {
    expect(nextThreshold(15, T)).toBeNull()
    expect(nextThreshold(0, T)).toBeNull()
  })
})

describe('這次跨過了哪些門檻', () => {
  it('掉過一個就抓到一個', () => {
    expect(crossedThresholds(81, 79, T)).toEqual([80])
  })

  it('一口氣掉很多要全部抓到，由高到低', () => {
    expect(crossedThresholds(85, 35, T)).toEqual([80, 60, 40])
  })

  it('剛好停在門檻上算跨過', () => {
    expect(crossedThresholds(81, 80, T)).toEqual([80])
  })

  it('血量沒掉（或回血）不算', () => {
    expect(crossedThresholds(79, 79, T)).toEqual([])
    expect(crossedThresholds(50, 70, T)).toEqual([])
  })
})

describe('過過的門檻不再算', () => {
  it('回血回到門檻上方，下一個跳過已經過的那個', () => {
    expect(nextThreshold(81, T, [80])).toBe(60)
    expect(nextThreshold(61, T, [80, 60])).toBe(40)
  })

  it('全部過過就沒有下一個，即使血量回到門檻上方', () => {
    expect(nextThreshold(50, T, [80, 60, 40, 20])).toBeNull()
  })
})

// 阿卡伊農那組：80/60/40 有兩段，20 只有開盾那段
const RETREAT: HpWarning = { lead: 5, text: '後撤', thresholds: [80, 60, 40], beeps: 1 }
const SHIELD: HpWarning = { lead: 3, text: '開盾', thresholds: [80, 60, 40, 20], beeps: 2 }
const W = [RETREAT, SHIELD]

describe('要不要提醒', () => {
  it('進到第一段提前量之內就喊那一段', () => {
    expect(thresholdState(86, T, W).level).toBe('none')
    expect(thresholdState(85, T, W).warning).toBe(RETREAT)
    expect(thresholdState(84, T, W).level).toBe('near')
  })

  it('再靠近就換成離門檻更近的那一段', () => {
    expect(thresholdState(83, T, W).warning).toBe(SHIELD)
    expect(thresholdState(80.5, T, W).warning).toBe(SHIELD)
  })

  it('只有列在那段裡的門檻才提示：20% 沒有後撤那段', () => {
    expect(thresholdState(24, T, W).level).toBe('none')
    expect(thresholdState(23, T, W).warning).toBe(SHIELD)
  })

  it('回血回到過過的門檻上方不提示', () => {
    const s = thresholdState(81, T, W, [80])
    expect(s.next).toBe(60)
    expect(s.level).toBe('none')
  })

  it('剛跨過去的當下再確認一次', () => {
    expect(thresholdState(79, T, W, [], true).level).toBe('hit')
  })

  it('沒有提前提示的王不會喊', () => {
    expect(thresholdState(81, T).level).toBe('none')
  })

  it('回報距離下一個門檻還有幾個百分點', () => {
    expect(thresholdState(83.5, T).gap).toBe(3.5)
    expect(thresholdState(83.5, T).next).toBe(80)
  })

  it('全部過完就沒有門檻也沒有提醒', () => {
    const s = thresholdState(10, T)
    expect(s.next).toBeNull()
    expect(s.gap).toBeNull()
    expect(s.level).toBe('none')
  })
})

describe('最後一個門檻之後的固定循環', () => {
  const C = { interval: 70, firstDelay: 15, delay: 5 }
  const at = (sec: number) => finalCycleAt(C, sec * 1000)

  it('跨過之後先動畫 15 秒', () => {
    expect(at(0)).toEqual({ phase: 'animation', left: null, done: 0 })
    expect(at(14.9).phase).toBe('animation')
  })

  it('動畫完從 70 開始倒數，85 秒出第一次招', () => {
    expect(at(15)).toEqual({ phase: 'countdown', left: 70, done: 0 })
    expect(at(16).left).toBe(69)
    expect(at(84.5).left).toBe(1)
    expect(at(85).done).toBe(1)
  })

  it('之後每次出招動畫 5 秒再倒數 70 秒：85 → 160 → 235', () => {
    expect(at(85).phase).toBe('animation')
    expect(at(89.9).phase).toBe('animation')
    expect(at(90)).toEqual({ phase: 'countdown', left: 70, done: 1 })
    expect(at(159.5).left).toBe(1)
    expect(at(160)).toEqual({ phase: 'animation', left: null, done: 2 })
    expect(at(235).done).toBe(3)
  })

  it('微調把起點往後推成負的，當作還在動畫', () => {
    expect(at(-2)).toEqual({ phase: 'animation', left: null, done: 0 })
  })
})

describe('過了多久', () => {
  it('分秒格式', () => {
    expect(elapsedText(0)).toBe('0:00')
    expect(elapsedText(9_000)).toBe('0:09')
    expect(elapsedText(90_000)).toBe('1:30')
    expect(elapsedText(605_000)).toBe('10:05')
  })

  it('負的當作剛過', () => {
    expect(elapsedText(-500)).toBe('0:00')
  })
})
