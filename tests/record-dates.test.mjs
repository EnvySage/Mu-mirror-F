import test from 'node:test'
import assert from 'node:assert/strict'

import { shiftDate, stepRecordDate, recordDateView, rollDates } from '../src/utils/recordDates.js'

test('shiftDate moves one calendar day across month and year boundaries', () => {
  assert.equal(shiftDate('2026-12-05', 1), '2026-12-06')
  assert.equal(shiftDate('2026-12-31', 1), '2027-01-01')
  assert.equal(shiftDate('2027-01-01', -1), '2026-12-31')
  assert.equal(shiftDate('2026-03-01', -1), '2026-02-28')
  assert.equal(shiftDate('2024-02-28', 1), '2024-02-29')
})

test('shiftDate ignores daylight saving shifts in the host timezone', () => {
  assert.equal(shiftDate('2026-03-08', 1), '2026-03-09')
  assert.equal(shiftDate('2026-11-01', 1), '2026-11-02')
})

test('stepRecordDate never moves past today', () => {
  assert.equal(stepRecordDate('2026-12-05', 1, '2026-12-06'), '2026-12-06')
  assert.equal(stepRecordDate('2026-12-06', 1, '2026-12-06'), null)
  assert.equal(stepRecordDate('2026-12-06', -1, '2026-12-06'), '2026-12-05')
  assert.equal(stepRecordDate(null, -1, '2026-12-06'), '2026-12-05')
  assert.equal(stepRecordDate(null, 1, '2026-12-06'), null)
})

test('recordDateView treats an empty date as today and keeps the day label', () => {
  const today = recordDateView(null, '2026-12-06')
  assert.equal(today.iso, '2026-12-06')
  assert.equal(today.dayNumber, '06')
  assert.equal(today.month, 'DEC')
  assert.equal(today.isToday, true)

  const older = recordDateView('2026-12-05', '2026-12-06')
  assert.equal(older.iso, '2026-12-05')
  assert.equal(older.isToday, false)
  assert.equal(older.nextDisabled, false)
})

test('rollDates walks to today one day at a time for short ranges', () => {
  assert.deepEqual(rollDates('2026-12-01', '2026-12-05'),
    ['2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05'])
  assert.deepEqual(rollDates('2026-12-05', '2026-12-05'), [])
})

test('rollDates caps long ranges and always lands exactly on today', () => {
  const steps = rollDates('2025-12-01', '2026-12-05', 12)
  assert.equal(steps.length, 12)
  assert.equal(steps.at(-1), '2026-12-05')
  assert.equal(new Set(steps).size, steps.length)
})
