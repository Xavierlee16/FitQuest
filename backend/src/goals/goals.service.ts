import { lockUserActivities } from '../activities/activity-write-lock';
import { ownedBy } from '../auth/current-user';
import { validateGoalWindow } from './goal-window';
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, QueryFailedError, Repository } from 'typeorm';
import { Activity } from '../activities/activity.entity';
import { Goal } from './goal.entity';
import { CreateGoalDto, UpdateGoalDto } from './goal.dto';
import { validateGoal } from './goal.validation';
import { goalsWithProgress } from './goal-progress';
import { defaultGoalFocus } from './goal.types';

@Injectable()
export class GoalsService {
  constructor(
    @InjectRepository(Goal) private readonly goals: Repository<Goal>,
    @InjectRepository(Activity)
    private readonly activities: Repository<Activity>,
  ) {}

  private async progress(
    goals: Goal[],
    userId: number,
    activities = this.activities,
  ) {
    ownedBy(userId);
    if (goals.length === 0) return [];
    return goalsWithProgress(
      goals,
      await activities.find({
        where: ownedBy(userId),
        select: {
          activityType: true,
          exercise: true,
          date: true,
          distanceKm: true,
          durationSeconds: true,
          steps: true,
          setGroups: true,
          exercises: true,
        },
      }),
    );
  }

  async findAll(userId: number) {
    return this.progress(
      await this.goals.find({ where: ownedBy(userId), order: { id: 'ASC' } }),
      userId,
    );
  }

  private async get(id: number, userId: number) {
    const goal = await this.goals.findOneBy({ id, ...ownedBy(userId) });
    if (!goal) throw new NotFoundException('Goal not found');
    return goal;
  }

  async findOne(id: number, userId: number) {
    return (await this.progress([await this.get(id, userId)], userId))[0];
  }

  private rethrow(error: unknown): never {
    if (
      error instanceof QueryFailedError &&
      (error.driverError as { code?: string; constraint?: string }).code ===
        '23505' &&
      (error.driverError as { constraint?: string }).constraint ===
        'UQ_active_goal_definition'
    ) {
      throw new ConflictException(
        'An active goal already exists for this category, exercise, metric, focus and selected weight',
      );
    }
    throw error;
  }

  async create(dto: CreateGoalDto, userId: number) {
    const definition = {
      ...dto,
      ...ownedBy(userId),
      exercise: dto.exercise ?? null,
      weightKg: dto.weightKg ?? null,
      focus: dto.focus ?? defaultGoalFocus(dto.category, dto.metric),
      isActive: dto.isActive ?? true,
    };
    validateGoal(definition);
    validateGoalWindow(definition);
    let goal: Goal;
    try {
      goal = await this.goals.save(this.goals.create(definition));
    } catch (error) {
      this.rethrow(error);
    }
    return (await this.progress([goal], userId))[0];
  }

  async update(id: number, dto: UpdateGoalDto, userId: number) {
    const goal = await this.get(id, userId);
    const changes = Object.fromEntries(
      Object.entries(dto).filter(([, value]) => value !== undefined),
    );
    const updated = { ...goal, ...changes };
    validateGoal(updated);
    validateGoalWindow(updated);
    if (Object.keys(changes).length) {
      try {
        const result = await this.goals.update(
          { id, ...ownedBy(userId) },
          changes,
        );
        if (!result.affected) throw new NotFoundException('Goal not found');
      } catch (error) {
        this.rethrow(error);
      }
    }
    return (await this.progress([updated], userId))[0];
  }

  // Explicit mutation: GET stays read-only. Recompute rather than trusting a client result.
  async finish(id: number, userId: number) {
    ownedBy(userId);
    return this.goals.manager.transaction('READ COMMITTED', async (manager) => {
      // Activity mutations acquire global archive -> user lock. Finish needs only
      // the user lock, never the global lock, so it cannot reverse that order.
      await lockUserActivities(manager, userId);
      const goals = manager.getRepository(Goal);
      const goal = await goals.findOneBy({ id, ...ownedBy(userId) });
      if (!goal) return { result: null };
      // Read after acquiring the lock using this transaction's READ COMMITTED view.
      const progress = (
        await this.progress([goal], userId, manager.getRepository(Activity))
      )[0];
      if (progress.status !== 'COMPLETED' && progress.status !== 'EXPIRED')
        return { result: null };
      // Goal edits remain protected by the existing compare-and-delete predicate.
      const removed = await goals.delete({
        id,
        ...ownedBy(userId),
        target: goal.target,
        category: goal.category,
        metric: goal.metric,
        focus: goal.focus,
        isActive: true,
        startDate: goal.startDate!,
        endDate: goal.endDate!,
        exercise: goal.exercise === null ? IsNull() : goal.exercise,
        weightKg: goal.weightKg === null ? IsNull() : goal.weightKg,
      });
      return { result: removed.affected ? progress : null };
    });
  }

  async remove(id: number, userId: number) {
    const goal = await this.get(id, userId);
    if (!(await this.goals.delete({ id, ...ownedBy(userId) })).affected)
      throw new NotFoundException('Goal not found');
    return goal;
  }
}
