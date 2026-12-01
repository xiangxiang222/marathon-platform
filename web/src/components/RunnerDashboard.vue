<template>
  <div class="runner-dashboard">
    <router-link v-if="nextRace" class="next-race dash-card" :to="'/races/' + encodeURIComponent(nextRace.race.id)">
      <span class="next-date"><b>{{ nextRace.days || '今' }}</b><span>{{ nextRace.days ? '天后' : '天开跑' }}</span></span>
      <div><span class="overline">下一场赛事 · {{ nextRace.status }}</span><h3>{{ nextRace.race.name }}</h3><p>{{ nextRace.race.city || '比赛地点待公布' }} · {{ nextRace.race.raceDate }}</p></div>
      <RunnerIcon name="arrow"/>
    </router-link>
    <section v-if="error" class="dash-card dash-error" role="alert"><p>运动摘要暂时没有加载出来</p><button type="button" @click="$emit('retry')">重新加载</button></section>
    <section v-else class="dash-card week-card" :aria-busy="loading">
      <div class="dash-heading"><h3>本周运动</h3><router-link to="/runner?view=stats" aria-label="查看运动数据">数据详情 <span>›</span></router-link></div>
      <div class="week-main"><div><div class="week-number">{{ loading ? '—' : number(overview.weekKm) }}<small>公里</small></div><p>{{ loading ? '正在整理记录' : `${overview.weekCount || 0} 次运动 · ${minutes(overview.weekDurationSec)} 分钟` }}</p></div><div class="mini-chart" aria-label="本周每日跑量"><div v-for="(bar, i) in bars" :key="bar.key || i" class="mini-day"><div class="mini-track"><i :class="{ today: bar.key === data?.asOf, zero: !bar.km }" :style="{ height: `${bar.km ? Math.max(8, bar.km / maxKm * 100) : 5}%` }"></i></div><span>{{ ['一','二','三','四','五','六','日'][i] }}</span></div></div></div>
      <p v-if="weekComparison" class="week-comparison">{{ weekComparison }}</p>
      <router-link class="week-foot" to="/runner?view=stats&report=1"><span>跑量 · 时长 · 配速</span><b>运动周报 <span>›</span></b></router-link>
    </section>
    <section class="dash-card career-card">
      <div class="dash-heading"><h3 class="career-heading">个人最好成绩</h3><router-link to="/runner?view=career">赛事生涯 <span>›</span></router-link></div>
      <div v-if="pbs.length" class="pb-grid">
        <router-link v-for="item in pbs" :key="item.distance" :to="item.race?.id ? '/races/' + encodeURIComponent(item.race.id) : '/runner?view=career'">
          <span>{{ item.distanceLabel }} PB</span><b>{{ item.clock }}</b><small v-if="item.race?.name">{{ item.race.name }}</small>
        </router-link>
      </div>
      <slot name="career-actions" />
    </section>
    <section class="archive-workbench"><div class="dash-heading archive-heading"><h3>我的跑者服务</h3></div><nav class="dash-entries" aria-label="跑者档案"><router-link v-for="entry in entries" :key="entry.id" :to="entry.to || '/runner?view=' + entry.id"><span class="entry-icon" :class="entry.id"><img :src="serviceIcon(entry.id)" alt="" /></span><div><b>{{ entry.title }}</b></div></router-link></nav></section>
    <p class="private-note"><RunnerIcon name="lock"/>个人运动、收藏与影像，仅自己可见</p>
  </div>
</template>
<script setup>
import { computed } from 'vue';
import RunnerIcon from './RunnerIcon.vue';
import { weeklyComparison } from '../runner-training';
const props = defineProps({ data: Object, plans: { type: Array, default: () => [] }, loading: Boolean, error: String });
defineEmits(['retry']);
const overview = computed(() => props.data?.overview || {});
const bars = computed(() => props.data?.training?.bars?.slice(0, 7) || Array.from({ length: 7 }, (_, i) => ({ key: i, km: 0 })));
const maxKm = computed(() => Math.max(1, ...bars.value.map(x => x.km)));
const nextRace = computed(() => {
  const today = props.data?.asOf || new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
  const unavailable = ['未中签', '弃赛', '未完赛', '完赛'];
  const upcoming = props.plans.filter(item => item.race?.raceDate >= today && !unavailable.includes(item.status))
    .sort((a, b) => a.race.raceDate.localeCompare(b.race.raceDate))[0];
  if (!upcoming) return null;
  const days = (Date.parse(upcoming.race.raceDate + 'T00:00:00Z') - Date.parse(today + 'T00:00:00Z')) / 86400000;
  return { ...upcoming, days: Math.max(0, Math.round(days)) };
});
const weekComparison = computed(() => {
  const training = props.data?.training;
  return !props.loading && training?.period === 'week' && !Number(training.offset || 0) ? weeklyComparison(training) : '';
});
const pbs = computed(() => (props.data?.career?.pb || []).filter(item => item.clock));
const entries = [ {id:'stats',title:'运动数据',subtitle:'跑量与趋势'}, {id:'career',title:'赛事生涯',subtitle:'成绩与 PB'}, {id:'footprints',title:'城市足迹',subtitle:'我的城市护照'}, {id:'honors',title:'荣誉收藏',subtitle:'证书与奖牌'}, {id:'media',title:'赛事影像',subtitle:'留住高光时刻'}, {id:'devices',title:'数据来源',subtitle:'导入与设备'}, {id:'history',title:'我的跑史',subtitle:'历史成绩',to:'/history'}, {id:'help',title:'使用帮助',subtitle:'记录与导入'} ];
function serviceIcon(id) { return import.meta.env.BASE_URL + 'images/runner/' + (id === 'history' ? 'calendar' : id) + '.svg'; }
function number(value) { return Number(value || 0).toLocaleString('zh-CN',{maximumFractionDigits:2}); }
function minutes(value) { return Math.round(Number(value || 0) / 60); }
</script>
<style scoped>
.runner-dashboard{display:grid;gap:12px;padding:0}.dash-card,.archive-workbench{padding:16px;border:0;border-radius:12px;background:#fff;box-shadow:none}.dash-heading{display:flex;align-items:center;justify-content:space-between;gap:8px}.dash-heading h3{margin:0;font-size:18px;line-height:1.4;font-weight:600}.dash-heading>a{display:flex;align-items:center;gap:5px;min-height:32px;color:var(--muted);font-size:12px;white-space:nowrap}.next-race{display:flex;align-items:center;gap:12px;background:linear-gradient(110deg,#fff5f6,#fff 72%)}.next-date{display:flex;flex:none;flex-direction:column;align-items:center;justify-content:center;width:46px;height:56px;border-radius:7px;background:#fff;color:var(--accent)}.next-date>span{font-size:12px}.next-date b{font-size:25px;line-height:1.1;font-weight:600}.next-race>div{flex:1;min-width:0}.next-race .overline{font-size:12px;color:var(--accent)}.next-race h3{margin:3px 0;font-size:15px;font-weight:600;line-height:1.45;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}.next-race p{margin:0;font-size:12px;line-height:1.6;color:var(--muted)}.next-race>svg{width:15px;height:15px;flex:none;color:#999}.week-main{display:grid;grid-template-columns:minmax(0,1fr) 128px;gap:12px;align-items:end;margin:10px 0 14px}.week-number{font-size:34px;line-height:1.15;font-weight:600;letter-spacing:-.5px;font-variant-numeric:tabular-nums}.week-number small{margin-left:6px;color:var(--muted);font-size:12px;font-weight:400;letter-spacing:0}.week-main p{margin:6px 0 0;color:var(--muted);font-size:12px;line-height:1.5}.mini-chart{display:flex;justify-content:space-between;gap:7px}.mini-day{width:11px;text-align:center;font-size:12px;color:var(--muted)}.mini-track{display:flex;align-items:flex-end;height:44px;overflow:hidden;border-radius:3px;background:#f7f7f7}.mini-track i{width:100%;border-radius:3px;background:#ffb8c2}.mini-track i.today{background:var(--accent)}.mini-track i.zero{background:#e8e8e8}.mini-day>span{display:block;margin-top:5px}.week-foot{display:flex;align-items:center;justify-content:space-between;min-height:34px;padding-top:10px;border-top:1px solid #f0f0f0;color:var(--muted);font-size:12px}.week-foot b{color:var(--accent);font-size:12px;font-weight:500}.pb-grid{display:grid;grid-template-columns:1fr 1fr;margin-top:13px}.pb-grid>a{min-width:0;padding:0 12px 4px 0}.pb-grid>a+a{padding-left:16px;border-left:1px solid #eee}.pb-grid span{display:block;color:var(--muted);font-size:12px}.pb-grid b{display:block;margin-top:6px;color:var(--ink);font-size:25px;line-height:1.2;font-weight:600;font-variant-numeric:tabular-nums;letter-spacing:-.4px}.pb-grid b.awaiting-pb{font-size:16px;letter-spacing:0}.pb-grid small{display:block;margin-top:6px;color:#999;font-size:12px}.career-card :deep(.compact-poster){display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:12px;padding-top:12px;border-top:1px solid #f0f0f0}.career-card :deep(.compact-poster>span){max-width:55%;font-size:12px;line-height:1.5;color:var(--muted)}.career-card :deep(.compact-poster>a),.career-card :deep(.compact-poster>button){min-height:36px;padding:0;border:0;background:transparent;color:var(--accent);font-size:12px;white-space:nowrap}.archive-workbench{padding:16px 8px 9px}.archive-heading{padding:0 8px 4px}.dash-entries{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:3px 0}.dash-entries>a{display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:80px;padding:8px 1px;border:0;border-radius:0;background:transparent;text-align:center;gap:7px}.entry-icon{display:grid;place-items:center;width:40px;height:40px;color:#333;background:transparent}.entry-icon img{display:block;width:40px;height:40px}.entry-icon.stats,.entry-icon.career{color:var(--accent)}.dash-entries b{font-size:13px;font-weight:500;line-height:1.5;white-space:nowrap}.private-note{display:flex;align-items:center;justify-content:center;gap:5px;margin:1px 0;font-size:12px;line-height:1.6;color:#999}.private-note svg{width:12px;height:12px}.dash-error p{font-size:14px;color:var(--muted)}.dash-error button{min-height:44px;color:var(--accent)}@media(max-width:350px){.dash-card{padding:14px}.week-main{grid-template-columns:minmax(0,1fr) 104px;gap:8px}.mini-chart{gap:5px}.mini-day{width:10px}.week-number{font-size:30px}.pb-grid b{font-size:22px}.pb-grid b.awaiting-pb{font-size:16px}.pb-grid>a+a{padding-left:12px}.dash-entries b{font-size:12px}}
.week-comparison{margin:0 0 12px;color:var(--muted);font-size:12px;line-height:1.6}
.pb-grid{row-gap:12px}
.pb-grid>a:nth-child(odd){padding-left:0;border-left:0}
.pb-grid small{overflow-wrap:anywhere;line-height:1.5}
.next-date{font-variant-numeric:tabular-nums}
</style>
