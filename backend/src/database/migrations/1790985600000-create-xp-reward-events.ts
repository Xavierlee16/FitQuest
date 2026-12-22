import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateXpRewardEvents1790985600000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE "xp_reward_events" (
      "id" SERIAL PRIMARY KEY,
      "sourceType" varchar NOT NULL,
      "sourceKey" varchar NOT NULL,
      "xp" integer NOT NULL,
      "awardedAt" timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT "UQ_xp_reward_source" UNIQUE ("sourceType", "sourceKey"),
      CONSTRAINT "CHK_xp_reward_positive" CHECK ("xp" > 0)
    )`);
  }

  down(): Promise<void> {
    return Promise.reject(
      new Error('Cannot safely discard earned XP reward events automatically'),
    );
  }
}
