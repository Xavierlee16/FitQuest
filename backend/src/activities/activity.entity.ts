import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { ActivityType, Exercise } from './activity.types';
import { durationSecondsTransformer } from './activity.validation';
import type { ActivitySetGroup, WorkoutExercise } from './activity.types';

@Entity('activities')
export class Activity {
  // Null is reserved for preserved, inaccessible pre-authentication rows.
  @Column({ type: 'integer', nullable: true }) userId?: number | null;

  @Column({
    type: 'timestamptz',
    nullable: true,
    default: () => 'CURRENT_TIMESTAMP',
    update: false,
  })
  loggedAt?: Date | null;

  @Column({ type: 'varchar', nullable: true, update: false })
  legacyScoringDate?: string | null;

  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', nullable: true })
  activityType: ActivityType | null;

  @Column({ type: 'varchar', nullable: true })
  exercise: Exercise | null;

  // Original taxonomy retained for legacy records; not accepted as API input.
  @Column({ type: 'varchar', nullable: true })
  legacyActivityType: string | null;

  @Column({ type: 'varchar', nullable: true })
  date: string | null;

  @Column({
    type: 'double precision',
    nullable: true,
    transformer: durationSecondsTransformer,
  })
  durationSeconds: number | null;

  @Column({ type: 'double precision', nullable: true })
  distanceKm: number | null;

  // Preserve pre-unit legacy values without assuming minutes, seconds or kilometres.
  @Column({ type: 'double precision', nullable: true })
  legacyDuration: number | null;

  @Column({ type: 'double precision', nullable: true })
  legacyDistance: number | null;

  @Column({ type: 'integer', nullable: true })
  steps: number | null;

  @Column({ type: 'jsonb', nullable: true })
  setGroups: ActivitySetGroup[] | null;

  @Column({ type: 'jsonb', nullable: true })
  exercises?: WorkoutExercise[] | null;

  @Column({ type: 'text', nullable: true, default: '' })
  notes: string | null;
}
