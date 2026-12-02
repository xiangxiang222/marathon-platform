<template>
  <section class="prize-guide">
    <header class="prize-cover"><img :src="stopwatch" alt=""/><div><p>赛事奖金 · 历届成绩</p><h2>领奖台有多远</h2><span>选一个组别，看末位奖金和当届成绩。</span></div></header>
    <form class="guide-controls" @submit.prevent="search">
      <div class="guide-switches"><div role="group" aria-label="奖励项目"><button v-for="d in projects" :key="d.key" type="button" :aria-pressed="distance===d.key" @click="distance=d.key">{{ d.name }}</button></div><div role="group" aria-label="奖励组别"><button v-for="g in ['男','女']" :key="g" type="button" :aria-pressed="gender===g" @click="gender=g">{{g}}子</button></div></div>
      <div class="guide-category"><label>奖励类别 <select v-model="category"><option v-for="item in categories" :key="item.key" :value="item.key">{{item.name}}</option></select></label><label v-if="category==='age'">该届年龄 <input v-model.trim="age" aria-label="该届年龄" type="text" inputmode="numeric" maxlength="3" placeholder="岁"/></label></div>
      <label for="guide-target">我的目标成绩 <small>选填 · 时:分:秒</small></label><div class="guide-input"><input id="guide-target" v-model.trim="draft" placeholder="例如 2:15:00" autocomplete="off" maxlength="9"/><button>对照成绩</button></div>
    </form>
    <div class="guide-title"><h3>逐届看奖项</h3><span>{{ list.length }} 届 · {{ gender }}子{{ distance==='full'?'全马':'半马' }}</span></div>
    <p v-if="error" role="alert" class="guide-error">{{ error }} <button @click="search">重试</button></p>
    <p v-else-if="loading" role="status">正在读取奖项…</p>
    <p v-else-if="!list.length">该组别暂未收录奖项，可切换项目或奖励类别。</p>
    <article v-for="e in list" v-else :key="e.id" class="guide-edition">
      <button type="button" class="edition-toggle" :aria-expanded="openId===e.id" @click="openId=openId===e.id?'':e.id">
        <time :datetime="e.date"><b>{{ e.date.slice(5).replace('-','.') }}</b><small>{{ e.year }}</small></time>
        <span><strong>{{ e.name }}</strong><small>{{ e.period }} · {{ e.groups.length }} 类奖项</small></span><em>{{ openId===e.id?'−':'＋' }}</em>
      </button>
      <div v-if="openId===e.id" class="edition-body">
        <section v-for="g in e.groups" :key="g.scope" class="guide-group">
          <div class="group-line"><b>{{ g.scope }}</b><span>{{ g.timing }} · 前 {{g.depth}} 名</span></div>
          <div class="prize-figures"><div><small>第 {{g.depth}} 名{{g.currency==='trophy'?'奖励':'税前奖金'}}</small><strong>{{g.prizeLabel}}</strong></div><div v-if="g.reference"><small>{{g.reference.year}} 年第 {{g.depth}} 名成绩</small><strong>{{g.reference.clock}}</strong></div></div>
          <p v-if="g.gapLabel" class="guide-delta">{{g.gapLabel}}</p><p>{{g.note}}</p>
          <p v-if="g.reference" class="verify">{{g.reference.name}} · <a :href="g.reference.source" target="_blank" rel="noopener">当届成绩表 ↗</a></p>
        </section>
        <footer><router-link :to="'/race-catalog/'+e.series+'?year='+e.year">赛事档案 ›</router-link><a :href="e.source" target="_blank" rel="noopener">本届竞赛规程 ↗</a></footer>
      </div>
    </article>
  </section>
</template>
<script setup>
import { ref, watch } from 'vue';
import { api } from '../api';
import stopwatch from '../assets/runner-workflows/stopwatch.svg';
const categories=[{key:'all',name:'全部奖项'},{key:'age',name:'大众年龄组'},{key:'local',name:'本地选手'},{key:'amateur',name:'大众名次奖'},{key:'open',name:'公开组'},{key:'china',name:'中国籍'}];
const category=ref('all'),age=ref('');
const projects = [{key:'full',name:'全马'},{key:'half',name:'半马'}];
const distance=ref('full'), gender=ref('男'), draft=ref(''), target=ref(''), openId=ref('');
const list=ref([]), error=ref(''), loading=ref(false);
let requestId=0;
function search(){target.value=draft.value;return load();}
async function load(){
  const id=++requestId;
  loading.value=true;error.value='';
  try{
    const query=new URLSearchParams({distance:distance.value,gender:gender.value,target:target.value,category:category.value,age:category.value==='age'?age.value:''});
    const result=await api('/radar/field-guide?'+query);
    if(id!==requestId)return;
    list.value=result.editions;
    if(!list.value.some(e=>e.id===openId.value))openId.value=list.value[0]?.id||'';
  }catch(e){if(id===requestId){error.value=e.message;list.value=[];}}
  finally{if(id===requestId)loading.value=false;}
}
watch([distance,gender,category,age],load,{immediate:true});
</script>
<style scoped>
.prize-guide{--ink:var(--guide-ink);--gold:var(--accent);--rule:var(--line);color:var(--ink);padding:0 16px 30px;background:var(--bg)}
.prize-cover{position:relative;isolation:isolate;overflow:hidden;display:flex;align-items:center;min-height:175px;margin:0 -16px;padding:0 20px;background:var(--destination-wash);color:#fff4da}
.prize-cover img{position:absolute;z-index:-1;right:-4%;bottom:-5%;height:105%;width:47%;object-fit:contain;object-position:right bottom}
.prize-cover>div{width:60%;padding:23px 0}.prize-cover p{margin:0;color:var(--accent);font-size:12px}.prize-cover h2{margin:12px 0;font:600 clamp(30px,5.5vw,47px)/1.13 var(--font);color:var(--ink)}.prize-cover span{display:block;max-width:20em;font-size:13px;line-height:1.65;color:var(--ink-secondary)}
.guide-controls{padding:17px 0 15px;border-bottom:1px solid var(--rule)}.guide-switches,.guide-switches>div,.guide-input,.guide-title,.group-line,.prize-figures,.edition-body footer{display:flex;align-items:center}
.guide-switches{justify-content:space-between;gap:8px;margin-bottom:14px}.guide-switches>div{gap:4px}.guide-switches button{min-height:38px;min-width:46px;padding:0 10px;border:1px solid var(--line);border-radius:12px;background:transparent;color:var(--ink);font-size:14px}.guide-switches button[aria-pressed=true]{border-color:var(--ink);background:var(--accent);color:white}
.guide-controls label{display:block;margin-bottom:7px;font-size:14px;font-weight:600}.guide-controls label small{margin-left:6px;font-size:12px;font-weight:400;color:var(--muted)}.guide-input{gap:8px}.guide-input input{height:42px;flex:1;min-width:0;padding:0 12px;border:1px solid var(--line);background:var(--card);border-radius:12px;font-size:17px;font-variant-numeric:tabular-nums}.guide-input button,.guide-error button{min-height:42px;padding:0 17px;border:0;border-radius:12px;background:var(--accent);color:white;font-size:14px;font-weight:600}
.guide-title{justify-content:space-between;margin:21px 0 8px}.guide-title h3{margin:0;font:600 25px/1.3 var(--font)}.guide-title>span,.group-line>span,.verify,.edition-toggle small,.prize-figures small{color:var(--muted);font-size:12px}
.guide-edition{border-top:1px solid var(--rule)}.edition-toggle{width:100%;display:flex;align-items:center;gap:13px;min-height:77px;padding:10px 0;border:0;background:transparent;text-align:left;color:var(--ink)}.edition-toggle time,.edition-toggle>span{display:flex;flex-direction:column;gap:3px}.edition-toggle time{min-width:57px;padding-right:10px;border-right:1px solid var(--rule)}.edition-toggle time b{font:600 22px var(--font);color:var(--gold)}.edition-toggle>span{flex:1}.edition-toggle strong{font:600 20px/1.35 var(--font)}.edition-toggle em{font-size:22px;font-style:normal;color:var(--gold)}
.edition-body{padding:0 12px 12px;background:var(--field-bg);border-left:3px solid var(--accent-soft)}.guide-group{padding:14px 0 11px}.guide-group+.guide-group,.edition-body footer{border-top:1px dashed var(--rule)}.group-line{justify-content:space-between;gap:8px}.group-line b{font-size:15px}.prize-figures{gap:26px;flex-wrap:wrap;margin:12px 0 6px}.prize-figures strong,.prize-figures small{display:block}.prize-figures strong{margin-top:4px;font:600 21px/1.3 var(--font);color:var(--ink)}.guide-group p{margin:5px 0 0;color:var(--muted);font-size:13px;line-height:1.6}.guide-group .guide-delta{color:var(--accent);font-weight:650}.edition-body footer{justify-content:space-between}.edition-body a{padding:6px 0;color:var(--accent);font-size:12px}.edition-body footer a{padding:11px 0 2px}.guide-error{color:#932d23}
@media(min-width:720px){.prize-guide{padding:0 32px 36px}.prize-cover{min-height:215px;margin:0 -32px;padding:0 33px}.prize-cover img{width:47%;height:140%;bottom:-20%;right:1%}.guide-controls{display:grid;grid-template-columns:1fr 1fr;column-gap:32px;align-items:end}.guide-switches{margin:0;grid-row:1/3}.guide-controls label,.guide-input{grid-column:2}.edition-body{padding:0 24px 14px}}

.guide-category{display:flex;align-items:center;gap:16px;flex-wrap:wrap;margin-bottom:12px}.guide-category label{display:flex;align-items:center;gap:8px;margin:0;font-size:13px;color:var(--ink-secondary)}.guide-category select,.guide-category input{min-height:37px;border:1px solid var(--line);border-radius:12px;background:var(--card);padding:4px 8px;color:var(--ink);font-size:14px}.guide-category input{width:58px}
@media(min-width:720px){.guide-switches{grid-row:1;grid-column:1;justify-content:flex-start;gap:30px}.guide-category{grid-column:1;grid-row:2;margin:6px 0 0}.guide-controls>label{grid-row:1;grid-column:2}.guide-input{grid-row:2}.guide-category label{grid-column:auto}}
.prize-guide .prize-cover { margin:12px 0 0; border-radius:22px; padding-inline:20px; }
.prize-guide .guide-controls { padding:18px; margin:12px 0 0; border:0; border-radius:18px; background:white; }
.prize-guide .guide-switches button { border-radius:999px; min-height:44px; }
.prize-guide .guide-input button { border-radius:999px; min-height:44px; }
.prize-guide .guide-edition { padding:0 16px; margin:8px 0; background:var(--card); border:0; border-radius:14px; }
.prize-guide .edition-body { padding-bottom:12px; margin-bottom:8px; border-radius:10px; }
@media(max-width:370px){.prize-guide .guide-controls {padding:13px 10px}.prize-guide .guide-switches button {min-width:40px;padding-inline:8px}}
</style>
