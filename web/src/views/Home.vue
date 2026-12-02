<template>
  <main class="home-page" :class="{ 'finder-open': searching }" :style="pageMinHeight ? { minHeight: pageMinHeight + 'px' } : undefined">
    <section class="home-top">
      <header class="destination-hero">
        <img v-if="!failedHeroPhotos[heroCityKey]" :key="heroCityKey" class="destination-photo" :class="heroCityKey" :src="shortcutArtRoot + heroCityKey + '-harbor.webp'" alt="" fetchpriority="high" @error="failedHeroPhotos[heroCityKey] = true" />
        <div class="destination-inner">
          <div class="home-brand-row"><BrandWordmark inverse /><span class="home-date">{{ todayLabel }}</span></div>
          <div class="hero-heading"><h1>下一站，去哪跑？</h1>
            <span v-if="!failedHeroPhotos[heroCityKey]" class="hero-city"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2.4"/></svg>{{ heroPlace }}</span>
          </div>
        </div>
      </header>
      <form class="race-finder home-search" role="search" aria-label="赛事查询" @submit.prevent="submitSearch">
        <div class="finder-controls">
          <label class="finder-field keyword-field"><span>赛事 / 城市</span>
            <span class="input-row"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.8"/><path d="m16 16 4.5 4.5"/></svg><input v-model="draftKeyword" class="finder-keyword" aria-label="搜索赛事名称或城市" placeholder="输入赛事名称或城市" type="search" enterkeyhint="search" /></span>
          </label>
          <label class="finder-field select-field"><span>比赛月份</span>
            <select v-model="draftMonth" class="finder-month" aria-label="比赛月份"><option value="">不限月份</option><option v-for="value in finderMonths" :key="value" :value="value">{{ formatMonth(value) }}</option></select>
          </label>
          <label class="finder-field select-field"><span>参赛项目</span>
            <select v-model="draftDistance" class="finder-project" aria-label="参赛项目"><option value="">不限项目</option><option v-for="item in distanceOptions.slice(1)" :key="item.value" :value="item.value">{{ item.label }}</option></select>
          </label>
          <button type="submit" class="finder-submit">查找赛事<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 10h13m-5.5-5.5L16 10l-5.5 5.5"/></svg></button>
        </div>
      </form>
      <nav v-if="!searching" class="home-shortcuts" aria-label="常用功能">
        <router-link v-for="item in quickLinks" :key="item.to" :to="item.to">
          <img class="shortcut-plate" :src="shortcutArtRoot + item.icon + '.svg'" width="64" height="52" alt="" />
          <span>{{ item.label }}</span>
        </router-link>
      </nav>
    </section>
    <section v-if="!searching && (cover || brief || athlete)" class="home-edition" :class="{ 'without-cover': !cover, 'cover-only': !brief && !athlete }" aria-label="本期赛事与人物">
      <div class="edition-heading"><h2>近期赛场</h2>
        <div v-if="covers.length > 1" class="cover-picker" role="group" aria-label="同日赛事封面">
          <span class="picker-caption">同日开跑</span>
          <div class="picker-cities">
            <button v-for="item in covers" :key="item.raceId" type="button"
              :aria-pressed="item.raceId === cover.raceId" @click="chooseCover(item)">
              {{ shortCoverTitle(item) }}
            </button>
          </div>
        </div>
      </div>
      <div v-if="cover" class="edition-lead">
        <router-link class="edition-cover" :class="{ 'long-title': coverTitle.length > 11 }" :to="coverUrl"
          @touchstart.passive="startCoverSwipe" @touchcancel="swipeOrigin = null" @touchend="finishCoverSwipe">
          <img v-if="cover.cityKey && !failedCovers[cover.cityKey]" :key="cover.cityKey" class="cover-art" :src="coverArt" alt="" @error="failedCovers[cover.cityKey]=true" />
          <div class="cover-copy">
            <span class="cover-kicker">{{ cover.edition ? cover.edition + ' · ' : '' }}{{ cover.kind === 'archive' ? '赛事档案' : '比赛日' }}</span>
            <h2>{{ coverTitle }}</h2>
            <div v-if="cover.date || coverDistances" class="cover-facts"><time v-if="cover.date" :datetime="cover.date">{{ cover.date.slice(5).replace('-', '.') }}</time><span v-if="coverDistances">{{ coverDistances }}</span></div>
            <span class="cover-action">{{ cover.kind === 'archive' ? '翻阅赛事档案' : '查看本届赛事' }}<span aria-hidden="true">↗</span></span>
          </div>
          <small v-if="cover.cityKey && !failedCovers[cover.cityKey]" class="art-credit">城市插画</small>
        </router-link>

      </div>
      <div v-if="brief || athlete" class="edition-side">
        <router-link v-if="brief" class="edition-news" :to="'/news/' + encodeURIComponent(brief.id)">
          <div class="side-heading"><span>赛事快讯</span><span class="side-arrow" aria-hidden="true">↗</span></div>
          <h3>{{ brief.title }}</h3>
          <div v-if="brief.city || brief.date" class="dispatch-facts"><span>{{ brief.city }}</span><time v-if="brief.date" :datetime="brief.date">{{ brief.date.slice(0,10).replaceAll('-', '.') }}</time></div>
        </router-link>
        <router-link v-if="athlete" class="edition-athlete" :to="'/news/profiles/' + encodeURIComponent(athlete.id)">
          <img v-if="!athleteImageFailed" class="athlete-art" :src="athleteArtwork" alt="" @error="athleteImageFailed=true" />
          <div class="side-heading"><span>赛道人物</span><span class="side-arrow" aria-hidden="true">↗</span></div>
          <h3>{{ athlete.name }}</h3>
          <span v-if="athlete.pb" class="athlete-mark"><b>{{ athlete.pb }}</b><small>全马 PB</small></span>
        </router-link>
      </div>
    </section>
    <section v-if="!searching" class="home-catalog" aria-labelledby="catalog-heading">
      <div class="catalog-heading"><h2 id="catalog-heading">热门赛事档案</h2><router-link class="catalog-all" to="/race-catalog">全部档案 ›</router-link></div>
      <div v-if="catalogError" class="catalog-error" role="status"><span>赛事档案暂时无法加载</span><button type="button" @click="loadCatalog">重试</button></div>
      <p v-else-if="catalogLoading" class="catalog-note" role="status">正在加载赛事档案…</p>
      <p v-else-if="!catalogRaces.length" class="catalog-note">赛事档案整理中</p>
      <div v-else class="catalog-list">
        <router-link v-for="item in catalogRaces" :key="item.id" class="catalog-race" :to="'/race-catalog/' + item.id">
          <div class="catalog-landmark" aria-hidden="true"><img v-if="landmarkUrl(item.id) && !failedLandmarks[item.id]" :src="landmarkUrl(item.id)" alt="" width="80" height="64" @error="failedLandmarks[item.id] = true" /><span v-else>{{ item.city }}</span></div>
          <h3>{{ item.name }}</h3>
          <div class="catalog-certifications">
            <span :title="'世界田联 ' + certificationLabel(item.worldAthletics)">田联 · {{ item.worldAthletics?.label || '待核实' }}<small v-if="!commonCertificationYear(item) && item.worldAthletics?.year">{{ item.worldAthletics.year }}</small></span>
            <span :title="'中国田协 ' + certificationLabel(item.caa)">田协 · {{ item.caa?.label || '待核实' }}<small v-if="!commonCertificationYear(item) && item.caa?.year">{{ item.caa.year }}</small></span>
          </div>
          <span v-if="commonCertificationYear(item)" class="catalog-certification-year">{{ commonCertificationYear(item) }} 认证</span>
          <div class="catalog-card-footer"><span>{{ item.years?.length ? item.years.length + ' 届档案' : '年度档案' }}</span><span class="catalog-card-arrow" aria-hidden="true">›</span></div>
        </router-link>
      </div>
    </section>
    <div v-if="!searching && currentReminder" class="deadline-banner">
      <span class="deadline-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" /><path d="M12 7v5l3 2M8 2h8" /></svg></span>
      <router-link class="deadline-copy" :to="'/races/' + currentReminder.race.id">
        <span>{{ currentReminder.hit.reason }}</span>
        <strong>{{ currentReminder.race.name }}</strong>
      </router-link>
      <button type="button" class="deadline-next" :aria-label="reminders.length > 1 ? '查看下一条提醒' : '赛事提醒'" @click="nextReminder">
        <small v-if="reminders.length > 1">{{ reminderIndex % reminders.length + 1 }}/{{ reminders.length }}</small><span>›</span>
      </button>
    </div>
    <section class="home-results" ref="resultsPanel" tabindex="-1">
      <div v-if="searching" class="finder-summary"><button type="button" class="results-back" aria-label="返回首页" @click="closeFinder">‹ 返回首页</button><span>{{ filterSummary }}</span></div>
      <div class="results-heading"><h2>{{ searching ? '搜索结果' : '全部赛事' }}</h2><span><template v-if="!searching">{{ statusLabel }} · </template>{{ total }} 场</span></div>
      <div v-if="!searching" class="filter-wrap home-filters">
        <div class="filter-navigation">
          <nav class="race-meet-categories" aria-label="赛事类型">
            <button v-for="item in trackKinds" :key="item.kind" type="button" :class="{ on: trackKind === item.kind }" :aria-pressed="trackKind === item.kind" @click="setTrackKind(item.kind)">{{ item.short }}</button>
          </nav>
          <span class="filter-hint">找到你的下一场</span>
        </div>
        <div class="filter-bar">
          <button type="button" :class="{ on: city }" :title="city || '比赛地点'" aria-label="比赛地点" :aria-expanded="sheet === 'city'" @click="openSheet('city')"><svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M16 8c0 4-6 9-6 9S4 12 4 8a6 6 0 1 1 12 0Z"/><circle cx="10" cy="8" r="2"/></svg><span>{{ city || '比赛地点' }}</span><i></i></button>
          <button type="button" :class="{ on: month }" :title="monthLabel || '比赛时间'" aria-label="比赛时间" :aria-expanded="sheet === 'time'" @click="openSheet('time')"><svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><rect x="3" y="4" width="14" height="13" rx="3"/><path d="M6 2v4m8-4v4M3 9h14"/></svg><span>{{ month ? Number(month.slice(5)) + '月赛事' : '比赛时间' }}</span><i></i></button>
          <button type="button" class="filter-more" :class="{ on: advancedCount }" aria-label="更多筛选" :aria-expanded="sheet === 'status'" @click="openSheet('status')"><img :src="filterIcon" alt="" /><span>筛选</span><b v-if="advancedCount">{{ advancedCount }}</b><i v-else></i></button>
        </div>
      </div>
      <div v-if="!searching && activeFilters.length" class="active-filters" aria-label="已选筛选条件"><button v-for="item in activeFilters" :key="item.key" type="button" class="filter-tag" :aria-label="'取消' + item.category + '：' + item.label" @click="removeFilter(item.key)"><span>{{ item.label }}</span><svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="m5 5 6 6m0-6-6 6"/></svg></button><button type="button" class="clear-filters" @click="resetFilters">清空筛选</button></div>
      <div v-if="loadError" class="load-error" role="alert"><span>{{ loadError }}</span><button type="button" @click="load">重试</button></div>
      <p v-else-if="loading" class="results-loading" role="status">正在更新赛事…</p>
      <dialog v-if="sheet" ref="sheetDialog" class="drop home-filter-sheet" aria-labelledby="home-filter-title" @cancel.prevent="sheet = ''" @click="closeBackdrop">
        <div class="sheet-grip" aria-hidden="true"></div>
        <div class="filter-sheet-heading"><div><h3 id="home-filter-title">{{ sheet === 'city' ? '想去哪里跑' : sheet === 'time' ? '选个比赛时间' : '找到心仪赛事' }}</h3><p>点选即生效，自动收起</p></div><button type="button" autofocus aria-label="关闭筛选" @click="sheet = ''"><svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15"/></svg></button></div>
        <div v-if="sheet === 'city'" class="loc">
          <nav class="prov" aria-label="省份导航">
            <button type="button" :class="{ on: !province }" :aria-pressed="!province" @click="province = ''">全国</button>
            <button v-for="item in places" :key="item.name" type="button" :class="{ on: province === item.name }" :aria-pressed="province === item.name" @click="province = item.name">
              {{ item.name }}
            </button>
          </nav>
          <div class="city-content"><div class="selection-caption"><h4>{{ province || '全国' }}</h4><span>选择目的地</span></div><div class="cities">
            <button type="button" :class="{ on: !city }" :aria-pressed="!city" @click="pickCity('')">全国不限</button>
            <button v-if="province" type="button" :class="{ on: city === province }" :aria-pressed="city === province" @click="pickCity(province)">{{ province }}{{ ['北京', '天津', '上海', '重庆'].includes(province) ? '全市' : '全省' }}</button>
            <button v-for="name in cityNames.filter(name => name !== province)" :key="name" type="button" :class="{ on: city === name }" :aria-pressed="city === name" @click="pickCity(name)">{{ name }}</button>
          </div></div>
        </div>
        <div v-else-if="sheet === 'time'" class="time selection-layout">
          <nav class="year-nav" aria-label="年份导航"><button v-for="year in years" :key="year" type="button" :class="{ on: selectedYear === year }" :aria-pressed="selectedYear === year" @click="selectedYear = year">{{ year }}年</button></nav>
          <div class="month-content"><div class="selection-caption"><h4>{{ selectedYear }}年</h4><span>选择比赛月份</span></div><div class="months">
            <button type="button" class="unlimited-month" :class="{ on: !month }" :aria-pressed="!month" @click="clearMonth">不限时间</button>
            <button v-for="m in 12" :key="m" type="button" :class="{ on: month === ym(selectedYear, m) }" :aria-pressed="month === ym(selectedYear, m)" @click="pickMonth(selectedYear, m)">{{ m }}月</button>
          </div>
          </div>
        </div>
        <div v-else class="status-sheet">
          <section class="option-group"><h4>赛事形式<span>选择比赛参与方式</span></h4>
          <nav class="meet-options" aria-label="赛事形式"><button v-for="item in meetKinds" :key="item.kind" type="button" :class="{ on: meetKind === item.kind }" :aria-pressed="meetKind === item.kind" @click="pickMeet(item.kind)">{{ item.short }}</button></nav></section>
          <section class="option-group"><h4>比赛距离<span>与赛事类型独立筛选</span></h4><nav class="distance-options" aria-label="比赛距离"><button v-for="item in distanceOptions" :key="item.value" type="button" :class="{ on: distanceParam() === item.value }" :aria-pressed="distanceParam() === item.value" @click="pickDistance(item.value)">{{ item.label }}</button></nav></section>
          <section class="option-group"><h4>公开赛事状态<span>与我的参赛计划无关</span></h4>
          <div class="pills">
            <button v-for="item in statusOptions" :key="item.value" type="button" :class="{ on: status === item.value }" :aria-pressed="status === item.value" @click="pickStatus(item.value)">
              {{ item.label }}
            </button>
          </div></section>
        </div>
      </dialog>

      <div v-if="!loadError && shownQuery === q.trim() && races.length" class="stack home-race-list" :aria-busy="loading">
        <RaceCard v-for="race in races" :key="race.id" :race="race" inline-plan @plan="planRace = $event" />
      </div>
      <p v-else-if="!loading && !loadError && shownQuery === q.trim()" class="empty">{{ searching ? '没有找到这场赛事' : '这个分类还没有赛历' }}</p>
    </section>
    <HomePlanDialog v-if="planRace" :key="planRace.id" :race="planRace" @saved="planSaved" @close="planRace = null" @login="loginForPlan" />
  </main>
</template>

<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { api } from "../api";
import BrandWordmark from "../components/BrandWordmark.vue";
import RaceCard from "../components/RaceCard.vue";
import HomePlanDialog from "../components/HomePlanDialog.vue";
import filterIcon from "../assets/race-actions/filter.svg";
import { regions as places } from "../regions";
import { landmarkUrl } from "../race-landmarks";

const route = useRoute();
const router = useRouter();
const q = computed(() => typeof route.query.q === 'string' ? route.query.q.trim() : '');
const finderMonth = computed(() => typeof route.query.month === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(route.query.month) ? route.query.month : '');
const finderDistance = computed(() => ['full','half','10k'].includes(route.query.distance) ? route.query.distance : '');
const draftKeyword = ref(q.value);
const draftMonth = ref(finderMonth.value);
const draftDistance = ref(finderDistance.value);
const resultsPanel = ref(null);
const failedHeroPhotos = ref({});
const total = ref(0);
const city = ref("");
const month = ref("");
const full = ref(false);
const half = ref(false);
const ten = ref(false);
const trackKind = ref("");
const meetKind = ref("");
const status = ref("upcoming");
const sheet = ref("");
const sheetDialog = ref(null);
const pageMinHeight = ref(0);
let filterScrollTop = 0;
const races = ref([]);
const planRace = ref(null);
let resumePlanId;
function planSaved(plan) {
  const row = races.value.find(item => item.id === plan.id);
  if (row) Object.assign(row, plan);
  planRace.value = null;
  if (loading.value) load();
  loadReminders();
}
function loginForPlan() {
  const homePlan = {
    id: planRace.value.id, returnPath: route.fullPath,
    city: city.value, month: month.value, distance: distanceParam(),
    kind: trackKind.value, meet: meetKind.value, status: status.value
  };
  localStorage.setItem('marathon_return_after_login', homePlan.returnPath);
  router.push({ path: '/mine', state: { homePlan } });
}
const shownQuery = ref("");
const loadError = ref("");
const loading = ref(false);
const reminders = ref([]);
const reminderIndex = ref(0);
const currentReminder = computed(() => reminders.value[reminderIndex.value % reminders.value.length] || null);
const shortcutArtRoot = import.meta.env.BASE_URL + "images/destination/";
const quickLinks = [
  { to: "/calendar", label: "赛事日历", icon: "calendar" },
  { to: "/radar", label: "拿奖雷达", icon: "radar" },
  { to: "/news", label: "跑圈资讯", icon: "news" }
];
const edition = ref({});
const covers = computed(() => edition.value.covers || []);
const chosenRaceId = ref(window.history.state?.homeEditionRace || '');
const cover = computed(() => covers.value.find(item => item.raceId === chosenRaceId.value)
  || covers.value[0] || edition.value.cover);
const heroCityKey = computed(() => cover.value?.cityKey === 'shanghai' ? 'shanghai' : 'shenzhen');
const heroPlace = computed(() => heroCityKey.value === 'shanghai' ? '上海 · 黄浦江' : '深圳湾公园');
const brief = computed(() => covers.value.length > 1 ? cover.value.news : edition.value.news);
const athlete = computed(() => edition.value.athlete);
const failedCovers = ref({}), athleteImageFailed = ref(false);
function shortCoverTitle(item) {
  return String(item?.title || '').replace(/^\d{4}年?\s*/, '');
}
const coverTitle = computed(() => shortCoverTitle(cover.value));
function chooseCover(item) {
  if (item.raceId === cover.value.raceId) return;
  chosenRaceId.value = item.raceId;
  window.history.replaceState({...window.history.state, homeEditionRace:item.raceId}, '');
}
let swipeOrigin = null;
function startCoverSwipe(event) {
  swipeOrigin = covers.value.length > 1 && event.touches.length === 1 ? event.touches[0] : null;
}
function finishCoverSwipe(event) {
  const start = swipeOrigin;
  swipeOrigin = null;
  const end = event.changedTouches[0];
  if (!start || !end || start.identifier !== end.identifier || event.touches.length) return;
  const dx = end.clientX - start.clientX, dy = end.clientY - start.clientY;
  if (Math.abs(dx) < 44 || Math.abs(dx) <= Math.abs(dy) * 1.4) return;
  event.preventDefault();
  const index = covers.value.indexOf(cover.value) + (dx < 0 ? 1 : -1);
  const next = covers.value[index];
  if (next) chooseCover(next);
}
const coverUrl = computed(() => cover.value?.kind === 'archive'
  ? '/race-catalog/' + encodeURIComponent(cover.value.archiveId)
  : '/races/' + encodeURIComponent(cover.value?.raceId || ''));
const coverArt = computed(() => import.meta.env.BASE_URL + 'images/home-edition/' + encodeURIComponent(cover.value.cityKey) + '.webp');
const athleteArtwork = import.meta.env.BASE_URL + 'images/home-edition/racing-shoe.webp';
const coverDistances = computed(() => {
  const values = cover.value?.distances;
  const labels = {full:'全马', half:'半马', '10k':'10 公里'};
  return (Array.isArray(values) ? values : String(values || '').split(/[,，]/)).map(item => labels[item] || item).filter(Boolean).join(' / ');
});
async function loadHomeEdition() {
  try {
    edition.value = await api('/home/edition');
    failedCovers.value = {};
  } catch {
    edition.value = {};
  }
}
const catalogCandidates = ref([]), catalogLoading = ref(true), catalogError = ref(false);
const catalogRaces = computed(() => {
  const leadIds = new Set(covers.value.map(item => item.archiveId));
  leadIds.add(cover.value?.archiveId);
  return catalogCandidates.value.filter(race => !leadIds.has(race.id)).slice(0,3);
});
const failedLandmarks = ref({});
function commonCertificationYear(race) { const year = race.worldAthletics?.year; return year && year === race.caa?.year ? year : ''; }
function certificationLabel(value) {
  if (!value || !value.label) return "待核实";
  return value.label + (value.year ? " · " + value.year : "");
}
async function loadCatalog() {
  catalogLoading.value = true;
  catalogError.value = false;
  try {
    const data = await api("/race-catalog");
    const featured = data.featuredIds || ['beijing', 'shanghai', 'xiamen'];
    const races = data.races || [];
    const selected = featured.map(id => races.find(race => race.id === id)).filter(Boolean);
    catalogCandidates.value = [...selected, ...races.filter(race => !featured.includes(race.id))];
  } catch {
    catalogError.value = true;
  } finally {
    catalogLoading.value = false;
  }
}
function nextReminder() { reminderIndex.value = (reminderIndex.value + 1) % Math.max(1, reminders.value.length); }
let reminderTimer;
onMounted(() => { reminderTimer = window.setInterval(nextReminder, 5000); });
onUnmounted(() => { window.clearInterval(reminderTimer); });
const searching = computed(() => route.query.finder === '1' || !!q.value);
const filterSummary = computed(() => [q.value, formatMonth(finderMonth.value), distanceOptions.find(item => item.value && item.value === finderDistance.value)?.label].filter(Boolean).join(' · ') || '所有月份与项目');
let loadSeq = 0;
const province = ref("");
const availableCities = ref([]), availableMonths = ref([]);
const currentYear = new Date(Date.now() + 8 * 3600 * 1000).getUTCFullYear();
const years = computed(() => [...new Set([currentYear - 1, currentYear, currentYear + 1, currentYear + 2, ...availableMonths.value.map(value => Number(value.slice(0, 4))), ...(month.value ? [Number(month.value.slice(0, 4))] : [])])].filter(year => year > 1900).sort((a, b) => a - b));
const finderMonths = computed(() => {
  const today = new Date();
  const soon = Array.from({length: 13}, (_, i) => {
    const date = new Date(today.getFullYear(), today.getMonth() + i, 1);
    return ym(date.getFullYear(), date.getMonth() + 1);
  });
  return [...new Set([...availableMonths.value, ...soon, finderMonth.value].filter(Boolean))].sort((a,b) => {
    const start = soon[0];
    if ((a < start) !== (b < start)) return a < start ? 1 : -1;
    return a < start ? b.localeCompare(a) : a.localeCompare(b);
  });
});
function formatMonth(value) {
  return value ? value.slice(0,4) + '年' + Number(value.slice(5)) + '月' : '';
}
const selectedYear = ref(currentYear);


const trackKinds = [
  { short: "全部赛事", kind: "" },
  { short: "路跑", kind: "road" },
  { short: "越野赛", kind: "trail" }
];
const meetKinds = [{ short: "全部形式", kind: "" }, { short: "线上赛", kind: "online" }, { short: "线下赛", kind: "offline" }];

const todayParts = computed(() => {
  const shifted = new Date(Date.now() + 8 * 3600 * 1000);
  const weeks = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];
  return { month: shifted.getUTCMonth() + 1, day: shifted.getUTCDate(), week: weeks[shifted.getUTCDay()] };
});
const todayLabel = computed(() => todayParts.value.month + "月" + todayParts.value.day + "日 " + todayParts.value.week);

const statusOptions = [
  { label: "全部状态", value: "all" },
  { label: "即将开赛", value: "upcoming" },
  { label: "报名中", value: "open" },
  { label: "待开赛", value: "wait" },
  { label: "比赛中", value: "live" },
  { label: "比赛结束", value: "closed" },
  { label: "报名未录入", value: "unannounced" }
];

const distanceOptions = [{ label: '不限距离', value: '' }, { label: '马拉松', value: 'full' }, { label: '半程马拉松', value: 'half' }, { label: '10公里', value: '10k' }];
const advancedCount = computed(() => Number(!!meetKind.value) + Number(!!distanceParam()) + Number(status.value !== 'upcoming'));
const statusLabel = computed(() => statusOptions.find(item => item.value === status.value)?.label || '全部状态');
const activeFilters = computed(() => [
  { key: 'city', category: '地点', label: city.value },
  { key: 'month', category: '时间', label: monthLabel.value },
  { key: 'distance', category: '距离', label: distanceParam() && distanceOptions.find(item => item.value === distanceParam())?.label },
  { key: 'kind', category: '类型', label: trackKinds.find(item => item.kind && item.kind === trackKind.value)?.short },
  { key: 'meet', category: '形式', label: meetKinds.find(item => item.kind && item.kind === meetKind.value)?.short },
  { key: 'status', category: '状态', label: status.value !== 'upcoming' && statusOptions.find(item => item.value === status.value)?.label }
].filter(item => item.label));

const cityNames = computed(() => province.value ? places.find((item) => item.name === province.value)?.cities || [] : availableCities.value.length ? availableCities.value : places.flatMap(item => item.cities));
const monthLabel = computed(() => (month.value ? Number(month.value.slice(0, 4)) + '年' + Number(month.value.slice(5)) + '月' : ''));

function ym(year, m) {
  return year + "-" + String(m).padStart(2, "0");
}

function distanceParam() {
  const picked = [full.value && "full", half.value && "half", ten.value && "10k"].filter(Boolean);
  return picked.length === 1 ? picked[0] : "";
}

async function submitSearch() {
  const query = {finder:'1'};
  if (draftKeyword.value.trim()) query.q = draftKeyword.value.trim();
  if (draftMonth.value) query.month = draftMonth.value;
  if (draftDistance.value) query.distance = draftDistance.value;
  await router.push({path:'/',query});
  await nextTick();
  resultsPanel.value?.focus({preventScroll:true});
  resultsPanel.value?.scrollIntoView({block:'start', behavior:'auto'});
}
async function closeFinder() {
  await router.push({path:'/'});
  window.scrollTo({top:0, behavior:'auto'});
}
watch(() => route.fullPath, () => {
  if (route.path !== '/') return;
  pageMinHeight.value = 0;
  draftKeyword.value = q.value;
  draftMonth.value = finderMonth.value;
  draftDistance.value = finderDistance.value;
  sheet.value = '';
  planRace.value = null;
  load();
});

async function load(options = {}) {
  const seq = ++loadSeq;
  loading.value = true;
  loadError.value = "";
  const query = q.value.trim();
  const params = new URLSearchParams({ scope: "public" });
  if (searching.value) {
    if (route.query.finder === "1") params.set("finder", "1");
    if (query) params.set("q", query);
    if (finderMonth.value) params.set("month", finderMonth.value);
    if (finderDistance.value) params.set("distance", finderDistance.value);
    params.set("status", "all");
  } else {
    if (city.value) params.set("city", city.value);
    if (month.value) params.set("month", month.value);
    const distance = distanceParam();
    if (distance) params.set("distance", distance);
    if (trackKind.value) params.set("kind", trackKind.value);
    if (meetKind.value) params.set("meet", meetKind.value);
    params.set("status", status.value || "all");
  }
  try {
    const data = await api("/races?" + params.toString());
    if (seq !== loadSeq) return;
    races.value = data.races;
    availableCities.value = (Array.isArray(data.cities) ? data.cities : []).filter(Boolean);
    availableMonths.value = Array.isArray(data.months) ? data.months : [];
    total.value = data.total || 0;
    shownQuery.value = query;
    if (resumePlanId) {
      const row = races.value.find(item => item.id === resumePlanId);
      resumePlanId = null;
      if (row) {
        await nextTick();
        if (seq !== loadSeq) return;
        document.getElementById('home-plan-' + row.id)?.focus();
        planRace.value = row;
      }
    }
  } catch (err) {
    if (seq !== loadSeq) return;
    races.value = [];
    shownQuery.value = query;
    loadError.value = err.message || "赛历加载失败";
  } finally {
    if (seq === loadSeq) {
      loading.value = false;
      if (Number.isFinite(options.keepScroll)) {
        await nextTick();
        if (seq === loadSeq) window.scrollTo({ top: options.keepScroll, behavior: 'auto' });
      }
    }
  }
}

function setTrackKind(next) {
  trackKind.value = next;
  applyFilters();
}

function rememberPosition() {
  const top = window.scrollY;
  const main = document.querySelector('.home-page');
  const start = main ? main.getBoundingClientRect().top + top : 0;
  pageMinHeight.value = Math.max(pageMinHeight.value, top + window.innerHeight - start);
  return top;
}
function applyFilters() {
  const keepScroll = sheet.value ? filterScrollTop : rememberPosition();
  sheet.value = '';
  return load({ keepScroll });
}
function pickDistance(value) {
  full.value = value === 'full'; half.value = value === 'half'; ten.value = value === '10k';
  applyFilters();
}
function pickMeet(value) { meetKind.value = value; applyFilters(); }
function pickStatus(value) { status.value = value; applyFilters(); }

let filterBodyOverflow;
watch(sheet, async (value) => {
  if (!value) {
    sheetDialog.value?.close();
    if (filterBodyOverflow !== undefined) document.body.style.overflow = filterBodyOverflow;
    filterBodyOverflow = undefined;
    return;
  }
  if (filterBodyOverflow === undefined) filterBodyOverflow = document.body.style.overflow;
  document.body.style.overflow = 'hidden';
  await nextTick();
  if (sheet.value && sheetDialog.value && !sheetDialog.value.open) {
    sheetDialog.value.showModal();
    const selected = sheetDialog.value.querySelector('.prov .on,.year-nav .on');
    if (selected) selected.parentElement.scrollTop = selected.offsetTop - selected.parentElement.offsetTop - 48;
  }
});
onUnmounted(() => { if (filterBodyOverflow !== undefined) document.body.style.overflow = filterBodyOverflow; });
function closeBackdrop(event) {
  if (event.target !== sheetDialog.value) return;
  const box = sheetDialog.value.getBoundingClientRect();
  if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) sheet.value = '';
}

function openSheet(name) {
  filterScrollTop = rememberPosition();
  sheet.value = sheet.value === name ? "" : name;
  if (name === "city") {
    const found = places.find((item) => item.name === city.value || item.cities.includes(city.value));
    province.value = found?.name || '';
  }
  if (name === 'time') selectedYear.value = month.value ? Number(month.value.slice(0, 4)) : currentYear;
}

function pickCity(name) {
  city.value = name;
  applyFilters();
}

function pickMonth(year, m) {
  const value = ym(year, m);
  month.value = value;
  applyFilters();
}

function clearMonth() {
  month.value = "";
  applyFilters();
}

function resetFilters() {
  city.value = ''; month.value = ''; full.value = false; half.value = false; ten.value = false;
  trackKind.value = ''; meetKind.value = ''; status.value = 'upcoming';
  applyFilters();
}
function removeFilter(key) {
  if (key === 'city') city.value = '';
  if (key === 'month') month.value = '';
  if (key === 'distance') { full.value = false; half.value = false; ten.value = false; }
  if (key === 'kind') trackKind.value = '';
  if (key === 'meet') meetKind.value = '';
  if (key === 'status') status.value = 'upcoming';
  applyFilters();
}

onMounted(() => {
  if (trackKinds.some((item) => item.kind === route.query.kind)) trackKind.value = route.query.kind;
  const homePlan = window.history.state?.homePlan;
  if (homePlan?.returnPath === route.fullPath) {
    resumePlanId = homePlan.id;
    city.value = homePlan.city;
    month.value = homePlan.month;
    full.value = homePlan.distance === 'full';
    half.value = homePlan.distance === 'half';
    ten.value = homePlan.distance === '10k';
    trackKind.value = homePlan.kind;
    meetKind.value = homePlan.meet;
    status.value = homePlan.status;
    window.history.replaceState({ ...window.history.state, homePlan: null }, '');
  }
  loadCatalog();
  loadHomeEdition();
  load();
  loadReminders();
  window.addEventListener('race-follow-changed', loadReminders);
});
let reminderRequest = 0;
async function loadReminders() {
  const ticket = ++reminderRequest, token = localStorage.getItem('marathon_token');
  try {
    const data = await api('/reminders?scope=public');
    if (ticket !== reminderRequest || token !== localStorage.getItem('marathon_token')) return;
    const seen = new Set();
    reminders.value = [...(data.mine || []), ...(data.reminders || [])].filter(item => {
      const key = item.race.id + ':' + item.hit.key;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }).slice(0, 3);
    reminderIndex.value = 0;
  } catch { /* The event list remains usable when reminders are unavailable. */ }
}
onUnmounted(() => { reminderRequest++; window.removeEventListener('race-follow-changed', loadReminders); });
</script>

<style scoped>
.deadline-banner { display: flex; align-items: center; gap: 8px; min-height: 49px; margin: 10px 12px 0; padding: 8px 12px; border-radius: 10px; background: var(--tool-sheet); }
.deadline-icon { flex: none; width: 24px; height: 24px; color: var(--accent); }
.deadline-icon svg { width: 100%; height: 100%; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
.deadline-copy { flex: 1; min-width: 0; line-height: 1.4; }
.deadline-copy > span { color: var(--accent); font-size: 12px; font-weight: 500; }
.deadline-copy strong { display: block; overflow: hidden; color: var(--ink); font-size: 12px; font-weight: 400; white-space: nowrap; text-overflow: ellipsis; }
.deadline-next { display: flex; align-items: center; flex: none; gap: 6px; min-height: 32px; color: var(--muted); }
.deadline-next small { font-size: 12px; font-weight: 400; }
.deadline-next > span { font-size: 22px; line-height: 1; }
/* Event discovery stays visually lighter than the editorial sections above. */
.results-heading{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:26px 18px 4px}
.results-heading h2{margin:0;color:var(--ink);font-size:21px;font-weight:650;line-height:1.5;letter-spacing:-.4px}
.results-heading>span{color:var(--muted);font-size:12px;font-variant-numeric:tabular-nums}
.home-filters{position:sticky;top:0;z-index:8;padding:0 16px 12px;background:var(--bg,var(--paper))}
.filter-navigation{display:flex;align-items:center;gap:10px;min-height:52px}
.race-meet-categories{display:flex;flex:1;min-width:0;gap:14px}
.race-meet-categories button{position:relative;flex:none;min-width:44px;min-height:48px;padding:10px 0;color:var(--muted);font-size:13px;line-height:1.5;white-space:nowrap}
.race-meet-categories button.on{color:var(--ink);font-weight:650}
.race-meet-categories button.on:after{position:absolute;bottom:6px;left:50%;width:18px;height:3px;border-radius:3px;background:var(--ink);transform:translateX(-50%);content:''}
.filter-hint{flex:none;color:var(--muted);font-size:12px;line-height:1.5}
.home-filters .filter-bar{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:0;padding:2px 0;overflow:visible;border:1px solid var(--line);border-radius:3px;background:var(--tool-sheet);box-shadow:none}
.home-filters .filter-bar>button{position:relative;display:flex;align-items:center;justify-content:center;gap:6px;width:auto;min-width:0;min-height:48px;height:auto;padding:7px 8px;border:0;border-radius:0;background:transparent;color:var(--ink);font-size:13px;font-weight:400;line-height:1.5;white-space:normal}
.home-filters .filter-bar>button+button:before{position:absolute;left:0;top:16px;bottom:16px;width:1px;background:var(--line);content:''}
.home-filters .filter-bar>button>span{min-width:0;overflow-wrap:anywhere}
.home-filters .filter-bar>button>svg{flex:none;width:17px;height:17px;stroke:var(--muted);stroke-width:1.3;stroke-linecap:round;stroke-linejoin:round}
.home-filters .filter-bar>button.on{color:var(--ink);font-weight:550}
.home-filters .filter-more>img{flex:none;width:27px;height:27px;object-fit:contain}
.filter-more>b{display:grid;place-items:center;flex:none;min-width:16px;height:16px;padding:0 3px;border-radius:5px;background:var(--ink);color:var(--tool-sheet);font-size:12px;font-weight:500;line-height:1}
.home-filters i{flex:none;width:5px;height:5px;margin:0 1px 3px;border-right:1px solid currentColor;border-bottom:1px solid currentColor;transform:rotate(45deg);opacity:.55}
.active-filters{display:flex;align-items:center;flex-wrap:wrap;column-gap:6px;row-gap:0;margin:-6px 16px 8px;color:var(--ink);font-size:12px;line-height:1.6}
.active-filters .filter-tag{position:relative;display:flex;align-items:center;justify-content:center;gap:4px;min-width:44px;min-height:44px;max-width:100%;padding:10px 9px;border:0;border-radius:0;background:transparent;color:var(--accent);font-size:12px;line-height:1.6;isolation:isolate}
.filter-tag:before{position:absolute;inset:8px 0;border-radius:7px;background:var(--tool-tint);content:'';z-index:-1}
.filter-tag>span{min-width:0;overflow-wrap:anywhere}
.active-filters .clear-filters{min-width:44px;min-height:44px;padding:8px 5px;background:transparent;color:var(--muted);font-size:12px;line-height:1.5}
.active-filters svg{flex:none;width:14px;height:14px;stroke:currentColor;stroke-width:1.3;stroke-linecap:round}
.home-page dialog.drop.home-filter-sheet[open]{position:fixed;inset:auto 0 0;width:min(430px,100%);max-width:none;max-height:calc(90dvh - env(safe-area-inset-top,0px));margin:0 auto;padding:0 0 env(safe-area-inset-bottom,0px);border:0;border-radius:23px 23px 0 0;transform:none;background:var(--tool-sheet);color:var(--ink);overscroll-behavior:contain;overflow-y:auto}
.home-filter-sheet::backdrop{background:#20342e66;backdrop-filter:blur(3px)}
.sheet-grip{width:30px;height:4px;margin:10px auto 0;border-radius:4px;background:var(--line)}
.filter-sheet-heading{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:14px 20px 20px}
.filter-sheet-heading h3{margin:0;color:var(--ink);font-size:21px;font-weight:650;line-height:1.5;letter-spacing:-.4px}
.filter-sheet-heading p{margin:4px 0 0;color:var(--muted);font-size:12px;line-height:1.5}
.filter-sheet-heading>button{display:grid;place-items:center;flex:none;width:44px;height:44px;border:0;border-radius:50%;background:var(--paper);color:var(--muted)}
.filter-sheet-heading svg{width:19px;height:19px;stroke:currentColor;stroke-width:1.35;stroke-linecap:round}
.home-filter-sheet .loc,.home-filter-sheet .selection-layout{display:grid;grid-template-columns:94px minmax(0,1fr);grid-template-rows:minmax(0,1fr);height:auto;min-height:0;max-height:min(52dvh,384px);overflow:hidden}
.home-filter-sheet .prov,.home-filter-sheet .year-nav{display:flex;flex-direction:column;gap:0;width:auto;min-width:0;min-height:0;max-height:inherit;margin:0;padding:4px 0 12px;background:var(--paper);overflow-y:auto;overscroll-behavior:contain}
.home-filter-sheet :is(.prov,.year-nav) button{position:relative;display:block;flex:none;width:100%;min-width:0;min-height:48px;padding:10px 10px;border:0;border-radius:0;background:transparent;color:var(--muted);font-size:13px;line-height:1.5;text-align:center;overflow-wrap:anywhere}
.home-filter-sheet :is(.prov,.year-nav) button.on{background:var(--tool-sheet);color:var(--ink);font-weight:600}
.home-filter-sheet :is(.prov,.year-nav) button.on:before{position:absolute;top:17px;bottom:17px;left:0;width:3px;border-radius:2px;background:var(--accent);content:''}
.city-content,.month-content{min-width:0;max-height:inherit;padding:7px 16px 24px;overflow-y:auto;overscroll-behavior:contain}
.selection-caption{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:4px;padding:2px 0 14px}
.selection-caption h4{margin:0;color:var(--ink);font-size:14px;font-weight:600;line-height:1.5}
.selection-caption>span{color:var(--muted);font-size:12px;line-height:1.5}
.home-filter-sheet .cities,.home-filter-sheet .months{display:grid;gap:8px;padding:0;overflow:visible;align-content:start}
.home-filter-sheet .cities{grid-template-columns:repeat(2,minmax(0,1fr))}
.home-filter-sheet .months{grid-template-columns:repeat(3,minmax(0,1fr))}
.home-filter-sheet .time{padding:0;overflow:hidden}
.home-filter-sheet :is(.cities,.months,.pills,.meet-options,.distance-options) button{position:relative;width:auto;min-width:0;min-height:44px;height:auto;margin:0;padding:11px 6px;border:1px solid transparent;border-radius:3px;background:var(--paper);color:var(--muted);font-size:13px;line-height:1.5;white-space:normal;overflow-wrap:anywhere}
.home-filter-sheet :is(.cities,.months,.pills,.meet-options,.distance-options) button.on{border-color:var(--line);background:var(--tool-tint);color:var(--ink);font-weight:550}
.home-filter-sheet :is(.cities,.months,.pills,.meet-options,.distance-options) button.on:after{position:absolute;right:3px;bottom:3px;width:4px;height:4px;border-radius:50%;background:var(--accent);content:''}
.home-filter-sheet .months .unlimited-month{grid-column:span 3;margin-bottom:2px}
.home-filter-sheet .status-sheet{padding:0 20px 24px;overflow-y:auto}
.option-group+.option-group{margin-top:24px}
.option-group h4{display:flex;align-items:baseline;justify-content:space-between;flex-wrap:wrap;gap:4px;margin:0 0 12px;color:var(--ink);font-size:14px;font-weight:600;line-height:1.5}
.option-group h4>span{color:var(--muted);font-size:12px;font-weight:400}
.meet-options,.distance-options,.home-filter-sheet .pills{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.distance-options{grid-template-columns:repeat(4,minmax(0,1fr))}
.home-filter-sheet .distance-options button{padding-right:3px;padding-left:3px;font-size:12px}
.results-loading{margin:0 18px 12px;color:var(--muted);font-size:12px;line-height:1.7}
.home-race-list{gap:12px;padding:0 16px 16px}
.home-results>.empty{margin:0 16px;padding:36px 22px;border:0;border-radius:15px;background:var(--tool-sheet);color:var(--muted);font-size:13px;line-height:1.8}
.home-results>.load-error{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:0 16px 14px;padding:12px 16px;border:1px solid var(--line);border-radius:14px;background:var(--alert-tint);font-size:13px;line-height:1.7}
.home-results>.load-error button{flex:none;min-width:44px;min-height:44px;color:var(--accent)}
@media(max-width:350px){.race-meet-categories{gap:11px}.filter-hint{font-size:12px}.home-filters .filter-bar>button{gap:4px;padding-right:5px;padding-left:5px;font-size:12px}.home-filter-sheet .status-sheet{padding-right:16px;padding-left:16px}.home-filter-sheet .loc,.home-filter-sheet .selection-layout{grid-template-columns:82px minmax(0,1fr)}.city-content,.month-content{padding-right:12px;padding-left:12px}}
</style>
<style scoped src="../home-edition.css"></style>
