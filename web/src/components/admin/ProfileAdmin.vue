<template>
  <section class="profile-admin">
    <header class="profile-intro">
      <div><h2>资料编辑与发布</h2><p>{{ isPacer ? '以人为单位维护介绍、照片和配速赛事，发布后可在前台按赛事筛选。' : '维护运动员资料、个人文章与比赛履历，发布后展示在运动员档案中。' }}</p></div>
      <button class="profile-primary" type="button" :disabled="saving" @click="create"><AdminIcon name="plus" />{{ isPacer ? '新建官兔' : '新建运动员' }}</button>
    </header>
    <p v-if="notice" class="profile-notice" role="status">{{ notice }}</p>
    <p v-if="error" class="profile-error" role="alert">{{ error }}<button v-if="!draft" type="button" :disabled="saving" @click="load">重新加载</button></p>
    <div class="profile-workspace" :class="{editing:!!draft}">
      <section class="profile-library" aria-label="人物档案列表">
        <div class="profile-library-head"><h3>{{ isPacer ? '官兔档案' : '运动员档案' }} <small>{{ total }}</small></h3><span>按人管理</span></div>
        <form class="profile-search" @submit.prevent="search"><input v-model="query" aria-label="搜索人物" :disabled="saving" placeholder="搜索姓名或人物介绍" /><button type="submit" :disabled="saving">搜索</button></form>
        <div class="profile-filters"><label>性别<select v-model="gender" aria-label="人物性别筛选" :disabled="saving" @change="search"><option value="">全部性别</option><option value="men">男子</option><option value="women">女子</option></select></label><label>发布状态<select v-model="status" aria-label="人物发布状态" :disabled="saving" @change="search"><option value="">全部状态</option><option value="published">已发布</option><option value="draft">草稿</option><option value="archived">已下架</option></select></label></div>
        <div v-if="loading" class="profile-empty" role="status">正在读取人物档案…</div>
        <div v-else-if="!rows.length" class="profile-empty"><AdminIcon name="users" /><b>{{ query || gender || status ? '没有符合条件的人物' : '从第一份人物档案开始' }}</b><p>{{ query || gender || status ? '调整姓名、性别或发布状态后再试。' : '填写个人资料与文章，保存草稿后可继续完善。' }}</p></div>
        <button v-for="row in rows" v-else :key="row.id" type="button" class="profile-row" :class="{selected:draft?.id===row.id}" :disabled="saving || opening" @click="open(row)">
          <div class="profile-row-top"><span class="profile-initial">{{ row.name?.slice(0,1) || '人' }}</span><div><h4>{{ row.name }}</h4><span>{{ [genderLabel(row.gender),row.personalBest ? '全马 '+row.personalBest : ''].filter(Boolean).join(' · ') || '个人档案' }}</span></div><span class="profile-status" :class="row.status">{{ stateLabel(row) }}</span></div>
          <p>{{ row.bio || row.article?.lead || '尚未填写简介' }}</p><footer><span>{{ row.origin==='manual' ? '人工创建' : '采集档案' }}<template v-if="row.hasDraft && row.isPublic"> · 有未发布修改</template></span><span>编辑 <AdminIcon name="arrow" /></span></footer>
        </button>
        <div v-if="pages>1" class="profile-pager"><button type="button" :disabled="page<=1 || loading || saving" @click="turn(-1)">上一页</button><span>{{ page }} / {{ pages }}</span><button type="button" :disabled="page>=pages || loading || saving" @click="turn(1)">下一页</button></div>
      </section>
      <section v-if="draft" ref="editorElement" class="profile-editor" aria-label="人物编辑器" tabindex="-1">
        <header class="profile-editor-head"><div><p>{{ draft.id ? '编辑人物档案' : '创建人物档案' }}</p><h3>{{ draft.name || (isPacer ? '新建官兔' : '新建运动员') }}</h3><span>{{ publicDescription }}</span></div><button type="button" class="profile-close" aria-label="收起人物编辑器" :disabled="saving" @click="close">×</button></header>
        <nav class="profile-editor-tabs" aria-label="人物编辑内容"><button v-for="tab in tabs" :key="tab.id" type="button" :class="{on:editorTab===tab.id}" :aria-pressed="editorTab===tab.id" :disabled="saving" @click="editorTab=tab.id">{{ tab.label }}</button></nav>
        <section v-if="conflict" class="profile-conflict" role="alert"><b>这份档案已有更新，你的修改已保留。</b><p>先查看最新版本，再决定如何继续编辑。</p><div><button type="button" :disabled="saving || conflictLoading" @click="readLatest">{{ conflictLoading ? '读取中…' : '查看最新版本' }}</button><button v-if="latest" type="button" :disabled="saving" @click="continueWithLatest">保留我的修改，基于最新版本继续编辑</button></div><details v-if="latest" open><summary>最新版本 · {{ latest.name }}</summary><p v-if="latest.personalBest">最新全马 PB：{{ latest.personalBest }}</p><p v-if="latest.seasonBest">最新赛季最佳：{{ latest.seasonBest }}</p><p>{{ latest.article?.title }}</p><div class="profile-conflict-copy">{{ latest.article?.body || latest.bio || '最新版本暂无正文' }}</div></details></section>
        <form class="profile-form" @submit.prevent="save('published')">
          <fieldset :disabled="saving">
            <section v-show="editorTab==='base'" class="profile-form-section">
              <h4>基本资料</h4><div class="profile-pair"><label>姓名<input v-model="draft.name" maxlength="80" autocomplete="off" required /></label><label>性别<select v-model="draft.gender" required><option value="">请选择</option><option value="men">男子</option><option value="women">女子</option></select></label></div>
              <label>英文名<input v-model="draft.nameEn" maxlength="120" autocomplete="off" /></label>
              <div class="profile-avatar-field"><div class="profile-avatar-preview"><img v-if="avatarPreview && !imageBroken" :src="avatarPreview" :alt="draft.name || '人物头像预览'" @error="imageBroken=true" /><span v-else>{{ draft.name.slice(0,1) || '人' }}</span></div><label>头像图片地址<input v-model="draft.avatar" maxlength="2000" placeholder="https://… 或本站图片地址" /><small>使用可对应到本人的照片。</small><small v-if="imageBroken" class="profile-image-error">图片暂时无法显示，请检查地址。</small></label></div>
              <div class="profile-pair"><label>出生日期<input v-model="draft.birthDate" type="date" /></label><label>籍贯<input v-model="draft.placeOfBirth" maxlength="120" placeholder="省份或城市" /></label><label>所属队伍<input v-model="draft.team" maxlength="120" /></label><label>常驻城市<input v-model="draft.city" maxlength="120" /></label></div>
              <label>人物简介<textarea v-model="draft.bio" maxlength="1600" rows="4" placeholder="用于列表展示，用几句话介绍这位跑者。" /><small>{{ draft.bio.length }} / 1600</small></label>
              <div v-if="draft.origin==='collected' && draft.seasonRank" class="profile-collected-rank">自动采集排名：{{ draft.seasonYear }}赛季 {{ genderLabel(draft.gender) }}第 {{ draft.seasonRank }} 名<small>未人工修改的成绩与名次继续随采集更新。</small></div>
            </section>
            <section v-show="editorTab==='article'" class="profile-form-section">
              <h4>人物文章</h4><p class="profile-help">整理个人成长、重要比赛和职业转折。阅读页展示完整文章，不展示后台来源。</p>
              <label>文章标题<input v-model="draft.article.title" maxlength="160" placeholder="例如：从山路到马拉松赛场" /></label><label>文章导语<textarea v-model="draft.article.lead" rows="3" maxlength="1600" placeholder="用一段话引出这个人的跑步故事。" /></label><label>人物正文<textarea v-model="draft.article.body" rows="20" maxlength="40000" required placeholder="支持 Markdown：用 ## 小标题组织成长经历、比赛履历和人物故事。" /><small>{{ draft.article.body.length }} / 40000</small></label>
              <button class="profile-outline" type="button" @click="editorTab='preview'">预览文章</button>
            </section>
            <section v-show="editorTab==='career'" class="profile-form-section">
              <h4>{{ isPacer ? '个人成绩与配速履历' : '成绩与比赛履历' }}</h4>
              <div class="profile-pair"><label>全马个人最佳<input v-model="draft.personalBest" placeholder="2:30:00" maxlength="20" /></label><label>PB 比赛日期<input v-model="draft.eventDate" type="date" /></label></div><label>PB 赛事<input v-model="draft.eventName" maxlength="200" /></label><label>PB 比赛地点<input v-model="draft.eventVenue" maxlength="200" /></label>
              <template v-if="!isPacer"><h5>赛季成绩</h5><div class="profile-pair"><label>赛季年份<input v-model.number="draft.seasonYear" type="number" min="1900" max="2200" /></label><label>赛季最佳<input v-model="draft.seasonBest" maxlength="20" placeholder="2:30:00" /></label></div><label>赛季最佳赛事<input v-model="draft.seasonEventName" maxlength="200" /></label><label>赛季最佳比赛日期<input v-model="draft.seasonEventDate" type="date" /></label></template>
              <template v-if="isPacer">
                <div class="profile-repeat-heading"><h5>官方配速赛事</h5><button type="button" @click="addAssignment">添加配速赛事</button></div><p class="profile-help">填写已核实的 A 类赛事。公示入选与实际担任分开记录，只有“已担任”进入曾任官兔标签。</p>
                <article v-for="(entry,index) in draft.assignments" :key="entry._key" class="profile-repeat-card"><header><b>配速赛事 {{ index+1 }}</b><button type="button" :aria-label="'删除配速赛事 '+(index+1)" @click="draft.assignments.splice(index,1)">删除</button></header>
                  <label :for="'pacer-name-'+index">赛事名称 {{ index+1 }}</label><div class="profile-race-search"><input :id="'pacer-name-'+index" v-model="entry.raceName" :aria-label="'赛事名称 '+(index+1)" maxlength="200" @change="ensureRaceId(entry)" placeholder="输入赛事名称，可搜索已有赛历" /><button type="button" :disabled="raceSearching" @click="searchRaces(entry)">搜索赛事</button></div>
                  <div v-if="raceSearchKey===entry._key && raceHits.length" class="profile-race-results"><button v-for="race in raceHits" :key="race.id" type="button" @click="chooseRace(entry,race)"><b>{{ race.name }}</b><small>{{ race.raceDate }} · {{ race.city }}</small></button></div><p v-if="raceSearchKey===entry._key && raceSearchNotice" class="profile-help">{{ raceSearchNotice }}</p>
                  <div class="profile-pair"><label>比赛日期 {{ index+1 }}<input v-model="entry.raceDate" type="date" @change="ensureRaceId(entry)" /></label><label>赛事城市 {{ index+1 }}<input v-model="entry.city" maxlength="80" /></label><label>比赛距离 {{ index+1 }}<select v-model.number="entry.distanceKm"><option :value="42.195">全程马拉松 · 42.195 km</option><option :value="21.0975">半程马拉松 · 21.0975 km</option><option :value="10">10公里</option><option :value="5">5公里</option></select></label><label>目标完赛时间 {{ index+1 }}<input v-model="entry.targetTime" maxlength="20" placeholder="3:30:00" /></label><label>履历状态 {{ index+1 }}<select v-model="entry.status"><option value="provisional">入选公示</option><option value="assembled">集结名单</option><option value="published">已入选</option><option value="confirmed">已确认</option><option value="completed">已担任</option><option value="cancelled">已取消</option></select></label></div>
                  <p class="profile-assignment-pace">{{ entry.targetTime ? '目标配速约 '+targetPace(entry.targetTime,entry.distanceKm)+' / km' : '按所选比赛距离换算配速' }}<span>A 类赛事</span></p>
                  <details class="profile-race-identity"><summary>赛事关联信息</summary><label>赛事编号 {{ index+1 }}<input v-model="entry.raceId" maxlength="160" placeholder="从赛历选择或按赛事名称自动生成" @input="entry._autoRaceId=false" /></label><label>赛事年份 {{ index+1 }}<input v-model.number="entry.edition" type="number" min="1900" max="2200" placeholder="跟随比赛日期年份" @change="ensureRaceId(entry)" /></label></details>
                </article><p v-if="!draft.assignments.length" class="profile-help">还没有配速赛事，发布官兔前请至少添加一场。</p>
              </template>
              <div class="profile-repeat-heading"><h5>个人最好成绩</h5><button type="button" @click="addRecord">添加个人成绩</button></div>
              <article v-for="(entry,index) in draft.personalRecords" :key="entry._key" class="profile-repeat-card"><header><b>个人成绩 {{ index+1 }}</b><button type="button" :aria-label="'删除个人成绩 '+(index+1)" @click="draft.personalRecords.splice(index,1)">删除</button></header><div class="profile-pair"><label>项目 {{ index+1 }}<input v-model="entry.discipline" maxlength="80" placeholder="全程马拉松 / 半程马拉松" /></label><label>成绩 {{ index+1 }}<input v-model="entry.mark" maxlength="40" placeholder="2:30:00" /></label><label>成绩日期 {{ index+1 }}<input v-model="entry.date" type="date" /></label><label>比赛地点 {{ index+1 }}<input v-model="entry.venue" maxlength="200" /></label></div></article>
              <div class="profile-repeat-heading"><h5>代表性比赛</h5><button type="button" @click="addHighlight">添加比赛履历</button></div>
              <article v-for="(entry,index) in draft.careerHighlights" :key="entry._key" class="profile-repeat-card"><header><b>比赛履历 {{ index+1 }}</b><button type="button" :aria-label="'删除比赛履历 '+(index+1)" @click="draft.careerHighlights.splice(index,1)">删除</button></header><label>比赛名称 {{ index+1 }}<input v-model="entry.title" maxlength="200" /></label><div class="profile-pair"><label>比赛日期 {{ index+1 }}<input v-model="entry.date" type="date" /></label><label>比赛成绩 {{ index+1 }}<input v-model="entry.result" maxlength="40" /></label><label>比赛名次 {{ index+1 }}<input v-model="entry.position" maxlength="20" /></label></div></article>
            </section>
            <section v-show="editorTab==='preview'" class="profile-article-preview" aria-label="人物文章预览"><p>{{ isPacer ? '官兔档案' : '运动员档案' }} · {{ draft.name || '未填写姓名' }}</p><h2>{{ draft.article.title || draft.name || '未填写文章标题' }}</h2><div v-if="draft.article.lead" class="profile-preview-lead">{{ draft.article.lead }}</div><p v-if="!blocks.length" class="profile-help">写下人物正文后，在这里查看阅读效果。</p><p v-for="block in blocks" :key="block.i" :class="'preview-'+block.kind"><span v-if="block.mark">{{ block.mark }}</span><template v-for="run in block.runs" :key="run.j"><strong v-if="run.strong">{{ run.text }}</strong><template v-else>{{ run.text }}</template></template></p></section>
          </fieldset>
        </form>
        <details v-if="draft.id" class="profile-maintenance"><summary>采集资料与维护信息</summary><p>{{ draft.origin==='manual' ? '人工创建的个人档案' : '采集建立的个人档案，人工保存的修改会独立保留。' }}</p><p v-if="draft.updatedAt">最近维护：{{ date(draft.updatedAt) }}</p><p v-if="draft.verifiedAt">最近采集：{{ draft.verifiedAt }}</p><ul v-if="draft.sources?.length"><li v-for="(source,index) in draft.sources" :key="index"><a v-if="isHttps(source.url)" :href="source.url" target="_blank" rel="noopener noreferrer">{{ source.title || '公开资料' }}</a><span v-else>{{ source.title || '公开资料' }}</span></li></ul><p class="profile-help">以上信息仅供后台维护，人物阅读页不展示资料来源。</p></details>
        <footer class="profile-savebar"><div><span class="profile-status" :class="draft.status">{{ stateLabel(draft) }}</span><button v-if="draft.id && draft.status!=='archived'" type="button" :disabled="saving" @click="archive">下架档案</button><router-link v-if="draft.id && draft.isPublic" :to="'/news/profiles/'+draft.id" target="_blank">查看前台 ↗</router-link></div><div><button type="button" :disabled="saving || conflict" @click="save('draft')">存为草稿</button><button type="button" class="profile-primary" :disabled="saving || conflict" @click="save('published')">{{ saving ? '保存中…' : draft.status==='published' ? '保存并发布' : '发布档案' }}</button></div></footer>
      </section>
      <section v-else class="profile-welcome"><span><AdminIcon name="users" /></span><h3>{{ isPacer ? '从个人出发，串起配速经历。' : '成绩之外，还有值得记录的故事。' }}</h3><p>选择一份档案继续完善，<br />或为一位跑者创建新的个人文章。</p><button type="button" :disabled="saving" @click="create">{{ isPacer ? '新建官兔' : '新建运动员' }} <AdminIcon name="plus" /></button><router-link :to="'/news?tab='+profileType" target="_blank">查看前台人物列表 ↗</router-link></section>
    </div>
  </section>
</template>

<script setup>
import {computed,nextTick,onBeforeUnmount,ref,watch} from 'vue';
import AdminIcon from './AdminIcon.vue';
import {parseGuide} from '../../guide-md';
const props=defineProps({request:{type:Function,required:true},refreshKey:Number,sessionToken:String,profileType:{type:String,default:'athlete'}});
const editorElement=ref(null);
async function revealEditor(){await nextTick();const editor=editorElement.value;if(!editor)return;if(matchMedia('(max-width:899px)').matches)editor.scrollIntoView({block:'start'});editor.querySelector('input,textarea')?.focus({preventScroll:true});}
const isPacer=computed(()=>props.profileType==='pacer');
const tabs=computed(()=>[{id:'base',label:'基本资料'},{id:'article',label:'人物文章'},{id:'career',label:isPacer.value?'配速履历':'成绩履历'},{id:'preview',label:'文章预览'}]);
const rows=ref([]),total=ref(0),page=ref(1),pages=ref(1),query=ref(''),gender=ref(''),status=ref(''),draft=ref(null),loading=ref(false),opening=ref(false),saving=ref(false),error=ref(''),notice=ref(''),editorTab=ref('base'),imageBroken=ref(false),conflict=ref(false),conflictLoading=ref(false),latest=ref(null),raceSearching=ref(false),raceSearchKey=ref(''),raceHits=ref([]),raceSearchNotice=ref('');
const blocks=computed(()=>parseGuide(draft.value?.article?.body||''));
const avatarPreview=computed(()=>safeImage(draft.value?.avatar));
const publicDescription=computed(()=>!draft.value?.id?'新档案尚未发布':draft.value.isPublic?(draft.value.hasDraft?'前台保留已发布版本，当前修改尚未发布。':'当前已在前台公开。'):draft.value.status==='archived'?'档案已下架，发布后恢复展示。':'草稿仅在后台可见。');
let generation=0,listTicket=0,editorTicket=0,raceTicket=0,disposed=false,keyNumber=0,openedBaseline=null;
const localDrafts=new Map();
const clone=value=>JSON.parse(JSON.stringify(value));
const key=()=>String(++keyNumber);
const currentYear=()=>Number(new Intl.DateTimeFormat('en',{timeZone:'Asia/Shanghai',year:'numeric'}).format(new Date()));
function active(epoch){return !disposed&&epoch===generation&&props.sessionToken===sessionStorage.getItem('marathon_admin');}
function genderLabel(value){return value==='men'?'男子':value==='women'?'女子':'';}
function stateLabel(row){return row.status==='archived'?'已下架':row.status==='draft'?'草稿':'已发布';}
function date(value){const d=new Date(value);return Number.isFinite(d.getTime())?new Intl.DateTimeFormat('zh-CN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Shanghai'}).format(d):'';}
function isHttps(value){try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password;}catch{return false;}}
function safeImage(value){const v=String(value||'').trim();return isHttps(v)||(/^\/(?!\/)[^\s\\]*$/.test(v)&&!v.split('/').includes('..'))?v:'';}
function prepare(profile={}){const value={name:'',nameEn:'',gender:'',avatar:'',bio:'',birthDate:'',placeOfBirth:'',team:'',city:'',personalBest:'',eventDate:'',eventName:'',eventVenue:'',seasonBest:'',seasonYear:currentYear(),seasonEventDate:'',seasonEventName:'',personalRecords:[],careerHighlights:[],assignments:[],status:'draft',revision:0,baseVersion:'',hasDraft:false,isPublic:false,origin:'manual',...clone(profile)};value.article={title:'',lead:'',body:'',...(value.article||{})};for(const field of ['name','nameEn','gender','avatar','bio','birthDate','placeOfBirth','team','city','personalBest','eventDate','eventName','eventVenue','seasonBest','seasonEventDate','seasonEventName'])value[field]=String(value[field]||'');for(const field of ['personalRecords','careerHighlights','assignments'])value[field]=(value[field]||[]).map(row=>({...row,...(field==='assignments'?{distanceKm:Number(row.distanceKm)||42.195}:{}),_key:key()}));return value;}
function remember(){if(draft.value)localDrafts.set(draft.value.id||'new',{draft:clone(draft.value),baseline:clone(openedBaseline)});}
function resetConflict(){conflict.value=false;latest.value=null;conflictLoading.value=false;}
function resetRaceSearch(){raceTicket++;raceSearchKey.value='';raceHits.value=[];raceSearchNotice.value='';raceSearching.value=false;}
async function load(){const epoch=generation,ticket=++listTicket;if(!active(epoch))return;loading.value=true;error.value='';try{const data=await props.request('/admin/content/profiles?'+new URLSearchParams({type:props.profileType,page:String(page.value),pageSize:'12',q:query.value,gender:gender.value,status:status.value}));if(!active(epoch)||ticket!==listTicket)return;rows.value=data.profiles||[];total.value=data.total||0;pages.value=data.pages||1;page.value=data.page||1;}catch(e){if(active(epoch)&&ticket===listTicket)error.value=e.message||'人物档案暂时无法加载。';}finally{if(active(epoch)&&ticket===listTicket)loading.value=false;}}
function create(){if(saving.value)return;remember();editorTicket++;opening.value=false;const remembered=localDrafts.get('new');draft.value=prepare(remembered?.draft||{type:props.profileType});openedBaseline=remembered?clone(remembered.baseline):editableState(draft.value);editorTab.value='base';error.value='';notice.value=remembered?'已恢复未保存的新档案。':'';imageBroken.value=false;resetConflict();resetRaceSearch();revealEditor();}
async function open(row){if(saving.value)return;remember();const epoch=generation,ticket=++editorTicket;opening.value=true;error.value='';notice.value='';try{const data=await props.request('/admin/content/profiles/'+encodeURIComponent(row.id));if(!active(epoch)||ticket!==editorTicket)return;const remembered=localDrafts.get(row.id);draft.value=prepare(remembered?.draft||data.profile);openedBaseline=remembered?clone(remembered.baseline):editableState(draft.value);editorTab.value='base';if(remembered)notice.value='已恢复这份档案在当前页面中保留的修改。';imageBroken.value=false;resetConflict();resetRaceSearch();revealEditor();}catch(e){if(active(epoch)&&ticket===editorTicket)error.value=e.message||'这份人物档案暂时无法打开。';}finally{if(active(epoch)&&ticket===editorTicket)opening.value=false;}}
function close(){if(saving.value)return;remember();editorTicket++;opening.value=false;draft.value=null;notice.value='当前修改已保留在本页面，重新选择可继续编辑。';resetConflict();resetRaceSearch();}
function search(){if(saving.value)return;page.value=1;load();}
function turn(delta){if(saving.value||loading.value)return;page.value=Math.max(1,Math.min(pages.value,page.value+delta));load();}
function strip(rows,fields){return rows.map(row=>Object.fromEntries(fields.map(field=>[field,row[field]??''])));}
function editableState(v){const body={};for(const field of ['name','nameEn','gender','avatar','bio','birthDate','placeOfBirth','team','city','personalBest','eventDate','eventName','eventVenue','seasonBest','seasonEventDate','seasonEventName'])body[field]=v[field]||'';body.seasonYear=v.seasonYear!==''&&v.seasonYear!=null?Number(v.seasonYear):'';body.article={title:v.article.title||'',lead:v.article.lead||'',body:v.article.body||''};body.personalRecords=strip(v.personalRecords,['discipline','mark','date','venue']);body.careerHighlights=strip(v.careerHighlights,['date','title','result','position']);if(isPacer.value)body.assignments=v.assignments.map(row=>({raceId:row.raceId||'',raceName:row.raceName||'',raceDate:row.raceDate||'',city:row.city||'',raceGrade:'A',targetTime:row.targetTime||'',distanceKm:Number(row.distanceKm)||42.195,pace:targetPace(row.targetTime,row.distanceKm),status:row.status||'provisional',edition:Number(row.edition)||Number(row.raceDate?.slice(0,4))||currentYear()}));return body;}
function bodyFor(state){const v=draft.value;for(const assignment of v.assignments)ensureRaceId(assignment);const body={type:props.profileType,status:state,revision:v.revision,baseVersion:v.baseVersion,...editableState(v)};if(body.seasonYear==='')delete body.seasonYear;return body;}
async function save(state){if(saving.value||!draft.value||conflict.value)return;const epoch=generation,ticket=editorTicket;if(!active(epoch))return;const body=bodyFor(state),id=draft.value.id;saving.value=true;error.value='';notice.value='';try{const data=await props.request('/admin/content/profiles'+(id?'/'+encodeURIComponent(id):''),{method:id?'PUT':'POST',body:JSON.stringify(body)});if(!active(epoch)||ticket!==editorTicket)return;localDrafts.delete(id||'new');draft.value=prepare(data.profile);openedBaseline=editableState(draft.value);resetConflict();notice.value=state==='published'?'人物档案已发布，前台列表与详情已更新。':draft.value.isPublic?'草稿已保存，前台继续展示原已发布版本。':'草稿已保存，可继续补充资料。';await load();}catch(e){if(active(epoch)&&ticket===editorTicket){if(e.status===409){conflict.value=true;error.value='档案或采集资料已有更新，请先查看最新版本；本地修改仍保留。';}else error.value=e.message||'保存失败，当前修改仍保留，请稍后重试。';}}finally{if(active(epoch)&&ticket===editorTicket)saving.value=false;}}
async function archive(){if(saving.value||!draft.value?.id)return;const epoch=generation,ticket=editorTicket;if(!active(epoch))return;const local=clone(draft.value);saving.value=true;error.value='';notice.value='';try{const data=await props.request('/admin/content/profiles/'+encodeURIComponent(draft.value.id),{method:'DELETE',body:JSON.stringify({revision:draft.value.revision,baseVersion:draft.value.baseVersion})});if(!active(epoch)||ticket!==editorTicket)return;localDrafts.delete(draft.value.id);const saved=data.profile||{status:'archived',isPublic:false,revision:draft.value.revision+1};const metadata=Object.fromEntries(['status','isPublic','revision','baseVersion','hasDraft','updatedAt'].filter(field=>Object.hasOwn(saved,field)).map(field=>[field,saved[field]]));draft.value=prepare({...local,...metadata});resetConflict();notice.value='档案已下架，当前编辑内容仍保留，可存草稿或重新发布。';await load();}catch(e){if(active(epoch)&&ticket===editorTicket){if(e.status===409)conflict.value=true;error.value=e.status===409?'档案已有更新，请查看最新版本后再操作。':e.message||'下架失败，请重试。';}}finally{if(active(epoch)&&ticket===editorTicket)saving.value=false;}}
async function readLatest(){if(!draft.value?.id||conflictLoading.value)return;const epoch=generation,ticket=editorTicket;conflictLoading.value=true;try{const data=await props.request('/admin/content/profiles/'+encodeURIComponent(draft.value.id));if(active(epoch)&&ticket===editorTicket)latest.value=data.profile;}catch(e){if(active(epoch)&&ticket===editorTicket)error.value=e.message||'最新版本暂时无法读取，当前修改仍保留。';}finally{if(active(epoch)&&ticket===editorTicket)conflictLoading.value=false;}}
function continueWithLatest(){if(!latest.value||!draft.value)return;const local=editableState(draft.value),baseline=openedBaseline||{},fresh=prepare(latest.value),freshBaseline=editableState(fresh),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);for(const field of Object.keys(local)){if(field==='article'){for(const part of ['title','lead','body'])if(!same(local.article[part],baseline.article?.[part]))fresh.article[part]=local.article[part];}else if(!same(local[field],baseline[field]))fresh[field]=Array.isArray(local[field])?local[field].map(row=>({...clone(row),_key:key()})):clone(local[field]);}draft.value=fresh;openedBaseline=freshBaseline;resetConflict();error.value='';notice.value='已保留你实际修改的内容，其他资料采用最新版本。请核对后保存。';}
function addRecord(){draft.value.personalRecords.push({discipline:'',mark:'',date:'',venue:'',_key:key()});}
function addHighlight(){draft.value.careerHighlights.push({date:'',title:'',result:'',position:'',_key:key()});}
function addAssignment(){draft.value.assignments.push({raceId:'',raceName:'',raceDate:'',city:'',raceGrade:'A',targetTime:'',distanceKm:42.195,pace:'',status:'provisional',edition:'',_key:key()});}
function raceHash(value){let number=2166136261;for(const char of value.normalize('NFKC').trim()){number^=char.codePointAt(0);number=Math.imul(number,16777619);}return(number>>>0).toString(36);}
function ensureRaceId(entry){if((entry.raceId&&!entry._autoRaceId)||!entry.raceName?.trim())return;const edition=Number(entry.edition)||Number(entry.raceDate?.slice(0,4))||currentYear();entry.raceId='editorial-race-'+edition+'-'+raceHash(entry.raceName);entry._autoRaceId=true;}
function targetPace(value,distanceKm=42.195){const m=String(value||'').match(/^(\d{1,2}):([0-5]\d)(?::([0-5]\d))?$/);if(!m)return '';const seconds=Math.round((Number(m[1])*3600+Number(m[2])*60+Number(m[3]||0))/(Number(distanceKm)||42.195));return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');}
async function searchRaces(entry){if(saving.value)return;const text=entry.raceName.trim();resetRaceSearch();raceSearchKey.value=entry._key;if(!text){raceSearchNotice.value='先填写赛事名称，再搜索已有赛历。';return;}const epoch=generation,ticket=++raceTicket;raceSearching.value=true;try{const [people,catalog]=await Promise.allSettled([props.request('/content/profiles?type=pacer&pageSize=1&q='+encodeURIComponent(text)),props.request('/admin/races?when=all&q='+encodeURIComponent(text)+'&page=1&pageSize=6')]);if(!active(epoch)||ticket!==raceTicket)return;const needle=text.toLowerCase(),personData=people.status==='fulfilled'?people.value:{},catalogData=catalog.status==='fulfilled'?catalog.value:{};const existing=(personData.meta?.raceFilters||[]).filter(r=>String(r.name||'').toLowerCase().includes(needle)).slice(0,6).map(r=>{const assignment=(personData.profiles||[]).flatMap(p=>p.assignments||[]).find(a=>String(a.raceId)===String(r.id));return {...r,raceDate:assignment?.raceDate||'',city:assignment?.city||''};});raceHits.value=[...existing,...(catalogData.races||[]).filter(r=>!existing.some(a=>a.name===r.name))].slice(0,8);if(!raceHits.value.length)raceSearchNotice.value=people.status==='rejected'&&catalog.status==='rejected'?'赛事搜索暂时不可用，可先手动填写。':'赛历中未找到，可直接填写核实后的赛事名称与日期。';}catch(e){if(active(epoch)&&ticket===raceTicket)raceSearchNotice.value='赛事搜索暂时不可用，可先手动填写。';}finally{if(active(epoch)&&ticket===raceTicket)raceSearching.value=false;}}
function chooseRace(entry,race){entry.raceId=race.id;entry._autoRaceId=false;entry.raceName=race.name;entry.raceDate=race.raceDate||entry.raceDate||'';entry.city=race.city||entry.city||'';entry.edition=Number(race.edition)||Number(race.raceDate?.slice(0,4))||entry.edition;resetRaceSearch();}
watch(()=>draft.value?.avatar,()=>{imageBroken.value=false;});
watch(()=>props.refreshKey,()=>{if(!saving.value)load();});
watch(()=>props.sessionToken,()=>{generation++;listTicket++;editorTicket++;raceTicket++;rows.value=[];draft.value=null;localDrafts.clear();resetConflict();resetRaceSearch();saving.value=false;opening.value=false;loading.value=false;error.value='';notice.value='';if(props.sessionToken)load();});
onBeforeUnmount(()=>{disposed=true;generation++;listTicket++;editorTicket++;raceTicket++;localDrafts.clear();draft.value=null;rows.value=[];});
load();
</script>

<style scoped>
.profile-admin{color:var(--ink);min-width:0;font-size:14px}
.profile-admin *{box-sizing:border-box}
.profile-admin button,.profile-admin input,.profile-admin select,.profile-admin textarea{font:inherit;letter-spacing:normal}
.profile-admin button{cursor:pointer;min-height:44px;border-radius:10px}
.profile-admin button:disabled{cursor:default;opacity:.5}
.profile-admin button:focus-visible,.profile-admin input:focus-visible,.profile-admin select:focus-visible,.profile-admin textarea:focus-visible{outline:2px solid var(--accent);outline-offset:3px}
.profile-admin svg{width:18px;height:18px;flex:none}
.profile-intro{display:flex;align-items:center;justify-content:space-between;gap:22px;background:#fff;border:0;border-radius:12px;padding:16px 20px;margin-bottom:16px}
.profile-intro>div{min-width:0}
.profile-eyebrow{font-size:12px;color:var(--muted);margin:0 0 10px}
.profile-intro h2{font-size:18px;line-height:1.5;font-weight:600;margin:0 0 4px}
.profile-intro>div>p:last-child{font-size:13px;line-height:1.8;color:var(--muted);margin:0}
.profile-primary{display:inline-flex;align-items:center;justify-content:center;gap:8px;flex:none;white-space:nowrap;background:var(--accent);border:1px solid var(--accent);color:white;padding:10px 16px;font-weight:600}
.profile-workspace{display:grid;grid-template-columns:minmax(260px,.78fr) minmax(0,1.5fr);gap:20px;align-items:start}
.profile-library,.profile-editor,.profile-welcome{min-width:0;background:#fff;border:1px solid var(--line);border-radius:12px;overflow:hidden}
.profile-library-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:19px 18px 12px}
.profile-library-head h3{font-size:17px;line-height:1.6;margin:0;font-weight:600}
.profile-library-head small{font-size:12px;color:var(--muted);font-weight:400;margin-left:5px}
.profile-library-head>span{font-size:12px;color:var(--muted);white-space:nowrap}
.profile-search{display:flex;gap:7px;padding:0 18px 12px}
.profile-search input{flex:1;min-width:0;width:100%;border:1px solid var(--line);border-radius:9px;padding:10px 11px;min-height:44px;background:var(--field-bg)}
.profile-search button{flex:0 0 50px;padding:0 6px;color:var(--ink-secondary);background:white;border:1px solid var(--line)}
.profile-filters{display:grid;grid-template-columns:1fr 1fr;gap:10px;padding:0 18px 17px}
.profile-filters label{font-size:12px;color:var(--muted);min-width:0}
.profile-filters select{margin-top:5px;min-width:0;width:100%;min-height:42px;background:white;color:var(--ink);border:1px solid var(--line);border-radius:8px;padding:6px;font-size:13px}
.profile-row{display:block;text-align:left;width:100%;padding:16px 18px;border:0;border-top:1px solid var(--line);background:white;border-radius:0!important}
.profile-row.selected{background:var(--accent-soft);box-shadow:inset 3px 0 var(--accent)}
.profile-row-top{display:flex;align-items:center;gap:10px;min-width:0}
.profile-initial{display:grid;place-items:center;flex:none;width:38px;height:38px;border-radius:50%;background:var(--field-bg);color:var(--accent);font-size:17px;font-weight:600}
.profile-row-top>div{min-width:0;flex:1}
.profile-row h4{font-size:15px;line-height:1.6;font-weight:600;margin:0;overflow-wrap:anywhere}
.profile-row-top>div>span{display:block;font-size:12px;color:var(--muted);line-height:1.7;overflow-wrap:anywhere}
.profile-status{display:inline-block;flex:none;font-size:12px;line-height:1.5;border-radius:5px;padding:3px 7px;background:var(--field-bg);color:var(--muted);white-space:nowrap}
.profile-status.published{background:var(--chip);color:var(--ink-secondary)}
.profile-status.draft{background:var(--line);color:var(--accent)}
.profile-row>p{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere;font-size:12px;line-height:1.8;color:var(--muted);margin:11px 0}
.profile-row footer{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;color:var(--muted)}
.profile-row footer>span:last-child{display:flex;align-items:center;gap:3px;white-space:nowrap}
.profile-row footer svg{width:14px;height:14px}
.profile-empty{padding:42px 20px;color:var(--muted);text-align:center;line-height:1.9;font-size:13px}
.profile-empty>svg{width:30px;height:30px;display:block;margin:0 auto 13px}
.profile-empty b{display:block;color:var(--ink);font-size:15px}
.profile-empty p{margin:10px 0 0}
.profile-pager{display:flex;align-items:center;justify-content:center;gap:13px;font-size:12px;padding:12px}
.profile-pager button{border:0;color:var(--ink-secondary);background:white;padding:5px;font-size:12px}
.profile-editor-head{display:flex;align-items:flex-start;justify-content:space-between;gap:15px;padding:22px 24px 16px}
.profile-editor-head>div{min-width:0}
.profile-editor-head p{color:var(--muted);font-size:12px;margin:0 0 7px}
.profile-editor-head h3{font-size:22px;line-height:1.5;font-weight:600;margin:0 0 5px;overflow-wrap:anywhere}
.profile-editor-head span{font-size:12px;color:var(--muted);line-height:1.8}
.profile-close{width:44px;flex:none;font-size:25px!important;color:var(--muted);background:white;border:0;padding:0}
.profile-editor-tabs{display:flex;gap:22px;border-bottom:1px solid var(--line);padding:0 24px;overflow-x:auto;scrollbar-width:none}
.profile-editor-tabs button{flex:none;border:0;border-bottom:2px solid transparent;border-radius:0;background:white;color:var(--muted);padding:10px 0;font-size:13px}
.profile-editor-tabs button.on{border-bottom-color:var(--accent);color:var(--accent)}
.profile-form{margin:0}
.profile-form>fieldset{border:0;padding:0;margin:0;min-width:0}
.profile-form-section{padding:24px;min-width:0}
.profile-form-section h4{margin:0 0 20px;font-size:17px;font-weight:600}
.profile-form-section h5{font-size:15px;margin:24px 0 16px;font-weight:600}
.profile-form label{display:flex;flex-direction:column;gap:7px;margin:0 0 17px;font-size:13px;color:var(--ink-secondary);line-height:1.6;min-width:0}
.profile-form input,.profile-form textarea,.profile-form select{min-width:0;width:100%;padding:10px 11px;border:1px solid var(--line);border-radius:9px;color:var(--ink);background:white;line-height:1.6;min-height:44px;font-size:14px}
.profile-form textarea{resize:vertical}
.profile-form label>small{font-size:12px;color:var(--muted);line-height:1.7}
.profile-pair{display:grid;grid-template-columns:1fr 1fr;gap:0 16px;min-width:0}
.profile-avatar-field{display:flex;align-items:flex-start;gap:16px;margin:4px 0 6px;min-width:0}
.profile-avatar-field>label{flex:1;min-width:0}
.profile-avatar-preview{display:grid;place-items:center;flex:none;width:72px;height:72px;border-radius:50%;overflow:hidden;background:var(--accent-soft);color:var(--accent);font-size:25px;font-weight:600;margin-top:26px}
.profile-avatar-preview img{width:100%;height:100%;object-fit:cover}
.profile-form .profile-image-error{color:var(--accent)}
.profile-help{font-size:12px;line-height:1.9;color:var(--muted);margin:0 0 18px;overflow-wrap:anywhere}
.profile-collected-rank{border-radius:9px;padding:13px 15px;background:var(--field-bg);font-size:13px;line-height:1.8}
.profile-collected-rank small{display:block;color:var(--muted);font-size:12px}
.profile-outline{border:1px solid var(--line);background:white;color:var(--ink-secondary);padding:9px 14px}
.profile-repeat-heading{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:24px 0 13px}
.profile-repeat-heading h5{margin:0}
.profile-repeat-heading>button{background:white;border:1px solid var(--line);color:var(--ink-secondary);font-size:12px;padding:7px 11px;flex:none}
.profile-repeat-card{border:1px solid var(--line);border-radius:10px;padding:16px;margin-bottom:13px;min-width:0}
.profile-repeat-card>header{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px}
.profile-repeat-card>header>b{font-size:13px;font-weight:600}
.profile-repeat-card>header>button{min-height:34px;font-size:12px;border:0;background:white;color:var(--muted);padding:5px}
.profile-repeat-card>label:last-child,.profile-repeat-card .profile-pair>label:last-child{margin-bottom:0}
.profile-race-search{display:flex;gap:7px;min-width:0;margin:-10px 0 17px}
.profile-race-search input{flex:1}
.profile-race-search button{flex:none;width:78px;background:var(--field-bg);border:1px solid var(--line);color:var(--ink-secondary);font-size:12px}
.profile-race-results{border:1px solid var(--line);border-radius:9px;overflow:hidden;margin:-8px 0 17px}
.profile-race-results button{display:block;width:100%;border:0;border-radius:0;text-align:left;background:white;padding:10px;font-size:12px;line-height:1.7}
.profile-race-results button+button{border-top:1px solid var(--line)}
.profile-race-results b,.profile-race-results small{display:block;font-weight:400;overflow-wrap:anywhere}
.profile-race-results small{color:var(--muted);font-size:12px}
.profile-assignment-pace{display:flex;flex-wrap:wrap;align-items:center;gap:7px;font-size:12px;line-height:1.8;color:var(--muted);margin:13px 0 0}
.profile-assignment-pace span{border:1px solid var(--line);border-radius:4px;padding:1px 6px;font-size:12px;white-space:nowrap}
.profile-race-identity{margin-top:14px;font-size:12px;color:var(--muted)}
.profile-race-identity summary{cursor:pointer;margin-bottom:12px}
.profile-maintenance{border-top:1px solid var(--line);font-size:12px;line-height:1.9;color:var(--muted);padding:16px 24px}
.profile-maintenance summary{cursor:pointer;color:var(--ink-secondary)}
.profile-maintenance p{margin:9px 0}
.profile-maintenance ul{padding-left:20px}
.profile-maintenance a{color:var(--ink-secondary);overflow-wrap:anywhere}
.profile-savebar{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;padding:16px 20px;border-top:1px solid var(--line);background:#fff}
.profile-savebar>div{display:flex;align-items:center;flex-wrap:wrap;gap:8px}
.profile-savebar>div:last-child{margin-left:auto}
.profile-savebar button:not(.profile-primary){border:1px solid var(--line);background:white;color:var(--ink-secondary);padding:8px 12px;font-size:13px}
.profile-savebar>div:first-child>button{border:0;padding:8px 4px;color:var(--muted);font-size:12px}
.profile-savebar a{font-size:12px;color:var(--muted);text-decoration:none;white-space:nowrap}
.profile-savebar .profile-primary{font-size:13px;padding:9px 13px}
.profile-article-preview{padding:28px;overflow-wrap:anywhere;min-height:350px;line-height:2}
.profile-article-preview>p:first-child{font-size:12px;color:var(--accent);margin:0}
.profile-article-preview h2{font-size:24px;line-height:1.6;margin:16px 0}
.profile-preview-lead{font-size:14px;color:var(--ink-secondary);line-height:1.9;background:var(--field-bg);padding:15px 17px;border-radius:9px;margin:18px 0 25px;white-space:pre-line}
.profile-article-preview .preview-p,.profile-article-preview .preview-li,.profile-article-preview .preview-oli{font-size:14px;line-height:2;margin:12px 0}
.profile-article-preview .preview-h1{font-size:23px;font-weight:600;margin:25px 0 12px}
.profile-article-preview .preview-h2{font-size:20px;font-weight:600;margin:25px 0 12px}
.profile-article-preview .preview-h3,.profile-article-preview .preview-h4{font-size:17px;font-weight:600;margin:22px 0 10px}
.profile-welcome{display:flex;align-items:center;justify-content:center;flex-direction:column;min-height:450px;padding:35px 23px;text-align:center}
.profile-welcome>span{display:grid;place-items:center;width:64px;height:64px;background:var(--field-bg);border-radius:12px;color:var(--ink-secondary)}
.profile-welcome>span>svg{width:30px;height:30px}
.profile-welcome h3{font-size:20px;line-height:1.6;font-weight:600;margin:24px 0 10px}
.profile-welcome p{font-size:13px;color:var(--muted);line-height:1.9;margin:0 0 20px}
.profile-welcome>button{display:flex;align-items:center;gap:16px;border:1px solid var(--line);background:white;padding:9px 15px;color:var(--ink-secondary)}
.profile-welcome>a{font-size:12px;color:var(--muted);text-decoration:none;margin-top:20px}
.profile-error,.profile-notice{padding:13px 16px;border-radius:9px;font-size:13px;line-height:1.8;overflow-wrap:anywhere;margin:0 0 16px}
.profile-error{color:var(--accent);background:var(--chip)}
.profile-error button{border:0;background:none;color:inherit;padding:0 8px;min-height:30px;text-decoration:underline}
.profile-notice{background:var(--chip);color:var(--ink-secondary)}
.profile-conflict{margin:18px 22px 0;padding:15px;background:var(--chip);border:1px solid var(--line);border-radius:9px;font-size:13px;line-height:1.8;overflow-wrap:anywhere}
.profile-conflict b{font-weight:600}
.profile-conflict p{margin:7px 0}
.profile-conflict>div{display:flex;gap:8px;flex-wrap:wrap}
.profile-conflict button{padding:7px 10px;font-size:12px;background:white;color:var(--ink-secondary);border:1px solid var(--line)}
.profile-conflict details{margin-top:13px}
.profile-conflict summary{cursor:pointer}
.profile-conflict-copy{white-space:pre-wrap;max-height:220px;overflow-y:auto;background:#fff;padding:12px;font-size:12px;border:1px solid var(--line);border-radius:8px}

@media(max-width:1199px){.profile-workspace{grid-template-columns:minmax(230px,.75fr) minmax(0,1.3fr);gap:16px}
.profile-intro{padding:16px 20px}
.profile-intro h2{font-size:18px}
.profile-form-section,.profile-editor-head{padding:20px}
.profile-editor-tabs{padding:0 20px;gap:17px}
.profile-pair{grid-template-columns:1fr;gap:0}
.profile-article-preview{padding:23px}
.profile-avatar-field{gap:12px}
.profile-avatar-preview{width:58px;height:58px}
.profile-maintenance{padding:15px 20px}
}

@media(max-width:899px){.profile-workspace{grid-template-columns:minmax(0,1fr)}
.profile-workspace.editing .profile-editor{order:-1;scroll-margin-top:72px}
.profile-workspace.editing .profile-library{max-height:330px;overflow-y:auto}
.profile-intro{align-items:flex-start;flex-direction:column;gap:16px}
.profile-intro>.profile-primary{width:100%}
.profile-welcome{min-height:330px}
.profile-pair{grid-template-columns:1fr 1fr;gap:0 14px}
}

@media(max-width:479px){.profile-intro{padding:16px}
.profile-intro h2{font-size:18px}
.profile-intro>div>p:last-child{font-size:12px}
.profile-form-section{padding:18px}
.profile-editor-head{padding:19px 18px 15px}
.profile-editor-head h3{font-size:20px}
.profile-editor-tabs{padding:0 18px;gap:18px}
.profile-editor-tabs button{font-size:12px}
.profile-pair{grid-template-columns:1fr;gap:0}
.profile-repeat-card{padding:13px}
.profile-avatar-field{flex-direction:column;gap:10px}
.profile-avatar-preview{margin-top:0;width:64px;height:64px}
.profile-avatar-field>label{width:100%}
.profile-savebar{padding:14px;align-items:stretch;flex-direction:column;gap:10px}
.profile-savebar>div:first-child{justify-content:space-between}
.profile-savebar>div:last-child{margin-left:0;display:grid;grid-template-columns:1fr 1fr}
.profile-savebar button{min-width:0}
.profile-savebar .profile-primary{white-space:normal}
.profile-repeat-heading{align-items:center;gap:7px}
.profile-repeat-heading h5{font-size:14px}
.profile-repeat-heading>button{font-size:12px;padding:7px 8px}
.profile-article-preview{padding:22px 18px}
.profile-article-preview h2{font-size:22px}
.profile-maintenance{padding:14px 18px}
.profile-conflict{margin:15px 15px 0;padding:12px}
.profile-conflict>div{display:grid;grid-template-columns:minmax(0,1fr)}
.profile-conflict button{white-space:normal}
.profile-library-head{padding-right:15px;padding-left:15px}
.profile-search{padding-right:15px;padding-left:15px}
.profile-filters{padding-right:15px;padding-left:15px}
.profile-row{padding-right:15px;padding-left:15px}
}

</style>
