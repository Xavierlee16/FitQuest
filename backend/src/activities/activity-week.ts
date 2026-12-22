import { calendarWeek as activityWeek } from '../common/singapore-calendar';
export {
  calendarDate,
  parseCalendarDate as parseActivityDate,
} from '../common/singapore-calendar';
export { activityWeek };
import { parseCalendarDate as parseActivityDate } from '../common/singapore-calendar';

export function activitiesInWeek<T extends { date: string | null }>(
  activities: T[],
  week = activityWeek(),
): T[] {
  return activities.filter((activity) => {
    if (!activity.date) return false;
    const date = parseActivityDate(activity.date);
    return (
      Number.isFinite(date.getTime()) &&
      date >= week.start &&
      date < week.endExclusive
    );
  });
}
