import test from 'node:test'
import assert from 'node:assert/strict'

import { quickActionLabel, QUICK_ACTIONS } from '../src/utils/chatQuickActions.js'

test('quick actions expose the labels shown above the composer', () => {
  assert.equal(quickActionLabel(QUICK_ACTIONS.RECORD), '新建记录')
  assert.equal(quickActionLabel(QUICK_ACTIONS.LEDGER), '记一笔')
  assert.equal(quickActionLabel(QUICK_ACTIONS.DISCIPLINE), '勾选自律')
  assert.equal(quickActionLabel('unknown'), '')
})
