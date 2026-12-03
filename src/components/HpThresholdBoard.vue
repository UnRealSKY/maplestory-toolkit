<script setup lang="ts">
import { computed } from 'vue'
import type { HpBoss } from '../boss/bosses'
import { hpNow } from '../hp/current'
import { thresholdState, finalCycleAt } from '../hp/thresholds'
import {
  passed, justHit, shieldClock, finalClock, startFinalCycle, nudgeFinalCycle, nudgeShield,
} from '../hp/thresholdState'
import { ensureAudio } from '../boss/sound'
import { now, touchNow } from '../boss/clock'

const props = defineProps<{ boss: HpBoss }>()

// 門檻的判定與響鈴都在模組層（thresholdState + session 的迴圈），
// 這個面板會同時開在主視窗與抬頭顯示，放元件裡的話兩份會各判一次
const hp = hpNow()

// 進到固定循環之後，主角換成「動畫中」或「下一次機制還有幾秒」
const final = computed(() =>
  props.boss.finalCycle && finalClock.value != null
    ? finalCycleAt(props.boss.finalCycle, now.value - finalClock.value)
    : null,
)
function onStartFinalCycle() {
  startFinalCycle(touchNow())
  ensureAudio()
}
function nudgeFinal(deltaSec: number) {
  nudgeFinalCycle(deltaSec)
}

const state = computed(() =>
  thresholdState(
    hp.percent ?? 100, props.boss.thresholds, props.boss.warnings, passed.value, justHit.value != null,
  ),
)
const percentText = computed(() => (hp.percent == null ? null : hp.percent.toFixed(1)))
// 依目前狀態決定整塊面板的顏色，跟其他機制面板同一組語意
const panelClass = computed(() => {
  if (final.value) return final.value.left != null && final.value.left <= 5 ? 'phase-reflect' : 'phase-attack'
  if (hp.percent == null) return 'phase-idle'
  if (state.value.level === 'hit') return 'phase-reflect'
  return state.value.level === 'near' ? 'phase-warn' : 'phase-attack'
})
// 護盾冷卻還剩幾秒；0 是好了，還沒跨過任何門檻是 null
const shieldLeft = computed(() => {
  const cd = props.boss.shieldCooldown
  if (!cd || shieldClock.value == null) return null
  return Math.max(0, Math.ceil(cd - (now.value - shieldClock.value) / 1000))
})
// 還要打掉多少才會碰到下一個門檻，換算成時間（有掉血速度才算得出來）
const etaText = computed(() => {
  const gap = state.value.gap
  const dps = hp.dps
  if (gap == null || !dps || dps <= 0) return null
  const sec = Math.round(gap / dps)
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`
})
</script>

<template>
  <div class="card phase-panel hp-threshold" :class="panelClass">
    <div class="phase-title">
      <template v-if="final">下一次機制</template>
      <template v-else-if="hp.percent == null">等待血量</template>
      <template v-else-if="state.level === 'hit'">{{ justHit }}% ⚠ 機制來了</template>
      <template v-else-if="state.next == null">門檻都過了</template>
      <template v-else-if="state.warning">{{ state.warning.text }}</template>
      <template v-else>下一個 {{ state.next }}%</template>
    </div>

    <div class="phase-remaining gap-value">
      <template v-if="final && final.left == null">動畫中</template>
      <template v-else-if="final">{{ final.left }}<span class="unit">s</span></template>
      <template v-else-if="hp.percent == null">—</template>
      <template v-else-if="state.gap == null">{{ percentText }}<span class="unit">%</span></template>
      <template v-else>還有 {{ state.gap.toFixed(1) }}<span class="unit">%</span></template>
    </div>

    <div v-if="boss.finalCycle && state.next == null" class="cycle-row">
      <button type="button" class="btn btn-sm nudge" :disabled="finalClock == null"
        title="減 1 秒" @click="nudgeFinal(-1)">−1s</button>
      <button type="button" class="btn btn-sm" @click="onStartFinalCycle">
        {{ finalClock == null ? `開始 ${boss.finalCycle.interval}s 循環` : '重新計時' }}
      </button>
      <button type="button" class="btn btn-sm nudge" :disabled="finalClock == null"
        title="加 1 秒" @click="nudgeFinal(1)">＋1s</button>
    </div>

    <div class="sub-row">
      <span v-if="percentText" class="chip chip-hp">目前 {{ percentText }}%</span>
      <span v-if="etaText" class="chip chip-eta">約 {{ etaText }} 後</span>
      <span v-if="shieldLeft != null" class="shield">
        <button v-if="shieldLeft > 0" type="button" class="btn btn-sm nudge" title="護盾冷卻減 1 秒"
          @click="nudgeShield(-1)">−1s</button>
        <span class="chip" :class="shieldLeft > 0 ? 'chip-shield-cd' : 'chip-shield-ok'">
          {{ shieldLeft > 0 ? `主教護盾 剩 ${shieldLeft}s` : '主教護盾 ✓ 可用' }}
        </span>
        <button v-if="shieldLeft > 0" type="button" class="btn btn-sm nudge" title="護盾冷卻加 1 秒"
          @click="nudgeShield(1)">＋1s</button>
      </span>
    </div>

    <ul class="marks">
      <li v-for="t in boss.thresholds" :key="t" class="mark"
        :class="{ done: passed.includes(t), next: state.next === t }">
        {{ t }}%
      </li>
    </ul>

    <p v-if="hp.percent == null" class="muted need-capture">開啟上方的「擷取畫面」後才讀得到血量</p>
  </div>
</template>

<style scoped>
.hp-threshold { text-align: center; }
.phase-warn { background: var(--warn-soft); border-color: var(--warn); }
.phase-warn .phase-title { color: var(--warn); }
.gap-value { margin-top: 4px; }
.cycle-row { display: flex; align-items: center; justify-content: center; gap: 6px; margin-top: 8px; }
.cycle-row .nudge { font-variant-numeric: tabular-nums; }
.gap-value .unit { font-size: 20px; font-weight: 600; margin-left: 2px; }
.sub-row { display: flex; align-items: center; justify-content: center; gap: 8px; margin-top: 8px; flex-wrap: wrap; }
.chip-hp { background: var(--surface-2); color: var(--text-muted); }
.chip-eta { background: var(--primary-soft); color: var(--primary); }
.shield { display: inline-flex; align-items: center; gap: 4px; }
.shield .nudge { font-variant-numeric: tabular-nums; }
.chip-shield-cd { background: var(--warn-soft); color: var(--warn); font-variant-numeric: tabular-nums; }
.chip-shield-ok { background: var(--success-soft); color: var(--success); }

.marks { list-style: none; margin: 10px 0 0; padding: 0; display: flex; justify-content: center; gap: 6px; flex-wrap: wrap; }
.mark {
  padding: 3px 12px; border-radius: 999px; font-size: 13px; font-weight: 650;
  background: var(--surface-2); color: var(--text-muted);
}
.mark.next { background: var(--warn-soft); color: var(--warn); }
.mark.done { background: var(--success-soft); color: var(--success); text-decoration: line-through; }
.need-capture { margin: 8px 0 0; font-size: 12.5px; }
</style>
