<script setup>
import { isUrlAllowed } from '@/appUpdate/core'
const props = defineProps({ manifest: { type: Object, required: true } })
const emit = defineEmits(['close'])
function update() {
  const url = props.manifest?.url
  if (!isUrlAllowed(url)) return
  const opened = window.open(url, '_system')
  if (!opened) window.location.href = url
  emit('close')
}
</script>

<template>
  <Teleport to="body">
    <dialog class="update-notice" open aria-label="发现新版本" @cancel.prevent="emit('close')">
      <div class="paper">
        <header><h2>发现新版本 {{ manifest.versionName }}</h2></header>
        <ul v-if="manifest.notes.length">
          <li v-for="note in manifest.notes" :key="note">{{ note }}</li>
        </ul>
        <p v-else>有新版本可用。</p>
        <footer>
          <button type="button" class="later" @click="emit('close')">稍后</button>
          <button type="button" class="update" @click="update">下载更新</button>
        </footer>
      </div>
    </dialog>
  </Teleport>
</template>

<style scoped>
.update-notice{position:fixed;inset:0;margin:auto;width:min(100% - 32px,480px);max-width:none;padding:0;border:1px solid #9ebcef;background:var(--card);color:var(--night);box-shadow:7px 8px 0 #1762ff,0 24px 80px #02091f66}
.update-notice::backdrop{background:#020a2cbf;backdrop-filter:blur(5px)}
.paper{padding:20px 22px 22px}
h2{margin:0 0 14px;font-size:21px;line-height:1.4;font-weight:900;letter-spacing:-.04em}
ul{margin:0 0 18px;padding-left:20px;line-height:1.7}
p{margin:0 0 18px;line-height:1.7}
footer{display:flex;justify-content:flex-end;gap:10px}
button{min-height:44px;padding:0 18px;border:1px solid #7796d37a;font-weight:700;cursor:pointer}
.later{background:transparent;color:inherit}
.update{background:var(--night);color:var(--cyan)}
</style>
