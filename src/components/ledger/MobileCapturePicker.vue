<script setup>
import { nextTick, ref, watch } from 'vue'

const props = defineProps({ open: Boolean })
const emit = defineEmits(['close', 'diary', 'ledger'])
const dialog = ref(null)

watch(() => props.open, async open => {
  await nextTick()
  if (!dialog.value || open !== props.open) return
  if (open && !dialog.value.open) dialog.value.showModal()
  if (!open && dialog.value.open) dialog.value.close()
})

function close() {
  dialog.value?.close()
  emit('close')
}

function choose(action) {
  close()
  emit(action)
}
</script>

<template>
  <dialog id="mobile-capture-picker" ref="dialog" class="capture-picker" aria-labelledby="capture-heading"
    @click.self="close" @cancel.prevent="close">
    <div class="capture-paper">
      <header>
        <h2 id="capture-heading">写下此刻</h2>
        <button type="button" aria-label="关闭" autofocus @click="close">×</button>
      </header>
      <button class="capture-diary" type="button" aria-describedby="capture-diary-purpose" @click="choose('diary')">
        <span>写日记</span><small id="capture-diary-purpose" aria-hidden="true">留下今天的片段</small>
      </button>
      <button class="capture-ledger" type="button" aria-describedby="capture-ledger-purpose" @click="choose('ledger')">
        <span>记一笔</span><small id="capture-ledger-purpose" aria-hidden="true">收支、回款和凭证</small>
      </button>
    </div>
  </dialog>
</template>

<style scoped>
.capture-picker {
  position: fixed;
  inset: auto 0 calc(var(--nav-height) + var(--safe-bottom) + 10px);
  width: min(calc(100% - 28px), 440px);
  max-height: calc(100dvh - var(--nav-height) - var(--safe-bottom) - 24px);
  margin: auto;
  padding: 0;
  overflow: auto;
  overscroll-behavior: contain;
  border: 0;
  background: transparent;
  color: var(--night);
}
.capture-picker::backdrop { background: #02092592; backdrop-filter: blur(3px); }
.capture-paper {
  padding: 16px 18px 20px;
  background: var(--card);
  border-top: 4px solid var(--cyan);
  clip-path: polygon(0 0, 100% 0, 100% calc(100% - 12px), calc(100% - 12px) 100%, 0 100%);
}
header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
h2 { margin: 0; font-size: 21px; font-weight: 900; }
header button { width: 44px; height: 44px; font-size: 25px; }
.capture-diary, .capture-ledger {
  display: grid;
  gap: 3px;
  width: 100%;
  min-height: 55px;
  padding: 9px 14px;
  text-align: left;
  clip-path: polygon(0 0, 100% 0, calc(100% - 10px) 100%, 0 100%);
  font-weight: 800;
}
.capture-diary { margin-bottom: 7px; background: #e4edff; color: var(--night); }
.capture-ledger { background: var(--night); color: var(--cyan); }
small { font-size: 11px; font-weight: 500; }
button:focus-visible { outline: 2px solid currentColor; outline-offset: -4px; }
</style>
