import { parseActivityDate } from './activity-week';

import { calendarDay } from '../common/singapore-calendar';

export function deriveActivityStreaks(
  activities: readonly { date: string | null }[],
  now = new Date(),
) {
  const today = calendarDay(now);
  const days = new Set<number>();
  for (const activity of activities) {
    if (!activity.date) continue;
    const date = parseActivityDate(activity.date);
    if (!Number.isFinite(date.getTime())) continue;
    const day = calendarDay(date);
    // Future/invalid legacy dates cannot establish an active day yet.
    if (day <= today) days.add(day);
  }
  let longestStreak = 0;
  let run = 0;
  let previous: number | undefined;
  for (const day of [...days].sort((a, b) => a - b)) {
    run = previous !== undefined && day === previous + 1 ? run + 1 : 1;
    longestStreak = Math.max(longestStreak, run);
    previous = day;
  }
  let currentStreak = 0;
  let day = days.has(today) ? today : today - 1;
  while (days.has(day)) {
    currentStreak++;
    day--;
  }
  return { currentStreak, longestStreak };
}
