<script setup>
import { useDisciplineDay } from '@/composables/useDisciplineDay'
import { disciplineLink } from '@/utils/discipline'

const props = defineProps({ date: { type: String, default: 'today' } })
const { day } = useDisciplineDay(() => props.date)
const label = item => item.editable ? '今日自律' : '当天自律'
</script>

<template>
  <RouterLink v-if="day?.total" class="discipline-summary" :to="disciplineLink(day.date)"
    :aria-label="label(day) + ' ' + day.completed + '/' + day.total">
    <span>{{ label(day) }}</span>
    <strong>{{ day.completed }}/{{ day.total }}</strong>
    <span aria-hidden="true">↗</span>
  </RouterLink>
</template>

<style scoped>
.discipline-summary { display: inline-flex; align-items: center; min-height: 36px; gap: 9px; color: inherit; font-size: 13px; width: fit-content; text-decoration: underline; text-underline-offset: 4px; }
.discipline-summary strong { font-variant-numeric: tabular-nums; }
</style>
