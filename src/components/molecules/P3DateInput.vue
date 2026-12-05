<script setup>
import { onClickOutside } from '@vueuse/core'
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { shanghaiToday } from '@/utils/ledger'

const props = defineProps({
  modelValue: { type: String, default: '' },
  label: { type: String, default: '' },
  required: Boolean,
  disabled: Boolean,
})
const emit = defineEmits(['update:modelValue'])

const root = ref(null)
const trigger = ref(null)
const popover = ref(null)
const open = ref(false)
const pos = ref({ top: 0, left: 0 })

function parseIso(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '')
  if (!m) return null
  return { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) }
}

const todayIso = computed(() => shanghaiToday())
const initial = parseIso(props.modelValue) || parseIso(todayIso.value) || { year: 2026, month: 12, day: 5 }
const viewYear = ref(initial.year)
const viewMonth = ref(initial.month)

watch(() => props.modelValue, val => {
  const parsed = parseIso(val)
  if (parsed) { viewYear.value = parsed.year; viewMonth.value = parsed.month }
})

const displayValue = computed(() => (props.modelValue ? props.modelValue.replace(/-/g, '/') : '选择日期'))

const monthDays = computed(() => {
  const y = viewYear.value
  const m = viewMonth.value
  const firstDow = (new Date(y, m - 1, 1).getDay() + 6) % 7 // Monday-first: 0..6
  const totalDays = new Date(y, m, 0).getDate()
  const prevDays = new Date(y, m - 1, 0).getDate()
  const cells = []
  for (let i = firstDow - 1; i >= 0; i--) {
    const d = prevDays - i
    const pm = m === 1 ? 12 : m - 1
    const py = m === 1 ? y - 1 : y
    cells.push({ iso: `${py}-${String(pm).padStart(2, '0')}-${String(d).padStart(2, '0')}`, day: d, other: true })
  }
  for (let d = 1; d <= totalDays; d++) {
    cells.push({ iso: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`, day: d, other: false })
  }
  while (cells.length < 42) {
    const d = cells.length - (firstDow + totalDays) + 1
    const nm = m === 12 ? 1 : m + 1
    const ny = m === 12 ? y + 1 : y
    cells.push({ iso: `${ny}-${String(nm).padStart(2, '0')}-${String(d).padStart(2, '0')}`, day: d, other: true })
  }
  return cells
})

function updatePosition() {
  if (!trigger.value) return
  const r = trigger.value.getBoundingClientRect()
  const popWidth = 268
  const popHeight = 312
  const spaceBelow = window.innerHeight - r.bottom - 12
  const top = spaceBelow >= popHeight || spaceBelow >= r.top ? r.bottom + 6 : Math.max(8, r.top - popHeight - 6)
  const left = Math.min(window.innerWidth - popWidth - 12, Math.max(12, r.left))
  pos.value = { top, left }
}

async function openPicker() {
  if (props.disabled) return
  if (open.value) return closePicker()
  const parsed = parseIso(props.modelValue) || parseIso(todayIso.value)
  if (parsed) { viewYear.value = parsed.year; viewMonth.value = parsed.month }
  open.value = true
  await nextTick()
  updatePosition()
  try { popover.value?.showPopover?.() } catch { /* fallback to fixed overlay */ }
  window.addEventListener('resize', updatePosition, { passive: true })
}

function closePicker() {
  if (!open.value) return
  open.value = false
  try { if (popover.value?.matches?.(':popover-open')) popover.value.hidePopover() } catch { /* noop */ }
  window.removeEventListener('resize', updatePosition)
}

function stepMonth(delta) {
  let y = viewYear.value
  let m = viewMonth.value + delta
  if (m < 1) { m = 12; y -= 1 }
  else if (m > 12) { m = 1; y += 1 }
  viewYear.value = y
  viewMonth.value = m
}

function selectDay(iso) {
  emit('update:modelValue', iso)
  closePicker()
  trigger.value?.focus()
}

function pickToday() {
  selectDay(todayIso.value)
}

onClickOutside(root, closePicker)
onBeforeUnmount(() => {
  window.removeEventListener('resize', updatePosition)
})
</script>

<template>
  <div ref="root" class="p3-date-field" @keydown.esc.stop.prevent="closePicker">
    <button
      ref="trigger"
      type="button"
      class="p3-date-trigger"
      :aria-label="label ? `${label}：${displayValue}` : undefined"
      :aria-expanded="open"
      aria-haspopup="dialog"
      :disabled="disabled"
      @click="openPicker"
    >
      <span>{{ displayValue }}</span>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <rect x="3" y="5" width="18" height="16" rx="3" />
        <path d="M8 3v4M16 3v4M3 10h18" />
      </svg>
    </button>

    <div
      v-if="open"
      ref="popover"
      popover="manual"
      role="dialog"
      aria-label="选择日期"
      class="p3-date-popover"
      :style="{ top: pos.top + 'px', left: pos.left + 'px' }"
    >
      <header class="p3-date-head">
        <strong>{{ viewYear }}年 {{ viewMonth }}月</strong>
        <div class="p3-date-nav">
          <button type="button" aria-label="上个月" @click="stepMonth(-1)">‹</button>
          <button type="button" aria-label="下个月" @click="stepMonth(1)">›</button>
        </div>
      </header>
      <div class="p3-date-weekdays" aria-hidden="true">
        <span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span><span>日</span>
      </div>
      <div class="p3-date-grid">
        <button
          v-for="cell in monthDays"
          :key="cell.iso"
          type="button"
          class="p3-date-cell"
          :class="{
            'is-other': cell.other,
            'is-today': cell.iso === todayIso,
            'is-selected': cell.iso === modelValue,
          }"
          :aria-pressed="cell.iso === modelValue"
          @click="selectDay(cell.iso)"
        >
          {{ cell.day }}
        </button>
      </div>
      <footer class="p3-date-foot">
        <button type="button" @click="pickToday">回到今天</button>
        <button type="button" @click="closePicker">关闭</button>
      </footer>
    </div>
  </div>
</template>

<style scoped>
.p3-date-field { position: relative; min-width: 0; }
.p3-date-trigger {
  width: 100%; min-height: 40px; padding: 8px 12px;
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  border: 1px solid #c3d7f2; border-radius: 10px 4px 10px 4px;
  background: #f8fbff; color: #11294f; font: inherit; font-size: 14px; font-weight: 700;
  text-align: left; cursor: pointer;
  transition: border-color .16s ease, background .16s ease, box-shadow .16s ease;
}
.p3-date-trigger svg { width: 17px; height: 17px; color: #2f65b8; flex: none; }
.p3-date-trigger:hover:not(:disabled) { border-color: #79aee9; background: #ffffff; }
.p3-date-trigger:focus-visible, .p3-date-trigger[aria-expanded='true'] {
  background: #ffffff; border-color: #1c74ff; box-shadow: 0 0 0 3px #50edfa45; outline: none;
}

.p3-date-popover {
  position: fixed; z-index: 60; margin: 0; width: 268px; padding: 12px;
  border: 1px solid #63d8ff7a; border-radius: 16px 6px 16px 6px;
  background: linear-gradient(155deg, #092154f7, #061538fa);
  color: #edf7ff;
  box-shadow: 0 20px 48px -10px #010924d8, 4px 5px 0 #1762ffcc, inset 0 1px 0 #ffffff2a;
}
.p3-date-head {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  margin-bottom: 10px; padding-bottom: 8px; border-bottom: 1px solid #50edfa33;
}
.p3-date-head strong { font: italic 800 15px/1.2 var(--font-display); letter-spacing: .03em; color: #9ff7ff; }
.p3-date-nav { display: flex; gap: 5px; }
.p3-date-nav button {
  width: 28px; height: 28px; border-radius: 8px 3px 8px 3px;
  border: 1px solid #5cb4e652; background: #103276; color: #dff7ff; font-size: 16px; line-height: 1;
}
.p3-date-nav button:hover { background: #1849a6; border-color: var(--cyan); }

.p3-date-weekdays, .p3-date-grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 3px; text-align: center; }
.p3-date-weekdays { margin-bottom: 5px; font-size: 10px; font-weight: 800; color: #84b4e0; }
.p3-date-cell {
  height: 30px; border-radius: 8px 3px 8px 3px;
  font: 700 12px/1 var(--font-display); color: #e8f4ff;
  transition: background .12s, color .12s, transform .12s;
}
.p3-date-cell.is-other { color: #5679ab; }
.p3-date-cell:hover { background: #50edfa2b; color: #ffffff; }
.p3-date-cell.is-today { box-shadow: inset 0 0 0 1.5px #50edfa; color: #8ff6ff; }
.p3-date-cell.is-selected {
  background: linear-gradient(135deg, #6af6ff, #3bdbe9); color: #061439;
  font-weight: 900; box-shadow: 2px 2px 0 #ee246a; transform: skewX(-6deg);
}

.p3-date-foot {
  display: flex; justify-content: space-between; align-items: center;
  margin-top: 10px; padding-top: 8px; border-top: 1px solid #50edfa29;
}
.p3-date-foot button {
  padding: 4px 10px; border-radius: 999px; font-size: 11px; font-weight: 700;
  color: #a6efff; background: #10327680; border: 1px solid #5cc6f040;
}
.p3-date-foot button:hover { background: #50edfa2e; color: #ffffff; }
</style>
