<template>
  <main class="journal-page" :class="{'athlete-journal':tab==='athlete','news-journal':!clubId && tab!=='athlete'}" :data-tab="tab">
    <header class="journal-top"><router-link :to="clubId ? '/clubs/' + clubId : '/'" aria-label="返回">‹</router-link><span>{{ clubId ? '跑团资讯' : '跑圈资讯' }}</span><router-link v-if="clubId && canManage" :to="'/clubs/' + clubId + '/news/manage'" class="publish-link">发布</router-link><span v-else class="top-spacer" aria-hidden="true"></span></header>
    <section class="journal-intro">
      <template v-if="tab==='athlete'">
        <div class="athlete-cover">
          <div class="athlete-cover-copy">
            <h1>赛道人物</h1><p>从赛场出发，<wbr>认识中国马拉松运动员</p>
          </div>
          <img class="athlete-plate" :src="coverImage" alt="" />
        </div>
      </template>
      <template v-else>
        <div v-if="!clubId" class="news-cover">
          <div class="news-cover-copy"><h1>{{ newsTheme.title }}</h1><p>{{ newsTheme.subtitle }}</p></div>
          <img class="news-cover-image" :key="tab" :src="newsCover" alt="" @error="$event.target.hidden = true" />
        </div>
        <template v-else><h1>{{ clubName || '跑团资讯' }}</h1><p>团练记录、赛事回顾和团友的故事</p></template>
      </template>
      <form class="journal-search" role="search" @submit.prevent="search"><span class="search-icon" aria-hidden="true"></span><input v-model="draftQuery" :aria-label="isProfile ? tab === 'pacer' ? '搜索赛事、配速组别或配速员' : '搜索运动员姓名' : '搜索资讯标题'" :placeholder="isProfile ? tab === 'pacer' ? '搜索赛事、配速组别或配速员' : '搜索运动员姓名' : '搜索资讯、赛事和跑团故事'" maxlength="80" /><button type="submit"><span>搜索</span></button></form></section>
    <section class="journal-content">
      <nav v-if="!clubId" class="journal-tabs" aria-label="资讯栏目"><router-link v-for="t in tabs" :key="t.id" :to="{path:'/news',query:{tab:t.id}}" :class="{selected:tab===t.id}" :aria-current="tab===t.id?'page':undefined">{{ t.label }}</router-link></nav>
      <div v-if="!clubId && (tab === 'all' || tab === 'race') && page===1 && !query" class="news-front">
        <router-link v-if="leadArticle" :to="rowLink(leadArticle)" class="news-lead">
          <div class="lead-byline"><span>{{ tab==='race' ? leadArticle.raceName : leadArticle.featured ? '编辑精选' : '最新报道' }}</span><time>{{ contentDate(leadArticle.publishedAt) }}</time></div>
          <h2>{{ leadArticle.title }}</h2><p v-if="leadArticle.summary">{{ leadArticle.summary }}</p>
          <img v-if="articleImage(leadArticle)" :src="articleImage(leadArticle)" alt="" @error="$event.target.hidden=true" />
        </router-link>
        <div v-if="tab !== 'race'" class="journal-shortcuts">
        <router-link v-for="entry in profileEntries" :key="entry.id" :to="'/news?tab=' + entry.id" class="profile-entry">
          <span class="shortcut-kicker">{{ entry.kicker }}</span><b>{{ entry.title }}</b><small>{{ entry.description }}</small>
          <span class="shortcut-footer">
            <span v-if="previewPhotos[entry.id].length" class="shortcut-portraits"><span v-for="person in previewPhotos[entry.id]" :key="person.id" class="shortcut-portrait"><img :src="person.image" :alt="person.name + '照片'" @error="hidePreviewImage(entry.id, person.id)" /></span></span>
            <span v-else-if="entry.id === 'pacer' && previewTarget" class="shortcut-pace"><strong>{{ previewTarget }}</strong><span>完赛目标</span></span>
            <span v-else class="shortcut-wordmark">{{ entry.id === 'athlete' ? '42.195' : '稳稳领跑' }}<span v-if="entry.id === 'athlete'"> km</span></span>
            <span class="shortcut-arrow" aria-hidden="true">↗</span>
          </span><span v-if="previewLabels[entry.id]" class="shortcut-specific">{{ previewLabels[entry.id] }}</span>
        </router-link>
      </div>
      </div>
      <div v-if="!leadArticle || total>1" class="section-caption"><h2>{{ sectionHeading }}</h2><span v-if="ready && !message && total">{{ leadArticle ? total-1 : total }} {{ tab === 'pacer' ? '位官兔' : isProfile ? '位运动员' : '篇内容' }}</span></div>
      <div v-if="tab==='athlete'" class="athlete-index-note">
        <p class="athlete-season">现役人物专题 · 全程马拉松 PB</p>
        <details v-if="meta.rankingNotice" class="ranking-note">
          <summary>入选与排名口径<span v-if="meta.asOf"> · {{ meta.asOf }}</span></summary>
          <p>{{ meta.rankingNotice }}</p><p v-if="meta.activityRule">{{ meta.activityRule }}</p>
          <p v-if="candidateScope">{{ candidateScope }}</p>
        </details>
      </div>
      <div v-if="tab === 'athlete'" class="athlete-filters">
        <div class="gender-tabs division-tabs" role="group" aria-label="榜单组别">
          <button v-for="entry in divisions" :key="entry.id" :class="{on:division===entry.id}" :aria-pressed="division===entry.id" type="button" @click="setAthleteFilter('division', entry.id)">{{ entry.label }}</button>
        </div>
        <div class="gender-tabs athlete-genders" role="group" aria-label="运动员性别">
          <button v-for="entry in genders" :key="entry.id" :class="{on:gender===entry.id}" :aria-pressed="gender===entry.id" type="button" @click="setAthleteFilter('gender', entry.id)">{{ entry.label }}</button>
        </div>
      </div>
      <div v-if="tab === 'pacer'" class="pacer-race-filter"><label for="pacer-race">配速赛事</label><select id="pacer-race" :value="raceId" @change="setRace($event.target.value)"><option value="">全部赛事</option><option v-for="race in raceFilters" :key="race.id" :value="race.id">{{ race.name }} · {{ race.count }} 位</option></select><label for="pacer-target">完赛目标</label><select id="pacer-target" v-model="targetTime" @change="setTarget"><option value="">全部目标</option><option v-for="time in targetTimes" :key="time" :value="time">{{ time }}</option></select><button v-if="raceId || query || targetTime" type="button" @click="resetPacerFilters">重置</button></div>
      <div v-if="message" class="journal-state" role="alert"><span class="state-icon" aria-hidden="true">!</span><b>内容暂时无法加载</b><p>{{ message }}</p><button type="button" @click="load">重新加载</button></div>
      <div v-else-if="!ready" class="journal-state" role="status"><span class="loading-dot" aria-hidden="true"></span>正在加载内容…</div>
      <template v-else>
        <div class="journal-list">
        <router-link v-for="(row,index) in listedRows" :key="row.id" :to="rowLink(row)" :class="['journal-row', { 'person-row': isProfile }]">
          <template v-if="isProfile">
            <span v-if="tab === 'athlete'" class="person-number" :aria-label="athleteRankLabel(row, index)">{{ athleteRank(row, index) }}</span>
            <span class="person-portrait"><span aria-hidden="true">{{ row.name.slice(0,1) }}</span><img v-if="row.avatar || row.photo" :src="row.avatar || row.photo" :alt="row.name + '头像'" loading="lazy" @error="$event.target.hidden = true" /></span>
            <div class="person-copy"><span class="row-kicker">{{ tab === 'pacer' ? (row.gender==='women'?'女子 · ':row.gender==='men'?'男子 · ':'')+'官方配速员' : athleteKicker(row) }}</span><h3>{{ row.name }}</h3><p v-if="tab !== 'pacer'" :class="{'feature-theme':row.feature}">{{ row.feature?.theme || (division ? row.divisionRanking?.venue : row.seasonEventName) || row.eventName || row.bio }}</p><template v-else><div v-if="row.raceBadges?.length" class="race-badges"><span v-for="(badge,bindex) in row.raceBadges" :key="badge.raceId + '-' + bindex" :class="{provisional:badge.status==='provisional'}">{{ badge.label || badge.raceName }} · {{ badge.status==='provisional' ? '入选公示' : badge.statusLabel || '名单记录' }}</span></div><p v-else>{{ pacerRaceLabel(row) }}</p><p v-if="row.verifiedPacerRaceNames?.length" class="verified-race-label">曾任官兔 · {{ row.verifiedPacerRaceNames.join('、') }}</p></template></div>
            <div class="person-time"><b>{{ tab === 'pacer' ? pacerTarget(row) || '查看任务' : athleteTime(row) }}</b><small>{{ tab === 'pacer' ? pacerTimeLabel(row) : athleteTimeLabel(row) }}</small></div><span class="row-arrow" aria-hidden="true">›</span>
          </template>
          <template v-else>
            <time v-if="newsTheme && tab==='race' && row.raceDate" class="dispatch-date" :datetime="row.raceDate"><b>{{ row.raceDate.slice(8) }}</b><span>{{ row.raceDate.slice(0,7) }}</span></time>
            <div class="article-copy"><span class="row-kicker">{{ row.raceName || categoryName(row.category) }}<i v-if="row.featured">精选</i></span><h3>{{ row.title }}</h3><p v-if="row.summary">{{ row.summary }}</p><div class="row-meta"><span>{{ newsTheme && tab==='race' ? [row.city,row.raceDate && ((row.eventStatus === 'cancelled' ? '已取消 · 原定 ' : '比赛日 ')+row.raceDate)].filter(Boolean).join(' · ') : authorLabel(row) }}</span><time v-if="tab!=='race'">{{ contentDate(row.publishedAt) }}</time></div></div>
            <img v-if="articleImage(row)" :key="articleImage(row)" class="article-photo" :src="articleImage(row)" alt="" loading="lazy" @error="$event.target.hidden=true" />
          </template>
        </router-link>
        </div>
        <div v-if="!rows.length && newsTheme && !query && tab==='club'" class="journal-state"><b>还没有公开的跑团来稿</b><p>已发布的团练记录、参赛手记会出现在这里。</p><router-link to="/clubs">逛逛跑团 ↗</router-link></div>
        <div v-else-if="!rows.length && tab === 'athlete' && division" class="journal-state">
          <b>{{ query ? '本组未找到相关运动员' : `暂无${genderLabel}${divisionLabel}上榜` }}</b>
          <p v-if="meta.asOf">统计截至 <time :datetime="meta.asOf">{{ meta.asOf }}</time>。</p>
          <p v-if="coverageCount !== undefined">目前已核实的{{ genderLabel }}{{ divisionLabel }}上榜人数为 {{ coverageCount }} 位。</p>
          <p v-if="candidateScope">{{ candidateScope }}</p>
          <p v-if="query">可换一个姓名或清除搜索关键词。</p>
        </div>
        <div v-else-if="!rows.length" class="journal-state"><span class="state-icon" aria-hidden="true">＋</span><b>{{ query ? '还没找到相关内容' : clubId ? '还没有发布跑团资讯' : isProfile ? '人物资料正在整理' : '这个栏目还没有新内容' }}</b><p>{{ query ? '换一个关键词试试。' : clubId ? '分享团练心得、赛事回顾或公众号好文。' : '稍后再来看看，或先逛逛其他栏目。' }}</p><router-link v-if="clubId && canManage" :to="'/clubs/'+clubId+'/news/manage'">发布第一篇</router-link><router-link v-else-if="tab === 'race'" :to="query ? { path: '/', query: { q: query } } : '/calendar'">去赛历查这场比赛</router-link><router-link v-else-if="!isProfile && !clubId" to="/news?tab=athlete">浏览运动员档案</router-link></div>
        <Pager :page="page" :pages="pages" @update:page="turnPage" />
      </template>
    </section>
  </main>
</template>

<script setup>
import {computed,onBeforeUnmount,ref,watch} from 'vue';
import {useRoute,useRouter} from 'vue-router';
import {api} from '../api';
import {contentDate} from '../content-date';
import Pager from '../components/Pager.vue';
import sections from '../../../miniprogram/utils/news-sections.js';
const route=useRoute();
const router=useRouter();
const coverImage=import.meta.env.BASE_URL+'images/athlete-journal/cover.jpg';
const currentYear=Number(new Intl.DateTimeFormat('en',{year:'numeric',timeZone:'Asia/Shanghai'}).format(new Date()));
const tabs=[{id:'all',label:'精选',heading:'精选资讯'},{id:'industry',label:'业界',heading:'业界动态'},{id:'athlete',label:'运动员',heading:'中国马拉松运动员档案'},{id:'pacer',label:'官兔',heading:'官方配速员档案'},{id:'club',label:'跑团',heading:'跑团故事'},{id:'race',label:'赛事',heading:'赛事资讯'}];
const profileEntries=[{id:'athlete',kicker:'中国马拉松',title:'运动员档案',description:'成绩履历与成长故事'},{id:'pacer',kicker:'A 类赛事',title:'官兔档案',description:'按赛事和目标时间查找'}];
const previewPhotos=ref({athlete:[],pacer:[]}),previewTarget=ref(''),previewLabels=ref({athlete:'',pacer:''});
const previewLoaded={athlete:false,pacer:false};
let previewSeq=0;
function previewImage(value){
  return typeof value==='string'&&(/^\/marathon\/[\w/.-]+(?:[?#][^\s]*)?$/.test(value)||/^https:\/\/[^\s/@?#]+(?:[/?#][^\s]*)?$/i.test(value))?value:'';
}
function hidePreviewImage(type,id){
  previewPhotos.value={...previewPhotos.value,[type]:previewPhotos.value[type].filter(person=>person.id!==id)};
}
function loadPreviews(){
  const seq=++previewSeq;
  return Promise.allSettled(profileEntries.filter(entry=>!previewLoaded[entry.id]).map(async entry=>{
    const d=await api('/content/profiles?type='+entry.id+(entry.id==='athlete'?'&collection=china-marathon':'')+'&page=1&pageSize=6');
    if(disposed||seq!==previewSeq||clubId.value||tab.value!=='all')return;
    const people=(d.profiles||[]).filter(person=>person.type===entry.id);
    previewPhotos.value={...previewPhotos.value,[entry.id]:people.map(person=>({id:person.id,name:person.name,image:previewImage(person.avatar||person.photo)})).filter(person=>person.image).slice(0,3)};
    previewLabels.value={...previewLabels.value,[entry.id]:entry.id==='athlete'?[people[0]?.name,people[0]?.feature ? people[0]?.personalBest : people[0]?.seasonBest || people[0]?.personalBestDisplay || people[0]?.personalBest].filter(Boolean).join(' · '):people[0]?.assignments?.[0]?.raceName || people[0]?.verifiedPacerRaceNames?.[0] || people[0]?.name || ''};
    if(entry.id==='pacer')previewTarget.value=people.flatMap(person=>[person.primaryTargetTime,...(person.targetTimes||[])]).find(value=>/^\d:[0-5]\d(?::[0-5]\d)?$/.test(value||''))||'';
    previewLoaded[entry.id]=true;
  }));
}
const genders=[{id:'men',label:'男子'},{id:'women',label:'女子'}];
const divisions=[{id:'',label:'总榜'},{id:'professional',label:'专业组'},{id:'amateur',label:'大众跑者'}];
const clubId=computed(()=>route.params.id||'');
const tab=computed(()=>clubId.value?'club':tabs.some(t=>t.id===route.query.tab)?route.query.tab:'all');
const newsTheme=computed(()=>clubId.value ? null : sections[tab.value]);
const newsCover=computed(()=>import.meta.env.BASE_URL+'images/news-journal/'+tab.value+'.jpg');
const isProfile=computed(()=>['athlete','pacer'].includes(tab.value));
const division=computed(()=>tab.value==='athlete' && divisions.some(entry=>entry.id===route.query.division) ? route.query.division : '');
const gender=computed(()=>tab.value==='athlete' && route.query.gender==='women' ? 'women' : 'men');
const divisionLabel=computed(()=>divisions.find(entry=>entry.id===division.value).label);
const genderLabel=computed(()=>genders.find(entry=>entry.id===gender.value).label);
const rows=ref([]),page=ref(1),pages=ref(1),total=ref(0),ready=ref(false),message=ref(''),draftQuery=ref(''),query=ref(''),meta=ref({}),clubName=ref(''),canManage=ref(false);
const raceId=ref(''),raceFilters=ref([]),targetTime=ref(''),targetTimes=ref([]);
const candidateScope=computed(()=>meta.value.candidateScope);
const coverageCount=computed(()=>meta.value.coverage?.[gender.value]);
const leadArticle=computed(()=>newsTheme.value && ['all','race'].includes(tab.value) && page.value===1 && !query.value ? rows.value[0] : null);
const listedRows=computed(()=>leadArticle.value ? rows.value.slice(1) : rows.value);
const sectionHeading=computed(()=>{
  if (clubId.value) return '跑团资讯';
  if (query.value && newsTheme.value) return '搜索结果';
  if (leadArticle.value) return '更多报道';
  return tabs.find(item=>item.id===tab.value)?.heading;
});
function articleImage(row){
  const url=row.coverUrl || '';
  if (!newsTheme.value) return url;
  if (url===row.sourceUrl && !/\.(?:avif|gif|jpe?g|png|svg|webp)(?:[?#]|$)/i.test(url)) return '';
  return /\.(?:html?|shtml)(?:[?#]|$)/i.test(url) ? '' : url;
}
let requestId=0;
async function load(){const seq=++requestId;ready.value=false;message.value='';rows.value=[];meta.value={};try{let path;
if(isProfile.value)path='/content/profiles?type='+tab.value+(tab.value==='athlete'?'&collection=china-marathon&gender='+gender.value:raceId.value?'&raceId='+encodeURIComponent(raceId.value):'');
else if(tab.value==='race')path='/news?';
else path='/content/articles?'+(clubId.value?'clubId='+encodeURIComponent(clubId.value):tab.value==='all'?'':'category='+tab.value);
if(tab.value==='athlete' && division.value)path+='&division='+division.value;
if(tab.value==='pacer' && targetTime.value)path+='&targetTime='+encodeURIComponent(targetTime.value);
const d=await api(path+(path.endsWith('?')?'':'&')+'page='+page.value+'&pageSize=20&q='+encodeURIComponent(query.value));if(seq!==requestId)return;
rows.value=d.profiles||d.articles||d.news||[];total.value=d.total||0;pages.value=d.pages||1;page.value=d.page||1;meta.value=d.meta||{};if(tab.value==='pacer'){raceFilters.value=d.meta?.raceFilters||[];targetTimes.value=d.meta?.targetTimes||[];}
}catch(e){if(seq===requestId)message.value='请稍后再试，或切换其他栏目继续浏览。';}finally{if(seq===requestId)ready.value=true;}}
function search(){query.value=draftQuery.value.trim();page.value=1;load();}
function turnPage(n){page.value=n;load();}
function setAthleteFilter(key,value){
  const active=key==='division' ? division.value : gender.value;
  if(value===active)return;
  const nextQuery={...route.query};
  if(value && value!=='men')nextQuery[key]=value;
  else delete nextQuery[key];
  delete nextQuery.page;
  return router.push({query:nextQuery});
}
function setRace(value){
  const nextQuery={...route.query};
  if(value)nextQuery.raceId=value;
  else delete nextQuery.raceId;
  return router.replace({query:nextQuery});
}
function setTarget(){page.value=1;load();}
function resetPacerFilters(){
  targetTime.value='';query.value='';draftQuery.value='';page.value=1;
  if(raceId.value)setRace('');
  else load();
}
function rowLink(row){
  if(tab.value==='athlete'){
    return {path:'/news/profiles/'+row.id,query:{
      division:division.value || undefined,
      gender:gender.value==='women' ? 'women' : undefined,
    }};
  }
  return isProfile.value?'/news/profiles/'+row.id:tab.value==='race'?'/news/'+row.id:'/news/articles/'+row.id;
}
function athleteRank(row,index){
  if(division.value)return row.divisionRank ? String(row.divisionRank).padStart(2,'0') : '—';
  if(row.editorialOrigin==='manual' && !row.seasonRank && !row.rank)return '—';
  return String(row.pbRank || row.seasonRank || row.rank || (page.value-1)*20+index+1).padStart(2,'0');
}
function athleteRankLabel(row,index){
  const rank=athleteRank(row,index);
  return rank==='—' ? undefined : `第 ${Number(rank)} 名`;
}
function athleteKicker(row){
  const label=row.gender==='women' ? '女子' : '男子';
  if(division.value)return `${label} · ${divisionLabel.value}`;
  if(row.editorialOrigin==='manual')return `${label} · 运动员档案`;
  return `${label} · ${row.feature ? '人物专题 · PB榜' : (row.seasonYear || meta.value.seasonYear || currentYear)+'赛季'}`;
}
function athleteTime(row){
  if(division.value)return row.divisionRanking?.mark || row.personalBestDisplay || row.personalBest || '—';
  return row.feature ? row.personalBest : row.seasonBest || row.personalBestDisplay || row.personalBest;
}
function athleteTimeLabel(row){
  const isSeason=!division.value && !row.feature && row.seasonBest;
  const date=division.value ? row.divisionRanking?.date || row.eventDate : isSeason ? row.seasonEventDate : row.eventDate;
  const year=/^(\d{4})/.exec(date || '')?.[1];
  return [isSeason ? '赛季最佳' : '全马 PB',year].filter(Boolean).join(' · ');
}
function pacerTarget(row) {
  if (raceId.value || targetTime.value) {
    const assignment=row.assignments?.find(item=>(!raceId.value || String(item.raceId)===raceId.value || item.raceProfileId===raceId.value) && (!targetTime.value || item.targetTime===targetTime.value));
    return assignment?.targetTime || '';
  }
  return row.primaryTargetTime || row.targetTimes?.[0] || '';
}
function pacerTimeLabel(row) {
  const time=pacerTarget(row);
  return time ? (time.split(':').length===3 ? '时:分:秒' : '时:分')+' · 完赛目标' : '配速任务';
}
function pacerRaceLabel(row){const assignments=row.assignments||[],first=assignments[0]?.raceName;return first?first+(assignments.length>1?' 等 '+(row.raceCount||assignments.length)+' 场赛事':''):row.role||'查看赛事配速任务';}
function categoryName(v){return ({industry:'业界观察',club:'跑团来稿',stories:'跑者故事'})[v]||'跑圈资讯';}
function authorLabel(row){return row.rights==='digest'?'跑圈编辑部':row.category==='club'&&row.rights==='original'?(row.authorName||row.author||row.clubName||row.source||''):'';}
let disposed=false;
const linkedRace=computed(()=>tab.value==='pacer' && typeof route.query.raceId==='string' ? route.query.raceId : '');
watch([tab,clubId,linkedRace,division,gender],([nextTab,nextClub,nextRace],previous)=>{
  if(!previous || nextTab!==previous[0] || nextClub!==previous[1]){
    query.value='';draftQuery.value='';raceFilters.value=[];
  }
  page.value=1;raceId.value=nextRace;targetTime.value='';targetTimes.value=[];previewSeq++;
  load();
  if(!nextClub && nextTab==='all')loadPreviews();
},{immediate:true});
onBeforeUnmount(()=>{disposed=true;requestId++;previewSeq++;});
if(clubId.value)api('/clubs/'+clubId.value).then(d=>{if(disposed)return;clubName.value=d.club?.name||'';canManage.value=!!d.club?.staff;}).catch(()=>{});
</script>

<style scoped src="../journal.css"></style>
<style scoped src="../athlete-journal.css"></style>
<style scoped src="../news-journal.css"></style>
<style scoped>
.athlete-filters {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 14px;
  margin: 8px 0 12px;
}
.athlete-filters .gender-tabs { margin: 0; }
.athlete-filters .division-tabs { width: min(100%, 340px); }
.athlete-filters .athlete-genders { width: min(100%, 184px); }
.athlete-filters button:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 1px;
}
</style>
