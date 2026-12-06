const MONTH_LABELS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']
const DAY_MS = 24 * 60 * 60 * 1000

function pad(value) {
  return String(value).padStart(2, '0')
}

function parts(iso) {
  const [year, month, day] = iso.split('-').map(Number)
  return { year, month, day }
}

export function shiftDate(iso, days) {
  const { year, month, day } = parts(iso)
  const shifted = new Date(Date.UTC(year, month - 1, day) + days * DAY_MS)
  return `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(shifted.getUTCDate())}`
}

export function stepRecordDate(currentIso, delta, todayIso) {
  const next = shiftDate(currentIso || todayIso, delta)
  return next > todayIso ? null : next
}

export function recordDateView(iso, todayIso) {
  const day = iso || todayIso
  const { month, day: date } = parts(day)
  return {
    iso: day,
    dayNumber: pad(date),
    month: MONTH_LABELS[month - 1],
    isToday: day === todayIso,
    nextDisabled: day >= todayIso,
  }
}

export function formatRecordDay(iso) {
  const { month, day } = parts(iso)
  return `${month}月${day}日`
}

export function rollDates(fromIso, toIso, maxSteps = 12) {
  if (!fromIso || !toIso || fromIso >= toIso) return []
  const totalDays = Math.round((Date.parse(`${toIso}T00:00:00Z`) - Date.parse(`${fromIso}T00:00:00Z`)) / DAY_MS)
  const step = Math.max(1, Math.ceil(totalDays / maxSteps))
  const days = []
  let day = fromIso
  while (day < toIso && days.length < maxSteps - 1) {
    day = shiftDate(day, step)
    days.push(day > toIso ? toIso : day)
  }
  if (days.at(-1) !== toIso && days.length < maxSteps) days.push(toIso)
  return days
}
