// Singapore uses UTC+08:00 year-round; calendar arithmetic must not use host TZ.
export const CALENDAR_TIME_ZONE = 'Asia/Singapore';
export const CALENDAR_DAY_MS = 86_400_000;
const OFFSET_MS = 8 * 60 * 60 * 1000;

export function calendarDate(date: Date): string {
  return new Date(date.getTime() + OFFSET_MS).toISOString().slice(0, 10);
}
export function calendarDay(date: Date): number {
  return Math.floor((date.getTime() + OFFSET_MS) / CALENDAR_DAY_MS);
}
export function parseCalendarDate(value: string): Date {
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
  const explicitZone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(value);
  const date = new Date(
    dateOnly
      ? `${value}T00:00:00+08:00`
      : explicitZone
        ? value
        : `${value}+08:00`,
  );
  return dateOnly &&
    Number.isFinite(date.getTime()) &&
    calendarDate(date) !== value
    ? new Date(NaN)
    : date;
}
export function calendarWeek(now = new Date()) {
  const midnight = parseCalendarDate(calendarDate(now));
  const shifted = new Date(midnight.getTime() + OFFSET_MS);
  const start = new Date(
    midnight.getTime() - ((shifted.getUTCDay() + 6) % 7) * CALENDAR_DAY_MS,
  );
  const endExclusive = new Date(start.getTime() + 7 * CALENDAR_DAY_MS);
  return {
    start,
    endExclusive,
    description: {
      startDate: calendarDate(start),
      endDate: calendarDate(new Date(endExclusive.getTime() - CALENDAR_DAY_MS)),
      timeZone: CALENDAR_TIME_ZONE,
    },
  };
}
