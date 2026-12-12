import { describe, it, expect, vi } from 'vitest'
import { PARTY_ROSTER_KEY } from '#src/storageKeys'
import { FLAGS, defaultRoster, entriesOf, normalizeRoster } from '#src/party/roster'

const bits = (flags: Record<string, boolean>) => FLAGS.map((f) => (flags[f.id] ? '1' : '0')).join('')

describe('預設名單', () => {
  it('一個人一筆，角色掛在人底下', () => {
    const r = defaultRoster()
    expect(r.map((p) => p.name)).toEqual(['天天', '阿歪', '小楓', '凱凱', '鐵打', '阿燦', '阿泰'])
    expect(r[0].characters.map((c) => c.character)).toEqual(['主教', '惡魔', '狂豹'])
  })

  it('五碼照 阿卡要打、阿卡盾、皮卡要打、皮卡魔消、皮卡遠程 的順序', () => {
    const e = entriesOf(defaultRoster())
    const find = (p: string, c: string) => e.find((x) => x.person === p && x.character === c)!
    expect(bits(find('天天', '主教').flags)).toBe('11000')
    expect(bits(find('阿歪', '幻影').flags)).toBe('11111')
    expect(bits(find('小楓', '聖騎').flags)).toBe('10110')
  })

  it('每次還原都給新的 id', () => {
    const a = defaultRoster()
    const b = defaultRoster()
    expect(a[0].id).not.toBe(b[0].id)
    expect(a[0].characters[0].id).not.toBe(b[0].characters[0].id)
  })
})

describe('entriesOf', () => {
  it('攤平時每隻角色帶著它是誰的', () => {
    const r = defaultRoster()
    const e = entriesOf(r)
    expect(e).toHaveLength(13)
    expect(e[0]).toMatchObject({ personId: r[0].id, person: '天天', character: '主教' })
  })
})

describe('normalizeRoster', () => {
  it('不是陣列就當沒存過', () => {
    expect(normalizeRoster(null)).toBeNull()
    expect(normalizeRoster({})).toBeNull()
  })

  it('空陣列是使用者刪光了，不是沒存過', () => {
    expect(normalizeRoster([])).toEqual([])
  })

  it('缺的欄位補空值，未知的旗標丟掉，非 true 的旗標當沒有', () => {
    const [p] = normalizeRoster([
      { name: '天天', characters: [{ flags: { 'arkarium-fight': true, 'pink-bean-dispel': 'yes', junk: true } }, 'x'] },
    ])!
    expect(p.name).toBe('天天')
    expect(p.id).toBeTruthy()
    expect(p.characters).toHaveLength(1)
    const [c] = p.characters
    expect(c.character).toBe('')
    expect(c.id).toBeTruthy()
    expect(bits(c.flags)).toBe('10000')
    expect(Object.keys(c.flags)).toEqual(FLAGS.map((f) => f.id))
  })

  it('沒有 characters 的人保留，角色是空的', () => {
    expect(normalizeRoster([{ id: 'p', name: '新人' }])).toEqual([{ id: 'p', name: '新人', characters: [] }])
  })
})

describe('預設名單的個別設定', () => {
  it('凱凱-拳霸算遠程', () => {
    const e = entriesOf(defaultRoster()).find((x) => x.person === '凱凱')!
    expect(bits(e.flags)).toBe('10101')
  })

  it('鐵打-主教能開護盾，但預設不打阿卡', () => {
    const e = entriesOf(defaultRoster()).find((x) => x.person === '鐵打' && x.character === '主教')!
    expect(bits(e.flags)).toBe('01000')
  })
})

describe('預設名單第一次載入就存起來', () => {
  it('重新打開時角色 id 不變——排好的隊伍才對得上', async () => {
    localStorage.clear()
    vi.resetModules()
    const first = await import('#src/party/roster')
    const ids = first.partyEntries.value.map((e) => e.id)
    expect(localStorage.getItem(PARTY_ROSTER_KEY)).not.toBeNull()
    vi.resetModules()
    const second = await import('#src/party/roster')
    expect(second.partyEntries.value.map((e) => e.id)).toEqual(ids)
  })
})
