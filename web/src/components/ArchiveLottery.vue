<template>
  <section v-if="columns.length" class="lottery-comparison">
    <header><h3>历年报名与中签</h3>
      <label>指标 <select aria-label="比较报名指标" v-model="key"><option v-for="column in columns" :key="column.key" :value="column.key">{{ column.label }}</option></select></label>
    </header>
    <p>{{ metric.note }}　点选届次可核对原文。</p>
    <div v-if="plotCount >= 2" class="lottery-plot">
      <small>{{ plotLabel }} · {{ metric.unit }}</small>
      <button v-for="row in rows" :key="row.year" :disabled="row.plotted==null" @click="read(row)">
        <span>{{ row.year }}</span><i><i v-if="row.plotted!=null" :style="{width:(100*row.plotted/max)+'%'}"></i></i><b>{{ row.plotted?.toLocaleString('zh-CN') || '—' }}</b>
      </button>
    </div>
    <div v-for="row in rows" :key="row.year" class="lottery-line"><button @click="read(row)" :disabled="!row.raw">{{ row.year }} ↗</button><span>{{ row.raw || '未收录' }}</span></div>
  </section>
</template>
<script setup>
import { computed,ref } from 'vue';
const props=defineProps({editions:{type:Array,default:()=>[]}});
const emit=defineEmits(['read']);
const metrics=[
  {key:'applicants',label:'报名人数',unit:'人',note:'各项目合计，按当届公布的报名口径列出。近似值保留在原文中。'},
  {key:'eligibleApplicants',label:'有效报名',unit:'人',note:'资格审查或去重后的报名人数。'},
  {key:'lotteryPool',label:'抽签池人数',unit:'人',note:'进入抽签池的人数。直通名额按当届公告另列。'},
  {key:'drawQuota',label:'抽签名额',unit:'个',note:'可供抽签的席位，以当届公布数为准。'},
  {key:'lotteryRate',label:'公布中签率',unit:'%',note:'仅列公告发布的比例，保留项目和报名分段。'},
  {key:'directQuota',label:'直通名额',note:'同一届可能包含不同通道，保留公告所述资格和范围。'}
];
const columns=computed(()=>metrics.filter(col=>props.editions.some(e=>e.registration?.[col.key])));
const key=ref(columns.value[0]?.key);
const metric=computed(()=>columns.value.find(col=>col.key===key.value)||columns.value[0]||{});
const fullOnly=computed(()=>['lotteryPool','drawQuota'].includes(metric.value.key));
const plotLabel=computed(()=>fullOnly.value?'全程马拉松':'各项目报名总数');
const rows=computed(()=>[...props.editions].reverse().map(e=>{
  const item=e.registration||{},raw=String(item[metric.value.key]||'');
  // Preserve the raw source language. Only explicit full-marathon units are
  // comparable across projects. Mixed or approximate quantities stay as text.
  let match;
  if(fullOnly.value)match=/^全马\s*([\d,]+)\s*[人个](?=[，；（(。]|$)/.exec(raw);
  else if(metric.value.key==='applicants')match=/^([\d,]+)\s*人(?:提交预报名|[（(](?:预?报名总人数|报名总数|提交报名信息的总人数|全马\d))/.exec(raw);
  return {year:e.year,raw,sourceIds:item.sourceIds||[],plotted:match?Number(match[1].replaceAll(',','')):null};
}));
const plotCount=computed(()=>rows.value.filter(row=>row.plotted!=null).length);
const max=computed(()=>Math.max(1,...rows.value.map(row=>row.plotted||0)));
function read(row){emit('read',{title:row.year+' 年'+metric.value.label,body:row.raw,editionYear:row.year,sourceIds:row.sourceIds});}
</script>
<style scoped>
.lottery-comparison{margin-top:20px;padding:20px 0;border-top:2px solid var(--theme-secondary)}
header{display:flex;justify-content:space-between;align-items:center;gap:8px}h3{font:600 22px/1.5 var(--serif);margin:0}
label,small,p{font-size:12px;color:#526057}select{min-height:42px;background:transparent;border:1px solid var(--rule);font:14px sans-serif;color:var(--ink)}
p{margin:8px 0 12px;line-height:1.7}.lottery-line{display:grid;grid-template-columns:60px 1fr;gap:8px;border-top:1px solid var(--rule);align-items:baseline;padding:6px 0}
.lottery-line button{background:none;color:var(--tone);text-align:left;min-height:38px}.lottery-line span{font-size:14px;line-height:1.8}
.lottery-plot{background:var(--wash);margin:18px 0;padding:14px 18px}.lottery-plot button{padding:4px 0;min-height:38px;display:grid;grid-template-columns:40px 1fr 64px;width:100%;align-items:center;gap:9px;text-align:left;background:transparent;font-size:13px}.lottery-plot i{height:8px;background:#dfdfd5}.lottery-plot i i{display:block;background:var(--tone)}.lottery-plot b{text-align:right}
</style>
