import { activityExercises } from '../activities/activity-exercises';
import { Activity } from '../activities/activity.entity';
import {
  inScoringWeek,
  scoringWeek,
  scoringInstant,
  scoringDate,
  scoringDay,
} from '../leaderboards/scoring-week';
import {
  positiveInteger,
  validDistanceKm,
} from '../activities/activity-metric-eligibility';
import {
  ChallengeDefinition,
  ChallengeParticipation,
} from './challenge.entity';

export const CHALLENGE_XP = 50;

export function challengeValue(
  definition: ChallengeDefinition,
  activities: Activity[],
  weekStart: string,
  now: Date,
) {
  const matching = inScoringWeek(
    activities,
    scoringWeek(scoringInstant(weekStart)),
  ).filter(
    (activity) =>
      scoringDate(activity)! <= scoringDay(now) &&
      (!activity.loggedAt || activity.loggedAt <= now) &&
      (definition.category === 'GENERAL' ||
        String(activity.activityType) === definition.category) &&
      (definition.exercise === null ||
        activityExercises(activity).some(
          (entry) => String(entry.exercise) === definition.exercise,
        )),
  );
  if (definition.metric === 'activityCount') return matching.length;
  let total = 0;
  for (const activity of matching) {
    const value =
      definition.metric === 'distanceKm' ? activity.distanceKm : activity.steps;
    const increment =
      definition.metric === 'distanceKm'
        ? validDistanceKm(value)
          ? Math.round(value * 100)
          : 0
        : positiveInteger(value)
          ? value
          : 0;
    if (Number.isSafeInteger(total + increment)) total += increment;
  }
  return definition.metric === 'distanceKm' ? total / 100 : total;
}

export function challengeCard(
  definition: ChallengeDefinition,
  participation: ChallengeParticipation | undefined,
  activities: Activity[],
  now: Date,
) {
  const currentValue = participation
    ? challengeValue(definition, activities, participation.weekStart, now)
    : 0;
  const status = !participation
    ? 'AVAILABLE'
    : currentValue >= definition.target
      ? 'COMPLETED'
      : 'JOINED';
  return {
    ...definition,
    status,
    currentValue,
    remaining: Math.max(0, definition.target - currentValue),
    percentage: Math.min(
      100,
      Math.round((currentValue / definition.target) * 100),
    ),
    rewardXp: CHALLENGE_XP,
  };
}

export function completedChallengeCount(
  definitions: ChallengeDefinition[],
  participations: ChallengeParticipation[],
  activities: Activity[],
  now: Date,
) {
  return participations.filter((participation) => {
    const definition = definitions.find(
      (item) => item.key === participation.challengeKey,
    );
    return (
      definition &&
      challengeCard(definition, participation, activities, now).status ===
        'COMPLETED'
    );
  }).length;
}
