import { describe, it, expect, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'
import DamageReflectPanel from '#src/components/DamageReflectPanel.vue'
import { bossId } from '#src/boss/bossId'
import { reflectState, resetSession, onDispel } from '#src/boss/session'
import { startInterval } from '#src/boss/damageReflect'
import { now } from '#src/boss/clock'
import { setHpNow, clearHpNow } from '#src/hp/current'

// 皮卡啾：間隔 20、浮動 3、魔消 20 → 魔消窗口從間隔第 3 秒開始
const T0 = 1_000_000

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
  bossId.value = 'pink-bean'
  resetSession()
  now.value = T0
})

const dispelBtn = (w: ReturnType<typeof mount>) => w.find('.ctrl.btn-primary')

describe('魔消時機提醒', () => {
  it('待機時按鈕不閃', () => {
    const w = mount(DamageReflectPanel)
    expect(dispelBtn(w).classes()).not.toContain('dispel-now')
    expect(w.find('.phase-panel').classes()).not.toContain('dispel-active')
  })

  it('間隔進入魔消窗口後按鈕開始閃，面板同步標記', async () => {
    const w = mount(DamageReflectPanel)
    reflectState.value = startInterval(T0)
    now.value = T0 + 2_000 // 還沒到第 3 秒
    await w.vm.$nextTick()
    expect(dispelBtn(w).classes()).not.toContain('dispel-now')
    now.value = T0 + 4_000
    await w.vm.$nextTick()
    expect(dispelBtn(w).classes()).toContain('dispel-now')
    expect(w.find('.phase-panel').classes()).toContain('dispel-active')
  })

  it('按下魔消成功就停止閃', async () => {
    const w = mount(DamageReflectPanel)
    reflectState.value = startInterval(T0)
    now.value = T0 + 4_000
    await w.vm.$nextTick()
    expect(dispelBtn(w).classes()).toContain('dispel-now')
    expect(onDispel()).toBe('valid')
    await w.vm.$nextTick()
    expect(dispelBtn(w).classes()).not.toContain('dispel-now')
  })

  it('離開間隔階段也停止閃', async () => {
    const w = mount(DamageReflectPanel)
    reflectState.value = startInterval(T0)
    now.value = T0 + 4_000
    await w.vm.$nextTick()
    expect(dispelBtn(w).classes()).toContain('dispel-now')
    await w.find('.ctrl-reflect').trigger('click') // 反盾開始
    expect(dispelBtn(w).classes()).not.toContain('dispel-now')
  })
})

describe('血量到了還沒按反盾開始', () => {
  // 閃的是「反盾開始」那顆按鈕
  const panel = (w: ReturnType<typeof mount>) => w.find('.ctrl-reflect')
  const resetBtnOf = (w: ReturnType<typeof mount>) => w.findAll('.ctrl').find((b) => b.text() === '重置')!

  beforeEach(() => {
    bossId.value = 'hilla' // 低於 90% 才出第一次反盾
    resetSession()
    clearHpNow()
  })

  it('還沒低於門檻：不閃', async () => {
    setHpNow(95, null, T0)
    const w = mount(DamageReflectPanel)
    expect(panel(w).classes()).not.toContain('press-now')
  })

  it('閃的是按鈕，不是整塊面板；也不另外寫字', async () => {
    setHpNow(85, null, T0)
    const w = mount(DamageReflectPanel)
    await w.vm.$nextTick()
    expect(w.find('.ctrl-reflect').classes()).toContain('press-now')
    expect(w.find('.phase-panel').classes()).not.toContain('press-now')
    expect(w.find('.phase-note').text()).toBe('開戰看到反盾出現時按「反盾開始」')
  })

  it('低於門檻且待機就閃，按下反盾開始就停', async () => {
    const w = mount(DamageReflectPanel)
    setHpNow(89, null, T0)
    await w.vm.$nextTick()
    expect(panel(w).classes()).toContain('press-now')
    await w.find('.ctrl-reflect').trigger('click')
    expect(panel(w).classes()).not.toContain('press-now')
  })

  it('沒有門檻的王（皮卡啾）不閃', async () => {
    bossId.value = 'pink-bean'
    resetSession()
    setHpNow(10, null, T0)
    const w = mount(DamageReflectPanel)
    expect(panel(w).classes()).not.toContain('press-now')
  })

  it('回血回到門檻之上照樣閃——到過就算到過', async () => {
    const w = mount(DamageReflectPanel)
    setHpNow(89, null, T0)
    await w.vm.$nextTick()
    setHpNow(91, null, T0)
    await w.vm.$nextTick()
    expect(panel(w).classes()).toContain('press-now')
  })

  it('低於門檻時按重置就不再閃，之後回血再掉下去也不閃', async () => {
    setHpNow(80, null, T0)
    const w = mount(DamageReflectPanel)
    await w.vm.$nextTick()
    await resetBtnOf(w).trigger('click')
    expect(panel(w).classes()).not.toContain('press-now')
    setHpNow(92, null, T0)
    await w.vm.$nextTick()
    setHpNow(70, null, T0)
    await w.vm.$nextTick()
    expect(panel(w).classes()).not.toContain('press-now')
  })

  it('門檻之上按重置＝新的一場：上一場到過的記錄清掉，掉下去重新閃', async () => {
    setHpNow(80, null, T0)
    const w = mount(DamageReflectPanel)
    await w.vm.$nextTick()
    await resetBtnOf(w).trigger('click') // 打到一半按：不再閃
    setHpNow(100, null, T0)
    await w.vm.$nextTick()
    await resetBtnOf(w).trigger('click') // 下一場開打前按
    expect(panel(w).classes()).not.toContain('press-now')
    setHpNow(85, null, T0)
    await w.vm.$nextTick()
    expect(panel(w).classes()).toContain('press-now')
  })

  it('門檻之上按重置不影響之後的提示', async () => {
    setHpNow(95, null, T0)
    const w = mount(DamageReflectPanel)
    await resetBtnOf(w).trigger('click')
    setHpNow(85, null, T0)
    await w.vm.$nextTick()
    expect(panel(w).classes()).toContain('press-now')
  })
})
