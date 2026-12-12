import { describe, it, expect, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'
import CycleBoard from '#src/components/CycleBoard.vue'
import { bossId } from '#src/boss/bossId'
import { bossesOf } from '#src/boss/bosses'
import { resetSession } from '#src/boss/session'
import { setHpNow, clearHpNow } from '#src/hp/current'

// 女皇：鎖潛能、活屍在紅色那條血低於 50% 才開始出現（色碼取自真實畫面）
const RED = '204,34,0'
const CYAN = '6,200,180'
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
    .map((c, i) => (c.find('.trigger').classes().includes('press-now') ? cygnus.cycles[i].name : null))
    .filter(Boolean)
const card = (w: ReturnType<typeof mount>, name: string) => cards(w)[cygnus.cycles.findIndex((c) => c.name === name)]

describe('血量到了還沒按觸發', () => {
  it('從別的顏色換到紅色那條、且低於 50% 才閃', async () => {
    const w = mount(CycleBoard, { props: { boss: cygnus } })
    setHpNow(20, null, 0, CYAN)
    await w.vm.$nextTick()
    expect(flashing(w)).toEqual([])
    setHpNow(45, null, 0, RED)
    await w.vm.$nextTick()
    expect(flashing(w)).toEqual(['鎖潛能', '活屍'])
  })

  it('別的顏色的血低於 50% 不閃', () => {
    setHpNow(30, null, 0, CYAN)
    const w = mount(CycleBoard, { props: { boss: cygnus } })
    expect(flashing(w)).toEqual([])
  })

  it('紅色那條 50% 以上不閃', () => {
    setHpNow(51, null, 0, RED)
    const w = mount(CycleBoard, { props: { boss: cygnus } })
    expect(flashing(w)).toEqual([])
  })

  it('低於 50% 只閃鎖潛能與活屍，按了觸發的那張停', async () => {
    const w = mount(CycleBoard, { props: { boss: cygnus } })
    setHpNow(49, null, 0, RED)
    await w.vm.$nextTick()
    expect(flashing(w)).toEqual(['鎖潛能', '活屍'])
    await card(w, '活屍').find('.trigger').trigger('click')
    expect(flashing(w)).toEqual(['鎖潛能'])
  })

  it('紅色那條回血回到 50% 之上照樣閃', async () => {
    const w = mount(CycleBoard, { props: { boss: cygnus } })
    setHpNow(9, null, 0, RED)
    await w.vm.$nextTick()
    setHpNow(50, null, 0, RED) // 低於 11% 回血到 50%
    await w.vm.$nextTick()
    expect(flashing(w)).toEqual(['鎖潛能', '活屍'])
  })

  it('低於 50% 按重置就不再閃，回血再掉下去也不閃', async () => {
    setHpNow(40, null, 0, RED)
    const w = mount(CycleBoard, { props: { boss: cygnus } })
    await card(w, '活屍').find('.trigger').trigger('click')
    await w.find('.cycle-head button').trigger('click')
    expect(flashing(w)).toEqual([])
    setHpNow(50, null, 0, RED)
    await w.vm.$nextTick()
    setHpNow(30, null, 0, RED)
    await w.vm.$nextTick()
    expect(flashing(w)).toEqual([])
  })
})
