import {
  calendarDate,
  calendarWeek,
  parseCalendarDate,
} from './singapore-calendar';
import { activityWeek } from '../activities/activity-week';
import { scoringWeek } from '../leaderboards/scoring-week';
import { summarizeActivities } from '../activities/activity-summary';
import { deriveActivityStreaks } from '../activities/activity-streaks';
import {
  goalWindow,
  calendarDaysRemaining,
  validateGoalWindow,
} from '../goals/goal-window';
import { goalsWithProgress } from '../goals/goal-progress';
import { Activity } from '../activities/activity.entity';
import { ActivityType, Exercise } from '../activities/activity.types';
import { Goal } from '../goals/goal.entity';
import { GoalCategory, GoalFocus, GoalMetric } from '../goals/goal.types';

const sunday = new Date('2026-09-27T15:59:59.999Z');
const monday = new Date('2026-09-27T16:00:00Z');
const row = (date: string): Activity =>
  ({
    activityType: ActivityType.CARDIO,
    exercise: Exercise.RUNNING,
    date,
    distanceKm: 5,
    durationSeconds: 600,
  }) as Activity;
const goal: Goal = {
  id: 1,
  category: GoalCategory.CARDIO,
  exercise: Exercise.RUNNING,
  metric: GoalMetric.DISTANCE,
  focus: GoalFocus.DISTANCE,
  target: 10,
  weightKg: null,
  startDate: '2026-09-21',
  endDate: '2026-09-27',
  isActive: true,
};

it('uses Singapore dates and Monday rollover for both exercise and scoring calendars', () => {
  expect(calendarDate(sunday)).toBe('2026-09-27');
  expect(calendarDate(monday)).toBe('2026-09-28');
  expect(activityWeek(monday)).toEqual(scoringWeek(monday));
  expect(calendarWeek(sunday).description).toEqual({
    startDate: '2026-09-21',
    endDate: '2026-09-27',
    timeZone: 'Asia/Singapore',
  });
  expect(calendarWeek(monday).start).toEqual(monday);
  expect(
    summarizeActivities(
      [row(sunday.toISOString()), row(monday.toISOString())],
      monday,
    ).totalActivities,
  ).toBe(1);
});
it('interprets date-only and timezone-less input in Singapore, honors explicit offsets, and rejects invalid dates', () => {
  expect(parseCalendarDate('2026-09-28').toISOString()).toBe(
    '2026-09-27T16:00:00.000Z',
  );
  expect(parseCalendarDate('2026-09-28T00:00:00').toISOString()).toBe(
    '2026-09-27T16:00:00.000Z',
  );
  expect(calendarDate(parseCalendarDate('2026-09-27T23:00:00-04:00'))).toBe(
    '2026-09-28',
  );
  for (const value of ['2026-02-30', 'invalid', ''])
    expect(Number.isNaN(parseCalendarDate(value).getTime())).toBe(true);
});
it('expires goals precisely after inclusive Singapore Sunday and keeps per-window progress', () => {
  expect(goalWindow(goal)?.endExclusive).toEqual(monday);
  expect(
    goalsWithProgress(
      [goal],
      [row(sunday.toISOString()), row(monday.toISOString())],
      sunday,
    )[0],
  ).toMatchObject({
    status: 'ACTIVE',
    currentValue: 5,
    daysRemaining: 0,
    timeZone: 'Asia/Singapore',
  });
  expect(
    goalsWithProgress(
      [goal],
      [row(sunday.toISOString()), row(monday.toISOString())],
      monday,
    )[0],
  ).toMatchObject({ status: 'EXPIRED', currentValue: 5, percentage: 50 });
  expect(
    goalsWithProgress([goal], [row('2026-09-27'), row('2026-09-21')], monday)[0]
      .status,
  ).toBe('COMPLETED');
  expect(() =>
    validateGoalWindow(
      { startDate: '2026-09-28', endDate: '2026-09-28' },
      sunday,
    ),
  ).toThrow();
  expect(() =>
    validateGoalWindow(
      { startDate: '2026-09-28', endDate: '2026-09-28' },
      monday,
    ),
  ).not.toThrow();
  expect(calendarDaysRemaining(parseCalendarDate('2026-09-28'), sunday)).toBe(
    1,
  );
});
it('deduplicates streak days using Singapore midnight and preserves today/yesterday grace', () => {
  const history = ['2026-09-26', '2026-09-27', sunday.toISOString()].map(
    (date) => ({ date }),
  );
  expect(deriveActivityStreaks(history, sunday)).toEqual({
    currentStreak: 2,
    longestStreak: 2,
  });
  expect(deriveActivityStreaks(history, monday)).toEqual({
    currentStreak: 2,
    longestStreak: 2,
  });
  expect(
    deriveActivityStreaks(history, new Date('2026-09-28T16:00:00Z'))
      .currentStreak,
  ).toBe(0);
});
it.each(['2024-02-29', '2026-03-08', '2026-11-01', '2026-12-31'])(
  'has fixed Singapore calendar-day boundaries across leap/year/foreign DST dates: %s',
  (date) => {
    const start = parseCalendarDate(date);
    const window = goalWindow({ startDate: date, endDate: date })!;
    expect(window.endExclusive.getTime() - start.getTime()).toBe(86_400_000);
    expect(
      calendarDaysRemaining(window.end, new Date(start.getTime() - 1)),
    ).toBe(1);
  },
);
