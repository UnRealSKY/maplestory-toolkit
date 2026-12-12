import { describe, it, expect, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import PartyFights from '#src/components/PartyFights.vue'
import { partyEntries, partyRoster, restoreDefaultRoster } from '#src/party/roster'
import { PARTY_BOSSES, partyFights } from '#src/party/fights'
import { PARTY_FIGHTS_KEY } from '#src/storageKeys'

const arkarium = PARTY_BOSSES.find((b) => b.id === 'arkarium')!
const pinkBean = PARTY_BOSSES.find((b) => b.id === 'pink-bean')!
const idOf = (name: string) => {
  const [person, character] = name.split('-')
  return partyEntries.value.find((e) => e.person === person && e.character === character)!.id
}

beforeEach(() => {
  localStorage.clear()
  restoreDefaultRoster()
  partyFights.value = { arkarium: [[]], 'pink-bean': [[]] }
})

type W = ReturnType<typeof mount>
// 卡片上人名與職業分開排，文字接在一起是「天天主教」
const text = (name: string) => name.replace('-', '')
const chip = (w: W, name: string) => w.findAll('.chip-member').find((c) => c.text().startsWith(text(name)))!
const poolNames = (w: W) => w.find('.pool').findAll('.chip-member').map((c) => c.text())
async function dragTo(w: W, name: string, target: ReturnType<W['find']>) {
  await chip(w, name).trigger('dragstart')
  await target.trigger('dragover')
  await target.trigger('drop')
}

describe('排場次', () => {
  it('「還沒排」只列這隻王要打的角色，並標出能補的需求', () => {
    const w = mount(PartyFights, { props: { boss: pinkBean } })
    expect(poolNames(w)).toContain('阿歪幻影魔消遠程')
    expect(poolNames(w)).toContain('凱凱拳霸遠程')
    expect(poolNames(w).some((n) => n.startsWith('天天主教'))).toBe(false) // 主教不打皮卡
  })

  it('拖進一場：加進那場、存進瀏覽器、從「還沒排」消失', async () => {
    const w = mount(PartyFights, { props: { boss: arkarium } })
    await dragTo(w, '天天-主教', w.find('.fight'))
    expect(partyFights.value.arkarium[0]).toEqual([idOf('天天-主教')])
    expect(JSON.parse(localStorage.getItem(PARTY_FIGHTS_KEY)!).arkarium[0]).toEqual([idOf('天天-主教')])
    expect(poolNames(w).some((n) => n.startsWith('天天主教'))).toBe(false)
    expect(w.find('.fight').text()).toContain('✓ 符合')
  })

  it('從一場拖到另一場；拖回「還沒排」就是移出', async () => {
    partyFights.value = { ...partyFights.value, arkarium: [[idOf('天天-主教')], []] }
    const w = mount(PartyFights, { props: { boss: arkarium } })
    await dragTo(w, '天天-主教', w.findAll('.fight')[1])
    expect(partyFights.value.arkarium).toEqual([[], [idOf('天天-主教')]])
    await dragTo(w, '天天-主教', w.find('.pool'))
    expect(partyFights.value.arkarium).toEqual([[], []])
  })

  it('同隊裡拖到某人身上就插在他前面；拖到空白處排最後', async () => {
    const [a, b, c] = ['天天-主教', '小楓-聖騎', '凱凱-拳霸'].map(idOf)
    partyFights.value = { ...partyFights.value, arkarium: [[a, b, c]] }
    const w = mount(PartyFights, { props: { boss: arkarium } })
    const member = (name: string) => w.findAll('.member').find((m) => m.text().startsWith(text(name)))!
    await chip(w, '凱凱-拳霸').trigger('dragstart')
    await member('天天-主教').trigger('dragover')
    expect(member('天天-主教').classes()).toContain('insert-before')
    await member('天天-主教').trigger('drop')
    expect(partyFights.value.arkarium[0]).toEqual([c, a, b])
    await dragTo(w, '凱凱-拳霸', w.find('.fight'))
    expect(partyFights.value.arkarium[0]).toEqual([a, b, c])
  })

  it('從別隊拖到某人身上，也插在他前面', async () => {
    const [a, b, c] = ['天天-主教', '小楓-聖騎', '阿泰-主教'].map(idOf)
    partyFights.value = { ...partyFights.value, arkarium: [[a, b], [c]] }
    const w = mount(PartyFights, { props: { boss: arkarium } })
    const target = w.findAll('.member').find((m) => m.text().startsWith(text('小楓-聖騎')))!
    await chip(w, '阿泰-主教').trigger('dragstart')
    await target.trigger('dragover')
    await target.trigger('drop')
    expect(partyFights.value.arkarium).toEqual([[a, c, b], []])
  })

  it('同一人已在那場：放不進去，懸在上面時標紅', async () => {
    partyFights.value = { ...partyFights.value, arkarium: [[idOf('天天-主教')]] }
    const w = mount(PartyFights, { props: { boss: arkarium } })
    await chip(w, '天天-狂豹').trigger('dragstart')
    await w.find('.fight').trigger('dragover')
    expect(w.find('.fight').classes()).toContain('drop-deny')
    await w.find('.fight').trigger('drop')
    expect(partyFights.value.arkarium[0]).toEqual([idOf('天天-主教')])
  })

  it('✕ 也能移出', async () => {
    partyFights.value = { ...partyFights.value, arkarium: [[idOf('天天-主教')]] }
    const w = mount(PartyFights, { props: { boss: arkarium } })
    await w.find('.member-x').trigger('click')
    expect(partyFights.value.arkarium[0]).toEqual([])
  })

  it('違反限制就列出來', async () => {
    partyFights.value = { ...partyFights.value, 'pink-bean': [[idOf('凱凱-拳霸')]] }
    const w = mount(PartyFights, { props: { boss: pinkBean } })
    expect(w.findAll('.issue').map((i) => i.text())).toEqual(['缺魔消'])
    expect(w.find('.summary').text()).toContain('1 隊有問題')
    expect(w.find('.fight').classes()).toContain('fight-bad')
  })

  it('名單刪掉的角色，場次裡就不顯示', async () => {
    partyFights.value = { ...partyFights.value, arkarium: [[idOf('天天-主教')]] }
    const gone = idOf('天天-主教')
    partyRoster.value = partyRoster.value.map((p) => ({ ...p, characters: p.characters.filter((c) => c.id !== gone) }))
    const w = mount(PartyFights, { props: { boss: arkarium } })
    expect(w.findAll('.member')).toHaveLength(0)
  })

  it('新增一隊、移除一隊；只剩一隊時不能移除', async () => {
    const w = mount(PartyFights, { props: { boss: arkarium } })
    expect(w.find('.remove-fight').exists()).toBe(false)
    await w.find('.add-fight').trigger('click')
    expect(w.findAll('.fight')).toHaveLength(2)
    expect(w.find('.fights').element.lastElementChild!.classList.contains('add-fight')).toBe(true)
    await w.findAll('.fight')[1].find('.remove-fight').trigger('click')
    expect(w.findAll('.fight')).toHaveLength(1)
  })
})
