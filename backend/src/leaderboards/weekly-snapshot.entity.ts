import { Column, Entity, PrimaryColumn } from 'typeorm';
export interface FrozenEntry {
  id: number;
  username: string;
  score: number;
  rank: number;
}
@Entity('weekly_leaderboard_snapshots')
export class WeeklySnapshot {
  @PrimaryColumn({ type: 'date' }) weekStart: string;
  @Column({ type: 'timestamptz' }) finalizedAt: Date;
  @Column({ type: 'jsonb' }) entries: FrozenEntry[];
  // Historical mutual-follow IDs, never exposed as an API payload.
  @Column({ type: 'jsonb' }) friends: Record<string, number[]>;
}
@Entity('leaderboard_archive_state')
export class ArchiveState {
  @PrimaryColumn({ type: 'integer' }) id: number;
  @Column({ type: 'date' }) nextWeek: string;
}
