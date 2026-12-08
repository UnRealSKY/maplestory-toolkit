import { describe, it, expect, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'
import CycleBoard from '#src/components/CycleBoard.vue'
import { bossId } from '#src/boss/bossId'
import { bossesOf } from '#src/boss/bosses'
import { resetSession } from '#src/boss/session'
import { setHpNow, clearHpNow } from '#src/hp/current'

// 女皇：鎖潛能、活屍低於 50% 才開始出現
const cygnus = bossesOf('cycle').find((b) => b.id === 'cygnus')!

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
  bossId.value = 'cygnus'
  resetSession()
  clearHpNow()
})

const cards = (w: ReturnType<typeof mount>) => w.findAll('.cycle-item')
const flashing = (w: ReturnType<typeof mount>) =>
  cards(w)
    .map((c, i) => (c.classes().includes('awaiting-start') ? cygnus.cycles[i].name : null))
    .filter(Boolean)
const card = (w: ReturnType<typeof mount>, name: string) => cards(w)[cygnus.cycles.findIndex((c) => c.name === name)]

describe('血量到了還沒按觸發', () => {
  it('50% 以上都不閃', () => {
    setHpNow(51, null, 0)
    const w = mount(CycleBoard, { props: { boss: cygnus } })
    expect(flashing(w)).toEqual([])
  })

  it('低於 50% 只閃鎖潛能與活屍，按了觸發的那張停', async () => {
    const w = mount(CycleBoard, { props: { boss: cygnus } })
    setHpNow(49, null, 0)
    await w.vm.$nextTick()
    expect(flashing(w)).toEqual(['鎖潛能', '活屍'])
    await card(w, '活屍').find('.trigger').trigger('click')
    expect(flashing(w)).toEqual(['鎖潛能'])
  })

  it('低於 50% 按重置就不再閃', async () => {
    setHpNow(40, null, 0)
    const w = mount(CycleBoard, { props: { boss: cygnus } })
    await card(w, '活屍').find('.trigger').trigger('click')
    await w.find('.cycle-head button').trigger('click')
    expect(flashing(w)).toEqual([])
  })
})
