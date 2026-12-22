const DAY_MS = 86_400_000
const OFFSET_MS = 8 * 60 * 60 * 1000

export function singaporeDate(date = new Date()): string {
  return new Date(date.getTime() + OFFSET_MS).toISOString().slice(0, 10)
}
export function activityCalendarDate(value: string): string {
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value)
  const explicitZone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(value)
  const date = new Date(dateOnly ? `${value}T00:00:00+08:00` : explicitZone ? value : `${value}+08:00`)
  if (!Number.isFinite(date.getTime())) return ''
  const day = singaporeDate(date)
  return dateOnly && day !== value ? '' : day
}
export function inclusiveEndDate(start: string, duration: number): string {
  if (!Number.isSafeInteger(duration) || duration < 1 || activityCalendarDate(start) !== start) return ''
  const date = new Date(new Date(`${start}T00:00:00+08:00`).getTime() + (duration - 1) * DAY_MS)
  return Number.isFinite(date.getTime()) ? singaporeDate(date) : ''
}

const weekDateFormat = new Intl.DateTimeFormat('en-SG', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
})

export function weekDateRange(start: string, end: string) {
  // The API sends calendar dates. UTC formatting keeps those dates as supplied.
  return weekDateFormat.formatRange(new Date(start), new Date(end))
}
