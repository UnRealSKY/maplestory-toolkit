<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { anchorRef, setAnchor, calibrateAnchor, gameClock } from '../boss/anchor'
import { grabFrame, isCapturing } from '../hp/capture'
import { readTimer } from '../hp/timer'

// 遊戲計時對齊。對齊點是全站共用的，所以這一列可以擺在任何地方，
// 在哪邊對齊、在哪邊校準都算數。
const gameInput = ref('')
const anchor = anchorRef()
const now = ref(Date.now())
let timer: ReturnType<typeof setInterval> | undefined
// 時鐘只到秒，不需要每幀更新
onMounted(() => (timer = setInterval(() => (now.value = Date.now()), 200)))
onBeforeUnmount(() => clearInterval(timer))

// 格式不對時要讓人知道沒對上，不然按了沒反應會以為壞掉；改了輸入框就收掉
const badFormat = ref(false)
watch(gameInput, () => (badFormat.value = false))
function apply() {
  badFormat.value = !setAnchor(gameInput.value, Date.now())
}

// 從遊戲畫面把「剩餘時間」讀出來，等於幫使用者把數字打進去再按對齊。
// 讀的是「王血量」那張卡已經在分享的畫面，不用再分享一次。
// 計時器可以被拖到任何位置，所以是掃整張畫面。
const syncing = ref(false)
const syncFailed = ref(false)
function syncFromScreen() {
  syncFailed.value = false
  const frame = grabFrame(1)
  const read = frame ? readTimer(frame.data, frame.width, frame.height) : null
  if (!read) {
    syncFailed.value = true
    syncing.value = false
    return
  }
  gameInput.value = read.text
  setAnchor(read.text, Date.now())
  syncing.value = true
  setTimeout(() => (syncing.value = false), 1500)
}
const clock = computed(() => gameClock(now.value))
</script>

<template>
  <div class="anchor-row">
    <span class="anchor-label">遊戲計時<small>（右上角剩餘時間）</small></span>
    <input v-model="gameInput" class="anchor-input" placeholder="mm:ss" spellcheck="false"
      @keyup.enter="apply" />
    <button type="button" class="btn btn-sm" title="照輸入框的時間對齊，趁數字跳到那一秒時按" @click="apply">
      手動對齊
    </button>
    <button type="button" class="btn btn-sm" :class="{ ok: syncing, fail: syncFailed }"
      :disabled="!isCapturing()"
      :title="isCapturing() ? '從遊戲畫面讀剩餘時間並對齊' : '要先「擷取畫面」才讀得到'"
      @click="syncFromScreen">
      {{ syncFailed ? '讀不到' : syncing ? '✓ 已讀取' : '從畫面讀取' }}
    </button>
    <span v-if="badFormat" class="anchor-bad">格式不對，請打 mm:ss</span>
    <template v-if="anchor">
      <button type="button" class="btn btn-sm" title="校準 -1 秒" @click="calibrateAnchor(-1)">−1s</button>
      <button type="button" class="btn btn-sm" title="校準 +1 秒" @click="calibrateAnchor(1)">＋1s</button>
      <span class="anchor-ok"><span class="anchor-ok-mark">✓ 已對齊</span><span class="game-clock">{{ clock }}</span></span>
    </template>
    <span v-else class="anchor-hint">尚未對齊：時間以 +秒數 顯示</span>
  </div>
</template>

<style scoped>
.ok { border-color: var(--success); color: var(--success); }
.fail { border-color: var(--danger); color: var(--danger); }
.anchor-label { font-size: 13.5px; font-weight: 650; white-space: nowrap; }
.anchor-label small { font-size: 12px; font-weight: 500; color: var(--text-muted); }
.anchor-bad { font-size: 12.5px; color: var(--danger); white-space: nowrap; }
.anchor-hint { font-size: 12.5px; color: var(--text-muted); white-space: nowrap; }
.anchor-ok { display: inline-flex; align-items: center; gap: 6px; }
.anchor-ok-mark { font-size: 12.5px; font-weight: 650; color: var(--success); white-space: nowrap; }
</style>
