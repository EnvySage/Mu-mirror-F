export function disciplineDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return null
  const date = new Date(value + 'T00:00:00Z')
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === value ? value : null
}

export function disciplineLink(date) {
  return { name: 'calendar', query: { discipline: date } }
}

export function nextShanghaiMidnight(now = Date.now()) {
  const day = 86_400_000
  const offset = 8 * 3_600_000
  return day - ((now + offset) % day)
}
