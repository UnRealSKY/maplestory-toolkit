// 雙卡隊友安排的名單：先有人（玩家本人），每個人底下掛他的角色，
// 每隻角色帶五個旗標，標出這隻角色在阿卡、皮卡能做什麼。
// 第一次打開載入內建的預設名單，之後的修改存在瀏覽器，隨時可以還原成預設。

import { computed, ref, watch } from 'vue'
import { PARTY_ROSTER_KEY } from '../storageKeys'

// boss 是表頭上層的分組，label 是下層的短名，hint 是滑鼠移上去看的完整說明
export const FLAGS = [
  { id: 'arkarium-fight', boss: '阿卡', label: '要打', hint: '這隻角色打阿卡' },
  { id: 'arkarium-shield', boss: '阿卡', label: '開護盾', hint: '這隻角色能開主教護盾' },
  { id: 'pink-bean-fight', boss: '皮卡', label: '要打', hint: '這隻角色打皮卡' },
  { id: 'pink-bean-dispel', boss: '皮卡', label: '魔消', hint: '這隻角色能魔消' },
  { id: 'pink-bean-ranged', boss: '皮卡', label: '遠程', hint: '這隻角色是遠程職業' },
] as const

export type FlagId = (typeof FLAGS)[number]['id']
export type Flags = Record<FlagId, boolean>

export interface PartyCharacter {
  id: string
  character: string
  flags: Flags
}

export interface PartyPerson {
  id: string
  name: string
  characters: PartyCharacter[]
}

/** 排隊用的攤平視角：一隻角色連同它是誰的 */
export interface PartyEntry extends PartyCharacter {
  personId: string
  person: string
}

// 旗標照 FLAGS 的順序寫成五碼，1 是有、0 是沒有
const DEFAULT_PEOPLE: Array<[name: string, characters: Array<[character: string, flags: string]>]> = [
  ['天天', [['主教', '11000'], ['惡魔', '00101'], ['狂豹', '10101']]],
  ['阿歪', [['幻影', '11111'], ['狂豹', '10101']]],
  ['小楓', [['聖騎', '10110'], ['英雄', '10110']]],
  ['凱凱', [['拳霸', '10101']]],
  ['鐵打', [['神射', '00101'], ['主教', '01000']]],
  ['阿燦', [['鏢賊', '00101']]],
  ['阿泰', [['龍魔', '10101'], ['主教', '11000']]],
]

const flagsFrom = (has: (id: FlagId, i: number) => boolean): Flags =>
  Object.fromEntries(FLAGS.map((f, i) => [f.id, has(f.id, i)])) as Flags

export function emptyFlags(): Flags {
  return flagsFrom(() => false)
}

export function defaultRoster(): PartyPerson[] {
  return DEFAULT_PEOPLE.map(([name, characters]) => ({
    id: crypto.randomUUID(),
    name,
    characters: characters.map(([character, bits]) => ({
      id: crypto.randomUUID(),
      character,
      flags: flagsFrom((_, i) => bits[i] === '1'),
    })),
  }))
}

export function entriesOf(people: PartyPerson[]): PartyEntry[] {
  return people.flatMap((p) => p.characters.map((c) => ({ ...c, personId: p.id, person: p.name })))
}

const str = (v: unknown) => (typeof v === 'string' ? v : '')
const idOr = (v: unknown) => (typeof v === 'string' && v ? v : crypto.randomUUID())
const objects = (v: unknown) =>
  (Array.isArray(v) ? v : []).filter((e): e is Record<string, unknown> => !!e && typeof e === 'object')

/** localStorage 讀進來的防呆：不是陣列就當沒存過；缺的欄位補空值，未知的旗標丟掉 */
export function normalizeRoster(raw: unknown): PartyPerson[] | null {
  if (!Array.isArray(raw)) return null
  return objects(raw).map((p) => ({
    id: idOr(p.id),
    name: str(p.name),
    characters: objects(p.characters).map((c) => {
      const flags = (c.flags && typeof c.flags === 'object' ? c.flags : {}) as Record<string, unknown>
      return { id: idOr(c.id), character: str(c.character), flags: flagsFrom((id) => flags[id] === true) }
    }),
  }))
}

function load(): PartyPerson[] {
  try {
    return normalizeRoster(JSON.parse(localStorage.getItem(PARTY_ROSTER_KEY) ?? 'null')) ?? defaultRoster()
  } catch {
    return defaultRoster() // 壞資料當作沒存過
  }
}

export const partyRoster = ref<PartyPerson[]>(load())
// immediate：預設名單一載入就要存起來。角色 id 是隨機產生的，沒存的話下次打開會換一組新的，
// 已經排好的隊伍記的是舊 id，就全部對不上了
watch(partyRoster, (v) => localStorage.setItem(PARTY_ROSTER_KEY, JSON.stringify(v)), { deep: true, immediate: true })
export const partyEntries = computed(() => entriesOf(partyRoster.value))

export function restoreDefaultRoster(): void {
  partyRoster.value = defaultRoster()
}
