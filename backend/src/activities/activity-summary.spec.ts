import { parseActivityDate, calendarDate } from './activity-week';
import { summarizeActivities } from './activity-summary';
import { ActivityType, Exercise } from './activity.types';

describe('weekly activity summary', () => {
  const now = parseActivityDate('2026-09-16T12:00:00');
  const base = {
    activityType: ActivityType.CARDIO,
    exercise: Exercise.RUNNING,
    date: '2026-09-16',
    distanceKm: 1.15,
    durationSeconds: 300,
    steps: null,
  };

  it('counts activities and exercises, with only applicable cardio metrics', () => {
    const result = summarizeActivities(
      [
        base,
        {
          ...base,
          exercise: Exercise.CYCLING,
          distanceKm: 2.1,
          durationSeconds: 600,
        },
        {
          ...base,
          exercise: Exercise.SWIMMING,
          distanceKm: 0.25,
          durationSeconds: 120,
        },
        {
          ...base,
          exercise: Exercise.WALKING,
          steps: 1000,
          distanceKm: 99,
          durationSeconds: 99,
        },
        {
          ...base,
          activityType: ActivityType.BODYWEIGHT,
          exercise: Exercise.PUSH_UP,
        },
        { ...base, activityType: ActivityType.GYM, exercise: Exercise.SQUAT },
        { ...base, activityType: ActivityType.GYM, exercise: Exercise.SQUAT },
        { ...base, activityType: null, exercise: null },
        { ...base, date: '2026-09-13' },
        { ...base, date: '2026-09-21' },
      ],
      now,
    );
    expect(result.totalActivities).toBe(8);
    expect(result.categories.map((item) => item.activityCount)).toEqual([
      4, 1, 2,
    ]);
    expect(result.categories[0].totals).toEqual({
      distanceKm: 3.5,
      durationSeconds: 1020,
      steps: 1000,
    });
    expect(
      result.categories[0].exercises.map((item) => item.activityCount),
    ).toEqual([1, 1, 1, 1]);
    expect(
      result.categories[2].exercises.find(
        (item) => item.exercise === Exercise.SQUAT,
      )?.activityCount,
    ).toBe(2);
    expect(result.categories[1].totals).toBeUndefined();
    expect(result.categories[2].totals).toBeUndefined();
  });

  it('includes Monday midnight and all of Sunday, excluding next Monday', () => {
    const timestamps = [
      parseActivityDate('2026-09-13T23:59:59.999'),
      parseActivityDate('2026-09-14'),
      parseActivityDate('2026-09-20T23:59:59.999'),
      parseActivityDate('2026-09-21'),
    ];
    const result = summarizeActivities(
      timestamps.map((date) => ({ ...base, date: date.toISOString() })),
      now,
    );
    expect(result.totalActivities).toBe(2);
    expect(result.week).toEqual({
      startDate: '2026-09-14',
      endDate: '2026-09-20',
      timeZone: 'Asia/Singapore',
    });
  });

  it.each([
    [parseActivityDate('2026-09-14'), '2026-09-14', '2026-09-20'],
    [parseActivityDate('2026-09-20T23:59:00'), '2026-09-14', '2026-09-20'],
    [parseActivityDate('2026-09-21'), '2026-09-21', '2026-09-27'],
    [parseActivityDate('2027-01-01T12:00:00'), '2026-12-28', '2027-01-03'],
    [parseActivityDate('2026-03-08T12:00:00'), '2026-03-02', '2026-03-08'],
  ])('calculates calendar boundaries for %s', (date, startDate, endDate) => {
    expect(summarizeActivities([], date).week).toMatchObject({
      startDate,
      endDate,
    });
  });

  it.each([
    parseActivityDate('2026-03-08T12:00:00'),
    parseActivityDate('2026-11-01T12:00:00'),
  ])(
    'keeps Singapore boundaries during foreign DST transition week %s',
    (date) => {
      const sundayEnd = parseActivityDate(`${calendarDate(date)}T23:59:59.999`);
      const nextMonday = new Date(
        parseActivityDate(calendarDate(date)).getTime() + 86_400_000,
      );
      const result = summarizeActivities(
        [
          { ...base, date: sundayEnd.toISOString() },
          { ...base, date: nextMonday.toISOString() },
        ],
        date,
      );
      expect(result.totalActivities).toBe(1);
    },
  );

  it('returns zero totals and all exercise buckets for an empty week', () => {
    const result = summarizeActivities([], now);
    expect(result.totalActivities).toBe(0);
    expect(result.categories.map((item) => item.exercises.length)).toEqual([
      4, 4, 8,
    ]);
    expect(
      result.categories.every(
        (item) =>
          item.activityCount === 0 &&
          item.exercises.every((exercise) => exercise.activityCount === 0),
      ),
    ).toBe(true);
    expect(result.categories[0].totals).toEqual({
      distanceKm: 0,
      durationSeconds: 0,
      steps: 0,
    });
  });

  it('does not invent missing legacy measurements or sum incompatible values', () => {
    const result = summarizeActivities(
      [
        { ...base, distanceKm: null, durationSeconds: null },
        { ...base, exercise: null },
        { ...base, exercise: Exercise.SQUAT },
        { ...base, distanceKm: NaN, durationSeconds: 1.5 },
        { ...base, exercise: Exercise.WALKING, steps: -1 },
        { ...base, date: null },
        { ...base, date: 'invalid' },
      ],
      now,
    );
    expect(result.totalActivities).toBe(5);
    expect(result.categories[0].activityCount).toBe(5);
    expect(result.categories[0].totals).toEqual({
      distanceKm: 0,
      durationSeconds: 0,
      steps: 0,
    });
  });

  it('adds decimal distances without floating-point display artifacts', () => {
    expect(
      summarizeActivities(
        [
          { ...base, distanceKm: 0.1 },
          { ...base, distanceKm: 0.2 },
        ],
        now,
      ).categories[0].totals?.distanceKm,
    ).toBe(0.3);
  });
});
