<template>
  <span class="tongpao" :class="{ inverse }">
    <span class="tongpao-mark" aria-hidden="true"></span>
    <span>同跑</span>
  </span>
</template>

<script setup>
defineProps({ inverse: Boolean });
</script>

<style scoped>
.tongpao {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 6px;
  color: var(--ink);
  font-size: 18px;
  font-weight: 700;
  line-height: 1.2;
  white-space: nowrap;
}
.tongpao-mark { position: relative; flex: none; width: 14px; height: 14px; color: var(--accent); }
.tongpao-mark::before, .tongpao-mark::after {
  position: absolute;
  top: 1px;
  left: 2px;
  width: 4px;
  height: 12px;
  border-radius: 4px;
  background: currentColor;
  transform: skewX(-24deg);
  content: "";
}
.tongpao-mark::after { left: 9px; height: 9px; }
.inverse { color: #fff; font-size: 20px; }
.inverse .tongpao-mark { color: inherit; }
</style>
