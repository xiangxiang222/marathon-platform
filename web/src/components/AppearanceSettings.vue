<template>
  <section class="prefs account-settings" :aria-label="title">
    <header class="prefs-nav">
      <button type="button" :aria-label="page === 'main' ? '返回我的' : '返回设置'" @click="$emit('back')"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14.5 5-7 7 7 7"/></svg></button>
      <h1>{{ title }}</h1>
    </header>
    <div class="prefs-body">
      <template v-if="page === 'main'">
        <h2>外观设置</h2>
        <div class="prefs-group">
          <button class="prefs-row" type="button" @click="$emit('open','font')"><span>字号设置</span><span class="current">{{ fontLabel }}<i aria-hidden="true"/></span></button>
          <button class="prefs-row" type="button" @click="$emit('open','theme')"><span>夜间模式</span><span class="current">{{ themeLabel }}<i aria-hidden="true"/></span></button>
        </div>
        <h2>账号与隐私</h2>
        <div class="prefs-group">
          <button v-if="signedIn" type="button" class="prefs-row" @click="$emit('profile')"><span>个人资料与账号</span><i aria-hidden="true"/></button>
          <button v-else type="button" class="prefs-row" @click="$emit('login')"><span>登录 / 注册</span><i aria-hidden="true"/></button>
          <router-link class="prefs-row" to="/legal/privacy"><span>隐私政策</span><i aria-hidden="true"/></router-link>
          <router-link class="prefs-row" to="/legal/rights"><span>个人信息权利</span><i aria-hidden="true"/></router-link>
        </div>
        <h2>帮助</h2>
        <div class="prefs-group">
          <router-link class="prefs-row" to="/feedback"><span>帮助与反馈</span><i aria-hidden="true"/></router-link>
        </div>
        <button v-if="signedIn" class="prefs-logout" type="button" @click="$emit('logout')">退出登录</button>
      </template>
      <template v-else-if="page === 'font'">
        <h2>效果预览</h2>
        <article class="sample">
          <div class="sample-intro"><strong>比赛日，提前规划去起点的路线</strong><img :src="previewImage" alt="" /></div>
          <p>出门前核对号码布上的分区，留出步行到检录口的时间。和跑友同行，可以先约好集合地点。</p>
        </article>
        <h2 id="font-options-heading">字号调整</h2>
        <div class="prefs-group size-panel" :style="{'--size-count': fontOptions.length}">
          <div class="size-scale" aria-hidden="true">
            <b>A</b><b>A</b>
          </div>
          <div class="size-choices" role="radiogroup" aria-labelledby="font-options-heading">
            <label v-for="option in fontOptions" :key="option.value">
              <input type="radio" name="font-size" :value="option.value" :checked="option.value === appearance.fontSize" @change="setAppearance({fontSize:option.value})" />
              <span class="size-dot" aria-hidden="true"></span><span>{{ option.label }}</span>
            </label>
          </div>
        </div>
      </template>
      <div v-else class="prefs-group modes" role="radiogroup" aria-label="外观模式">
        <label v-for="option in themeOptions" :key="option.value" class="prefs-row">
          <input type="radio" name="display-mode" :value="option.value" :checked="option.value === appearance.theme" @change="setAppearance({theme:option.value})" />
          <span>{{ option.label }}<small v-if="option.value==='system'">与设备的浅色或深色模式保持一致</small></span>
          <svg v-if="option.value===appearance.theme" class="selected" viewBox="0 0 24 24" aria-hidden="true"><path d="m4 12 5.5 5.5L20 6"/></svg>
        </label>
      </div>
    </div>
  </section>
</template>
<script setup>
import { computed } from 'vue';
import { appearance, setAppearance, fontOptions, themeOptions } from '../appearance';
const props = defineProps({ page: {type:String,required:true}, signedIn:Boolean });
defineEmits(['back','open','login','logout','profile']);
const title = computed(() => ({main:'设置',theme:'夜间模式',font:'字号设置'})[props.page]);
const fontLabel = computed(() => fontOptions.find(option=>option.value===appearance.fontSize).label);
const themeLabel = computed(() => themeOptions.find(option=>option.value===appearance.theme).label);
const previewImage = import.meta.env.BASE_URL + 'images/destination/shanghai-harbor.webp';
</script>
<style scoped>
.prefs {color:var(--ink);background:var(--bg);min-height:100dvh}
.prefs-nav {position:relative;display:grid;place-items:center;min-height:57px;padding:10px 55px;background:var(--card);border-bottom:1px solid var(--line)}
.prefs-nav h1 {font-size:19px;margin:0;line-height:1.45}
.prefs-nav button {position:absolute;inset-inline-start:8px;display:grid;place-items:center;width:44px;height:44px}
.prefs-nav svg,.selected {width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}
.prefs-body {max-width:640px;margin:auto;padding:0 16px 32px}
.prefs h2 {margin:22px 4px 8px;font-size:14px;line-height:1.5;color:var(--muted);font-weight:500}
.prefs-group,.sample,.prefs-logout {border-radius:16px;background:var(--card);border:1px solid var(--line)}
.prefs-row {position:relative;display:flex;align-items:center;justify-content:space-between;gap:16px;width:100%;padding:15px 0;min-height:56px;line-height:1.55;font-size:16px;text-align:left;color:var(--ink);cursor:pointer}
.prefs-group {padding-inline:18px}
.prefs-row+.prefs-row {border-top:1px solid var(--line)}
.prefs-row .current {display:inline-flex;align-items:center;gap:10px;font-size:14px;color:var(--muted)}
.prefs-row i {display:inline-block;flex:none;width:8px;height:8px;border-top:1.6px solid var(--muted);border-right:1.6px solid var(--muted);transform:rotate(45deg);margin-right:3px}
.prefs-row small {display:block;margin-top:3px;font-size:14px;font-weight:400;color:var(--muted)}
.prefs-logout {display:block;width:100%;margin:18px 0 0;padding:14px;min-height:48px;font-size:16px;color:var(--ink)}
.modes {margin-top:20px}
.modes .prefs-row {padding-block:18px}
.selected {color:var(--accent);flex:none}
.prefs input[type=radio] {position:absolute;width:1px;height:1px;padding:0;opacity:0;pointer-events:none}
.prefs label:has(input:focus-visible) {outline:2px solid var(--accent);outline-offset:-2px;border-radius:8px}
.sample {margin:0;padding:20px}
.sample-intro {display:flex;align-items:center;gap:18px}
.sample strong {flex:1;font-size:20px;font-weight:650;line-height:1.5}
.sample img {width:85px;height:75px;border-radius:9px;object-fit:cover;object-position:75% 50%}
.sample p {margin:15px 0 0;padding-top:14px;border-top:1px solid var(--line);font-size:16px;line-height:1.8;color:var(--ink-secondary)}
.size-panel {padding:18px 9px 12px}
.size-scale {display:flex;justify-content:space-between;align-items:baseline;margin:0 calc(50% / var(--size-count)) 5px;color:var(--muted)}
.size-scale b:first-child {font-size:14px}
.size-scale b:last-child {font-size:25px;font-weight:500}
.size-choices {position:relative;display:grid;grid-template-columns:repeat(var(--size-count),minmax(0,1fr));text-align:center}
.size-choices::before {content:"";position:absolute;inset-inline:calc(50% / var(--size-count));top:13px;height:2px;background:var(--line)}
.size-choices label {position:relative;display:grid;place-items:center;gap:7px;padding:7px 0;min-height:52px;color:var(--muted);font-size:14px;cursor:pointer}
.size-dot {width:13px;height:13px;border:2px solid var(--line);border-radius:50%;background:var(--card)}
.size-choices input:checked~span {color:var(--accent);font-weight:650}
.size-choices input:checked+.size-dot {border:4px solid var(--accent);outline:3px solid var(--accent-soft)}
@media(min-width:760px){.prefs-body{padding:4px 32px 50px}.prefs-nav{padding-block:14px}.prefs-nav button{left:max(16px,calc((100% - 600px)/2))}}
</style>
