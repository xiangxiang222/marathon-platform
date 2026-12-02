<template>
  <section v-if="active" class="result-figure">
    <header><div><small>{{ range }} · {{ active.timing }}</small><h2>历届名次对照</h2></div>
      <div class="gender" role="group" aria-label="比较组别">
        <button v-for="g in genders" :key="g" :aria-pressed="active.gender === g" @click="change('gender', g)">{{ g }}</button>
      </div>
    </header>
    <div class="filters">
      <label v-for="filter in filters" :key="filter.key">{{ filter.title }}
        <select :aria-label="filter.title" :value="active[filter.key]" @change="change(filter.key,$event.target.value)">
          <option v-for="value in filter.options" :key="value" :value="value">{{ formatOption(filter.key,value) }}</option>
        </select>
      </label>
    </div>
    <template v-if="active.timing!=='未注明'">
    <div class="axis" aria-hidden="true"><span>届次</span><div><span>{{ active.from }}</span><span>{{ active.to }}</span></div><span>时:分:秒</span></div>
    <div v-for="year in axisYears" :key="year">
      <button v-if="points.has(year)" class="point-row" :class="{ women:active.gender==='女子' }" @click="pick(points.get(year))"
        :aria-label="year+'年 '+points.get(year).athlete+' '+points.get(year).time+' 查看成绩与出处'">
        <span>{{ year }}</span><i class="track"><i :style="{left:points.get(year).position+'%'}"></i></i><b>{{ points.get(year).time }}</b>
      </button>
      <div v-else class="point-row missing"><span>{{ year }}</span><i></i><span>未收录</span></div>
    </div>
    <p class="legend">{{ active.project }} · {{ active.scope }} · {{ active.gender }}第{{ active.rank }}名。点越靠左，用时越短。</p>
    <button class="best" @click="pick(best)"><span>已收录样本最快<strong>{{ best.athlete }}</strong></span><span><b>{{ best.time }}</b><small>{{ best.year }} 年 ↗</small></span></button>
    </template>
    <div v-if="unclocked" class="unknown-list"><h3>计时口径未注明的历届名次</h3>
      <p class="legend">{{ unclocked.project }} · {{ unclocked.scope }} · {{ unclocked.gender }}第{{ unclocked.rank }}名</p>
      <button v-for="row in unclocked.rows" :key="row.year" @click="pick(row,unclocked)"><span>{{ row.year }}</span><span>{{ row.athlete }}</span><b>{{ row.time }} ↗</b></button>
    </div>
  </section>
</template>
<script setup>
import { computed, ref } from 'vue';
import { crossYearSeries } from '../../../miniprogram/pages/race-archive/journal.js';

const props = defineProps({ editions: { type:Array, required:true } });
const emit = defineEmits(['read']);
const allSeries = computed(() => crossYearSeries(props.editions,true));
const series=computed(()=>{const timed=allSeries.value.filter(s=>s.timing!=='未注明');return timed.length?timed:allSeries.value;});
const selected = ref('');
const active = computed(() => series.value.find(s => s.key === selected.value) ||
  series.value.find(s => s.project === '全马' && s.gender === '男子' && s.scope === '公开组' && s.rank === 1) || series.value[0]);
const dimensions = ['project','scope','rank','timing','gender'];
const genders = computed(() => options('gender'));
const filters = computed(() => [
  ['project','距离'],['scope','排名'],['rank','名次'],['timing','计时']
].map(([key,title])=>({key,title,options:options(key)})));
function options(key) {
  const available = key==='project' ? series.value : series.value.filter(s=>s.project===active.value.project);
  return [...new Set(available.map(s=>s[key]))].sort((a,b)=> key==='rank'?a-b:0);
}
function formatOption(key,value){return key==='rank'?'第'+value+'名':value;}
function change(key,value) {
  const available = series.value.filter(s=>String(s[key])===String(value) && (key==='project'||s.project===active.value.project));
  const score = s => dimensions.reduce((sum,dim,i)=>sum+(s[dim]===active.value[dim]?2**(5-i):0),0);
  if (available.length) selected.value = available.sort((a,b)=>score(b)-score(a))[0].key;
}
const axisYears = computed(()=>{
  const years=props.editions.map(e=>Number(e.year)).filter(y=>Number.isInteger(y)&&y>=1900&&y<2200);
  if (!years.length) return [];
  return Array.from({length:Math.max(...years)-Math.min(...years)+1},(_,i)=>String(Math.min(...years)+i));
});
const range = computed(()=>axisYears.value[0]+'—'+axisYears.value.at(-1)+' 年');
const points=computed(()=>new Map(active.value?.rows.map(r=>[String(r.year),r])));
const best=computed(()=>active.value.rows.reduce((a,b)=>a.seconds<=b.seconds?a:b));
const unclocked=computed(()=>allSeries.value.find(s=>s.timing==='未注明' && ['scope','gender','rank','project'].every(k=>s[k]===active.value?.[k])));
function pick(point, group=active.value) {
  emit('read',{title:point.athlete, tag:group.project,
    body:group.scope+' · '+group.gender+'第'+group.rank+'名\n'+point.time+'（计时口径 '+group.timing+'）',
    sourceIds:point.sourceIds,editionYear:point.year});
}
</script>
<style scoped>
.result-figure{margin:0 0 36px;padding:clamp(18px,3.8vw,40px);background:color-mix(in srgb,var(--theme-secondary) 12%,#fff);border:1px solid var(--rule);border-radius:18px}
.result-figure header,.best{display:flex;justify-content:space-between;align-items:center;gap:12px}.result-figure h2{margin:5px 0 0;font:600 clamp(22px,3vw,36px)/1.3 var(--serif)}.result-figure small,.filters label,.axis,.legend{font-size:12px;color:#465352}
.gender{display:flex;padding:3px;background:#ffffffc4;border-radius:999px}.gender button{background:transparent;min-height:44px;padding:0 12px;color:#4b5957}.gender button[aria-pressed=true]{border-radius:999px;background:var(--guide-copper);color:#fff;font-weight:650}
.filters{display:flex;flex-wrap:wrap;gap:6px 16px;margin:18px 0}.filters label{display:flex;align-items:center;gap:4px}.filters select{background:transparent;color:var(--ink);border:1px solid var(--rule);border-radius:10px;padding:0 4px;min-height:44px;font-size:14px}
.point-row,.axis{display:grid;width:100%;grid-template-columns:46px minmax(40px,1fr) 72px;gap:14px;align-items:center;text-align:left}.axis div{display:flex;justify-content:space-between}.axis>span:last-child,.point-row b,.missing span:last-child{text-align:right}.point-row{padding:6px 0;min-height:44px;background:none;font-size:14px;font-variant-numeric:tabular-nums}.track{position:relative;display:block;height:1px;background:#a8b5ac}.track i{display:block;position:absolute;top:50%;width:11px;height:11px;background:var(--tone);border-radius:50%;transform:translate(-50%,-50%)}.women .track i{border-radius:1px;transform:translate(-50%,-50%) rotate(45deg)}.missing{color:#677471;font-size:12px}
.legend{margin:12px 0 22px;line-height:1.7}.best{background:transparent;border-top:1px solid #a8b5ac;padding:16px 0 0;width:100%;text-align:left;font-size:12px;color:#495047}.best strong,.best small{display:block}.best strong{margin-top:5px;font-size:17px}.best b{font:650 28px var(--font);color:var(--tone)}.best small{text-align:right;margin-top:4px}
.unknown-list{margin-top:18px;border-top:1px solid #a8b5ac;padding:15px 0 0}.unknown-list h3{font-size:17px}.unknown-list .legend{margin:4px 0 10px}.unknown-list button{display:grid;grid-template-columns:40px 1fr auto;gap:8px;width:100%;align-items:center;padding:5px 0;background:transparent;text-align:left;min-height:40px;font-size:13px}
</style>
