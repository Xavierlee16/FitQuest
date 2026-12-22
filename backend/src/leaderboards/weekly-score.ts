import { Activity } from '../activities/activity.entity';
import { inScoringWeek, scoringWeek } from './scoring-week';
import { deriveActivityProgression } from '../activities/activity-progression';
import { completedChallengeCount } from '../challenges/challenge-progress';
import {
  ChallengeDefinition,
  ChallengeParticipation,
} from '../challenges/challenge.entity';

export function weeklyScore(
  activities: Activity[],
  definitions: ChallengeDefinition[],
  participations: ChallengeParticipation[],
  now: Date,
) {
  const week = scoringWeek(now);
  const current = inScoringWeek(activities, week);
  return deriveActivityProgression(
    current,
    completedChallengeCount(
      definitions,
      participations.filter(
        (join) => join.weekStart === week.description.startDate,
      ),
      current,
      now,
    ),
  ).totalXp;
}
