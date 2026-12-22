import {
  Check,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { FitQuestUser } from '../auth/user.entity';

@Entity('user_follows')
@Check('CHK_follow_not_self', '"followerId" <> "followedId"')
@Index('IDX_follows_followed', ['followedId'])
export class Follow {
  @PrimaryColumn({
    type: 'integer',
    primaryKeyConstraintName: 'PK_user_follows',
  })
  followerId: number;
  @PrimaryColumn({
    type: 'integer',
    primaryKeyConstraintName: 'PK_user_follows',
  })
  followedId: number;

  @ManyToOne(() => FitQuestUser, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'followerId',
    foreignKeyConstraintName: 'FK_follow_follower',
  })
  follower: FitQuestUser;

  @ManyToOne(() => FitQuestUser, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'followedId',
    foreignKeyConstraintName: 'FK_follow_followed',
  })
  followed: FitQuestUser;
}
