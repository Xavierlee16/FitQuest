import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { Exercise } from '../activities/activity.types';
import { GoalCategory, GoalFocus, GoalMetric } from './goal.types';

@Entity('goals')
export class Goal {
  // Null is reserved for preserved, inaccessible pre-authentication rows.
  @Column({ type: 'integer', nullable: true }) userId?: number | null;

  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar' })
  category: GoalCategory;

  @Column({ type: 'varchar', nullable: true })
  exercise: Exercise | null;

  @Column({ type: 'varchar' })
  metric: GoalMetric;

  @Column({ type: 'varchar' })
  focus: GoalFocus;

  @Column({ type: 'double precision' })
  target: number;

  @Column({ type: 'double precision', nullable: true })
  weightKg: number | null;

  @Column({ type: 'date', nullable: true })
  startDate: string | null;

  @Column({ type: 'date', nullable: true })
  endDate: string | null;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;
}
