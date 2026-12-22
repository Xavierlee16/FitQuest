import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateWeeklyChallenges1791158400000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE "challenge_definitions" (
      "key" varchar PRIMARY KEY, "category" varchar NOT NULL, "exercise" varchar,
      "metric" varchar NOT NULL CHECK ("metric" IN ('distanceKm', 'steps', 'activityCount')),
      "target" double precision NOT NULL CHECK ("target" > 0), "title" varchar NOT NULL, "description" text NOT NULL
    )`);
    await queryRunner.query(`INSERT INTO "challenge_definitions" ("key", "category", "exercise", "metric", "target", "title", "description") VALUES
      ('run-10km', 'CARDIO', 'RUNNING', 'distanceKm', 10, 'Run 10 km', 'Build your running distance across the week.'),
      ('walk-30000', 'CARDIO', 'WALKING', 'steps', 30000, 'Walk 30,000 steps', 'Make time for a walk and let your steps add up.'),
      ('activities-3', 'GENERAL', NULL, 'activityCount', 3, 'Complete 3 activities', 'Keep moving with three activities of any kind.'),
      ('bodyweight-2', 'BODYWEIGHT', NULL, 'activityCount', 2, 'Complete 2 BODYWEIGHT sessions', 'Train with your bodyweight twice this week.'),
      ('gym-2', 'GYM', NULL, 'activityCount', 2, 'Complete 2 GYM sessions', 'Show up for two gym sessions this week.')`);
    await queryRunner.query(`CREATE TABLE "challenge_participations" (
      "id" SERIAL PRIMARY KEY, "challengeKey" varchar NOT NULL REFERENCES "challenge_definitions"("key"),
      "weekStart" date NOT NULL CHECK (EXTRACT(ISODOW FROM "weekStart") = 1),
      "joinedAt" timestamptz NOT NULL DEFAULT now(), "completedAt" timestamptz, "completedValue" double precision,
      CONSTRAINT "UQ_challenge_week" UNIQUE ("challengeKey", "weekStart"),
      CONSTRAINT "CHK_challenge_completion" CHECK (("completedAt" IS NULL AND "completedValue" IS NULL) OR
        ("completedAt" IS NOT NULL AND "completedValue" IS NOT NULL AND "completedValue" >= 0))
    )`);
  }
  down(): Promise<void> {
    return Promise.reject(
      new Error(
        'Cannot automatically discard joined challenges and earned completion rewards',
      ),
    );
  }
}
