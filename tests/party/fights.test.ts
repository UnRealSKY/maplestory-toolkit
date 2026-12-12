import { describe, it, expect } from 'vitest'
import { PARTY_BOSSES, fightIssues, normalizeFights, seedFights } from '#src/party/fights'
import { defaultRoster, entriesOf, type PartyEntry } from '#src/party/roster'

const roster = entriesOf(defaultRoster())
const pick = (...names: string[]): PartyEntry[] =>
  names.map((n) => {
    const [person, character] = n.split('-')
    return roster.find((e) => e.person === person && e.character === character)!
  })
const arkarium = PARTY_BOSSES.find((b) => b.id === 'arkarium')!
const pinkBean = PARTY_BOSSES.find((b) => b.id === 'pink-bean')!

describe('阿卡', () => {
  it('有盾就符合', () => {
    expect(fightIssues(arkarium, pick('天天-主教', '小楓-聖騎', '凱凱-拳霸'))).toEqual([])
  })
  it('沒有護盾', () => {
    expect(fightIssues(arkarium, pick('小楓-聖騎', '凱凱-拳霸'))).toEqual(['缺護盾'])
  })
  it('人數不限', () => {
    expect(fightIssues(arkarium, pick('天天-主教', '阿歪-狂豹', '小楓-聖騎', '凱凱-拳霸', '阿泰-龍魔'))).toEqual([])
  })
})

describe('皮卡', () => {
  it('有魔消、有遠程、3 人以內就符合', () => {
    expect(fightIssues(pinkBean, pick('小楓-聖騎', '鐵打-神射', '凱凱-拳霸'))).toEqual([])
  })
  it('一個角色同時是魔消和遠程也算', () => {
    expect(fightIssues(pinkBean, pick('阿歪-幻影'))).toEqual([])
  })
  it('缺魔消、缺遠程', () => {
    expect(fightIssues(pinkBean, pick('天天-主教'))).toEqual(['缺魔消', '缺遠程'])
  })
  it('只缺魔消', () => {
    expect(fightIssues(pinkBean, pick('凱凱-拳霸'))).toEqual(['缺魔消']) // 拳霸算遠程
  })
  it('超過 3 人', () => {
    expect(fightIssues(pinkBean, pick('小楓-聖騎', '鐵打-神射', '凱凱-拳霸', '阿燦-鏢賊'))).toEqual(['超過 3 人'])
  })
})

describe('同人員的角色不能在同一場', () => {
  it('兩隻王都檢查', () => {
    expect(fightIssues(arkarium, pick('天天-主教', '天天-狂豹'))).toEqual(['天天有兩個以上角色在這隊'])
    expect(fightIssues(pinkBean, pick('小楓-聖騎', '小楓-英雄', '鐵打-神射'))).toEqual(['小楓有兩個以上角色在這隊'])
  })
})

describe('同名的兩個人', () => {
  it('比的是人不是名字：同名不同人不算同場', () => {
    const [a, b] = pick('天天-主教', '鐵打-主教')
    expect(fightIssues(arkarium, [a, { ...b, person: '天天' }])).toEqual([])
  })
})

describe('normalizeFights', () => {
  it('沒存過：每隻王一場空的', () => {
    expect(normalizeFights(null)).toEqual({ arkarium: [[]], 'pink-bean': [[]] })
  })
  it('壞掉的 id 丟掉，空的王補一場', () => {
    expect(normalizeFights({ arkarium: [['a', 3, 'b'], 'x'], 'pink-bean': [] })).toEqual({
      arkarium: [['a', 'b'], []],
      'pink-bean': [[]],
    })
  })
})

describe('seedFights', () => {
  const name = (id: string) => {
    const e = roster.find((x) => x.id === id)!
    return `${e.person}-${e.character}`
  }
  it('阿卡每個盾各開一場、先站進去；皮卡每個魔消各開一場', () => {
    const f = seedFights(roster)
    expect(f.arkarium.map((ids) => ids.map(name))).toEqual([['天天-主教'], ['阿歪-幻影'], ['阿泰-主教']]) // 鐵打-主教能開護盾但不打阿卡
    expect(f['pink-bean'].map((ids) => ids.map(name))).toEqual([['阿歪-幻影'], ['小楓-聖騎'], ['小楓-英雄']])
  })
  it('有盾但這週不打阿卡的不開', () => {
    const r = roster.map((e) => (e.character === '主教' && e.person === '天天' ? { ...e, flags: { ...e.flags, 'arkarium-fight': false } } : e))
    expect(seedFights(r).arkarium).toHaveLength(2)
  })
  it('一個都沒有就留一場空的', () => {
    expect(seedFights([])).toEqual({ arkarium: [[]], 'pink-bean': [[]] })
  })
})
