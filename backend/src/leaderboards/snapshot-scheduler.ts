import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { FitQuestUser } from '../auth/user.entity';
import { withFinalizedWeeks } from './snapshot-store';

@Injectable()
export class SnapshotScheduler
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private timer?: ReturnType<typeof setInterval>;
  private running = false;
  private readonly logger = new Logger(SnapshotScheduler.name);
  constructor(
    @InjectRepository(FitQuestUser)
    private readonly users: Repository<FitQuestUser>,
  ) {}
  async onApplicationBootstrap() {
    await this.finalize();
    // A minute-level scheduled job catches Monday midnight and retries failures.
    // The DB lock/unique week key also coordinate multiple app instances.
    this.timer = setInterval(() => {
      void this.finalize().catch(() =>
        this.logger.error('Weekly leaderboard finalization failed; will retry'),
      );
    }, 60_000);
    this.timer.unref();
  }
  async finalize() {
    if (this.running) return;
    this.running = true;
    try {
      await withFinalizedWeeks(this.users.manager, () => Promise.resolve());
    } finally {
      this.running = false;
    }
  }
  onApplicationShutdown() {
    if (this.timer) clearInterval(this.timer);
  }
}
