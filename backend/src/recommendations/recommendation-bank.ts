import { Exercise } from '../activities/activity.types';
import { focusesFor, GoalCategory, GoalFocus } from '../goals/goal.types';

export interface Recommendation {
  key: string;
  title: string;
  message: string;
  category: GoalCategory;
  priority: number;
}

export const RECOMMENDATION_BANK = {
  exercise_sessions_behind: {
    key: 'exercise_sessions_behind',
    title: 'Plan another session',
    message:
      'You are below your goal session target. Plan another session for this exercise.',
    category: GoalCategory.CARDIO,
    priority: 55,
  },
  exercise_sessions_completed: {
    key: 'exercise_sessions_completed',
    title: 'Weekly sessions completed',
    message:
      'Your goal session target is complete. Maintain your routine and allow time to recover.',
    category: GoalCategory.CARDIO,
    priority: 85,
  },
  weekly_activity_behind: {
    key: 'weekly_activity_behind',
    title: 'Make time for another session',
    message:
      'You are below your goal activity target. Plan another session before your deadline.',
    category: GoalCategory.GENERAL,
    priority: 80,
  },
  weekly_activity_completed: {
    key: 'weekly_activity_completed',
    title: 'Keep your consistency',
    message:
      'Your goal activity target is complete. Maintain your routine and plan for your next goal.',
    category: GoalCategory.GENERAL,
    priority: 10,
  },
  cardio_distance_behind: {
    key: 'cardio_distance_behind',
    title: 'Add some easy cardio',
    message:
      'You are below your goal distance target. Consider an easy session for this exercise.',
    category: GoalCategory.CARDIO,
    priority: 70,
  },
  cardio_duration_high: {
    key: 'cardio_duration_high',
    title: 'Choose a lighter session',
    message:
      'You have reached at least 80% of your goal duration target. Consider a lighter or recovery session.',
    category: GoalCategory.CARDIO,
    priority: 100,
  },
  walking_steps_behind: {
    key: 'walking_steps_behind',
    title: 'Make time for a walk',
    message:
      'You are below your goal walking target. Add a walk when it fits your day.',
    category: GoalCategory.CARDIO,
    priority: 60,
  },
} as const satisfies Record<string, Recommendation>;

// Only fixed enum/label pairs and fixed templates are used. No user-entered text.
const BODYWEIGHT_LABELS = {
  [Exercise.PUSH_UP]: 'push-up',
  [Exercise.SIT_UP]: 'sit-up',
  [Exercise.PULL_UP]: 'pull-up',
  [Exercise.MUSCLE_UP]: 'muscle-up',
} as const;
const GYM_LABELS = {
  [Exercise.SQUAT]: 'squat',
  [Exercise.BENCH_PRESS]: 'bench press',
  [Exercise.DEADLIFT]: 'deadlift',
  [Exercise.SHOULDER_PRESS]: 'shoulder press',
  [Exercise.LAT_PULLDOWN]: 'lat pulldown',
  [Exercise.LEG_PRESS]: 'leg press',
  [Exercise.BICEP_CURL]: 'bicep curl',
  [Exercise.TRICEP_EXTENSION]: 'tricep extension',
} as const;

function exerciseBank(
  labels: Partial<Record<Exercise, string>>,
  category: GoalCategory,
  behindPriority: number,
  completedPriority: number,
) {
  return Object.fromEntries(
    Object.entries(labels).map(([exercise, label]) => [
      exercise,
      {
        behind: {
          key: `${category.toLowerCase()}_${exercise.toLowerCase()}_behind`,
          title: `Plan another ${label} session`,
          message: `You are below your goal ${label} target. Plan another session for this exercise.`,
          category,
          priority: behindPriority,
        },
        completed: {
          key: `${category.toLowerCase()}_${exercise.toLowerCase()}_completed`,
          title: `${label} target completed`,
          message:
            category === GoalCategory.BODYWEIGHT
              ? `Your goal ${label} target is complete. Maintain your routine and consider gradual progress your next goal.`
              : `Your goal ${label} session target is complete. Focus on recovery or maintenance.`,
          category,
          priority: completedPriority,
        },
      },
    ]),
  ) as Partial<
    Record<Exercise, { behind: Recommendation; completed: Recommendation }>
  >;
}

export const BODYWEIGHT_RECOMMENDATIONS = exerciseBank(
  BODYWEIGHT_LABELS,
  GoalCategory.BODYWEIGHT,
  50,
  90,
);
export const GYM_RECOMMENDATIONS = exerciseBank(
  GYM_LABELS,
  GoalCategory.GYM,
  40,
  95,
);

// These fixed focus phrases are selected by enum, never interpreted from user text.
const FOCUS_ADVICE: Record<
  GoalFocus,
  { label: string; behind: string; recovery: string }
> = {
  DURATION: {
    label: 'Duration',
    behind: 'Build toward your goal duration target with a comfortable effort.',
    recovery: 'Keep additional training light and allow time to recover.',
  },
  ENDURANCE: {
    label: 'Endurance',
    behind: 'Build endurance with a comfortable, steady effort.',
    recovery: 'Support endurance with an easy effort and time to recover.',
  },
  DISTANCE: {
    label: 'Distance',
    behind: 'Build distance with an easy outing toward your goal target.',
    recovery: 'Keep any extra distance easy and allow time to recover.',
  },
  CONSISTENCY: {
    label: 'Consistency',
    behind: 'Choose a manageable session that fits your regular routine.',
    recovery: 'Keep a sustainable routine and allow time to recover.',
  },
  STEPS: {
    label: 'Steps',
    behind: 'Add a short walk to build your goal step total.',
    recovery: 'Maintain a comfortable walking routine.',
  },
  REP_VOLUME: {
    label: 'Rep volume',
    behind: 'Use controlled repetitions in your next planned session.',
    recovery:
      'Allow recovery before building repetition volume your next goal.',
  },
  REPS_AT_WEIGHT: {
    label: 'Reps at weight',
    behind:
      'Plan a session at your selected weight and build your rep total with controlled sets.',
    recovery:
      'Your single-session rep target at the selected weight is achieved. Maintain controlled technique as you continue training.',
  },
  TARGET_WEIGHT: {
    label: 'Target weight',
    behind:
      'Build toward your target weight gradually while keeping your technique controlled.',
    recovery:
      'Your target weight is achieved. Maintain controlled technique as you continue training.',
  },
  SESSION_FREQUENCY: {
    label: 'Session frequency',
    behind: 'Schedule another session with recovery time between sessions.',
    recovery:
      'Maintain your schedule while allowing recovery between sessions.',
  },
};

function focusedKey(
  base: Recommendation,
  exercise: Exercise | null,
  focus: GoalFocus,
) {
  const rule =
    base.key === 'cardio_duration_high'
      ? 'duration_high'
      : base.key === 'cardio_distance_behind'
        ? 'distance_behind'
        : base.key.endsWith('_completed')
          ? 'completed'
          : 'behind';
  return `${base.category}_${exercise ?? 'weekly'}_${focus}_${rule}`.toLowerCase();
}

function buildFocusedBank(): Readonly<
  Record<string, Recommendation & { focus: GoalFocus }>
> {
  const bank: Record<string, Recommendation & { focus: GoalFocus }> = {};
  type Definition = {
    category: GoalCategory;
    exercise: Exercise | null;
    label: string;
    rules: Recommendation[];
  };
  const definitions: Definition[] = [
    {
      category: GoalCategory.GENERAL,
      exercise: null,
      label: 'Activity target',
      rules: [
        RECOMMENDATION_BANK.weekly_activity_behind,
        RECOMMENDATION_BANK.weekly_activity_completed,
      ],
    },
    ...[Exercise.RUNNING, Exercise.CYCLING, Exercise.SWIMMING].map(
      (exercise) => ({
        category: GoalCategory.CARDIO,
        exercise,
        label: exercise.toLowerCase(),
        rules: [
          RECOMMENDATION_BANK.cardio_distance_behind,
          RECOMMENDATION_BANK.cardio_duration_high,
        ],
      }),
    ),
    {
      category: GoalCategory.CARDIO,
      exercise: Exercise.WALKING,
      label: 'walking',
      rules: [RECOMMENDATION_BANK.walking_steps_behind],
    },
    ...Object.values(Exercise).flatMap<Definition>((exercise) => {
      const bodyweight = BODYWEIGHT_RECOMMENDATIONS[exercise];
      const gym = GYM_RECOMMENDATIONS[exercise];
      if (bodyweight)
        return [
          {
            category: GoalCategory.BODYWEIGHT,
            exercise,
            label:
              BODYWEIGHT_LABELS[exercise as keyof typeof BODYWEIGHT_LABELS],
            rules: [bodyweight.behind, bodyweight.completed],
          },
        ];
      if (gym)
        return [
          {
            category: GoalCategory.GYM,
            exercise,
            label: GYM_LABELS[exercise as keyof typeof GYM_LABELS],
            rules: [gym.behind, gym.completed],
          },
        ];
      return [];
    }),
  ];
  for (const { category, exercise, label, rules } of definitions) {
    for (const focus of focusesFor(category, exercise)) {
      const focusRules =
        category !== GoalCategory.GYM && focus === GoalFocus.SESSION_FREQUENCY
          ? [
              RECOMMENDATION_BANK.exercise_sessions_behind,
              RECOMMENDATION_BANK.exercise_sessions_completed,
            ].map((rule) => ({ ...rule, category }))
          : rules;
      for (const rule of focusRules) {
        const key = focusedKey(rule, exercise, focus);
        const advice = FOCUS_ADVICE[focus];
        bank[key] = Object.freeze({
          ...rule,
          // Historical achievements do not establish a present recovery need.
          ...(category === GoalCategory.GYM &&
          [GoalFocus.REPS_AT_WEIGHT, GoalFocus.TARGET_WEIGHT].includes(focus) &&
          rule.key.endsWith('_completed')
            ? { priority: 5 }
            : {}),
          key,
          focus,
          title: `${label} · ${advice.label}: ${rule.title}`,
          message:
            category === GoalCategory.GYM &&
            focus !== GoalFocus.SESSION_FREQUENCY
              ? `${label}: ${rule.key.endsWith('_behind') ? advice.behind : advice.recovery}`
              : `${label}: ${rule.message} ${rule.key.endsWith('_behind') ? advice.behind : advice.recovery}`,
        });
      }
    }
  }
  return Object.freeze(bank);
}

export const FOCUSED_RECOMMENDATION_BANK = buildFocusedBank();

export function focusedRecommendation(
  base: Recommendation,
  exercise: Exercise | null,
  focus: GoalFocus,
) {
  return FOCUSED_RECOMMENDATION_BANK[focusedKey(base, exercise, focus)];
}
