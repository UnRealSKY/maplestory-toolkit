import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import PartyRoster from '#src/components/PartyRoster.vue'
import { partyRoster, restoreDefaultRoster } from '#src/party/roster'
import { PARTY_ROSTER_KEY } from '#src/storageKeys'

beforeEach(() => {
  localStorage.clear()
  restoreDefaultRoster()
})

type W = ReturnType<typeof mount>
const groups = (w: W) => w.findAll('tbody.person-group')
const group = (w: W, name: string) =>
  groups(w).find((g) => (g.find('.person-cell input').element as HTMLInputElement).value === name)!
const button = (w: W, text: string) => w.findAll('button').find((b) => b.text() === text)!
const mountRoster = async () => mount(PartyRoster)
const saved = () => JSON.parse(localStorage.getItem(PARTY_ROSTER_KEY)!)

describe('名單表頭', () => {
  it('排隊與名單在同一頁', async () => {
    const w = await mountRoster()
    expect(w.findAll('.fights').length).toBeGreaterThan(0)
    expect(w.find('table.roster').exists()).toBe(true)
  })

  it('表頭分兩層：上層是王，下層是短名；滑鼠移上去有完整說明', async () => {
    const w = await mountRoster()
    const rows = w.findAll('thead tr')
    expect(rows[0].findAll('th.group').map((t) => [t.text(), t.attributes('colspan')])).toEqual([['阿卡', '2'], ['皮卡', '3']])
    const flags = rows[1].findAll('th.flag')
    expect(flags.map((t) => t.text())).toEqual(['要打', '開護盾', '要打', '魔消', '遠程'])
    expect(flags[1].attributes('title')).toBe('這隻角色能開主教護盾')
  })
})

describe('雙卡隊友安排的名單', () => {
  it('一個人一組，人名只出現一次，底下列出他的角色', async () => {
    const w = await mountRoster()
    expect(groups(w)).toHaveLength(7)
    const tt = group(w, '天天')
    expect(tt.findAll('tr')).toHaveLength(3)
    expect(tt.findAll('.person-cell')).toHaveLength(1)
    expect(tt.find('.person-cell').attributes('rowspan')).toBe('3')
  })

  it('改人名一次，他的角色全部跟著變', async () => {
    const w = await mountRoster()
    await group(w, '天天').find('.person-cell input').setValue('天天2')
    expect(saved()[0].name).toBe('天天2')
    expect(saved()[0].characters).toHaveLength(3)
  })

  it('在某人底下新增角色，勾的旗標存進瀏覽器', async () => {
    const w = await mountRoster()
    await group(w, '凱凱').findAll('.person-actions button')[0].trigger('click')
    const rows = group(w, '凱凱').findAll('tr')
    expect(rows).toHaveLength(2)
    await rows[1].find('input:not([type=checkbox])').setValue('夜使')
    await rows[1].findAll('input[type=checkbox]')[0].setValue(true)
    const kk = saved().find((p: { name: string }) => p.name === '凱凱')
    expect(kk.characters[1]).toMatchObject({ character: '夜使', flags: { 'arkarium-fight': true } })
  })

  it('新增人：多一組，帶一隻空角色可以直接填', async () => {
    const w = await mountRoster()
    await button(w, '＋ 新增人').trigger('click')
    expect(groups(w)).toHaveLength(8)
    expect(partyRoster.value[7].characters).toHaveLength(1)
  })

  it('移除一隻角色；角色刪光了這個人還在', async () => {
    const w = await mountRoster()
    await group(w, '凱凱').find('.btn-danger').trigger('click')
    expect(group(w, '凱凱').text()).toContain('還沒有角色')
    expect(partyRoster.value.find((p) => p.name === '凱凱')!.characters).toEqual([])
  })

  it('移除人要確認；按取消不動', async () => {
    const w = await mountRoster()
    vi.spyOn(window, 'confirm').mockReturnValueOnce(false)
    await group(w, '天天').find('.remove-person').trigger('click')
    expect(groups(w)).toHaveLength(7)
    vi.spyOn(window, 'confirm').mockReturnValueOnce(true)
    await group(w, '天天').find('.remove-person').trigger('click')
    expect(groups(w)).toHaveLength(6)
  })

  it('還原預設要確認；按取消不動', async () => {
    const w = await mountRoster()
    vi.spyOn(window, 'confirm').mockReturnValueOnce(true)
    await group(w, '天天').find('.remove-person').trigger('click')
    vi.spyOn(window, 'confirm').mockReturnValueOnce(false)
    await button(w, '還原預設').trigger('click')
    expect(groups(w)).toHaveLength(6)
    vi.spyOn(window, 'confirm').mockReturnValueOnce(true)
    await button(w, '還原預設').trigger('click')
    expect(groups(w)).toHaveLength(7)
  })
})
