// 雙卡隊友安排的隊伍：每個能開護盾的（皮卡是每個能魔消的）先各開一隊、自己站進去，
// 其他角色由人拖進各隊；這裡負責開隊與檢查每一隊有沒有違反限制，不幫忙排其他人。

import { ref, watch } from 'vue'
import { PARTY_FIGHTS_KEY } from '../storageKeys'
import { partyEntries, type FlagId, type PartyEntry } from './roster'

export interface PartyBoss {
  id: 'arkarium' | 'pink-bean'
  name: string
  /** 有這個旗標的角色才排得進這隻王 */
  fightFlag: FlagId
  /** 每一隊都至少要有一個帶這個旗標的角色 */
  needs: Array<{ flag: FlagId; label: string }>
  /** 一隊最多幾個角色；沒填就不限 */
  maxSize?: number
  /** 開隊時照這個旗標開：有它的角色各開一隊、先站進去 */
  seedFlag: FlagId
}

export const PARTY_BOSSES: PartyBoss[] = [
  {
    id: 'arkarium',
    name: '阿卡',
    fightFlag: 'arkarium-fight',
    needs: [{ flag: 'arkarium-shield', label: '護盾' }],
    seedFlag: 'arkarium-shield',
  },
  {
    id: 'pink-bean',
    name: '皮卡',
    fightFlag: 'pink-bean-fight',
    needs: [
      { flag: 'pink-bean-dispel', label: '魔消' },
      { flag: 'pink-bean-ranged', label: '遠程' },
    ],
    maxSize: 3,
    seedFlag: 'pink-bean-dispel',
  },
]

/** 每隻王有幾隊，每隊排了哪些角色（存角色的 id） */
export type Fights = Record<PartyBoss['id'], string[][]>

/** 一隊違反了哪些限制；空陣列就是都符合 */
export function fightIssues(boss: PartyBoss, members: PartyEntry[]): string[] {
  const issues: string[] = []
  for (const n of boss.needs) {
    if (!members.some((m) => m.flags[n.flag])) issues.push(`缺${n.label}`)
  }
  if (boss.maxSize != null && members.length > boss.maxSize) issues.push(`超過 ${boss.maxSize} 人`)
  // 比的是人，不是名字：兩個人剛好同名也分得開
  const seen = new Set<string>()
  const dup = new Map<string, string>()
  for (const m of members) {
    if (seen.has(m.personId)) dup.set(m.personId, m.person)
    seen.add(m.personId)
  }
  for (const name of dup.values()) issues.push(`${name}有兩個以上角色在這隊`)
  return issues
}

/** 照名單開隊：要打這隻王、又帶 seedFlag 的角色各一隊；一個都沒有就留一隊空的 */
export function seedFights(entries: PartyEntry[]): Fights {
  const seed = (b: PartyBoss) => {
    const fights = entries.filter((e) => e.flags[b.fightFlag] && e.flags[b.seedFlag]).map((e) => [e.id])
    return fights.length ? fights : [[]]
  }
  return Object.fromEntries(PARTY_BOSSES.map((b) => [b.id, seed(b)])) as Fights
}

/** localStorage 讀進來的防呆：每隻王至少留一隊，id 只收字串 */
export function normalizeFights(raw: unknown): Fights {
  const out: Fights = { arkarium: [[]], 'pink-bean': [[]] }
  if (!raw || typeof raw !== 'object') return out
  for (const b of PARTY_BOSSES) {
    const list = (raw as Record<string, unknown>)[b.id]
    if (!Array.isArray(list) || !list.length) continue
    out[b.id] = list.map((f) => (Array.isArray(f) ? f.filter((id): id is string => typeof id === 'string') : []))
  }
  return out
}

function load(): Fights {
  try {
    const raw = JSON.parse(localStorage.getItem(PARTY_FIGHTS_KEY) ?? 'null')
    if (raw != null) return normalizeFights(raw)
  } catch {
    // 壞資料當作沒排過
  }
  return seedFights(partyEntries.value)
}

export const partyFights = ref<Fights>(load())
watch(partyFights, (v) => localStorage.setItem(PARTY_FIGHTS_KEY, JSON.stringify(v)), { deep: true })

/** 照目前的名單重新開隊，之前排的全部丟掉 */
export function reseedFights(): void {
  partyFights.value = seedFights(partyEntries.value)
}
