import { MigrationInterface, QueryRunner } from 'typeorm';

export class UserFollows1791245000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE "user_follows" (
      "followerId" integer NOT NULL,
      "followedId" integer NOT NULL,
      CONSTRAINT "PK_user_follows" PRIMARY KEY ("followerId", "followedId"),
      CONSTRAINT "CHK_follow_not_self" CHECK ("followerId" <> "followedId"),
      CONSTRAINT "FK_follow_follower" FOREIGN KEY ("followerId") REFERENCES "fitquest_users"("id") ON DELETE CASCADE,
      CONSTRAINT "FK_follow_followed" FOREIGN KEY ("followedId") REFERENCES "fitquest_users"("id") ON DELETE CASCADE
    )`);
    await queryRunner.query(
      'CREATE INDEX "IDX_follows_followed" ON "user_follows" ("followedId")',
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    // Refuse to discard relationships if someone attempts a rollback after use.
    await queryRunner.query(
      `LOCK TABLE "user_follows" IN ACCESS EXCLUSIVE MODE`,
    );
    await queryRunner.query(`DO $$ BEGIN
      IF EXISTS (SELECT 1 FROM "user_follows") THEN
        RAISE EXCEPTION 'Cannot discard follow relationships automatically';
      END IF;
    END; $$`);
    await queryRunner.query('DROP TABLE "user_follows"');
  }
}
