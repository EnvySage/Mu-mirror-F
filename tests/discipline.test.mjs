import test from 'node:test'
import assert from 'node:assert/strict'
import { disciplineDate, disciplineLink, nextShanghaiMidnight } from '../src/utils/discipline.js'

test('links preserve the exact selected day and reject invalid calendar days', () => {
  assert.deepEqual(disciplineLink('2026-12-02'), { name: 'calendar', query: { discipline: '2026-12-02' } })
  assert.equal(disciplineDate('2026-02-29'), null)
  assert.equal(disciplineDate('2024-02-29'), '2024-02-29')
  assert.equal(disciplineDate(['2026-12-02']), null)
})

test('the visible day rolls over at midnight in Shanghai', () => {
  assert.equal(nextShanghaiMidnight(Date.parse('2026-12-02T23:59:59.500+08:00')), 500)
  assert.equal(nextShanghaiMidnight(Date.parse('2026-12-03T00:00:00+08:00')), 86_400_000)
})
