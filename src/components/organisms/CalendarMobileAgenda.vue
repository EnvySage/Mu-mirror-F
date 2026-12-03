<script setup>
import { computed } from 'vue'
import DisciplineOverview from '@/components/molecules/DisciplineOverview.vue'
import { diaryPreview } from '@/utils/diaryText'
import { parseDate } from '@/utils/time'

const props = defineProps({
  date: { type: Date, required: true },
  dateKey: { type: String, required: true },
  today: { type: String, required: true },
  records: { type: Array, required: true },
  diaryLoading: Boolean,
  diaryError: String,
  discipline: Object,
  ledgerCount: Number,
})
const section = defineModel('section', { type: String, required: true })
const emit = defineEmits(['select-today', 'open-record', 'reload-records', 'reload-discipline'])

const weekdays = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六']
const agendaTime = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
const diaryStatus = { reviewing: '待审核', processing: '整理中', failed: '整理失败', record_only: '仅记录' }
const isToday = computed(() => props.dateKey === props.today)
const disciplineDay = computed(() => props.discipline?.day)
const showDiscipline = computed(() => props.discipline && (disciplineDay.value?.total || isToday.value || props.discipline.loading || props.discipline.error))
const tabs = computed(() => [
  { id: 'diary', label: '日记', count: props.diaryLoading || props.diaryError ? '—' : props.records.length },
  { id: 'discipline', label: '自律', count: disciplineDay.value && !props.discipline.error ? `${disciplineDay.value.completed}/${disciplineDay.value.total}` : '—' },
  { id: 'ledger', label: '账目', count: props.ledgerCount ?? '—' },
])
const diaries = computed(() => {
  if (section.value !== 'diary' || props.diaryLoading || props.diaryError) return []
  return props.records.map(record => {
    const [firstLine, ...rest] = diaryPreview(record).split(/\n+/).filter(line => line.trim())
    const [firstSentence, ...otherSentences] = (firstLine || '').split(/(?<=[。！？!?])/u)
    const createdAt = record.created_at ? parseDate(record.created_at) : null
    return {
      id: record.id,
      status: record.status,
      statusLabel: diaryStatus[record.status],
      title: firstSentence.trim() || '（空记录）',
      excerpt: [otherSentences.join(''), ...rest].join(' ').trim(),
      time: createdAt && !Number.isNaN(createdAt.getTime()) ? agendaTime.format(createdAt) : '—',
    }
  })
})
</script>

<template>
  <header class="calendar-selected-day">
    <div><time :datetime="dateKey">{{ dateKey.slice(5).replace('-', '.') }}</time><span>{{ weekdays[date.getDay()] }}</span></div>
    <button type="button" @click="emit('select-today')">今天</button>
  </header>
  <div class="calendar-agenda-tabs" role="group" aria-label="所选日期内容">
    <button v-for="tab in tabs" :key="tab.id" type="button" :aria-pressed="section === tab.id" @click="section = tab.id">
      {{ tab.label }} <strong>{{ tab.count }}</strong>
    </button>
  </div>
  <div v-if="section === 'diary'" class="calendar-mobile-agenda">
    <p v-if="diaryLoading" class="calendar-agenda-note" role="status">正在读取当天日记…</p>
    <p v-else-if="diaryError" class="calendar-agenda-note" role="alert">
      {{ diaryError }} <button type="button" @click="emit('reload-records')">重试</button>
    </p>
    <p v-else-if="!diaries.length" class="calendar-agenda-note">这一天没有日记</p>
    <ul v-else class="calendar-diary-list">
      <li v-for="diary in diaries" :key="diary.id">
        <button type="button" class="calendar-diary-row" :data-status="diary.status" @click="emit('open-record', diary.id)">
          <span class="calendar-diary-time">{{ diary.time }}</span>
          <span class="calendar-diary-text">
            <span class="calendar-diary-title"><strong>{{ diary.title }}</strong><small v-if="diary.statusLabel">{{ diary.statusLabel }}</small></span>
            <span v-if="diary.excerpt" class="calendar-diary-excerpt">{{ diary.excerpt }}</span>
          </span>
          <span class="calendar-diary-arrow" aria-hidden="true">›</span>
        </button>
      </li>
    </ul>
  </div>
  <div v-else-if="section === 'discipline'" class="calendar-mobile-agenda">
    <DisciplineOverview v-if="showDiscipline" :key="dateKey" :date="dateKey" :is-today="isToday" v-bind="discipline" @reload="emit('reload-discipline')" />
    <p v-else class="calendar-agenda-note">这一天没有可查看的自律清单</p>
  </div>
</template>

<style scoped>
.calendar-selected-day, .calendar-selected-day > div { display: flex; align-items: center; gap: 7px; }
.calendar-selected-day { justify-content: space-between; min-height: 44px; }
.calendar-selected-day time { color: #eff4ff; font: italic 900 30px/1 var(--font-display); }
.calendar-selected-day span { color: #c6daf8; font-size: 12px; font-weight: 700; }
.calendar-selected-day button { min-height: 44px; min-width: 44px; padding-inline: 7px; border: 1px solid #4985a7; background: #123463; color: #c5f5ff; font-size: 13px; font-weight: 800; }
.calendar-agenda-tabs { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; margin: 6px 0 7px; }
.calendar-agenda-tabs button { position: relative; isolation: isolate; min-height: 44px; padding: 0 5px; color: #e4eeff; font-size: 14px; font-weight: 800; }
.calendar-agenda-tabs button::before { content: ''; position: absolute; inset: 0; z-index: -1; background: #172f5c; clip-path: polygon(6px 0, 100% 0, calc(100% - 6px) 100%, 0 100%); }
.calendar-agenda-tabs button strong { color: #a7ecfa; font: italic 900 20px/1 var(--font-display); }
.calendar-agenda-tabs button[aria-pressed='true'], .calendar-agenda-tabs button[aria-pressed='true'] strong { color: #071e44; }
.calendar-agenda-tabs button[aria-pressed='true']::before { background: #53e4f1; }

.calendar-diary-list { display: grid; gap: 4px; list-style: none; margin: 0; padding: 0; }
.calendar-diary-row { position: relative; isolation: isolate; display: grid; grid-template-columns: 45px minmax(0, 1fr) auto; gap: 9px; align-items: center; width: 100%; min-height: 54px; padding: 6px 10px 6px 12px; color: #112c54; text-align: left; }
.calendar-diary-row::before { content: ''; position: absolute; inset: 0; z-index: -1; border-left: 4px solid #9ec5f1; background: #eff4fc; clip-path: polygon(0 0, calc(100% - 10px) 0, 100% 9px, 100% 100%, 0 100%); }
.calendar-diary-list li:first-child .calendar-diary-row::before { border-left-color: #e3669d; background: #f9e0eb; }
.calendar-diary-row[data-status='reviewing'], .calendar-diary-row[data-status='processing'], .calendar-diary-row[data-status='failed'] { color: #edf4ff; }
.calendar-diary-list li .calendar-diary-row:is([data-status='reviewing'], [data-status='processing'], [data-status='failed'])::before { border: 1px solid #586f96; border-left: 4px solid #e3669d; background: #1c2e57; }
.calendar-diary-time { color: #44648b; font: italic 850 17px/1 var(--font-display); font-variant-numeric: tabular-nums; }
.calendar-diary-row:is([data-status='reviewing'], [data-status='processing'], [data-status='failed']) .calendar-diary-time { color: #b8d2f2; }
.calendar-diary-text { display: grid; min-width: 0; gap: 3px; }
.calendar-diary-title { display: flex; align-items: baseline; gap: 8px; min-width: 0; font-size: 14px; line-height: 1.25; }
.calendar-diary-title small { flex: none; color: #4a6080; font-size: 11px; font-weight: 700; }
.calendar-diary-row:is([data-status='reviewing'], [data-status='processing'], [data-status='failed']) .calendar-diary-title small { color: #ffb9d8; }
.calendar-diary-title strong, .calendar-diary-excerpt { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.calendar-diary-excerpt { color: #3f5c80; font-size: 12px; line-height: 1.2; }
.calendar-diary-row:is([data-status='reviewing'], [data-status='processing'], [data-status='failed']) .calendar-diary-excerpt { color: #ccdef4; }
.calendar-diary-arrow { font-size: 20px; line-height: 1; }

.calendar-agenda-note { margin: 0; padding: 12px 8px; color: #d5e4f9; font-size: 13px; }
.calendar-agenda-note button { min-height: 44px; padding-inline: 7px; color: #92edff; text-decoration: underline; }
.calendar-mobile-agenda :deep(.discipline-overview-head a),
.calendar-mobile-agenda :deep(.discipline-overview-note button) { display: inline-flex; align-items: center; min-height: 44px; }
.calendar-mobile-agenda :deep(.discipline-overview-list label) { min-height: 44px; }
:is(button, a):focus-visible { outline: 2px solid #75f0f6; outline-offset: -2px; }
</style>
