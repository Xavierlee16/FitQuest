import { calendarDay, CALENDAR_DAY_MS } from '../common/singapore-calendar';
import { BadRequestException } from '@nestjs/common';
import { parseActivityDate } from '../activities/activity-week';

export function goalWindow(goal: {
  startDate: string | null;
  endDate: string | null;
}) {
  if (
    !goal.startDate ||
    !goal.endDate ||
    !/^\d{4}-\d{2}-\d{2}$/.test(goal.startDate) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(goal.endDate)
  )
    return null;
  const start = parseActivityDate(goal.startDate);
  const end = parseActivityDate(goal.endDate);
  if (
    !Number.isFinite(start.getTime()) ||
    !Number.isFinite(end.getTime()) ||
    end < start
  )
    return null;
  const endExclusive = new Date(end.getTime() + CALENDAR_DAY_MS);
  return { start, end, endExclusive };
}

export function validateGoalWindow(
  goal: { startDate: string | null; endDate: string | null },
  now = new Date(),
) {
  const window = goalWindow(goal);
  if (!window)
    throw new BadRequestException(
      'Valid startDate and endDate are required; endDate must be on or after startDate',
    );
  if (window.start > now)
    throw new BadRequestException('Goal startDate cannot be in the future');
}

export function calendarDaysRemaining(end: Date, now: Date) {
  return Math.max(0, calendarDay(end) - calendarDay(now));
}
