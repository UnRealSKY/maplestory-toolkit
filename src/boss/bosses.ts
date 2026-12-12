// 王的機制節奏資料（純資料＋純函式，不碰 localStorage）
//
// 每隻王指定套用哪一份機制模板（mechanic），模板決定規則、王只填秒數。
// 反盾模板的王各自填反盾秒數；循環模板的王填一串「多久觸發一次」的機制。
// 魔消是玩家自己放的技能，秒數與打哪隻王無關，因此不進王的資料，由呼叫端當全域值傳入。

import type { ReflectParams } from './damageReflect'
import { DEFAULT_MECHANIC } from './mechanics'
import type { Finisher } from './cycle'
import { isRedBar } from '../hp/history'

// 反盾模板的王：一組反盾節奏
export interface ReflectBoss {
  id: string
  name: string
  mechanic: 'damage-reflect'
  reflectDuration: number // 反盾持續（秒）
  interval: number       // 反盾間隔（秒，實戰是「最少」這麼久）
  intervalFloat: number  // 間隔浮動（秒）：實際重施落在 interval ~ interval+float
  /** 血量低於這個百分比才出現第一次反盾；沒填就是一開打就會出現 */
  firstReflectHp?: number
}

export interface CycleSpec {
  id: string
  name: string
  interval: number
  /** 血量低於這個百分比才開始出現；沒填就是一開打就會出現 */
  startHp?: number
  /** 王有很多條不同顏色的血時，startHp 只算紅色那條 */
  startOnRedBar?: boolean
}

// 循環模板的王：多個機制各自固定間隔，只在意多久觸發一次（不管持續多久）
export interface CycleBoss {
  id: string
  name: string
  mechanic: 'cycle'
  cycles: CycleSpec[]
  /** 有回血機制的王才填：哪幾個機制會在魔消段斷輸出、要看幾秒 */
  finisher?: Finisher
}

/** 快到門檻時的一段提前提示 */
export interface HpWarning {
  /** 離門檻還剩幾個百分點就提示 */
  lead: number
  text: string
  /** 哪幾個門檻有這段提示 */
  thresholds: number[]
  /** 進到這段時響幾聲，聽聲音就分得出是哪一段 */
  beeps: number
}

/** 過了最後一個門檻之後的固定循環：每次機制前先有一段動畫，動畫完才開始倒數 */
export interface FinalCycle {
  /** 動畫之後倒數幾秒出招 */
  interval: number
  /** 跨過最後一個門檻後的動畫秒數 */
  firstDelay: number
  /** 之後每次出招後的動畫秒數 */
  delay: number
}

// 血量門檻模板的王：關鍵不是時間而是血量，掉到門檻就會出招
export interface HpBoss {
  id: string
  name: string
  mechanic: 'hp'
  /** 會出招的血量百分比，由高到低 */
  thresholds: number[]
  warnings?: HpWarning[]
  finalCycle?: FinalCycle
  /** 跨過門檻時隊友放的護盾，冷卻幾秒 */
  shieldCooldown?: number
}

// 只看血條與輸出，沒有機制要算
export interface DpsBoss {
  id: string
  name: string
  mechanic: 'dps'
}

export type Boss = ReflectBoss | CycleBoss | HpBoss | DpsBoss

export const BOSSES: Boss[] = [
  { id: 'pink-bean', name: '皮卡啾／粉豆', mechanic: 'damage-reflect', reflectDuration: 25, interval: 20, intervalFloat: 3 },
  { id: 'dunas', name: '杜納斯', mechanic: 'damage-reflect', reflectDuration: 20, interval: 25, intervalFloat: 0, firstReflectHp: 95 },
  { id: 'hilla', name: '希拉', mechanic: 'damage-reflect', reflectDuration: 15, interval: 70, intervalFloat: 0, firstReflectHp: 90 },
  {
    id: 'cygnus',
    name: '女皇',
    mechanic: 'cycle',
    cycles: [
      { id: 'damage-reflect', name: '反盾', interval: 80 },
      { id: 'pig', name: '變豬', interval: 60 },
      { id: 'jail', name: '小黑屋', interval: 90 },
      // 女皇的血有很多種顏色，紅色那條掉到 50% 以下才開始出
      { id: 'seal', name: '鎖潛能', interval: 90, startHp: 50, startOnRedBar: true },
      { id: 'zombie', name: '活屍', interval: 60, startHp: 50, startOnRedBar: true },
    ],
    // 低於 11% 回血到 50%；魔消擋回血，這期間變豬、黑屋、鎖潛能會斷輸出；
    // 反盾放了無效、活屍不影響輸出，所以不列
    finisher: { hpPercent: 11, blockedBy: ['pig', 'jail', 'seal'] },
  },
  {
    id: 'arkarium',
    name: '阿卡伊農',
    mechanic: 'hp',
    thresholds: [80, 60, 40, 20],
    warnings: [
      { lead: 5, text: '主教可後撤，準備使用復活', thresholds: [80, 60, 40], beeps: 1 },
      { lead: 3, text: '主教準備開盾', thresholds: [80, 60, 40, 20], beeps: 2 },
    ],
    // 過 20% 後動畫 15 秒才開始倒數 70 秒；之後每次出招動畫 5 秒再倒數 70 秒
    finalCycle: { interval: 70, firstDelay: 15, delay: 5 },
    shieldCooldown: 80, // 主教護盾
  },
  { id: 'dps', name: '效率推估', mechanic: 'dps' },
]

/** 這個機制的出現血量到了沒。percent 是讀到的那一條血的比例，color 是那條血的顏色 */
export function belowStartHp(c: CycleSpec, percent: number | null, color: string | null): boolean {
  if (c.startHp == null || percent == null || percent >= c.startHp) return false
  return !c.startOnRedBar || isRedBar(color)
}

// 套用某機制模板的王；頁面就是拿這個清單當王選單
export function bossesOf(mechanicId: 'damage-reflect'): ReflectBoss[]
export function bossesOf(mechanicId: 'cycle'): CycleBoss[]
export function bossesOf(mechanicId: 'hp'): HpBoss[]
export function bossesOf(mechanicId: 'dps'): DpsBoss[]
export function bossesOf(mechanicId: string): Boss[]
export function bossesOf(mechanicId: string): Boss[] {
  return BOSSES.filter((b) => b.mechanic === mechanicId)
}

export function defaultBoss(): Boss {
  return bossesOf(DEFAULT_MECHANIC.id)[0] ?? BOSSES[0]
}

// 反盾模板專用的取王：拿到別種模板的王就退回第一隻反盾王，讓反盾面板永遠有合法參數
export function reflectBossById(id: string): ReflectBoss {
  const b = bossById(id)
  return b.mechanic === 'damage-reflect' ? b : bossesOf('damage-reflect')[0]
}

// 玩家的魔消技能持續（秒）
export const DEFAULT_DISPEL_DURATION = 20

// 常見職業的魔消：一鍵填秒數，不用自己查。沒列的職業照樣可以在輸入框打
export const DISPEL_PRESETS = [
  { name: '三劍魔消', seconds: 20 },
  { name: '幻影魔消', seconds: 14 },
] as const

export interface BossOverride {
  reflectDuration: number
  interval: number
  intervalFloat: number
}

// 只存被改過的王；沒改過的王不佔位，日後調整內建預設值才能直接生效
export type BossOverrides = Record<string, BossOverride>

export function bossById(id: string): Boss {
  return BOSSES.find((b) => b.id === id) ?? defaultBoss()
}

export function paramsOf(
  boss: ReflectBoss,
  overrides: BossOverrides,
  dispelDuration: number,
): ReflectParams {
  const ov = overrides[boss.id]
  return {
    reflectDuration: ov?.reflectDuration ?? boss.reflectDuration,
    interval: ov?.interval ?? boss.interval,
    intervalFloat: ov?.intervalFloat ?? boss.intervalFloat,
    dispelDuration,
  }
}

// localStorage 讀入的覆寫表防呆：丟掉未知王與非正數秒數
export function normalizeOverrides(raw: unknown): BossOverrides {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const out: BossOverrides = {}
  for (const boss of bossesOf('damage-reflect')) {
    const ov = (raw as Record<string, unknown>)[boss.id]
    if (!ov || typeof ov !== 'object') continue
    const { reflectDuration, interval, intervalFloat } = ov as Partial<BossOverride>
    if (!(typeof reflectDuration === 'number' && reflectDuration > 0)) continue
    if (!(typeof interval === 'number' && interval > 0)) continue
    // 浮動可以是 0（杜納斯就沒有），只擋負數與非數字；舊資料沒這欄就用王的預設
    const float =
      typeof intervalFloat === 'number' && intervalFloat >= 0 ? intervalFloat : boss.intervalFloat
    out[boss.id] = { reflectDuration, interval, intervalFloat: float }
  }
  return out
}

// 寫入覆寫；值與王的內建預設相同時移除該筆，「還原預設」按鈕便會自然消失
export function setOverride(
  overrides: BossOverrides,
  boss: ReflectBoss,
  patch: BossOverride,
): BossOverrides {
  const next = { ...overrides }
  if (
    patch.reflectDuration === boss.reflectDuration &&
    patch.interval === boss.interval &&
    patch.intervalFloat === boss.intervalFloat
  ) {
    delete next[boss.id]
  } else {
    next[boss.id] = { ...patch }
  }
  return next
}
