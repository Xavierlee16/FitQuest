import 'reflect-metadata';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { CreateActivityDto } from './create-activity.dto';
import { UpdateActivityDto } from './update-activity.dto';
import { ActivityType, Exercise, exercisesByCategory } from '../activity.types';
import {
  durationSecondsTransformer,
  validateActivityMetrics,
  withPace,
} from '../activity.validation';

const base = {
  activityType: ActivityType.CARDIO,
  exercise: Exercise.RUNNING,
  date: '2020-01-01',
  durationSeconds: 1800,
  distanceKm: 5,
};

describe('Activity validation', () => {
  it.each(
    Object.values(ActivityType).flatMap((activityType) =>
      exercisesByCategory[activityType].map((exercise) => ({
        activityType,
        exercise,
      })),
    ),
  )(
    'accepts $activityType / $exercise with matching metrics',
    async ({ activityType, exercise }) => {
      const metrics =
        exercise === Exercise.WALKING
          ? { steps: 100 }
          : activityType === ActivityType.CARDIO
            ? { durationSeconds: 1800, distanceKm: 5 }
            : {
                setGroups: [
                  {
                    setCount: 1,
                    reps: 10,
                    ...(activityType === ActivityType.GYM
                      ? { weightKg: 20 }
                      : {}),
                  },
                ],
              };
      const dto = plainToInstance(CreateActivityDto, {
        activityType,
        exercise,
        date: '2020-01-01',
        ...metrics,
      });
      expect(await validate(dto)).toEqual([]);
      expect(() => validateActivityMetrics(dto)).not.toThrow();
    },
  );

  it.each([
    'RUNNING',
    'CYCLING',
    'WALKING',
    'STRENGTH',
    'cardio',
    'INVALID',
    '',
    null,
  ])('rejects invalid category %s', async (activityType) => {
    for (const type of [CreateActivityDto, UpdateActivityDto]) {
      const dto = plainToInstance(type, { ...base, activityType });
      expect(
        (await validate(dto)).some(
          (error) => error.property === 'activityType',
        ),
      ).toBe(true);
    }
  });

  it('requires category and date; exercise choice is validated with session metrics', async () => {
    expect(
      (await validate(new CreateActivityDto())).map((error) => error.property),
    ).toEqual(expect.arrayContaining(['activityType', 'date']));
    expect(await validate(new UpdateActivityDto())).toEqual([]);
    for (const field of ['activityType', 'date']) {
      expect(
        (
          await validate(plainToInstance(UpdateActivityDto, { [field]: null }))
        ).some((error) => error.property === field),
      ).toBe(true);
    }
  });

  it.each([
    { ...base, exercise: Exercise.SQUAT },
    { ...base, durationSeconds: null },
    { ...base, distanceKm: 0 },
    { ...base, distanceKm: -1 },
    { ...base, durationSeconds: Infinity },
    { ...base, steps: 10 },
    { ...base, setGroups: [{ setCount: 1, reps: 10 }] },
    { activityType: ActivityType.CARDIO, exercise: Exercise.WALKING },
    {
      activityType: ActivityType.CARDIO,
      exercise: Exercise.WALKING,
      steps: 1.5,
    },
    {
      activityType: ActivityType.CARDIO,
      exercise: Exercise.WALKING,
      steps: 10,
      distanceKm: 2,
    },
    {
      activityType: ActivityType.BODYWEIGHT,
      exercise: Exercise.PUSH_UP,
      setGroups: [],
    },
    {
      activityType: ActivityType.BODYWEIGHT,
      exercise: Exercise.PUSH_UP,
      setGroups: [{ setCount: 1, reps: 0 }],
    },
    {
      activityType: ActivityType.BODYWEIGHT,
      exercise: Exercise.PUSH_UP,
      setGroups: [{ setCount: 1, reps: 1.5 }],
    },
    {
      activityType: ActivityType.BODYWEIGHT,
      exercise: Exercise.PUSH_UP,
      setGroups: [{ setCount: 1, reps: 5, weightKg: 2 }],
    },
    {
      activityType: ActivityType.GYM,
      exercise: Exercise.SQUAT,
      setGroups: [{ setCount: 1, reps: 5 }],
    },
    {
      activityType: ActivityType.GYM,
      exercise: Exercise.SQUAT,
      setGroups: [{ setCount: 1, reps: 5, weightKg: -1 }],
    },
  ])('rejects incompatible or incomplete metrics %#', (activity) => {
    expect(() => validateActivityMetrics(activity)).toThrow();
  });

  it.each([
    { setGroups: [null] },
    { setGroups: [{ setCount: 1, reps: '5' }] },
    { setGroups: [{ setCount: 1, reps: 2, weightKg: null }] },
    { setGroups: [{ setCount: 1, reps: 2, extra: true }] },
    { setGroups: {} },
    { steps: '100' },
    { exercise: 'UNKNOWN' },
    { pace: 6 },
    { legacyActivityType: 'STRENGTH' },
    { legacyDuration: 30 },
    { legacyDistance: 5 },
    { duration: 30 },
    { distance: 5 },
    { setGroups: [{ setCount: 1, reps: 5, weight: 20 }] },
  ])(
    'rejects invalid nested values and read-only/unknown input %#',
    async (patch) => {
      const dto = plainToInstance(CreateActivityDto, { ...base, ...patch });
      expect(
        (await validate(dto, { whitelist: true, forbidNonWhitelisted: true }))
          .length,
      ).toBeGreaterThan(0);
    },
  );

  it.each([0.01, 1, 1.1, 1.15, 12.34])(
    'accepts distanceKm %s without rounding',
    async (distanceKm) => {
      const dto = plainToInstance(CreateActivityDto, { ...base, distanceKm });
      expect(await validate(dto)).toEqual([]);
      expect(() => validateActivityMetrics(dto)).not.toThrow();
      expect(dto.distanceKm).toBe(distanceKm);
    },
  );

  it.each([0.001, 1.001, 1.005, 1.999, 0, -1, Infinity, NaN])(
    'rejects invalid distanceKm %s in DTO and merged validation',
    async (distanceKm) => {
      const dto = plainToInstance(CreateActivityDto, { ...base, distanceKm });
      expect(
        (await validate(dto)).some((error) => error.property === 'distanceKm'),
      ).toBe(true);
      expect(() => validateActivityMetrics(dto)).toThrow();
    },
  );

  it('accepts zero gym weight and rejects zero bodyweight weight', async () => {
    const gym = plainToInstance(CreateActivityDto, {
      activityType: ActivityType.GYM,
      exercise: Exercise.SQUAT,
      date: base.date,
      setGroups: [{ setCount: 1, reps: 5, weightKg: 0 }],
    });
    expect(await validate(gym)).toEqual([]);
    expect(() => validateActivityMetrics(gym)).not.toThrow();
    expect(() =>
      validateActivityMetrics({
        ...gym,
        activityType: ActivityType.BODYWEIGHT,
        exercise: Exercise.PUSH_UP,
      }),
    ).toThrow();
  });

  it.each([ActivityType.BODYWEIGHT, ActivityType.GYM])(
    'requires at least one set for %s',
    (activityType) => {
      const exercise =
        activityType === ActivityType.GYM ? Exercise.SQUAT : Exercise.PUSH_UP;
      for (const setGroups of [undefined, null, []]) {
        expect(() =>
          validateActivityMetrics({ activityType, exercise, setGroups }),
        ).toThrow();
      }
    },
  );

  it.each([0, -1])(
    'rejects non-positive durationSeconds and steps %s',
    (value) => {
      expect(() =>
        validateActivityMetrics({ ...base, durationSeconds: value }),
      ).toThrow();
      expect(() =>
        validateActivityMetrics({
          activityType: ActivityType.CARDIO,
          exercise: Exercise.WALKING,
          steps: value,
        }),
      ).toThrow();
    },
  );

  it.each([undefined, null, 0, -1, 1.5, '3', Infinity])(
    'rejects invalid setCount %s',
    async (setCount) => {
      const dto = plainToInstance(CreateActivityDto, {
        activityType: ActivityType.GYM,
        exercise: Exercise.BENCH_PRESS,
        date: base.date,
        setGroups: [{ setCount, reps: 10, weightKg: 40 }],
      });
      expect((await validate(dto)).length).toBeGreaterThan(0);
      expect(() => validateActivityMetrics(dto)).toThrow();
    },
  );

  it('accepts multiple ordered groups without expanding their set counts', async () => {
    const setGroups = [
      { setCount: 2, reps: 10, weightKg: 40 },
      { setCount: 2, reps: 8, weightKg: 45 },
      { setCount: 1, reps: 6, weightKg: 50 },
    ];
    const dto = plainToInstance(CreateActivityDto, {
      activityType: ActivityType.GYM,
      exercise: Exercise.BENCH_PRESS,
      date: base.date,
      setGroups,
    });
    expect(await validate(dto)).toEqual([]);
    expect(() => validateActivityMetrics(dto)).not.toThrow();
    expect(dto.setGroups).toEqual(setGroups);
  });

  it('rejects the replaced individual sets field', async () => {
    const dto = plainToInstance(CreateActivityDto, {
      ...base,
      sets: [{ reps: 10 }],
    });
    expect(
      (
        await validate(dto, { whitelist: true, forbidNonWhitelisted: true })
      ).some((error) => error.property === 'sets'),
    ).toBe(true);
  });

  it.each([0.5, 1.25, 60.1, 0, -1, NaN, Infinity, '60'])(
    'rejects invalid durationSeconds %s across validation and persistence',
    async (durationSeconds) => {
      const create = plainToInstance(CreateActivityDto, {
        ...base,
        durationSeconds,
      });
      const update = plainToInstance(UpdateActivityDto, { durationSeconds });
      for (const dto of [create, update]) {
        expect(
          (await validate(dto)).some(
            (error) => error.property === 'durationSeconds',
          ),
        ).toBe(true);
      }
      expect(() => validateActivityMetrics(create)).toThrow(
        'durationSeconds must be a positive integer',
      );
      expect(() =>
        durationSecondsTransformer.to(durationSeconds as number),
      ).toThrow('durationSeconds must be a positive integer');
    },
  );

  it.each([1, 59, 60, 3600, 90000])(
    'accepts whole durationSeconds %s without conversion',
    async (durationSeconds) => {
      const dto = plainToInstance(CreateActivityDto, {
        ...base,
        durationSeconds,
      });
      expect(await validate(dto)).toEqual([]);
      expect(() => validateActivityMetrics(dto)).not.toThrow();
      expect(durationSecondsTransformer.to(durationSeconds)).toBe(
        durationSeconds,
      );
    },
  );

  it('keeps null/inapplicable duration and legacy reads unchanged', () => {
    expect(durationSecondsTransformer.to(null)).toBeNull();
    expect(durationSecondsTransformer.to(undefined)).toBeUndefined();
    expect(durationSecondsTransformer.from(1.25)).toBe(1.25);
  });

  it('only derives pace for cardio exercises with usable measurements', () => {
    expect(withPace(base).pace).toBe(6);
    expect(withPace({ ...base, distanceKm: 0 }).pace).toBeNull();
    expect(withPace({ ...base, exercise: null }).pace).toBeNull();
    expect(withPace({ ...base, exercise: Exercise.WALKING }).pace).toBeNull();
  });
});
