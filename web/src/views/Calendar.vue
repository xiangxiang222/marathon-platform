<template>
  <main class="calendar">
    <header class="topbar">
      <router-link to="/" aria-label="返回">‹</router-link>
      <h1>赛事日历</h1>
      <span></span>
    </header>
    <div class="almanac">
    <section class="calendar-board" aria-label="月度赛事日历">
    <div class="month">
      <div class="month-heading"><span>{{ year }} 年</span><b>{{ month }}<small>月</small></b></div>
      <div class="month-tools">
        <span v-if="ready && !loadError">本月 {{ races.length }} 场</span>
        <button type="button" aria-label="上个月" @click="shift(-1)">‹</button>
        <button type="button" aria-label="下个月" @click="shift(1)">›</button>
      </div>
    </div>
    <div v-if="loadError" class="load-error" role="alert"><span>{{ loadError }}</span><button type="button" @click="load">重试</button></div>
    <p v-else-if="!ready" class="none">正在加载赛事…</p>
    <div class="week">
      <span v-for="name in weeks" :key="name" :class="{ end: name === '日' || name === '六' }">{{ name }}</span>
    </div>
    <div class="grid">
      <button
        v-for="cell in cells"
        :key="cell.date"
        type="button"
        class="cell"
        :class="{ out: !cell.inMonth, today: cell.today, picked: cell.date === picked }"
        :disabled="!cell.inMonth"
        :aria-pressed="cell.date === picked"
        :aria-label="cell.date + (cell.count ? ' ' + cell.count + '场赛事' : '')"
        @click="picked = cell.date"
      >
        <span class="num">{{ cell.today ? "今" : cell.day }}</span>
        <span class="lunar">{{ cell.lunar }}</span>
        <span class="count">{{ cell.count ? cell.count + '场' : '' }}</span>
      </button>
    </div>
    </section>
    <div class="almanac-day">
    <button v-if="ready && dayRaces.length" class="poster-btn" type="button" @click="openPoster">
      <span class="poster-day">{{ dayNum }}</span>
      <span class="poster-copy">
        <b>生成当天长图</b>
        <small>{{ weekday }} · {{ dayRaces.length }} 场</small>
      </span>
      <span class="poster-go" aria-hidden="true">›</span>
    </button>
    <section class="day-races">
      <h2>{{ pickedTitle }}</h2>
      <div v-for="race in dayRaces" :key="race.id" class="calendar-race-row"><router-link class="race" :to="'/races/' + race.id">
        <b>{{ race.name }}</b>
        <span>{{ race.city }}{{ race.distanceLabels.length ? " · " + race.distanceLabels.join(" / ") : "" }}</span>
        <em>{{ race.regStatus }}</em>
        <small v-if="race.myStatus" class="my-status">我的状态 · {{ race.myStatus }}</small>
      </router-link><FollowRaceButton :race-id="race.id" :race-name="race.name" :following="!!race.following" @change="value => race.following = value" /></div>
      <p v-if="ready && !loadError && !dayRaces.length" class="none">这一天没有赛事</p>
    </section>
    </div>
    </div>
    <dialog ref="posterDialog" class="poster-layer" aria-label="同跑赛事日历长图" @close="posterUrl = ''">
      <div class="poster-scroll" @click.self="posterDialog.close()">
        <img v-if="posterUrl" :src="posterUrl" :alt="picked + ' 同跑赛事日历长图'" />
      </div>
      <div class="poster-actions">
        <button type="button" autofocus @click="posterDialog.close()">关闭</button>
        <a v-if="posterUrl" :href="posterUrl" :download="'同跑赛历-' + picked + '.png'">保存长图</a>
      </div>
    </dialog>
  </main>
</template>

<script setup>
import { computed, onMounted, ref } from "vue";
import { api } from "../api";
import { lunarLabel } from "../lunar";
import { renderDayPoster } from "../day-poster";
import FollowRaceButton from '../components/FollowRaceButton.vue';

const weeks = ["日", "一", "二", "三", "四", "五", "六"];
const today = cstParts();
const year = ref(today.y);
const month = ref(today.m);
const picked = ref(iso(today));
const races = ref([]);
const ready = ref(false);
const loadError = ref("");
let loadSeq = 0;
const posterUrl = ref("");
const posterDialog = ref(null);

const cells = computed(() => {
  const first = new Date(Date.UTC(year.value, month.value - 1, 1));
  const start = new Date(first);
  start.setUTCDate(1 - first.getUTCDay());
  const counts = {};
  for (const race of races.value) counts[race.raceDate] = (counts[race.raceDate] || 0) + 1;
  const todayIso = iso(cstParts());
  const rows = [];
  for (let i = 0; i < 42; i += 1) {
    const cur = new Date(start);
    cur.setUTCDate(start.getUTCDate() + i);
    const y = cur.getUTCFullYear();
    const m = cur.getUTCMonth() + 1;
    const d = cur.getUTCDate();
    const date = iso({ y, m, d });
    const inMonth = y === year.value && m === month.value;
    rows.push({
      date,
      day: d,
      inMonth,
      today: date === todayIso,
      lunar: lunarLabel(y, m, d),
      count: inMonth ? counts[date] || 0 : 0
    });
  }
  return rows;
});

const dayRaces = computed(() => races.value.filter((race) => race.raceDate === picked.value));
const dayNum = computed(() => String(Number(picked.value.slice(8))));
const weekday = computed(() => ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"][new Date(picked.value + "T00:00:00Z").getUTCDay()]);
const pickedTitle = computed(() => {
  const [, m, d] = picked.value.split("-");
  const count = dayRaces.value.length;
  return Number(m) + "月" + Number(d) + "日" + (ready.value ? " · " + count + "场" : "");
});

function cstParts(date = new Date()) {
  const shifted = new Date(date.getTime() + 8 * 3600 * 1000);
  return { y: shifted.getUTCFullYear(), m: shifted.getUTCMonth() + 1, d: shifted.getUTCDate() };
}

function iso(parts) {
  return parts.y + "-" + String(parts.m).padStart(2, "0") + "-" + String(parts.d).padStart(2, "0");
}

function monthKey() {
  return year.value + "-" + String(month.value).padStart(2, "0");
}

async function load() {
  const key = monthKey();
  const seq = ++loadSeq;
  ready.value = false;
  loadError.value = "";
  try {
    const data = await api("/races?scope=public&status=all&month=" + key);
    if (seq !== loadSeq || key !== monthKey()) return;
    races.value = data.races || [];
    ready.value = true;
  } catch (err) {
    if (seq !== loadSeq) return;
    loadError.value = err.message || "赛事加载失败";
  }
}

function pickedParts() {
  const [y, m, d] = picked.value.split("-").map(Number);
  return { y, m, d };
}

function openPoster() {
  if (!dayRaces.value.length) return;
  const parts = pickedParts();
  const canvas = document.createElement("canvas");
  renderDayPoster(canvas, {
    date: picked.value,
    lunar: lunarLabel(parts.y, parts.m, parts.d),
    races: dayRaces.value
  });
  posterUrl.value = canvas.toDataURL("image/png");
  posterDialog.value.showModal();
  posterDialog.value.querySelector(".poster-scroll").scrollTop = 0;
}

function shift(delta) {
  const next = new Date(Date.UTC(year.value, month.value - 1 + delta, 1));
  year.value = next.getUTCFullYear();
  month.value = next.getUTCMonth() + 1;
  const now = cstParts();
  picked.value = now.y === year.value && now.m === month.value ? iso(now) : iso({ y: year.value, m: month.value, d: 1 });
  load();
}

onMounted(load);
</script>

<style scoped>
:global(.stage:has(> .calendar)) {width:min(100%,1040px);padding-bottom:0}
.calendar {min-height:100vh;padding-bottom:32px;background:var(--guide-paper);color:var(--guide-ink)}
.calendar .topbar {border-bottom:1px solid var(--guide-line);background:var(--card);color:var(--guide-ink)}
.calendar .topbar h1 {font:650 18px/1.3 var(--guide-serif)}
.almanac {padding:18px clamp(14px,3.6vw,32px)}
.calendar-board {min-width:0;align-self:start;padding:clamp(10px,2vw,24px);border-radius:22px;background:var(--card)}
.month {display:flex;align-items:center;justify-content:space-between;gap:10px;padding:13px 2px 14px}
.month-heading {display:flex;align-items:baseline;gap:10px}
.month-heading>span {order:2;color:var(--guide-muted);font:500 15px var(--font)}
.month-heading b {color:var(--accent);font:600 52px/.98 var(--font);letter-spacing:-.065em}
.month-heading small {margin-left:4px;font:650 22px/1 var(--guide-serif)}
.month-tools {display:flex;align-items:center}
.month-tools>span {margin-right:7px;color:var(--guide-muted);font-size:12px}
.month-tools button {width:40px;min-height:44px;font:400 29px/1 var(--font)}
.week,.grid {display:grid;gap:0;padding:0;grid-template-columns:repeat(7,minmax(0,1fr))}
.week {padding:8px 0;color:var(--guide-muted);font-size:12px;text-align:center}
.week .end {color:var(--guide-copper)}
.cell {display:flex;flex-direction:column;align-items:center;justify-content:flex-start;gap:0;min-width:0;min-height:61px;padding:5px 0 2px;border:0;border-radius:12px;color:var(--guide-ink)}
.cell:not(:disabled):hover {background:var(--guide-tint)}
.num {font:600 20px/1.14 var(--font)}.lunar,.count {font-size:12px;line-height:1.4;white-space:nowrap}.lunar {color:var(--guide-muted)}.count {color:var(--guide-copper);font-weight:650}
.out .num,.out .lunar {color:#827b89}.today .num {color:var(--guide-copper)}
.cell.picked,.cell.picked:hover {background:var(--accent)}.cell.picked :is(.num,.lunar,.count) {color:#fff}
.almanac-day {min-width:0;margin-top:22px}
.day-races {padding:18px;border-radius:18px;background:var(--card)}.day-races h2 {margin:0;padding:2px 0 14px;border-bottom:1px solid var(--line);font:650 24px/1.3 var(--guide-serif)}
.calendar-race-row {display:flex;align-items:center;min-width:0;gap:8px;border-bottom:1px solid var(--guide-line)}
.race {flex:1;display:block;min-width:0;padding:14px 0}.race b {display:block;font:650 17px/1.45 var(--guide-serif)}.race span,.race em,.my-status {display:block;margin-top:4px;color:var(--guide-muted);font-size:12px;font-style:normal}.race em {color:var(--guide-copper)}
.poster-btn {display:flex;align-items:center;gap:12px;width:100%;padding:12px 14px;margin:0 0 16px;border-radius:14px;background:var(--accent-soft);text-align:left}
.poster-day {min-width:36px;font:600 30px/1 var(--font)}.poster-copy {flex:1}.poster-copy b,.poster-copy small {display:block}.poster-copy small,.none {color:var(--guide-muted)}.poster-go {font-size:22px}
.none,.load-error {padding:16px 0;font-size:14px}.load-error button {min-height:44px;padding:0 8px;color:var(--guide-copper)}
.poster-layer {position:fixed;inset:0;width:100%;max-width:none;height:100%;max-height:none;margin:0;padding:0;border:0;background:#281e34;color:white}
.poster-layer[open] {display:flex;flex-direction:column}
.poster-scroll {flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;padding:16px 16px 8px}
.poster-scroll img {display:block;width:min(100%,570px);height:auto;margin:auto}
.poster-actions {display:flex;justify-content:center;gap:12px;padding:10px 16px calc(10px + env(safe-area-inset-bottom,0px))}
.poster-actions button,.poster-actions a {display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:0 24px;border:1px solid #918699;border-radius:24px;color:white;font:600 15px var(--font);text-decoration:none}
.poster-actions a {border-color:transparent;background:#f1e7fa;color:#392746}
@media(min-width:760px){
  .almanac {display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);gap:30px;padding-top:32px}
  .almanac-day {margin:0;align-self:start}
  .cell {min-height:76px}.num {font-size:23px}.month {padding-top:18px;padding-bottom:20px}
}
</style>
