<template>
  <dialog ref="dialog" class="home-plan-dialog" aria-labelledby="home-plan-title" aria-describedby="home-plan-race"
    @cancel.prevent="close" @click="closeBackdrop">
    <header>
      <div>
        <h2 id="home-plan-title">{{ race.myStatus ? '修改参赛计划' : '添加参赛计划' }}</h2>
        <p id="home-plan-race">{{ race.name }}</p>
      </div>
      <button type="button" class="dismiss" aria-label="关闭参赛计划" :disabled="saving" @click="close">×</button>
    </header>
    <form @submit.prevent="save">
      <fieldset v-if="projects.length" :disabled="saving || !signedIn">
        <legend>参赛项目</legend>
        <div class="projects">
          <label v-for="option in ['', ...projects]" :key="option" :class="{ selected: project === option }">
            <input v-model="project" type="radio" name="project" :value="option" />{{ option || '暂不选择' }}
          </label>
        </div>
      </fieldset>
      <label class="status-field">参赛状态
        <select v-model="status" :disabled="saving || !signedIn">
          <optgroup v-for="stage in planStages" :key="stage.id" :label="stage.label">
            <option v-for="item in stage.statuses" :key="item" :value="item">{{ item }}</option>
          </optgroup>
        </select>
      </label>
      <p v-if="error" class="plan-error" role="alert">{{ error }}</p>
      <button class="save" type="submit" :disabled="saving">{{ saving ? '正在保存…' : signedIn ? '保存计划' : '登录后添加计划' }}</button>
    </form>
  </dialog>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { api } from '../api';
import { planStages } from '../participation';

const props = defineProps({ race: { type: Object, required: true } });
const emit = defineEmits(['close', 'saved', 'login']);
const dialog = ref(null);
const project = ref(props.race.myProject || '');
const status = ref(props.race.myStatus || '想跑');
const projects = computed(() => [...new Set([...(props.race.planProjects || []), props.race.myProject].filter(Boolean))]);
const token = localStorage.getItem('marathon_token');
const signedIn = ref(Boolean(token));
const saving = ref(false);
const error = ref('');
let previousOverflow;
onMounted(() => {
  previousOverflow = document.body.style.overflow;
  document.body.style.overflow = 'hidden';
  dialog.value.showModal();
});
onBeforeUnmount(() => {
  dialog.value?.close();
  document.body.style.overflow = previousOverflow;
});

function close() {
  if (!saving.value) emit('close');
}
function closeBackdrop(event) {
  if (event.target !== dialog.value) return;
  const rect = dialog.value.getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) close();
}
async function save() {
  if (saving.value) return;
  if (!signedIn.value) return emit('login');
  if (token !== localStorage.getItem('marathon_token')) return emit('close');
  saving.value = true;
  error.value = '';
  try {
    const saved = await api('/me/races/' + encodeURIComponent(props.race.id), {
      method: 'PUT',
      body: JSON.stringify({ status: status.value, project: project.value })
    });
    if (token !== localStorage.getItem('marathon_token')) return emit('close');
    emit('saved', { id: props.race.id, myStatus: saved.status, myProject: saved.project });
  } catch (err) {
    if (token !== localStorage.getItem('marathon_token')) return emit('close');
    if (err.status === 401) {
      localStorage.removeItem('marathon_token');
      localStorage.removeItem('marathon_name');
      signedIn.value = false;
    }
    error.value = err.message || '计划保存失败，请重试';
  } finally {
    saving.value = false;
  }
}
</script>

<style scoped>
.home-plan-dialog {
  width: min(420px, calc(100% - 32px));
  max-height: 85dvh;
  margin: auto;
  padding: 24px;
  border: 1px solid var(--line);
  border-radius: 18px;
  background: var(--card);
  color: var(--ink);
  overflow-y: auto;
  overscroll-behavior: contain;
}
.home-plan-dialog::backdrop { background: #20342e66; backdrop-filter: blur(3px); }
header { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
h2 { margin: 0; font-size: 20px; }
header p { margin: 4px 0 0; color: var(--muted); font-size: 14px; overflow-wrap: anywhere; }
.dismiss { flex: none; width: 44px; height: 44px; border-radius: 50%; background: var(--bg); color: var(--muted); font-size: 22px; }
form { display: grid; gap: 20px; margin-top: 24px; }
fieldset { min-width: 0; margin: 0; padding: 0; border: 0; }
legend, .status-field { padding: 0; font-weight: 600; }
.projects { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
.projects label { display: flex; align-items: center; gap: 6px; min-height: 44px; padding: 6px 12px; border: 1px solid var(--line); border-radius: 8px; overflow-wrap: anywhere; cursor: pointer; }
.projects label.selected { border-color: var(--accent); color: var(--accent); }
.projects input { flex: none; margin: 0; accent-color: var(--accent); }
.status-field { display: grid; gap: 8px; }
select { width: 100%; min-height: 44px; padding: 0 10px; border: 1px solid var(--line); border-radius: 8px; background: var(--card); color: var(--ink); font: inherit; font-weight: 400; }
.plan-error { margin: 0; color: var(--accent); }
.save { min-height: 46px; border-radius: 8px; background: var(--accent); color: white; font-weight: 600; }
@media (max-width: 600px) {
  .home-plan-dialog { inset: auto 0 0; width: 100%; max-width: 100%; margin: 0; padding: 20px 20px calc(20px + env(safe-area-inset-bottom, 0px)); border-radius: 18px 18px 0 0; }
}
</style>
