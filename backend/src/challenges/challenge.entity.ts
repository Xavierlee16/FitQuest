import {
  Column,
  Entity,
  PrimaryColumn,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';

@Entity('challenge_definitions')
export class ChallengeDefinition {
  @PrimaryColumn({ type: 'varchar' }) key: string;
  @Column({ type: 'varchar' }) category: string;
  @Column({ type: 'varchar', nullable: true }) exercise: string | null;
  @Column({ type: 'varchar' }) metric: 'distanceKm' | 'steps' | 'activityCount';
  @Column({ type: 'double precision' }) target: number;
  @Column({ type: 'varchar' }) title: string;
  @Column({ type: 'text' }) description: string;
}

@Entity('challenge_participations')
@Unique('UQ_challenge_week', ['userId', 'challengeKey', 'weekStart'])
export class ChallengeParticipation {
  // Null is reserved for preserved, inaccessible pre-authentication rows.
  @Column({ type: 'integer', nullable: true }) userId?: number | null;

  @PrimaryGeneratedColumn() id: number;
  @Column({ type: 'varchar' }) challengeKey: string;
  @Column({ type: 'date' }) weekStart: string;
  @Column({ type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  joinedAt: Date;
}
