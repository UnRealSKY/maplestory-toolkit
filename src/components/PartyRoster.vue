<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { FLAGS, emptyFlags, partyRoster, restoreDefaultRoster, type FlagId, type PartyCharacter, type PartyPerson } from '../party/roster'
import { PARTY_BOSSES, reseedFights } from '../party/fights'
import PartyFights from './PartyFights.vue'

const newCharacter = (): PartyCharacter => ({ id: crypto.randomUUID(), character: '', flags: emptyFlags() })

function addPerson() {
  partyRoster.value = [...partyRoster.value, { id: crypto.randomUUID(), name: '', characters: [newCharacter()] }]
}
function removePerson(p: PartyPerson) {
  if (p.characters.length && !window.confirm(`移除「${p.name || '未命名'}」和他的 ${p.characters.length} 隻角色？`)) return
  partyRoster.value = partyRoster.value.filter((x) => x.id !== p.id)
}
function addCharacter(p: PartyPerson) {
  p.characters = [...p.characters, newCharacter()]
}
function removeCharacter(p: PartyPerson, c: PartyCharacter) {
  p.characters = p.characters.filter((x) => x.id !== c.id)
}
function toggle(c: PartyCharacter, flag: FlagId) {
  c.flags = { ...c.flags, [flag]: !c.flags[flag] }
}
// 表頭跟著整頁捲動黏在最上面，但網站標題列也黏在那裡——要貼在它下緣。
// 它的高度窄螢幕會變（導覽換到第二列），所以量實際高度，不寫死
const stickyTop = ref(0)
let appbarObserver: ResizeObserver | undefined
onMounted(() => {
  const appbar = document.querySelector<HTMLElement>('.appbar')
  if (!appbar || typeof ResizeObserver === 'undefined') return
  appbarObserver = new ResizeObserver(() => (stickyTop.value = appbar.offsetHeight))
  appbarObserver.observe(appbar)
})
onBeforeUnmount(() => appbarObserver?.disconnect())

/** 沒有角色的人也要佔一列，才看得到他、才有地方按「＋ 角色」 */
const rowsOf = (p: PartyPerson): Array<PartyCharacter | null> => (p.characters.length ? p.characters : [null])

// 表頭上層：照 FLAGS 的順序把同一隻王的欄位併成一格
const flagGroups = computed(() => {
  const out: Array<{ boss: string; span: number }> = []
  for (const f of FLAGS) {
    const last = out[out.length - 1]
    if (last?.boss === f.boss) last.span++
    else out.push({ boss: f.boss, span: 1 })
  }
  return out
})
/** 每隻王的第一欄畫左邊線，兩隻王之間分得開 */
const groupStart = (i: number) => i === 0 || FLAGS[i - 1].boss !== FLAGS[i].boss

function reseed() {
  if (!window.confirm('照目前名單重新開隊？阿卡每個能開護盾的、皮卡每個能魔消的各開一隊，現在排的會全部丟掉')) return
  reseedFights()
}
function restore() {
  if (!window.confirm('還原成預設名單？目前的修改會全部蓋掉（無法復原）')) return
  restoreDefaultRoster()
}
</script>

<template>
  <section>
    <!-- 頁標題是外面 BOSS 工具箱的；這裡只留這個工具自己的動作 -->
    <div class="party-head">
      <div class="spacer" />
      <button type="button" class="btn btn-sm" @click="reseed">重新開隊</button>
    </div>

    <PartyFights v-for="b in PARTY_BOSSES" :key="b.id" :boss="b" />

    <div class="card">
      <div class="section-head">
        <h3>人員與角色</h3>
        <span class="count">{{ partyRoster.length }} 人</span>
        <div class="spacer" />
        <button type="button" class="btn btn-sm btn-ghost" @click="restore">還原預設</button>
        <button type="button" class="btn btn-sm" @click="addPerson">＋ 新增人</button>
      </div>
      <p v-if="!partyRoster.length" class="muted">名單是空的，按「＋ 新增人」開始。</p>
      <!-- 人多往下捲時表頭還看得到：每一欄是什麼不用捲回去看 -->
      <table v-else class="roster" :style="{ '--sticky-top': `${stickyTop}px` }">
          <thead>
            <tr>
              <th rowspan="2" class="col-person">人</th>
              <th rowspan="2" class="col-character">角色</th>
              <th v-for="g in flagGroups" :key="g.boss" :colspan="g.span" class="group">{{ g.boss }}</th>
              <th rowspan="2"></th>
            </tr>
            <tr>
              <th v-for="(f, i) in FLAGS" :key="f.id" class="flag" :class="{ 'group-start': groupStart(i) }"
                :title="f.hint">{{ f.label }}</th>
            </tr>
          </thead>
          <!-- 一個人一組：人名只出現一次，底下列出他的角色 -->
          <tbody v-for="p in partyRoster" :key="p.id" class="person-group">
            <tr v-for="(c, j) in rowsOf(p)" :key="c?.id ?? 'none'">
              <td v-if="j === 0" :rowspan="rowsOf(p).length" class="person-cell">
                <input v-model="p.name" class="cell-name" placeholder="人" />
                <div class="person-actions">
                  <button type="button" class="btn btn-sm btn-ghost" @click="addCharacter(p)">＋ 角色</button>
                  <button type="button" class="btn btn-sm btn-ghost remove-person" @click="removePerson(p)">移除這個人</button>
                </div>
              </td>
              <template v-if="c">
                <td><input v-model="c.character" class="cell-name" placeholder="角色" /></td>
                <td v-for="(f, i) in FLAGS" :key="f.id" class="flag" :class="{ 'group-start': groupStart(i), on: c.flags[f.id] }">
                  <!-- 整格都是點擊範圍，不用瞄準那個小方塊 -->
                  <label class="flag-hit" :title="f.hint">
                    <input type="checkbox" :checked="c.flags[f.id]" :aria-label="`${p.name}-${c.character} ${f.boss}${f.label}`"
                      @change="toggle(c, f.id)" />
                  </label>
                </td>
                <td><button type="button" class="btn btn-icon btn-danger" title="移除這隻角色" @click="removeCharacter(p, c)">✕</button></td>
              </template>
              <td v-else :colspan="FLAGS.length + 2" class="muted">還沒有角色</td>
            </tr>
          </tbody>
      </table>
    </div>
  </section>
</template>

<style scoped>
.party-head { display: flex; align-items: center; margin-bottom: 10px; }
.party-head .spacer { flex: 1; }
/* thead 整塊黏在標題列下緣；底色要實心，不然底下捲過去的列會透出來。
   外面不能包 overflow 容器——包了就只會黏在那個容器裡，跟著整頁捲動時不會停住 */
.app .roster thead { position: sticky; top: var(--sticky-top, 0); z-index: 2; }
.app .roster thead th { background: var(--surface); padding-top: 8px; }
.app .roster thead th.group { text-align: center; font-size: 13px; color: var(--text); border-bottom: none; padding-bottom: 0; }
.app .roster thead tr:first-child th.group { border-left: 2px solid var(--border); }
.app .roster thead th.flag { text-align: center; cursor: help; padding: 4px 6px 7px !important; }
.app .roster .group-start { border-left: 2px solid var(--border); }
.col-person { width: 190px; }
.col-character { width: 150px; }

.flag { text-align: center; padding: 0 !important; }
.flag.on { background: var(--primary-soft); }
.flag-hit { display: flex; align-items: center; justify-content: center; min-height: 40px; cursor: pointer; }
.flag-hit input { width: 16px; height: 16px; cursor: pointer; }
.cell-name { width: 100%; min-width: 72px; }

/* 人與人之間用粗一點的線分組；人名格靠上，不跟著角色數置中 */
.app .person-group td { border-bottom: none; }
.app .person-group tr:last-child td, .app .person-group .person-cell { border-bottom: 2px solid var(--border); }
.app .person-group tr:hover { background: none; }
.person-cell { vertical-align: top; }
.person-actions { display: flex; gap: 2px; margin-top: 4px; }
.person-actions .btn { padding: 2px 6px; font-size: 12px; }
.remove-person { color: var(--text-muted); }
.remove-person:hover { color: var(--danger); }
</style>
