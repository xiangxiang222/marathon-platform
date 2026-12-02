<template>
  <main class="news-page">
    <header class="topbar">
      <router-link :to="id ? '/news?tab=race' : '/'" aria-label="返回">‹</router-link>
      <span>赛事快讯</span>
      <span></span>
    </header>
    <p v-if="message" class="err">{{ message }}</p>
    <article v-if="id && item" class="news-body">
      <header class="dispatch-opening">
        <p class="news-kicker">{{ item.city }} · {{ item.raceName }}</p>
        <h1>{{ item.title }}</h1>
        <div class="dispatch-when"><span>编发 <time>{{ contentDate(item.publishedAt) }}</time></span><span v-if="item.raceDate">{{ item.eventStatus === 'cancelled' ? '已取消 · 原定赛日' : item.dateBasis === 'regulation' ? '规程赛日' : item.originalRaceDate ? '调整后赛日' : '赛事日期' }} <time>{{ item.raceDate }}</time></span><span v-if="item.originalRaceDate">{{ item.dateBasis === 'regulation' ? '赛历所列' : '原定' }} <time>{{ item.originalRaceDate }}</time></span></div>
      </header>
      <div v-if="blocks.length" class="guide-md">
        <component :is="bodyElements[block.kind] || 'p'" v-for="block in blocks" :key="block.i" :class="'md md-' + block.kind">
          <span v-if="block.mark" class="md-mark">{{ block.mark }}</span>
          <template v-for="run in block.runs" :key="run.j">
            <strong v-if="run.strong">{{ run.text }}</strong>
            <template v-else>{{ run.text }}</template>
          </template>
        </component>
      </div>
      <router-link class="go" :to="'/races/' + item.raceId"><span><small>相关赛事</small>{{ item.raceName }}</span><span aria-hidden="true">↗</span></router-link>
    </article>
    <template v-else-if="!id">
      <router-link v-for="row in rows" :key="row.id" class="news-line" :to="'/news/' + row.id">
        <b>{{ row.title }}</b>
        <span>{{ contentDate(row.publishedAt) }} · {{ row.raceName }}</span>
      </router-link>
      <p v-if="ready && !rows.length" class="empty">还没有资讯</p>
      <p v-if="ready" class="hint">共 {{ total }} 条</p>
      <Pager :page="page" :pages="pages" @update:page="turnPage" />
    </template>
  </main>
</template>

<script setup>
import { computed, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { api } from "../api";
import Pager from "../components/Pager.vue";
import { parseGuide } from "../guide-md";
import { contentDate } from "../content-date";

const bodyElements = { h1: 'h2', h2: 'h2', h3: 'h3' };
const route = useRoute();
const rows = ref([]);
const page = ref(1);
const pages = ref(1);
const total = ref(0);
const item = ref(null);
const message = ref("");
const ready = ref(false);
const id = computed(() => route.params.id || "");
const blocks = computed(() => parseGuide(item.value && item.value.body));

let requestId = 0;
async function load() {
  const sequence = ++requestId;
  message.value = "";
  ready.value = false;
  item.value = null;
  try {
    if (id.value) {
      const data = await api("/news/" + id.value);
      if (sequence === requestId) item.value = data.news;
    } else {
      const data = await api("/news?page=" + page.value);
      if (sequence !== requestId) return;
      rows.value = data.news || [];
      total.value = data.total || 0;
      pages.value = data.pages || 1;
      page.value = data.page || 1;
    }
  } catch (err) {
    if (sequence === requestId) message.value = err.message;
  } finally {
    if (sequence === requestId) ready.value = true;
  }
}

function turnPage(next) {
  page.value = next;
  return load();
}

watch(id, () => {
  page.value = 1;
  load();
}, { immediate: true });
</script>

<style scoped>
:global(.stage:has(> .news-page)) {width:min(100%,940px);padding-bottom:0}
.news-page {min-height:100vh;padding:0 0 48px;background:#f9f4eb;color:#261e1b}
.topbar {background:var(--guide-paper);display:flex;align-items:center;justify-content:space-between;max-width:820px;margin:auto;padding:14px 22px;border-bottom:1px solid #d7c9bb;font-size:14px}
.topbar a {width:42px;min-height:40px;display:grid;place-items:center;color:var(--guide-ink);font:32px/1 Georgia,serif;text-decoration:none}
.news-body {max-width:780px;margin:0 auto;padding:34px clamp(20px,5vw,52px) 42px}
.dispatch-opening {border-top:3px solid var(--guide-ink);border-bottom:1px solid #cbbcac;padding:18px 0 20px}
.news-kicker {margin:0 0 16px;color:#963d32;font-size:14px}
.news-body h1 {margin:0;font:700 clamp(29px,4vw,52px)/1.25 "Songti SC","Noto Serif CJK SC",serif;letter-spacing:-.025em;overflow-wrap:anywhere}
.dispatch-when {display:flex;flex-wrap:wrap;gap:8px 22px;margin-top:22px;font-size:13px;color:#67564c;font-variant-numeric:tabular-nums}
.guide-md {margin:28px 0 36px;line-height:1.95;font-size:17px;overflow-wrap:anywhere}
.guide-md p {margin:0 0 1.2em;white-space:pre-line}
.md-h1,.md-h2,.md-h3 {font-weight:700}
.go {display:flex;align-items:center;justify-content:space-between;padding:17px 0;border-block:1px solid #cbbcac;color:#65342c;text-decoration:none;font-weight:600}
.go small {display:block;margin-bottom:5px;color:#79675b;font-size:12px;font-weight:400}
.news-line,.empty,.hint,.err {display:block;padding:14px 18px;color:inherit}.news-line span {display:block;font-size:12px}
</style>
