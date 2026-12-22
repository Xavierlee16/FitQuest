import { parseActivityDate } from './activity-week';
import { deriveActivityStreaks } from './activity-streaks';
const now = parseActivityDate('2026-09-25T12:00:00');
const rows = (...dates: (string | null)[]) => dates.map((date) => ({ date }));
it('returns zero for empty, invalid, missing and future dates', () => {
  expect(deriveActivityStreaks([], now)).toEqual({
    currentStreak: 0,
    longestStreak: 0,
  });
  expect(
    deriveActivityStreaks(
      rows(null, 'invalid', '2026-02-30', '2026-09-26'),
      now,
    ),
  ).toEqual({ currentStreak: 0, longestStreak: 0 });
});
it('deduplicates unsorted dates and timestamps on the same Singapore day', () => {
  expect(
    deriveActivityStreaks(
      rows(
        '2026-09-25',
        '2026-09-23',
        '2026-09-24',
        '2026-09-25',
        parseActivityDate('2026-09-25T08:00:00').toISOString(),
      ),
      now,
    ),
  ).toEqual({ currentStreak: 3, longestStreak: 3 });
});
it('allows yesterday but does not bridge a missed day', () => {
  expect(
    deriveActivityStreaks(rows('2026-09-23', '2026-09-24'), now).currentStreak,
  ).toBe(2);
  expect(deriveActivityStreaks(rows('2026-09-22', '2026-09-23'), now)).toEqual({
    currentStreak: 0,
    longestStreak: 2,
  });
  expect(
    deriveActivityStreaks(rows('2026-09-22', '2026-09-23', '2026-09-25'), now),
  ).toEqual({ currentStreak: 1, longestStreak: 2 });
});
it.each([
  ['2024-02-28', '2024-02-29', '2024-03-01'],
  ['2025-12-30', '2025-12-31', '2026-01-01'],
  ['2026-03-07', '2026-03-08', '2026-03-09'],
  ['2026-10-31', '2026-11-01', '2026-11-02'],
])(
  'uses calendar adjacency across leap years, years and DST: %s',
  (a, b, c) => {
    expect(
      deriveActivityStreaks(rows(a, b, c), parseActivityDate(`${c}T12:00:00`)),
    ).toEqual({ currentStreak: 3, longestStreak: 3 });
  },
);
it('expires after the grace day and recalculates after date edits/deletions', () => {
  const history = rows('2026-09-23', '2026-09-24', '2026-09-25');
  expect(
    deriveActivityStreaks(history, parseActivityDate('2026-09-26'))
      .currentStreak,
  ).toBe(3);
  expect(
    deriveActivityStreaks(history, parseActivityDate('2026-09-27'))
      .currentStreak,
  ).toBe(0);
  history[1].date = '2026-09-20';
  expect(deriveActivityStreaks(history, now)).toEqual({
    currentStreak: 1,
    longestStreak: 1,
  });
  history.pop();
  expect(deriveActivityStreaks(history, now).currentStreak).toBe(0);
});
