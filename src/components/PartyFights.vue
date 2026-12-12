<script setup lang="ts">
import { computed, ref } from 'vue'
import { partyEntries, type FlagId, type PartyEntry } from '../party/roster'
import { partyFights, fightIssues, type PartyBoss } from '../party/fights'

const props = defineProps<{ boss: PartyBoss }>()

const byId = computed(() => new Map(partyEntries.value.map((e) => [e.id, e])))
// 名單上刪掉的角色，隊伍裡的 id 就找不到了，畫面上直接略過
const fights = computed(() =>
  partyFights.value[props.boss.id].map((ids) =>
    ids.map((id) => byId.value.get(id)).filter((e): e is PartyEntry => e != null),
  ),
)
const issuesOf = computed(() => fights.value.map((members) => fightIssues(props.boss, members)))
const eligible = computed(() => partyEntries.value.filter((e) => e.flags[props.boss.fightFlag]))
const placed = computed(() => new Set(fights.value.flat().map((e) => e.id)))
const unplaced = computed(() => eligible.value.filter((e) => !placed.value.has(e.id)))

// 標題旁的摘要：排好了沒、哪裡還有問題，不必一隊一隊看
const badCount = computed(() => issuesOf.value.filter((i) => i.length).length)
const summary = computed(() => {
  const parts = [`${fights.value.length} 隊`]
  parts.push(badCount.value ? `${badCount.value} 隊有問題` : '全部符合')
  if (unplaced.value.length) parts.push(`還有 ${unplaced.value.length} 隻沒排`)
  return parts.join(' · ')
})

const label = (e: PartyEntry) => `${e.person}-${e.character}`
// 每種需求一個顏色，掃一眼就找得到誰是護盾、誰能魔消
const ROLE_CLASS: Partial<Record<FlagId, string>> = {
  'arkarium-shield': 'role-shield',
  'pink-bean-dispel': 'role-dispel',
  'pink-bean-ranged': 'role-ranged',
}
/** 這個角色在這隻王能補上哪些需求 */
const roles = (e: PartyEntry) => props.boss.needs.filter((n) => e.flags[n.flag])

function setFights(next: string[][]) {
  partyFights.value = { ...partyFights.value, [props.boss.id]: next }
}
/**
 * 把角色移到第 to 隊、插在 before 那個角色前面（沒給就排最後）；to 是 null 就是放回「還沒排」。
 * 同一隊裡拖也走這裡，就是調順序。一個角色在一隻王只會在一隊
 */
function moveTo(id: string, to: number | null, before?: string) {
  setFights(
    partyFights.value[props.boss.id].map((ids, idx) => {
      const rest = ids.filter((x) => x !== id)
      if (idx !== to) return rest
      const at = before ? rest.indexOf(before) : -1
      return at < 0 ? [...rest, id] : [...rest.slice(0, at), id, ...rest.slice(at)]
    }),
  )
}
function addFight() {
  setFights([...partyFights.value[props.boss.id], []])
}
function removeFight(i: number) {
  setFights(partyFights.value[props.boss.id].filter((_, idx) => idx !== i))
}

// ---- 拖拉 ----
// 拖的是誰記在這裡，不靠 dataTransfer（jsdom 沒有）。每隻王各自一份，
// 阿卡的角色拖到皮卡那邊放不下去
const dragging = ref<PartyEntry | null>(null)
/** 懸在哪一隊上（null 是「還沒排」那區；undefined 是沒有懸在任何地方） */
const over = ref<number | null | undefined>(undefined)
/** 懸在哪個成員身上：放下去會插在他前面；null 是懸在隊伍空白處，排最後 */
const overBefore = ref<string | null>(null)

/** 同人員的角色不能在同一隊：這隊已經有他的別的角色就放不進去 */
function blocked(i: number, e: PartyEntry): boolean {
  return fights.value[i].some((m) => m.personId === e.personId && m.id !== e.id)
}
function start(e: PartyEntry, ev: DragEvent) {
  dragging.value = e
  ev.dataTransfer?.setData('text/plain', label(e))
}
function enter(i: number | null, ev: DragEvent, before: string | null = null) {
  const e = dragging.value
  if (!e) return
  over.value = i
  overBefore.value = before
  if (i != null && blocked(i, e)) return // 不 preventDefault，游標就是「不能放」
  ev.preventDefault()
}
function end() {
  dragging.value = null
  over.value = undefined
  overBefore.value = null
}
function drop(i: number | null, before?: string) {
  const e = dragging.value
  end()
  if (!e || (i != null && blocked(i, e))) return
  moveTo(e.id, i, before)
}
/** 放下去會插在 m 前面：畫一條插入線。拖的就是他自己時不畫，放下去位置也不變 */
const insertsBefore = (i: number, m: PartyEntry) =>
  dragging.value != null && dragging.value.id !== m.id && over.value === i && overBefore.value === m.id &&
  !blocked(i, dragging.value)
const dropClass = (i: number | null) => {
  if (!dragging.value || over.value !== i) return ''
  return i != null && blocked(i, dragging.value) ? 'drop-deny' : 'drop-ok'
}
</script>

<template>
  <div class="card boss-card">
    <div class="boss-head">
      <h3>{{ boss.name }}</h3>
      <span class="summary" :class="badCount ? 'summary-bad' : 'summary-ok'">{{ summary }}</span>
    </div>

    <!-- 還沒排的角色：從這裡拖進下面的隊伍，拖回來就是移出 -->
    <div class="pool" :class="dropClass(null)" @dragover="enter(null, $event)" @drop.prevent="drop(null)">
      <span class="pool-label">還沒排</span>
      <span v-for="e in unplaced" :key="e.id" class="chip-member" draggable="true"
        @dragstart="start(e, $event)" @dragend="end">
        <b class="who">{{ e.person }}</b><span class="job">{{ e.character }}</span>
        <span v-for="r in roles(e)" :key="r.flag" class="role" :class="ROLE_CLASS[r.flag]">{{ r.label }}</span>
      </span>
      <span v-if="!unplaced.length" class="pool-empty">都排好了</span>
    </div>

    <div class="fights">
      <div v-for="(members, i) in fights" :key="i" class="fight"
        :class="[issuesOf[i].length ? 'fight-bad' : 'fight-ok', dropClass(i)]"
        @dragover="enter(i, $event)" @drop.prevent="drop(i)">
        <div class="fight-head">
          <strong class="fight-no">第 {{ i + 1 }} 隊</strong>
          <span class="count">{{ members.length }}{{ boss.maxSize ? ` / ${boss.maxSize}` : '' }} 人</span>
          <div class="spacer" />
          <button v-if="fights.length > 1" type="button" class="remove-fight" :title="`移除第 ${i + 1} 隊`"
            @click="removeFight(i)">✕</button>
        </div>
        <div class="status">
          <span v-for="issue in issuesOf[i]" :key="issue" class="issue">{{ issue }}</span>
          <span v-if="!issuesOf[i].length" class="ok">✓ 符合</span>
        </div>
        <ul class="members">
          <!-- 拖到成員身上就插在他前面；.stop 讓外層隊伍不要再把它當成「排最後」 -->
          <li v-for="m in members" :key="m.id" class="chip-member member" draggable="true"
            :class="{ 'insert-before': insertsBefore(i, m), 'is-dragging': dragging?.id === m.id }"
            @dragstart="start(m, $event)" @dragend="end"
            @dragover.stop="enter(i, $event, m.id)" @drop.stop.prevent="drop(i, m.id)">
            <b class="who">{{ m.person }}</b><span class="job">{{ m.character }}</span>
            <span v-for="r in roles(m)" :key="r.flag" class="role" :class="ROLE_CLASS[r.flag]">{{ r.label }}</span>
            <button type="button" class="member-x" :title="`移出 ${label(m)}`" @click="moveTo(m.id, null)">✕</button>
          </li>
          <li v-if="!members.length" class="drop-hint">把角色拖到這裡</li>
        </ul>
      </div>
      <!-- 接在最後一隊後面：要多開一隊時，眼睛本來就停在這裡 -->
      <button type="button" class="add-fight" @click="addFight">＋ 新增一隊</button>
    </div>
  </div>
</template>

<style scoped>
.boss-head { display: flex; align-items: baseline; gap: 12px; margin-bottom: 12px; }
.boss-head h3 { margin: 0; font-size: 18px; font-weight: 700; }
.summary { font-size: 13px; font-weight: 600; }
.summary-ok { color: var(--success); }
.summary-bad { color: var(--danger); }

.pool {
  display: flex; flex-wrap: wrap; gap: 6px; align-items: center;
  padding: 8px 10px; margin-bottom: 12px; min-height: 44px;
  border: 1px dashed var(--border); border-radius: var(--radius-sm); background: var(--surface-2);
}
.pool-label { font-size: 12px; font-weight: 650; color: var(--text-muted); margin-right: 4px; }
.pool-empty { font-size: 13px; color: var(--success); font-weight: 600; }

.fights { display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 12px; }
/* 狀態用頂端一條色帶表示，不用整圈粗框搶走成員的注意力 */
.fight {
  position: relative; background: var(--surface);
  border: 1px solid var(--border); border-top: 4px solid var(--border);
  border-radius: var(--radius-sm); padding: 10px 12px 12px; min-height: 110px;
  box-shadow: var(--shadow-sm); transition: box-shadow .12s, background .12s;
}
.fight-ok { border-top-color: var(--success); }
.fight-bad { border-top-color: var(--danger); }
/* 拖到上面時：放得下是藍框，同一人已在這隊放不下是紅底 */
.drop-ok { box-shadow: 0 0 0 3px var(--primary); }
.drop-deny { box-shadow: 0 0 0 3px var(--danger); background: var(--danger-soft); }
.fight-head { display: flex; align-items: center; gap: 8px; }
.fight-head .spacer { flex: 1; }
.fight-no { font-size: 15px; }
.count { font-size: 12px; color: var(--text-muted); font-variant-numeric: tabular-nums; }
.remove-fight {
  border: none; background: none; cursor: pointer; color: var(--text-muted); opacity: .45;
  font-size: 13px; padding: 2px 6px; border-radius: 6px;
}
.fight:hover .remove-fight { opacity: 1; }
.remove-fight:hover { color: var(--danger); background: var(--danger-soft); }
.status { display: flex; flex-wrap: wrap; gap: 4px; margin: 4px 0 10px; min-height: 20px; }
.issue { font-size: 12px; font-weight: 650; color: var(--danger); background: var(--danger-soft); padding: 1px 8px; border-radius: 999px; }
.ok { font-size: 12px; font-weight: 650; color: var(--success); }

.members { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 5px; }
.chip-member {
  display: inline-flex; align-items: center; gap: 6px; font-size: 14px;
  padding: 4px 10px; border: 1px solid var(--border); border-radius: 999px; background: var(--surface);
  cursor: grab; user-select: none; transition: border-color .12s, box-shadow .12s;
}
.chip-member:hover { border-color: var(--primary); box-shadow: var(--shadow-sm); }
.chip-member:active { cursor: grabbing; }
.member { display: flex; border-radius: var(--radius-sm); padding: 6px 10px; position: relative; }
/* 插入線畫在成員上緣、落在兩張卡的間隙中間 */
.member.insert-before::before {
  content: ''; position: absolute; left: 4px; right: 4px; top: -4px; height: 3px;
  border-radius: 2px; background: var(--primary);
}
.member.is-dragging { opacity: .4; }
.who { font-weight: 700; }
.job { color: var(--text-muted); }
.role { font-size: 11px; font-weight: 700; padding: 1px 7px; border-radius: 999px; }
.role-shield { color: #b45309; background: #fef3c7; }
.role-dispel { color: #7c3aed; background: #ede9fe; }
.role-ranged { color: #0f766e; background: #ccfbf1; }
.member-x { margin-left: auto; border: none; background: none; color: var(--text-muted); cursor: pointer; opacity: .5; }
.member:hover .member-x { opacity: 1; }
.member-x:hover { color: var(--danger); }
.drop-hint {
  font-size: 13px; color: var(--text-muted); text-align: center;
  padding: 14px 0; border: 1px dashed var(--border); border-radius: var(--radius-sm);
}

.add-fight {
  min-height: 110px; border: 1px dashed var(--border); border-radius: var(--radius-sm);
  background: none; color: var(--text-muted); font-size: 14px; font-weight: 600; cursor: pointer;
}
.add-fight:hover { color: var(--primary-hover); border-color: var(--primary); background: var(--primary-soft); }
</style>
