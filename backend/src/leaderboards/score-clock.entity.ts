import { Column, Entity, JoinColumn, OneToOne, PrimaryColumn } from 'typeorm';
import { FitQuestUser } from '../auth/user.entity';

// One replaceable timing record per user, not stored scores or leaderboard history.
@Entity('weekly_score_clocks')
export class ScoreClock {
  @PrimaryColumn({ type: 'integer' }) userId: number;
  @Column({ type: 'date', nullable: true }) weekStart: string | null;
  @Column({ type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  baselineAt: Date;
  @Column({ type: 'jsonb', default: () => "'{}'::jsonb" }) reachedAt: Record<
    string,
    string
  >;
  @OneToOne(() => FitQuestUser, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'userId',
    foreignKeyConstraintName: 'FK_score_clock_user',
  })
  user: FitQuestUser;
}
