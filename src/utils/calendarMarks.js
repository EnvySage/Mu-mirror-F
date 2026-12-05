function cleanNumber(value) {
  return String(Number(Number(value).toFixed(2)))
}

export function formatCalendarAmount(value, { currencySymbol = true, compact = false } = {}) {
  const num = Math.round(Math.abs(Number(value || 0)) * 100) / 100
  const prefix = currencySymbol ? '¥' : ''
  if (num >= 10000) {
    const scale = compact ? 10 : 100
    const wan = Math.round((num / 10000) * scale) / scale
    return `${prefix}${wan}w`
  }
  if (compact && num >= 1000) {
    return `${prefix}${Math.round(num)}`
  }
  return `${prefix}${cleanNumber(num)}`
}

export function summarizeCalendarDayBill(dayBrief, { compact = false } = {}) {
  const flowCount = Number(dayBrief?.flow_count ?? dayBrief?.flowCount ?? 0)
  if (!dayBrief || !(flowCount > 0)) return null

  const expense = Number(dayBrief.expense || 0)
  const income = Number(dayBrief.income || 0)
  const recovery = Number(dayBrief.recovery || 0)
  const netOut = Math.round((expense - recovery) * 100) / 100
  const outflow = netOut > 0 ? netOut : 0
  const inflow = Math.round((income + (netOut < 0 ? Math.abs(netOut) : 0)) * 100) / 100

  const labelParts = []
  if (outflow > 0) labelParts.push(`支出${formatCalendarAmount(outflow)}`)
  if (inflow > 0) labelParts.push(`收入${formatCalendarAmount(inflow)}`)
  if (!labelParts.length) labelParts.push('账目结平¥0')

  if (compact) {
    const netCash = Math.round((inflow - outflow) * 100) / 100
    const lines = netCash > 0
      ? [{ kind: 'income', text: `+${formatCalendarAmount(netCash, { currencySymbol: false, compact: true })}` }]
      : netCash < 0
        ? [{ kind: 'expense', text: `-${formatCalendarAmount(Math.abs(netCash), { currencySymbol: false, compact: true })}` }]
        : [{ kind: 'neutral', text: '±0' }]
    return { lines, ariaLabel: labelParts.join('，') }
  }

  const lines = []
  if (outflow > 0) lines.push({ kind: 'expense', text: `-${formatCalendarAmount(outflow)}` })
  if (inflow > 0) lines.push({ kind: 'income', text: `+${formatCalendarAmount(inflow)}` })
  if (!lines.length) lines.push({ kind: 'neutral', text: '¥0' })
  return { lines, ariaLabel: labelParts.join('，') }
}

export function disciplineCompletionStatus(summary) {
  const total = Number(summary?.total || 0)
  const completed = Number(summary?.completed || 0)
  if (!(total > 0) || !(completed > 0)) return null
  return completed >= total ? 'complete' : 'partial'
}
