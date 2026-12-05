<script setup>
import { computed, ref, watch, onMounted } from 'vue'
import { useRecordsStore } from '@/stores/records'
import { useCalendarMotion } from '@/motion/useCalendarMotion'
import { disciplineCompletionStatus, summarizeCalendarDayBill } from '@/utils/calendarMarks'

const props = defineProps({
  mode: { type: String, default: 'mini' }, // mini | full
  compact: Boolean,
  modelValue: { type: Date, default: null },
  todayKey: { type: String, default: '' },
  ledgerDays: { type: Array, default: () => [] },
  ledgerByDate: { type: Object, default: () => ({}) },
  disciplineByDate: { type: Object, default: () => ({}) },
  wishDays: { type: Array, default: () => [] },
})

const emit = defineEmits(['selectDate', 'pickDate', 'update:modelValue', 'changeMonth'])

const recordsStore = useRecordsStore()

const calendarDate = ref(new Date())
const displayedDate = ref(new Date(calendarDate.value))
const selectedDate = ref(null)
const calendarRoot = ref(null)
const monthHeading = ref(null)
const monthGrid = ref(null)
const monthMotion = useCalendarMotion(calendarRoot, monthHeading, monthGrid)

const effectiveSelected = computed(() => props.modelValue || selectedDate.value)

const year = computed(() => displayedDate.value.getFullYear())
const month = computed(() => displayedDate.value.getMonth())

const monthText = computed(() => year.value + ' 年 ' + (month.value + 1) + ' 月')

const recordDates = computed(() => recordsStore.getRecordDates(year.value, month.value))

const today = new Date()

const calendarDays = computed(() => {
  const firstDay = new Date(year.value, month.value, 1).getDay()
  const daysInMonth = new Date(year.value, month.value + 1, 0).getDate()
  const daysInPrevMonth = new Date(year.value, month.value, 0).getDate()

  const days = []

  for (let i = firstDay - 1; i >= 0; i--) {
    const prevDate = new Date(year.value, month.value - 1, daysInPrevMonth - i)
    days.push({ day: daysInPrevMonth - i, otherMonth: true, fullLabel: `${prevDate.getFullYear()}年${prevDate.getMonth() + 1}月${prevDate.getDate()}日` })
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const key = year.value + '-' + String(month.value + 1).padStart(2, '0') + '-' + String(day).padStart(2, '0')
    const isToday = props.todayKey ? key === props.todayKey
      : today.getFullYear() === year.value && today.getMonth() === month.value && today.getDate() === day
    const hasRecord = recordDates.value.has(day)
    const isSelected = effectiveSelected.value &&
      effectiveSelected.value.getFullYear() === year.value &&
      effectiveSelected.value.getMonth() === month.value &&
      effectiveSelected.value.getDate() === day
    const bill = summarizeCalendarDayBill(props.ledgerByDate?.[key], { compact: props.compact })
    const disciplineSummary = props.disciplineByDate?.[key]
    const disciplineStatus = disciplineCompletionStatus(disciplineSummary)
    const hasLedger = Boolean(bill) || props.ledgerDays.includes(key)
    const hasLegacyLedger = !bill && props.ledgerDays.includes(key)
    const hasWish = props.wishDays.includes(key)
    days.push({
      day,
      isToday,
      hasRecord,
      isSelected,
      otherMonth: false,
      bill,
      disciplineStatus,
      disciplineSummary,
      hasLedger,
      hasLegacyLedger,
      hasWish,
    })
  }

  // Six weeks keep the legend and the page below in one stable position.
  for (let day = 1; days.length < 42; day++) {
    const nextDate = new Date(year.value, month.value + 1, day)
    days.push({ day, otherMonth: true, fullLabel: `${nextDate.getFullYear()}年${nextDate.getMonth() + 1}月${nextDate.getDate()}日` })
  }

  return days
})

const hasDisciplineComplete = computed(() => calendarDays.value.some(d => !d.otherMonth && d.disciplineStatus === 'complete'))
const hasDisciplinePartial = computed(() => calendarDays.value.some(d => !d.otherMonth && d.disciplineStatus === 'partial'))

function dayAriaLabel(d) {
  if (props.compact && d.otherMonth) return undefined
  if (d.otherMonth) return d.fullLabel
  const parts = [`${year.value}年${month.value + 1}月${d.day}日`]
  if (d.hasRecord) parts.push('有记录')
  if (d.disciplineStatus === 'complete') parts.push('自律全部完成')
  else if (d.disciplineStatus === 'partial') parts.push(`自律完成${d.disciplineSummary.completed}/${d.disciplineSummary.total}`)
  if (d.bill?.ariaLabel) parts.push(d.bill.ariaLabel)
  else if (d.hasLegacyLedger) parts.push('有账目')
  if (d.hasWish) parts.push('愿望达成')
  return parts.join('，')
}

async function loadCalendarMarks() {
  await recordsStore.fetchCalendarMarks(year.value, month.value)
}

watch(() => props.modelValue, date => {
  if (props.mode !== 'full' || !date || (date.getFullYear() === year.value && date.getMonth() === month.value)) return
  calendarDate.value = displayedDate.value = new Date(date)
})
watch([year, month], loadCalendarMarks)
onMounted(loadCalendarMarks)

function changeMonth(delta) {
  const d = new Date(calendarDate.value)
  d.setDate(1)
  d.setMonth(d.getMonth() + delta)
  calendarDate.value = d
  monthMotion.change(() => {
    displayedDate.value = new Date(calendarDate.value)
    selectedDate.value = null
    if (props.mode === 'full') emit('changeMonth', new Date(displayedDate.value))
  }, delta)
}

function selectDay(dayObj) {
  if (dayObj.otherMonth) return
  const date = new Date(year.value, month.value, dayObj.day)
  // 同一日再次点击 → 触发 pickDate（CalendarView 跳转记录页）
  if (effectiveSelected.value &&
      effectiveSelected.value.getFullYear() === year.value &&
      effectiveSelected.value.getMonth() === month.value &&
      effectiveSelected.value.getDate() === dayObj.day) {
    emit('pickDate', date)
    return
  }
  selectedDate.value = date
  emit('selectDate', date)
  emit('update:modelValue', date)
}
</script>

<template>
  <div ref="calendarRoot" :class="['calendar-widget', mode, { 'calendar-widget-compact': compact }]">
    <div class="calendar-header">
      <button class="calendar-nav-btn" aria-label="上一个月" @click="changeMonth(-1)">
        <svg viewBox="0 0 24 24" fill="none" stroke-width="2"><path d="M15 18l-6-6 6-6"/></svg>
      </button>
      <span ref="monthHeading" class="calendar-month" aria-live="polite"><template v-if="compact"><span>{{ year }} 年</span><b>{{ month + 1 }}</b><span>月</span></template><template v-else-if="mode === 'full'"><small>{{ year }}</small><b>{{ String(month + 1).padStart(2,'0') }}</b><i>{{ ['JANUARY','FEBRUARY','MARCH','APRIL','MAY','JUNE','JULY','AUGUST','SEPTEMBER','OCTOBER','NOVEMBER','DECEMBER'][month] }}</i></template><template v-else>{{ monthText }}</template></span>
      <button class="calendar-nav-btn" aria-label="下一个月" @click="changeMonth(1)">
        <svg viewBox="0 0 24 24" fill="none" stroke-width="2"><path d="M9 18l6-6-6-6"/></svg>
      </button>
    </div>
      <div ref="monthGrid" class="calendar-grid">
        <div class="calendar-weekdays">
          <span>日<small v-if="mode === 'full'">SUN</small></span><span>一<small v-if="mode === 'full'">MON</small></span><span>二<small v-if="mode === 'full'">TUE</small></span><span>三<small v-if="mode === 'full'">WED</small></span><span>四<small v-if="mode === 'full'">THU</small></span><span>五<small v-if="mode === 'full'">FRI</small></span><span>六<small v-if="mode === 'full'">SAT</small></span>
        </div>
        <div class="calendar-days">
          <button
            v-for="(d, i) in calendarDays"
            :key="i"
            :class="['calendar-day', { 'other-month': d.otherMonth, today: d.isToday, 'has-record': d.hasRecord, 'has-bill': !!d.bill, selected: d.isSelected }]"
            type="button" :disabled="d.otherMonth" :aria-hidden="compact && d.otherMonth ? 'true' : undefined"
            :aria-pressed="!!d.isSelected" :aria-current="compact && d.isToday ? 'date' : undefined"
            :aria-label="dayAriaLabel(d)"
            :title="d.bill?.ariaLabel || undefined"
            @click="selectDay(d)"
          >
            <small v-if="mode === 'full' && !compact && d.isToday" class="calendar-today-label">TODAY</small>
            <span class="calendar-day-num">{{ d.day }}</span>
            <span v-if="d.bill" class="calendar-day-bill" aria-hidden="true">
              <span v-for="line in d.bill.lines" :key="line.kind" :class="['calendar-bill-line', `is-${line.kind}`]">{{ line.text }}</span>
            </span>
            <span v-if="!d.otherMonth && (d.hasRecord || d.disciplineStatus || d.hasLegacyLedger || d.hasWish)" class="calendar-day-marks" aria-hidden="true">
              <i v-if="d.hasRecord" class="calendar-record-mark" />
              <i v-if="d.disciplineStatus" :class="['calendar-discipline-mark', `is-${d.disciplineStatus}`]" />
              <i v-if="d.hasLegacyLedger" class="calendar-extra-key" />
              <i v-if="d.hasWish" class="calendar-extra-key wish" />
            </span>
          </button>
        </div>
      </div>
    <div class="calendar-legend">
      <div class="calendar-legend-item"><div class="calendar-dot has-record" /><span>{{ compact ? '有日记' : '有记录' }}</span></div>
      <div v-if="!compact" class="calendar-legend-item"><div class="calendar-dot today" /><span>今天</span></div>
      <div v-if="compact && ledgerDays.length && !Object.keys(ledgerByDate).length" class="calendar-legend-item"><i class="calendar-extra-key" />有账目</div>
      <div v-if="mode === 'full'" class="calendar-legend-item"><div class="calendar-dot selected" /><span>已选中</span></div>
      <div v-if="hasDisciplineComplete" class="calendar-legend-item"><i class="calendar-discipline-mark is-complete" /><span>自律完成</span></div>
      <div v-if="hasDisciplinePartial" class="calendar-legend-item"><i class="calendar-discipline-mark is-partial" /><span>部分完成</span></div>
      <div v-if="!compact && ledgerDays.length && !Object.keys(ledgerByDate).length" class="calendar-legend-item"><i class="calendar-extra-key" />账目</div>
      <div v-if="wishDays.length" class="calendar-legend-item"><i class="calendar-extra-key wish" />愿望达成</div>
    </div>
  </div>
</template>

<style scoped>
.calendar-widget { padding: 0; }
.calendar-extra-mark,.calendar-extra-key{width:6px;height:6px;background:#50edfa;transform:rotate(45deg);display:block;pointer-events:none}
.calendar-extra-mark{position:absolute;right:6px;bottom:7px}
.calendar-extra-mark.wish,.calendar-extra-key.wish{background:#ee246a}

.calendar-header {
  display: flex; align-items: center; justify-content: space-between;
  margin-bottom: 12px;
}
.calendar-month { font-family: var(--font-display); font-size: 16px; font-weight: 600; }

.calendar-nav-btn {
  width: 32px; height: 32px; border-radius: var(--radius-sm);
  display: grid; place-items: center;
  border: 1px solid var(--line);
  background: var(--card);
  transition: background .15s;
}
.calendar-nav-btn:hover { background: var(--ink-2); }
.calendar-nav-btn svg { width: 15px; height: 15px; stroke: var(--text-mid); fill: none; }

.calendar-grid { min-width:0; }

.calendar-weekdays {
  display: grid; grid-template-columns: repeat(7, 1fr);
  text-align: center; margin-bottom: 8px;
}
.calendar-weekdays span {
  font-family: var(--font-mono); font-size: 10.5px; color: var(--text-low);
  padding: 4px 0;
}

.calendar-days { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 3px; }
.calendar-day {
  position: relative; aspect-ratio: 1; min-width:0;
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px;
  font-size: 13.5px; border-radius: var(--radius-sm);
  color: var(--text-mid); transition: background .15s, color .15s; cursor: pointer;
}
.calendar-day:hover { background: var(--ink-2); }
.calendar-day.other-month { color: var(--text-low); opacity: .35; }
.calendar-day.has-record { color: var(--text-hi); font-weight: 500; }
.calendar-day-marks { display: flex; align-items: center; justify-content: center; gap: 4px; pointer-events: none; }
.calendar-record-mark { width: 4.5px; height: 4.5px; border-radius: 50%; background: var(--accent); display: block; }
.calendar-day.selected .calendar-record-mark { background: #FFFFFF; }
.calendar-discipline-mark { width: 6px; height: 6px; border-radius: 50%; display: block; flex: none; pointer-events: none; }
.calendar-discipline-mark.is-complete { background: #4df7a1; }
.calendar-discipline-mark.is-partial { border: 1.5px solid #ffb347; background: linear-gradient(90deg, #ffb347 50%, transparent 50%); }
.calendar-day-bill { display: flex; flex-direction: column; align-items: center; max-width: 100%; overflow: hidden; line-height: 1.05; pointer-events: none; }
.calendar-bill-line { display: block; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-variant-numeric: tabular-nums; }
.calendar-day.today { box-shadow: inset 0 0 0 1.5px var(--accent); border-radius: var(--radius-sm); }
.calendar-day.selected { background: var(--accent); color: #FFFFFF; font-weight: 600; }

.calendar-legend {
  display: flex; gap: 16px; margin-top: 14px; padding-top: 12px;
  border-top: 1px dashed var(--line);
}
.calendar-legend-item {
  display: flex; align-items: center; gap: 6px;
  font-size: 11px; color: var(--text-low);
}
.calendar-dot { width: 7px; height: 7px; border-radius: 50%; }
.calendar-dot.has-record { background: var(--accent); }
.calendar-dot.today { box-shadow: inset 0 0 0 1.5px var(--accent); background: transparent; }
.calendar-dot.selected { background: var(--accent); }

.full .calendar-header { min-height:150px; margin-bottom:15px; }
.full .calendar-month { position:relative; font-family:var(--font-display); display:flex; align-items:center; gap:10px; line-height:1; color:white; }
.full .calendar-month b { font:italic 800 136px/.85 var(--font-display); letter-spacing:-.06em; }
.full .calendar-month small { position:absolute; top:-12px; right:1px; font:700 15px var(--font-display); letter-spacing:.15em; color:var(--cyan); }
.full .calendar-month i { align-self:flex-end; font:italic 800 16px var(--font-display); color:var(--cyan); margin-bottom:8px; }
.full .calendar-nav-btn { width:36px; height:44px; background:#071d5c; border:1px solid #84baff60; color:white; }
.full .calendar-nav-btn svg { stroke:var(--cyan); }
.full .calendar-weekdays span { color:#c2deff; font-size:14px; font-weight:700; }
.full .calendar-weekdays span:first-child { color:#ff88b2; }
.full .calendar-weekdays span:last-child { color:var(--cyan); }
.full .calendar-day { color:white; font:600 25px var(--font-display); min-height:44px; border-radius:0; }
.full .calendar-day.other-month { opacity:.22; }
.full .calendar-day.today { box-shadow:inset 0 0 0 1.5px var(--cyan); color:var(--cyan); }
.full .calendar-day:hover:not(:disabled) { background:#45d9f430; }
.full .calendar-day.selected { background:var(--pink); color:white; clip-path:polygon(16% 0,100% 0,85% 100%,0 100%); }
.full .calendar-record-mark { background:var(--cyan); }
.full .calendar-day.selected .calendar-record-mark { background:white; }
.full .calendar-legend { border-color:#a5c6ff40; gap:20px; }
.full .calendar-legend-item { color:#c2d7fa; font-size:10px; }
.full .calendar-dot.has-record, .full .calendar-dot.selected { background:var(--cyan); }
.full .calendar-dot.today { box-shadow:inset 0 0 0 1.5px var(--cyan); }
@media(max-width:599px){.full .calendar-month b{font-size:112px}.full .calendar-month i{display:none}.full .calendar-header{min-height:125px}.full .calendar-day{font-size:22px}}
</style>
