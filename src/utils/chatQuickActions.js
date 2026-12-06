export const QUICK_ACTIONS = Object.freeze({
  RECORD: 'record',
  LEDGER: 'ledger',
  DISCIPLINE: 'discipline',
})

const LABELS = {
  [QUICK_ACTIONS.RECORD]: '新建记录',
  [QUICK_ACTIONS.LEDGER]: '记一笔',
  [QUICK_ACTIONS.DISCIPLINE]: '勾选自律',
}

export function quickActionLabel(action) {
  return LABELS[action] || ''
}
