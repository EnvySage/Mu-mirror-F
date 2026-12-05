<script setup>
import { nextTick, ref, watch } from 'vue'
import { useOverlayMotion } from '@/motion/useOverlayMotion'
const props = defineProps({ open: Boolean, title: String, busy: Boolean })
const emit = defineEmits(['close'])
const dialog = ref(null)
const paper = ref(null)
const motion = useOverlayMotion({ distance: 22, rotation: -1.5, scale: .98 })
watch(() => props.open, async open => {
  await nextTick()
  if (!dialog.value || open !== props.open) return
  if (open && !dialog.value.open) {
    dialog.value.showModal()
    motion.open(paper.value)
  }
  if (!open && dialog.value.open) {
    motion.cancel(paper.value)
    dialog.value.close()
  }
}, { immediate: true })
function close() { if (!props.busy) emit('close') }
function backdrop(event) {
  const rect = dialog.value.getBoundingClientRect()
  if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) close()
}
</script>

<template>
  <Teleport to="body">
    <dialog ref="dialog" class="ledger-dialog" :aria-label="title" @cancel.prevent="close" @click.self="backdrop">
      <div ref="paper" class="ledger-dialog-paper">
        <header><h2>{{ title }}</h2><button type="button" :disabled="busy" aria-label="关闭" @click="close">×</button></header>
        <slot />
      </div>
    </dialog>
  </Teleport>
</template>

<style scoped>
.ledger-dialog{--dialog-gutter:clamp(18px,4vw,28px);position:fixed;inset:0;margin:auto;width:min(100% - 32px,650px);max-height:min(calc(100dvh - 40px),850px);max-width:none;padding:0;border:1px solid #9ebcefb8;border-radius:20px 7px 20px 9px;overflow:auto;overscroll-behavior:contain;background:linear-gradient(180deg,#f9fcff 0%,#f2f7ff 100%);color:var(--night);box-shadow:0 24px 64px -12px #02091f99,6px 7px 0 #1762ff}
.ledger-dialog::backdrop{background:#020a2cbf;backdrop-filter:blur(5px)}
.ledger-dialog[open]::backdrop{animation:ledger-backdrop-in .2s ease-out both}
.ledger-dialog-paper{padding:0 var(--dialog-gutter) 22px;min-width:0}
header{position:sticky;top:0;z-index:3;display:flex;justify-content:space-between;align-items:center;gap:16px;background:linear-gradient(120deg,#06133f,#0d2a6b);color:#f8fbff;padding:13px var(--dialog-gutter);border-bottom:3px solid var(--cyan);border-radius:19px 6px 0 0;margin:0 calc(-1 * var(--dialog-gutter)) 18px}
h2{margin:0;font-size:22px;line-height:1.4;font-weight:900;letter-spacing:-.04em;overflow-wrap:anywhere}
header button{flex-shrink:0;min-width:40px;height:40px;border-radius:11px 4px 11px 4px;font-size:24px;color:var(--cyan);border:1px solid #7796d37a;background:#0e2a6680;transition:background .15s,transform .2s}
header button:hover{background:#173e84;transform:rotate(6deg)}
header button:disabled{opacity:.4;cursor:wait}
@keyframes ledger-backdrop-in{from{opacity:0}to{opacity:1}}
@media(max-width:500px){.ledger-dialog{width:calc(100% - 28px);max-height:calc(100dvh - 32px);border-radius:18px 6px 18px 8px;box-shadow:0 16px 46px -10px #02091f88,4px 5px 0 #1762ff}.ledger-dialog-paper{padding-bottom:max(20px,var(--safe-bottom))}header{padding-block:10px}h2{font-size:20px}}
@media(prefers-reduced-motion:reduce){.ledger-dialog[open]::backdrop{animation:none}header button{transition:none}}
</style>
