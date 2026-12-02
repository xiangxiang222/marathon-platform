<template>
  <article class="beijing-atlas">
    <section v-if="latest" class="edition-desk" aria-labelledby="beijing-edition-year">
      <div class="edition-heading">
        <h2 id="beijing-edition-year">{{ latest.year }} 年赛事</h2>
        <time v-if="latest.date" :datetime="latest.date"><RunnerIcon name="calendar" />比赛日 {{ latest.date }}</time>
      </div>
      <dl class="key-figures">
        <div v-if="archive.profile?.foundingYear">
          <dt>创办年份</dt><dd>{{ archive.profile.foundingYear }}<small>年</small></dd>
        </div>
        <div v-if="overview.distanceKm">
          <dt>全马距离</dt><dd>{{ overview.distanceKm }}<small>km</small></dd>
        </div>
        <div v-if="overview.plannedParticipants">
          <dt>全马计划名额</dt><dd>{{ overview.plannedParticipants.toLocaleString('zh-CN') }}<small>人</small></dd>
        </div>
      </dl>
      <nav class="edition-links" :aria-label="latest.year + ' 年赛事资料'">
        <button type="button" @click="$emit('navigate', 'route')">赛道图<RunnerIcon name="arrow" /></button>
        <button type="button" @click="$emit('navigate', 'gallery')">奖牌与参赛服<RunnerIcon name="arrow" /></button>
        <button type="button" @click="$emit('navigate', 'updates')">赛事动态<RunnerIcon name="arrow" /></button>
      </nav>
    </section>

    <section v-if="features.length" class="feature-section" aria-labelledby="beijing-features-title">
      <h2 id="beijing-features-title" class="section-rule">赛事特点</h2>
      <div class="feature-list">
        <article v-for="(item, index) in features" :key="item.title + index" class="feature-story" :class="{'inline-feature': item.inline}">
          <img v-if="item.art" class="feature-plate" :src="artDirectory + 'feature-' + item.art + '.svg'" alt="" width="540" height="360" />
          <div class="feature-copy">
            <h3 v-if="item.inline">{{ item.title }}</h3>
            <h3 v-else><button type="button" @click="$emit('read', item)">{{ item.title }}<span aria-hidden="true">↗</span></button></h3>
            <p v-if="item.body || item.summary">{{ item.body || item.summary }}</p>
            <router-link v-if="item.art === 'pace'" :to="{path: '/news', query: {tab: 'pacer', raceId: '1000452015'}}" class="pacer-roster-link">查看 2026 北马官兔名单<RunnerIcon name="arrow" aria-hidden="true" /></router-link>
            <details v-if="item.references.length" class="feature-references">
              <summary>查看出处</summary>
              <ul>
                <li v-for="source in item.references" :key="source.id">
                  <a :href="source.safeUrl" target="_blank" rel="noopener noreferrer">{{ source.title }}</a>
                  <small>{{ [source.publisher, source.publishedAt].filter(Boolean).join(' · ') }}</small>
                </li>
              </ul>
            </details>
          </div>
        </article>
      </div>
    </section>

    <div class="data-spread">
      <section v-if="latest" class="course-panel" aria-labelledby="beijing-course-title">
        <div class="panel-heading">
          <div><h2 id="beijing-course-title">城市路书</h2><p class="section-caption">{{ latest.year }} 年赛道</p></div>
          <RunnerIcon name="footprints" class="heading-mark" />
        </div>
        <figure v-if="routeBands.length" class="course-diagram">
          <div class="station-board">
            <ol v-for="(band, bandIndex) in routeBands" :key="bandIndex" class="route-band" :class="{ reverse: bandIndex % 2 }"
              :start="bandIndex * stopsPerBand + 1">
              <li v-for="station in band" :key="station.index" :class="{ terminal: station.end, origin: station.start }">
                <span v-if="station.start || station.end" class="station-kind">{{ station.start ? '起点' : '终点' }}</span>
                <span class="station-dot" aria-hidden="true"></span>
                <span class="station-name">{{ station.name }}</span>
              </li>
            </ol>
          </div>
          <figcaption>路线顺序示意 · 非等比例</figcaption>
        </figure>
      </section>

      <section v-if="groups.length" class="results-panel" aria-labelledby="beijing-champions-title">
        <div class="panel-heading">
          <div><h2 id="beijing-champions-title">历届冠军成绩</h2><p class="section-caption">全马公开组 · 枪时</p></div>
          <div class="result-switch" role="group" aria-label="选择冠军组别">
            <button v-for="group in groups" :key="group.id" type="button" :aria-pressed="group.id === visibleGroup" @click="selectedGroup = group.id">{{ group.name }}</button>
          </div>
        </div>
        <div v-if="plot" class="chart">
          <div class="chart-axis" aria-hidden="true"><span>届次</span><div><b>{{ plot.from }}</b><b>{{ plot.to }}</b></div><span>冠军枪时</span></div>
          <button v-for="champion in plot.rows" :key="champion.year" type="button" class="chart-row" :aria-label="champion.year + ' 年，' + champion.athlete + '，' + champion.time + '，查看本届成绩'" @click="$emit('navigate', 'results', champion.year)">
            <span>{{ champion.year }}</span>
            <span class="dot-track" aria-hidden="true"><i :style="{ left: champion.position + '%' }"></i></span>
            <span>{{ champion.time }}</span>
          </button>
        </div>
        <div v-if="fastest" class="champion-note">
          <div><span>已收录届次最快</span><strong>{{ fastest.athlete }}</strong></div>
          <div><b>{{ fastest.time }}</b><span>{{ fastest.year }} 年</span></div>
        </div>
      </section>
    </div>

    <div class="history-spread">
      <section v-if="history.length" class="history-section" aria-labelledby="beijing-history-title">
        <h2 id="beijing-history-title" class="section-rule">赛事足迹</h2>
        <ol id="beijing-timeline" class="archive-history">
          <li v-for="item in visibleHistory" :key="(item.date || item.year) + item.title">
            <time :aria-label="item.date || item.year"><b>{{ item.yearLabel }}</b><span v-if="item.dayLabel">{{ item.dayLabel }}</span></time>
            <div>
              <h3>
                <button v-if="item.sourceIds?.length" type="button" @click="$emit('read', item)">{{ item.title }}<span aria-hidden="true">↗</span></button>
                <template v-else>{{ item.title }}</template>
              </h3>
              <p>{{ item.body }}</p>
            </div>
          </li>
        </ol>
        <button v-if="history.length > previewHistory.length" class="history-more" type="button" aria-controls="beijing-timeline" :aria-expanded="expanded" @click="$emit('toggle-history')">
          {{ expanded ? '收起历史' : '展开其余 ' + (history.length - previewHistory.length) + ' 个节点' }}
          <span aria-hidden="true">{{ expanded ? '−' : '+' }}</span>
        </button>
      </section>
      <aside>
        <section class="race-intro" v-if="archive.intro || archive.profile?.positioning">
          <h2 class="section-rule">关于北马</h2>
          <p v-if="archive.intro">{{ archive.intro }}</p>
          <p v-if="archive.profile?.positioning">{{ archive.profile.positioning }}</p>
        </section>
        <section class="collection-section">
          <h2 class="section-rule">赛事图鉴</h2>
          <div class="collection-links">
            <button v-for="category in collectionTypes" :key="category" type="button" @click="$emit('navigate', 'gallery', category)">
              <span>{{ category }}</span><RunnerIcon name="arrow" />
            </button>
          </div>
        </section>
      </aside>
    </div>
  </article>
</template>

<script setup>
import { computed, ref } from 'vue';
import RunnerIcon from './RunnerIcon.vue';
import { beijingFeatures, beijingHistoryPreview, beijingOverview, championPlot } from '../../../miniprogram/pages/race-archive/beijing-overview.js';

const props = defineProps({
  archive: { type: Object, required: true },
  editions: { type: Array, required: true },
  sources: { type: Array, required: true },
  expanded: Boolean
});
defineEmits(['navigate', 'read', 'toggle-history']);
const latest = computed(() => props.editions[0]);
const overview = computed(() => beijingOverview(props.editions));
const features = computed(() => beijingFeatures(props.archive.highlights).map(item => {
  const inline = item.art === 'field' || item.art === 'pace';
  const references = inline ? props.sources.filter(source => source.safeUrl && item.sourceIds?.includes(source.id)) : [];
  return { ...item, inline, references };
}));
const artDirectory = import.meta.env.BASE_URL + 'images/race-archive-art/';
const stopsPerBand = 4;
const routeBands = computed(() => {
  const stops = overview.value.routeStops;
  const bands = [];
  for (let offset = 0; offset < stops.length; offset += stopsPerBand) {
    bands.push(stops.slice(offset, offset + stopsPerBand).map((name, position) => {
      const index = offset + position;
      return {
        name, index,
        start: index === 0 && name === latest.value?.route?.start?.trim(),
        end: index === stops.length - 1 && name === latest.value?.route?.finish?.trim()
      };
    }));
  }
  return bands;
});
const groups = computed(() => [
  { id: 'men', name: '男子' }, { id: 'women', name: '女子' }
].filter(group => overview.value.champions[group.id].length));
const selectedGroup = ref('men');
const visibleGroup = computed(() => groups.value.some(group => group.id === selectedGroup.value) ? selectedGroup.value : groups.value[0]?.id);
const times = computed(() => overview.value.champions[visibleGroup.value] || []);
const fastest = computed(() => times.value.reduce((best, row) => !best || row.seconds < best.seconds ? row : best, null));
const plot = computed(() => championPlot(times.value));
const history = computed(() => props.archive.history || []);
const previewHistory = computed(() => beijingHistoryPreview(history.value));
const visibleHistory = computed(() => (props.expanded ? history.value : previewHistory.value).map(item => {
  const date = String(item.date || item.year || '');
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  return { ...item, yearLabel: match?.[1] || date, dayLabel: match ? match[2] + '.' + match[3] : '' };
}));
const collectionTypes = computed(() => ['参赛服','奖牌'].filter(category => props.editions.some(e => e.gear?.some(item => item.category === category))));
</script>
<style scoped src="./beijing-race-overview.css"></style>
