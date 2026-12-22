import { validDistanceKm } from '../activities/activity-metric-eligibility';
import { BadRequestException } from '@nestjs/common';
import { isNumber } from 'class-validator';
import {
  ActivityType,
  exercisesByCategory,
} from '../activities/activity.types';
import { Goal } from './goal.entity';
import {
  focusesFor,
  GoalCategory,
  GoalFocus,
  GoalMetric,
  gymMetricFor,
  nonGymMetricFor,
} from './goal.types';

export function validateGoal(goal: Omit<Goal, 'id'>): void {
  let allowed: GoalMetric[] = [];
  if (goal.category === GoalCategory.GENERAL) {
    if (goal.exercise != null)
      throw new BadRequestException(
        'GENERAL goals must not select an exercise',
      );
    allowed = [GoalMetric.ACTIVITY_COUNT];
  } else {
    const category = Object.values(ActivityType).find(
      (value) => String(value) === String(goal.category),
    );
    if (
      !category ||
      !goal.exercise ||
      !exercisesByCategory[category].includes(goal.exercise)
    ) {
      throw new BadRequestException(
        'Exercise must belong to the goal category',
      );
    }
    const metric =
      goal.category === GoalCategory.GYM
        ? gymMetricFor(goal.focus)
        : nonGymMetricFor(goal.focus);
    allowed = metric ? [metric] : [];
  }
  if (!focusesFor(goal.category, goal.exercise).includes(goal.focus))
    throw new BadRequestException('Focus is not supported for this exercise');
  if (!allowed.includes(goal.metric))
    throw new BadRequestException('Metric is not supported for this goal');
  if (
    goal.category === GoalCategory.GYM &&
    goal.focus === GoalFocus.REPS_AT_WEIGHT
  ) {
    if (
      typeof goal.weightKg !== 'number' ||
      !Number.isFinite(goal.weightKg) ||
      goal.weightKg < 0
    )
      throw new BadRequestException(
        'Reps-at-weight goals require weightKg greater than or equal to zero',
      );
  } else if (goal.weightKg != null) {
    throw new BadRequestException(
      'Only reps-at-weight goals accept a selected weightKg',
    );
  }
  if (!Number.isFinite(goal.target) || goal.target <= 0)
    throw new BadRequestException('Target must be positive');
  if (goal.metric === GoalMetric.DISTANCE) {
    if (!isNumber(goal.target, { maxDecimalPlaces: 2 }))
      throw new BadRequestException(
        'Distance target must have at most two decimal places',
      );
    if (!validDistanceKm(goal.target))
      throw new BadRequestException(
        'Distance target must fit safely in integer hundredths',
      );
  } else if (
    goal.metric !== GoalMetric.WEIGHT &&
    !Number.isSafeInteger(goal.target)
  )
    throw new BadRequestException('Target must be a positive whole number');
}
