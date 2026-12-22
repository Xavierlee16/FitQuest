import { MigrationInterface, QueryRunner } from 'typeorm';

export class GroupActivitySets1789603200000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE "activities" RENAME COLUMN "sets" TO "setGroups"',
    );
    // Collapse only consecutive identical sets, retaining original group order.
    // NULL/empty legacy arrays stay unchanged; no missing measurements are invented.
    await queryRunner.query(`
      WITH boundaries AS (
        SELECT a.id, s.value, s.ordinality,
          CASE WHEN lag(s.value) OVER (PARTITION BY a.id ORDER BY s.ordinality) = s.value
            THEN 0 ELSE 1 END AS boundary
        FROM "activities" a
        CROSS JOIN LATERAL jsonb_array_elements(a."setGroups")
          WITH ORDINALITY AS s(value, ordinality)
      ), runs AS (
        SELECT *, sum(boundary) OVER (PARTITION BY id ORDER BY ordinality) AS run
        FROM boundaries
      ), grouped_sets AS (
        SELECT id, value, min(ordinality) AS position, count(*) AS count
        FROM runs GROUP BY id, run, value
      ), converted AS (
        SELECT id, jsonb_agg(value || jsonb_build_object('setCount', count)
          ORDER BY position) AS grouped_values
        FROM grouped_sets GROUP BY id
      )
      UPDATE "activities" a SET "setGroups" = converted.grouped_values
      FROM converted WHERE a.id = converted.id
    `);
  }

  public down(): Promise<void> {
    return Promise.reject(
      new Error(
        'Automatic rollback would lose set group boundaries; restore from a backup instead.',
      ),
    );
  }
}
