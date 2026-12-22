import { FindOperator, QueryFailedError } from 'typeorm';

type Row = { id: number; userId?: number | null; [key: string]: unknown };
type Criteria = Record<string, unknown>;

// Synthetic data only. Honour every predicate so missing ownership checks fail HTTP tests.
export function ownedRepository(initial: Row[] = []) {
  const rows = [...initial];
  let nextId = Math.max(0, ...rows.map((row) => row.id)) + 1;
  const matches = (row: Row, where: Criteria) =>
    Object.entries(where).every(([key, value]) =>
      value instanceof FindOperator && value.type === 'isNull'
        ? row[key] === null
        : row[key] === value,
    );
  const duplicate = (candidate: Row) =>
    rows.some(
      (row) =>
        row.id !== candidate.id &&
        ((candidate.username !== undefined &&
          row.username === candidate.username) ||
          (candidate.isActive &&
            row.isActive &&
            [
              'userId',
              'category',
              'exercise',
              'metric',
              'focus',
              'weightKg',
            ].every((key) => row[key] === candidate[key]))),
    );
  const check = (row: Row) => {
    if (duplicate(row))
      throw new QueryFailedError(
        'synthetic constraint',
        [],
        Object.assign(new Error('duplicate'), {
          code: '23505',
          constraint: 'UQ_active_goal_definition',
        }),
      );
  };
  const repository = {
    rows,
    find: jest.fn((options?: { where?: Criteria }) =>
      Promise.resolve(
        rows
          .filter((row) => matches(row, options?.where ?? {}))
          .map((row) => ({ ...row })),
      ),
    ),
    findOneBy: jest.fn((where: Criteria) =>
      Promise.resolve(rows.find((row) => matches(row, where)) ?? null),
    ),
    findOneByOrFail: (where: Criteria) => {
      const row = rows.find((row) => matches(row, where));
      if (!row) throw new Error('Missing synthetic row');
      return Promise.resolve(row);
    },
    create: (value: Row) => value,
    save: (value: Row) => {
      const row = { ...value, id: nextId++ };
      check(row);
      rows.push(row);
      return Promise.resolve(row);
    },
    update: (where: Criteria, patch: Partial<Row>) => {
      const row = rows.find((value) => matches(value, where));
      if (row) {
        check({ ...row, ...patch });
        Object.assign(row, patch);
      }
      return Promise.resolve({ affected: row ? 1 : 0 });
    },
    delete: (where: Criteria) => {
      const index = rows.findIndex((row) => matches(row, where));
      if (index >= 0) rows.splice(index, 1);
      return Promise.resolve({ affected: index >= 0 ? 1 : 0 });
    },
    createQueryBuilder: () => {
      let value: Row;
      const builder = {
        insert: () => builder,
        values: (input: Row) => {
          value = input;
          return builder;
        },
        onConflict: () => builder,
        execute: async () => {
          if (
            !rows.some(
              (row) => row.supabaseAuthUserId === value.supabaseAuthUserId,
            )
          )
            await repository.save({ ...value, createdAt: new Date() });
          return {};
        },
      };
      return builder;
    },
  };
  return repository;
}
