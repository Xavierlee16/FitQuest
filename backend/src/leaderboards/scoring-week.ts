import {
  calendarDate as scoringDay,
  calendarWeek as scoringWeek,
  parseCalendarDate as scoringInstant,
} from '../common/singapore-calendar';
export { scoringDay, scoringWeek, scoringInstant };

export interface LoggingDate {
  date: string | null;
  loggedAt?: Date | null;
  legacyScoringDate?: string | null;
}
// Undefined fallback supports pre-migration readers/fixtures. Migrated rows have
// an explicit copied legacy date (possibly null), never a guessed logging time.
export function scoringDate(activity: LoggingDate): string | null {
  if (activity.loggedAt) return scoringDay(activity.loggedAt);
  const original =
    activity.legacyScoringDate === undefined
      ? activity.date
      : activity.legacyScoringDate;
  if (!original) return null;
  const date = scoringInstant(original);
  return Number.isFinite(date.getTime()) ? scoringDay(date) : null;
}
export function inScoringWeek<T extends LoggingDate>(
  activities: readonly T[],
  week = scoringWeek(),
): T[] {
  return activities.filter((activity) => {
    const date = scoringDate(activity);
    return (
      date !== null &&
      date >= week.description.startDate &&
      date <= week.description.endDate
    );
  });
}
