import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity('fitquest_users')
export class FitQuestUser {
  @PrimaryGeneratedColumn() id: number;
  @Column({ type: 'uuid', unique: true }) supabaseAuthUserId: string;
  @Column({ type: 'varchar', length: 40, unique: true }) username: string;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
}
