import { reactive, readonly } from 'vue';

const key = 'tongpao.appearance.v1';
export const fontOptions = [
  {value:'small', label:'小号'}, {value:'standard', label:'默认'},
  {value:'medium', label:'中号'}, {value:'large', label:'大号'},
  {value:'xlarge', label:'特大'}, {value:'xxlarge', label:'超大'}
];
export const themeOptions = [
  {value:'system', label:'跟随系统'}, {value:'light', label:'日间模式'}, {value:'dark', label:'夜间模式'}
];

export function settingsPageFromQuery(value) {
  return ['main','font','theme'].includes(value) ? value : '';
}

export function readAppearance(stored) {
  let data;
  try { data = JSON.parse(stored); } catch { /* Previous or unreadable preference. */ }
  return {
    theme: themeOptions.some(item => item.value === data?.theme) ? data.theme : 'system',
    fontSize: fontOptions.some(item => item.value === data?.fontSize) ? data.fontSize : 'standard'
  };
}

export function resolveTheme(theme, prefersDark) {
  return theme === 'system' ? (prefersDark ? 'dark' : 'light') : theme;
}

const preference = reactive(readAppearance(null));
export const appearance = readonly(preference);
let media;
function applyAppearance() {
  const root = document.documentElement;
  root.dataset.theme = resolveTheme(preference.theme, media?.matches);
  root.dataset.fontSize = preference.fontSize;
}
export function startAppearance() {
  try { Object.assign(preference, readAppearance(localStorage.getItem(key))); } catch { /* Storage may be disabled. */ }
  media = window.matchMedia('(prefers-color-scheme: dark)');
  if (media.addEventListener) media.addEventListener('change', applyAppearance);
  else media.addListener(applyAppearance);
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) {
      Object.assign(preference, readAppearance(event.newValue));
      applyAppearance();
    }
  });
  applyAppearance();
}
export function setAppearance(change) {
  Object.assign(preference, readAppearance(JSON.stringify({...preference,...change})));
  applyAppearance();
  try { localStorage.setItem(key, JSON.stringify(preference)); } catch { /* Keep the in-session choice. */ }
}
