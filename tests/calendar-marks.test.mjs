import test from 'node:test'
import assert from 'node:assert/strict'
import {
  disciplineCompletionStatus,
  formatCalendarAmount,
  summarizeCalendarDayBill,
} from '../src/utils/calendarMarks.js'

test('summarizeCalendarDayBill returns null when a day has no ledger flows', () => {
  assert.equal(summarizeCalendarDayBill(null), null)
  assert.equal(summarizeCalendarDayBill({ date: '2026-12-01', expense: 0, income: 0, recovery: 0, flow_count: 0 }), null)
})

test('summarizeCalendarDayBill formats pure expense, pure income, AA recovery and mixed cashflows', () => {
  assert.deepEqual(
    summarizeCalendarDayBill({ expense: 25.5, income: 0, recovery: 0, flow_count: 1 }),
    { lines: [{ kind: 'expense', text: '-¥25.5' }], ariaLabel: '支出¥25.5' },
  )
  assert.deepEqual(
    summarizeCalendarDayBill({ expense: 233, income: 420, recovery: 114, flow_count: 4 }),
    {
      lines: [
        { kind: 'expense', text: '-¥119' },
        { kind: 'income', text: '+¥420' },
      ],
      ariaLabel: '支出¥119，收入¥420',
    },
  )
  assert.deepEqual(
    summarizeCalendarDayBill({ expense: 0, income: 0, recovery: 114, flow_count: 1 }),
    { lines: [{ kind: 'income', text: '+¥114' }], ariaLabel: '收入¥114' },
  )
  assert.deepEqual(
    summarizeCalendarDayBill({ expense: 100, income: 0, recovery: 100, flow_count: 2 }),
    { lines: [{ kind: 'neutral', text: '¥0' }], ariaLabel: '账目结平¥0' },
  )
})

test('summarizeCalendarDayBill compacts mixed and large amounts for narrow mobile cells', () => {
  assert.deepEqual(
    summarizeCalendarDayBill({ expense: 233, income: 420, recovery: 114, flow_count: 4 }, { compact: true }),
    { lines: [{ kind: 'income', text: '+301' }], ariaLabel: '支出¥119，收入¥420' },
  )
  assert.equal(formatCalendarAmount(12500), '¥1.25w')
  assert.equal(formatCalendarAmount(12500, { currencySymbol: false, compact: true }), '1.3w')
  assert.equal(formatCalendarAmount(1234.56, { currencySymbol: false, compact: true }), '1235')
})

test('disciplineCompletionStatus distinguishes complete, partial and absent or zero completions', () => {
  assert.equal(disciplineCompletionStatus(null), null)
  assert.equal(disciplineCompletionStatus({ completed: 0, total: 0 }), null)
  assert.equal(disciplineCompletionStatus({ completed: 0, total: 3 }), null)
  assert.equal(disciplineCompletionStatus({ completed: 2, total: 3 }), 'partial')
  assert.equal(disciplineCompletionStatus({ completed: 3, total: 3 }), 'complete')
})
