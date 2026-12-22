<p align="center">
  <a href="http://nestjs.com/" target="blank"><img src="https://nestjs.com/img/logo-small.svg" width="120" alt="Nest Logo" /></a>
</p>

[circleci-image]: https://img.shields.io/circleci/build/github/nestjs/nest/master?token=abc123def456
[circleci-url]: https://circleci.com/gh/nestjs/nest

  <p align="center">A progressive <a href="http://nodejs.org" target="_blank">Node.js</a> framework for building efficient and scalable server-side applications.</p>
    <p align="center">
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/v/@nestjs/core.svg" alt="NPM Version" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/l/@nestjs/core.svg" alt="Package License" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/dm/@nestjs/common.svg" alt="NPM Downloads" /></a>
<a href="https://circleci.com/gh/nestjs/nest" target="_blank"><img src="https://img.shields.io/circleci/build/github/nestjs/nest/master" alt="CircleCI" /></a>
<a href="https://discord.gg/G7Qnnhy" target="_blank"><img src="https://img.shields.io/badge/discord-online-brightgreen.svg" alt="Discord"/></a>
<a href="https://opencollective.com/nest#backer" target="_blank"><img src="https://opencollective.com/nest/backers/badge.svg" alt="Backers on Open Collective" /></a>
<a href="https://opencollective.com/nest#sponsor" target="_blank"><img src="https://opencollective.com/nest/sponsors/badge.svg" alt="Sponsors on Open Collective" /></a>
  <a href="https://paypal.me/kamilmysliwiec" target="_blank"><img src="https://img.shields.io/badge/Donate-PayPal-ff3f59.svg" alt="Donate us"/></a>
    <a href="https://opencollective.com/nest#sponsor"  target="_blank"><img src="https://img.shields.io/badge/Support%20us-Open%20Collective-41B883.svg" alt="Support us"></a>
  <a href="https://twitter.com/nestframework" target="_blank"><img src="https://img.shields.io/twitter/follow/nestframework.svg?style=social&label=Follow" alt="Follow us on Twitter"></a>
</p>
  <!--[![Backers on Open Collective](https://opencollective.com/nest/backers/badge.svg)](https://opencollective.com/nest#backer)
  [![Sponsors on Open Collective](https://opencollective.com/nest/sponsors/badge.svg)](https://opencollective.com/nest#sponsor)-->

## Description

[Nest](https://github.com/nestjs/nest) framework TypeScript starter repository.

## Project setup

```bash
$ npm install
```

## Compile and run the project

```bash
# development
$ npm run start

# watch mode
$ npm run start:dev

# production mode
$ npm run start:prod
```

## Run tests

```bash
# unit tests
$ npm run test

# e2e tests
$ npm run test:e2e

# test coverage
$ npm run test:cov
```

## Deployment

When you're ready to deploy your NestJS application to production, there are some key steps you can take to ensure it runs as efficiently as possible. Check out the [deployment documentation](https://docs.nestjs.com/deployment) for more information.

If you are looking for a cloud-based platform to deploy your NestJS application, check out [Mau](https://mau.nestjs.com), our official platform for deploying NestJS applications on AWS. Mau makes deployment straightforward and fast, requiring just a few simple steps:

```bash
$ npm install -g @nestjs/mau
$ mau deploy
```

With Mau, you can deploy your application in just a few clicks, allowing you to focus on building features rather than managing infrastructure.

## Resources

Check out a few resources that may come in handy when working with NestJS:

- Visit the [NestJS Documentation](https://docs.nestjs.com) to learn more about the framework.
- For questions and support, please visit our [Discord channel](https://discord.gg/G7Qnnhy).
- To dive deeper and get more hands-on experience, check out our official video [courses](https://courses.nestjs.com/).
- Deploy your application to AWS with the help of [NestJS Mau](https://mau.nestjs.com) in just a few clicks.
- Visualize your application graph and interact with the NestJS application in real-time using [NestJS Devtools](https://devtools.nestjs.com).
- Need help with your project (part-time to full-time)? Check out our official [enterprise support](https://enterprise.nestjs.com).
- To stay in the loop and get updates, follow us on [X](https://x.com/nestframework) and [LinkedIn](https://linkedin.com/company/nestjs).
- Looking for a job, or have a job to offer? Check out our official [Jobs board](https://jobs.nestjs.com).

## Support

Nest is an MIT-licensed open source project. It can grow thanks to the sponsors and support by the amazing backers. If you'd like to join them, please [read more here](https://docs.nestjs.com/support).

## Stay in touch

- Author - [Kamil Myśliwiec](https://twitter.com/kammysliwiec)
- Website - [https://nestjs.com](https://nestjs.com/)
- Twitter - [@nestframework](https://twitter.com/nestframework)

## License

Nest is [MIT licensed](https://github.com/nestjs/nest/blob/master/LICENSE).

## Activity persistence (PostgreSQL)

Activities are stored through TypeORM. Supply `DB_HOST`, `DB_USERNAME`,
`DB_PASSWORD`, and `DB_DATABASE` in the environment. `DB_PORT` defaults to 5432;
`DB_SSL=true` enables TLS with certificate verification (default: false).
Missing required settings fail startup without printing their values.

For local development, copy `.env.example` to `.env` and fill it with values for
an existing **local** PostgreSQL database. Environment files are ignored by Git;
the example contains no credentials. The app does not automatically load `.env`.
With Node 20.6+ you can load it explicitly:

```bash
npm run build
node --env-file=.env node_modules/typeorm/cli.js migration:run -d dist/database/data-source.js
node --env-file=.env dist/main.js
```

If variables are already exported by your environment, use `npm run migration:run`
and `npm run start`. Only run migrations against the database you intend to change.
Automatic synchronization and startup migrations are disabled.

The initial migration creates the activities table; it does not seed the old demo
activity or import any data from an already-running in-memory backend. A fresh
database starts empty. IDs are generated by PostgreSQL. Date strings and numeric
JSON values retain their API representation. Nullable columns preserve incomplete
legacy records; new input follows the exercise-specific validation rules below.

`npm test -- --runInBand` tests the service and configuration.
`npm run test:e2e -- --runInBand` tests HTTP routes and validation with a mocked
repository, without reading database settings or connecting to PostgreSQL.
These checks do not verify a live PostgreSQL connection or migration execution.

### Isolated local PostgreSQL tooling on this Mac

Local PostgreSQL binaries and helper scripts are installed in the Git-ignored
`.local-postgres/` directory, separately from application dependencies. Generated
credentials are stored in `.env.fitquest-local` with owner-only permissions;
this file is also ignored. No existing environment or secret files are used.
The dedicated database is `fitquest_dev` at `127.0.0.1:55432`; the backend uses
port 3300. The database data remains in `.local-postgres/data`.

From the backend directory, start PostgreSQL in a normal terminal:

```bash
node .local-postgres/server.mjs
```

Leave that terminal open. The machine-local `.local-postgres/verify.cjs` helper
predates the finalized metric names and needs updating before it can verify the
current API. Do not use it as verification of the current model.

That helper applies pending migrations, starts the backend, POSTs a
synthetic activity, checks GET and a direct SQL read, restarts the backend, and
checks that the same activity still exists. It stops its backend processes after
the check and preserves the test row. It only targets the dedicated localhost
database and writes a local verification result when successful.

With local PostgreSQL running, start the backend from the `backend` directory:

```bash
npm run start:local
```

This runs NestJS in watch mode and loads the Git-ignored `.env.fitquest-local`.
Set the local PostgreSQL `DB_*` values, `PORT`, and the development project's
`SUPABASE_URL` there. Existing exported variables take precedence.

The script sets `NODE_OPTIONS="--use-system-ca"` so Node can use certificates
trusted by your system when fetching Supabase's public signing keys. This avoids
certificate-chain errors on local setups that rely on a system-trusted CA and
keeps TLS verification enabled. Stop either foreground service with Ctrl+C.

Initial automated setup was blocked by the execution sandbox denying PostgreSQL's
macOS shared-memory call (`shmget: Operation not permitted`). The migration and
live persistence check were not completed in that setup attempt. A current local
persistence check requires updating the helper to the documented metric contract. These machine-local helpers are not
committed or installed as application dependencies.

### Activity categories and exercise metrics

`activityType` remains the category field. `exercise` selects a supported exercise:

- CARDIO: WALKING, RUNNING, CYCLING, SWIMMING
- BODYWEIGHT: PUSH_UP, SIT_UP, PULL_UP, MUSCLE_UP
- GYM: SQUAT, BENCH_PRESS, DEADLIFT, SHOULDER_PRESS, LAT_PULLDOWN, LEG_PRESS,
  BICEP_CURL, TRICEP_EXTENSION

POST requires `activityType`, `exercise`, and an ISO date string. The exercise
must belong to the selected category, and future dates are rejected.

| Exercise/category | Required metrics | Validation |
| --- | --- | --- |
| WALKING | `steps` | Integer from 1 to 2,147,483,647 (PostgreSQL integer limit) |
| RUNNING, CYCLING, SWIMMING | `durationSeconds`, `distanceKm` | Positive integer duration; positive distance with at most 2 decimal places |
| BODYWEIGHT | `setGroups: [{ setCount, reps }]` | At least 1 group; positive integer setCount and reps; no `weightKg` |
| GYM | `setGroups: [{ setCount, reps, weightKg }]` | At least 1 group; positive integer setCount and reps; finite `weightKg >= 0` |

`durationSeconds` is stored as total seconds, not minutes or an HH:MM:SS string.
Only positive JS-safe whole seconds are accepted by DTO/service validation and the entity
write transformer. The frontend displays and accepts HH:MM:SS without fractional
seconds. Invalid older durations need explicit correction in Edit; they are not rounded. `distanceKm` is kilometres: values such as 1, 1.1 and 1.15 are accepted;
1.005 is rejected, not rounded. `weightKg` is kilograms, and zero is valid for GYM.
Metrics must be JSON numbers, not numeric strings. Set counts/reps and their per-exercise
rep products/totals must be JS-safe integers; distances must fit in safe integer
hundredths. Route IDs must fit positive PostgreSQL integers. Weight decimals are unchanged.

Responses derive `pace` in minutes per kilometre as
`durationSeconds / 60 / distanceKm` for RUNNING/CYCLING/SWIMMING with positive
measurements. Otherwise pace is null. Pace is never stored or accepted as input.

Set groups are stored as an ordered JSONB array, with one object per row.
For example, `{ "setCount": 3, "reps": 10, "weightKg": 40 }` records three
identical sets of ten reps at 40 kg. Add further groups for different reps or
weights. Both setCount and reps must be positive integers. PATCH replaces the
entire `setGroups` array when provided; it does not merge individual groups.
BODYWEIGHT rejects weightKg, even when zero or null. GYM requires it on every
group and accepts zero. The old `sets` request field is rejected.

### Request and partial-update validation

DTO validation checks field types, numeric bounds, distance precision and nested
set group objects. Service validation enforces the category/exercise pairing and metrics
required for that exercise. Unrelated non-null metrics are rejected: WALKING
accepts steps only, other CARDIO accepts durationSeconds/distanceKm only, and
BODYWEIGHT/GYM accept setGroups only.

PATCH merges provided fields with the stored record before validating metrics.
Omitted fields are preserved. When changing exercise, explicitly clear incompatible
old metrics with null and supply the new required metrics in the same request.
Required metrics cannot be cleared while the resulting exercise still needs them.
Absent/inapplicable metrics on new records are stored as null, not zero.

Unknown properties, including fields inside set groups, are rejected. The old input names
`duration`, `distance` and `weight` are no longer accepted. `activityType`,
`exercise` and `date` cannot be explicitly null in requests. Optional notes accept
a string or null; notes default to an empty string on create. The read-only fields
`legacyActivityType`, `legacyDuration` and `legacyDistance` are not accepted as input.
Missing records still return 404 for PATCH and DELETE.

### Migration and legacy records

The unapplied category-only migration was replaced by
`AddActivityExercises1789516800000`. The initial table migration is unchanged.
The replacement migration:

- Renames historical `duration` and `distance` columns to `legacyDuration` and
  `legacyDistance`, preserving their values exactly, including zero and distances
  with more than two decimal places. Their historical units were unspecified, so
  it does not convert, round or copy them into the new unit-specific fields.
- Adds nullable `durationSeconds`, `distanceKm`, `exercise`, `steps`, `sets` and
  `legacyActivityType` columns. New metrics remain null for existing records.
  It removes the old distance default from `legacyDistance`.
- Retains each original category value in `legacyActivityType`. Known
  WALKING/RUNNING/CYCLING/SWIMMING values become CARDIO with the matching exercise.
  Existing CARDIO/BODYWEIGHT/GYM values keep their category with an unknown exercise.
  STRENGTH and unrecognized values get null category/exercise; no gym/bodyweight
  classification or missing metrics are invented.
- Preserves existing IDs, dates and notes. It does not reset or drop the table.

Legacy records remain readable and deletable. Notes/date-only edits and empty
PATCH requests do not require completing their metrics. Editing category, exercise
or metrics requires the resulting record to satisfy the current rules. Derived
pace remains null when the new unit-specific measurements are unknown.

Automatic rollback is refused because it would discard new exercise/set data.
This replacement is intended only for the previously unapplied migration, not as
an in-place replacement for an already-applied migration. Schema synchronization
and automatic startup migrations remain disabled; use the explicit migration
commands above when ready. No migration was applied for this documentation update.

### Grouped-set migration

`GroupActivitySets1789603200000` follows the existing exercise migration. It
renames the `sets` column to `setGroups` and converts individual sets into groups.
Consecutive identical set objects are combined with their count; a later repeated
value stays in its original position as a separate group. Reps and weight values
are retained. Null/empty legacy arrays remain unchanged, and no missing values
are invented. Fresh databases run both migrations in order. Automatic rollback
is refused to avoid losing group boundaries. This migration has not been applied
as part of the grouped-set update.

### Whole-second duration validation

The existing double-precision durationSeconds column can represent whole seconds,
so this validation-only change needs no database migration or column conversion.
The TypeORM transformer rejects non-positive or fractional non-null durations on
repository writes, including saves and updates. Null remains allowed for exercises
that do not use duration and for incomplete legacy records. Reads do not rewrite
existing data. This is application-level enforcement, not a database CHECK
constraint; direct SQL writes are outside it. No database was inspected or modified.
Distance precision and weightKg decimal behavior remain unchanged.

### Dashboard weekly summary

`GET /activities/summary` derives the current week from activities on every request;
it does not store aggregates or require a migration. The response contains `week`
(startDate, endDate, timeZone), `totalActivities`, and ordered `categories`. Each
category has activityCount and an exercises list with exercise/activityCount pairs.
CARDIO also has totals for distanceKm, durationSeconds and steps. Zero-count
categories/exercises are included.

Calendar calculations use Asia/Singapore, independent of the server/browser timezone.
Weeks run Monday 00:00 inclusive to next Monday 00:00 exclusive, including Sunday.
Date-only and timezone-less timestamps use Singapore time; timestamps with explicit
offsets retain their instant and are grouped by its Singapore calendar day.
Invalid/missing dates are excluded. Unclassified legacy records count in the
weekly total, but not in category/exercise buckets. Category-only records count
in their category without inventing an exercise.

Only RUNNING/CYCLING/SWIMMING contribute valid positive distance/duration values;
only WALKING contributes valid positive integer steps. Legacy measurements are
not converted. Set counts/reps/weight are not summary metrics. The dashboard query
uses ['activities', 'summary'], so existing activity invalidations refresh it too.

## Temporary date-bound goals

Goals store the existing definition/target and inclusive `startDate` / `endDate`
(PostgreSQL `date`). New goals require valid `YYYY-MM-DD` dates, end >= start, and
start <= today in Singapore. Backdated and same-day goals are allowed. Dates use
the same Asia/Singapore parser as activity analytics, regardless of deployment TZ. Duration presets include the start day: seven days ends start + six days.

`GET /goals` and `GET /goals/:id` are read-only and return live progress, rounded
whole-number percentage, daysRemaining (0 on the deadline), timeZone, and derived
status ACTIVE / COMPLETED / EXPIRED / INACTIVE. Completion compares the actual value,
not rounded percentage, and is checked before expiration. Every metric uses only
activity inside that goal's dates, up to now: totals for distance/seconds/steps/reps,
activity counts for sessions/GENERAL, highest weight for TARGET_WEIGHT, and best
single-session rep total at the exact selected weight for REPS_AT_WEIGHT. No weekly
or all-time exception remains. Existing numeric/group eligibility rules still apply.

The frontend polls goals and automatically calls `POST /goals/:id/finish` for a terminal
goal. This explicit mutation recomputes the result, then conditionally deletes only the
unchanged goal definition. It returns `{ result: goalWithFinalProgress }` for the deletion
winner, or `{ result: null }` if already removed, changed concurrently, or not terminal.
Repeated calls do not repeat a result. The UI displays and dismisses this result once;
there is no Goal History, persistent receipt, XP award, or activity deletion. A lost
response after successful deletion cannot be replayed without introducing receipt storage.
Terminal rows may await cleanup while the app is closed, but never produce recommendations.
Edits/backdated activities before cleanup affect the final result; after removal there
is no goal left to recalculate. Results are not immutable historical snapshots.

Goal finalization uses one READ COMMITTED transaction and the same per-user advisory
lock as activity writes. Progress is read after acquiring the lock, and goal removal
commits before that lock is released. Concurrent activity edits/deletions cannot
interleave with the check/removal; concurrent goal edits retain compare-and-delete
protection. Goals still award no XP and do not modify activities.

Manual `DELETE /goals/:id` removes only the goal, following an explicit frontend
confirmation that logged activities are unaffected. Goal create/update still validate
merged definitions server-side. The existing active-definition uniqueness index remains:
one active definition per category/exercise/metric/focus/selected weight until removed.

### Legacy migration

`DateGoals1790899200000` adds nullable start/end dates with a paired-date/order check,
and sets all existing undated goals inactive. It preserves targets and definitions;
no dates or outcomes are inferred. The UI shows needs-review goals so users can explicitly
choose dates/type/target and reactivate, or manually delete. This migration is prepared,
not automatically applied (`migrationsRun: false`). Apply only through the existing local
migration workflow after review. Automatic rollback refuses to discard goal windows.

## Recommendations

Only current ACTIVE dated goals are eligible. Advice uses each goal's progress and
predefined goal/deadline wording, never a shared Monday-Sunday target. Completed,
expired, inactive and undated definitions are excluded even before finish cleanup.
Priority, goal-ID and key ordering remain deterministic. Goal changes and finish/delete
invalidate `['activities', 'goals']`, including the nested recommendation query; activity
changes invalidate the broader `['activities']` prefix. Goals never award XP.

## Progress & Records v1

`GET /activities/records` derives all-time records from Activity history on every
request. It uses the existing Activities controller/service and the pure
`deriveActivityRecords` calculation. No aggregates are persisted, and no migration
is required. Edits and deletions are reflected on the next read. This endpoint
has no weekly/date filter; an explicitly recorded measurement can contribute even
when its legacy date is missing. Category and exercise must match.

The response has three ordered arrays:

- `cardio`: `{ exercise, milestones: [{ distanceKm, completionCount, fastestDurationSeconds }] }`
- `bodyweight`: `{ exercise, highestRepsInSet, highestTotalRepsInSession }`
- `gym`: `{ exercise, heaviestWeightKg }`

All supported exercises/milestones appear even with no data. Completion counts
start at zero; best values are `null` when unknown.
WALKING is excluded entirely.

Cardio milestones are RUNNING 5/10/21.1/42.2 km, CYCLING 10/25/50/100 km, and
SWIMMING 0.5/1/2/5 km. Matching uses exact numeric equality with the stored
`distanceKm`: no rounding, tolerance, or splits from longer activities. For
example, 10 km does not count as a 5 km completion, and 21.10 matches 21.1 but
21.09 or 21.11 does not. Every matching distance contributes one completion;
only valid positive whole-second durations contribute to the fastest time.
A known distance with an unknown duration can therefore count without a time record.

Bodyweight best single-set reps is the maximum `reps` in a valid group; best
session reps is the maximum sum of `setCount * reps` within one Activity.
Groups must have positive safe-integer counts/reps and no weight. A session with
invalid/missing groups is excluded from session-total records; any individually
valid groups can still contribute a single-set record. Unsafe totals are omitted.

Gym records use valid positive safe-integer counts/reps and finite `weightKg >= 0`.
Only the heaviest weight per exercise is returned, without rounding. There is no
per-weight reps breakdown in records. GYM goals, including REPS_AT_WEIGHT
single-session totals at an exact selected weight, remain separate and unchanged.
Zero kg is valid; missing/invalid groups and unknown legacy units are ignored.


### Derived metric eligibility and legacy sessions

Records, goal progress, and weekly summary use shared safe positive integer checks
for reps, set counts, duration seconds, and steps. Distance must be finite, positive,
and representable in safe hundredths with at most two decimal places; unknown legacy
units are never converted. Gym weights remain finite nonnegative decimal kilograms.

For BODYWEIGHT, groups containing weightKg (including null or zero) are incompatible
and contribute neither records nor weekly rep volume. A valid group in an incomplete
legacy session can still contribute its known reps to Best Set and its setCount × reps
to weekly volume. Best Session (and session-rep achievements) requires every group to
be valid and the full total safely representable. Non-array/missing groups contribute
nothing. Unsafe products or additions are excluded rather than rounded or estimated.

Completed and expired goals are excluded from recommendations while awaiting removal.

### XP from current activity history

`GET /activities/progression` returns `totalXp`, `currentLevel`, `xpIntoLevel`,
`xpNeededForNextLevel`, `activityXp`, and `challengeXp`. Activity XP is the current
Workout Points calculated from current history; Challenge XP is currently completed joined weekly
challenges × 50. Total XP is their sum; level = `floor(totalXp / 100) + 1`.
Achievements and Goals give zero XP. Achievements remain all-time milestones derived
from surviving activity history and can unlock/relock independently of XP.

### Weekly Challenges v1

`GET /challenges` returns the current Monday–Sunday catalogue, week/timezone, status
(AVAILABLE, JOINED, COMPLETED), target, metric, currentValue, remaining, percentage,
and server-controlled rewardXp (50). `POST /challenges/:key/join` accepts an empty
body only. Definitions remain seeded; clients cannot supply rewards, dates or targets.

Participation persists only id, challengeKey, Monday weekStart and joinedAt. The unique
(challengeKey, weekStart) constraint and conflict-safe insertion prevent duplicate
joins. Completion is not stored: challenge cards and progression share the same
calculation over matching activities inside each participation's own week. Activities
before joining count; invalid/future dates do not. Later backdated corrections can
change past-week progress because eligibility uses activity dates, not creation time.

Every joined week is reevaluated for current XP, including previous weeks. Editing or
deleting qualifying activities can change COMPLETED back to JOINED and remove 50 XP;
qualifying again restores it. Repeated reads cannot accumulate rewards. Reads are
read-only; activity writes no longer reconcile rewards, persist completion, or need
challenge-specific transactions/advisory locks. There is no reward ledger.

The existing Challenges page and query keys are unchanged. Activity mutations invalidate
['activities']; joining refreshes challenges and progression. The catalogue polls for
week rollover. Profile displays only Activity XP and Challenge XP.

Migration `1791244800000-derive-challenge-completion` removes the obsolete completedAt,
completedValue and completion constraint, retaining all definitions, joins and uniqueness.
Earlier migrations stay in order for databases where they have already run. The generic
XP-ledger cleanup migration remains part of that history. No migrations were applied.
Run `npm run migration:run` with local development configuration when ready; it applies
all pending migrations. Historical completion snapshots cannot be restored automatically.

Finalized weekly leaderboards now use a separate immutable snapshot. Current XP and
challenge state remain mutable and derived; they never rewrite a frozen leaderboard.

## Supabase authentication and user ownership

Supabase manages signup, passwords, email confirmation and sessions. NestJS verifies
bearer access tokens using the configured project's public JWKS, then resolves or
creates a `fitquest_users` row. No Supabase service-role key or password is stored
by FitQuest. Configure an **asymmetric Supabase signing key (ES256 or RS256)**;
legacy HS256-only projects must enable/rotate to an asymmetric key first. Existing
legacy tokens should be refreshed by signing in again. Set `SUPABASE_URL` to the
same Supabase project URL used by the frontend. Issuer, audience, signature,
expiration, authenticated role and user subject are checked; anonymous sessions
and service-role tokens are rejected. Signing keys are cached by `jose`. JWTs
remain valid until expiry; logout clears the browser session but is not immediate
server-side token revocation.

All routes, including `/profile`, require `Authorization: Bearer <access-token>`.
The global guard resolves the internal FitQuest user ID, and controllers pass it
to scoped services. The `ownedBy` helper rejects missing/invalid IDs before
TypeORM can omit a predicate. Reads, updates and deletes include ownership;
summary/records/goals/recommendations/challenges/XP/achievements/streaks receive
only that user's activities. Challenge definitions remain a shared catalogue.
Clients cannot set `userId`. Goal uniqueness and challenge/week uniqueness are
per user. `GET /profile` returns `id`, `username`, `createdAt`; `PATCH /profile`
accepts only a unique username (3–40 letters/numbers/underscores, normalized to
lowercase). A new identity receives a generated username it can change in Profile.
A Supabase email change keeps the same identity; a new Supabase account is a new
FitQuest user. Fitness data remains in the existing PostgreSQL database accessed
only through NestJS, not through the browser's Supabase database API.

### Ownership migration: preserved unassigned development data

`UserOwnership1791244900000` creates profiles and nullable foreign-key ownership
columns. **It assigns no existing rows to any account and deletes no fitness
rows.** Old rows remain `userId = NULL` and cannot appear in API reads or derived
calculations. New accounts start empty. `CHECK ... NOT VALID` constraints preserve
those existing rows while requiring an owner for every new or updated row.
Foreign keys use `ON DELETE RESTRICT`; deleting profiles cannot cascade into
activities. The migration also scopes goal/join uniqueness by `userId`.

The smallest safe development strategy is to keep this unowned data quarantined
and create fresh synthetic data after signup. No automatic claiming endpoint is
provided. If you later want to keep old rows, explicitly review which account
owns them and perform a separate deliberate local assignment. Do not assign them
to the first account that logs in. Automatic rollback refuses to discard ownership.

No migration was applied during implementation. With the intended **local**
database running, add `SUPABASE_URL` to your ignored `.env.fitquest-local`, then run:

```bash
cd /Users/xavierlee/fitquest-v2/backend
npm run build
node --env-file=.env.fitquest-local node_modules/typeorm/cli.js migration:run -d dist/database/data-source.js
npm run start:local
```

If you use `.env` instead, replace the filename in the migration command and pass
that file to your backend startup command. TypeORM applies
all pending migrations, so review pending migrations for this local database
before running. Automatic migrations and synchronization remain disabled.

`npm test -- --runInBand` includes locally signed synthetic JWT verification and
migration structure checks. Jest uses its VM-module support to load the ESM-only
`jose` package. `npm run test:e2e -- --runInBand` includes two-user HTTP isolation,
profile uniqueness, rejected client ownership, unowned-row exclusion and all
derived endpoints with synthetic repositories. Neither suite contacts Supabase
or PostgreSQL; these tests do not replace a live local migration/login check.

## Follows and mutual Friends

Authenticated endpoints use the guard's FitQuest user ID; clients supply only the
other user's ID. Public discovery returns only `id`, `username`, `isFollowing`,
`followsYou`, and `isFriend`, with relationship flags relative to the caller.
It never returns Supabase IDs, email addresses, or fitness data.

- `GET /users/search?q=runner`: normalized literal username substring search,
  2–40 letters/numbers/underscores, excluding self; up to 20 results, sorted by username.
- `GET /follows`: the caller's following/followers with mutual status.
- `POST /users/:id/follow` with `{}`: follow, including harmless duplicate retries.
- `DELETE /users/:id/follow`: unfollow, including harmless retries (204).

Self-follow is rejected by both the service and the database. A composite primary
key on `(followerId, followedId)` prevents concurrent duplicate follows. Both
columns reference FitQuest users; removing a user removes only its relationship
edges. Friends require both directional edges and are derived in the read query;
unfollowing removes friendship immediately without deleting the reverse follow.
Following does not grant access to another person's private activities or goals.

`UserFollows1791245000000` adds only the relation table and reverse lookup index.
It creates no inferred follows or friends. The migration was prepared, not applied.
Use the existing documented local migration command when ready; it applies all
pending migrations, including ownership if not already applied. Focused tests use
synthetic repositories and inspect TypeORM SQL/schema metadata without a database.


### Live and historical weekly leaderboards

Authenticated `GET /leaderboards?scope=global|friends` returns the current
Monday–Sunday Asia/Singapore week, top 20 entries, the viewer's rank/score, total ranked users,
and a cutoff score only when the viewer is outside the top 20. Each public entry
contains only FitQuest ID, username, rank, score, and the current-user flag.
Global includes all registered users (including zero scores); Friends includes
the viewer and users with mutual follows.

Weekly points reuse the shared Workout Points calculation for activities in
this week, plus 50 per currently completed joined challenge for this week.
Goals and achievements contribute zero. Editing/deleting an activity can lower
the score; this is a live ranking, not a frozen result.

Ties use the latest server-observed time the user reached their current score,
then FitQuest user ID. Any score change (including a decrease) timestamps the new
score; decreases discard higher-score clocks and recovery records a new time.
Jumps record only their destination score. Unchanged scores retain their time.
Server-controlled logging dates determine scoring eligibility, not the editable exercise date. A drop to zero records
its actual time; users with no recorded zero transition fall back to the later
of account creation and Monday midnight.

`1791245100000-weekly-score-clocks` adds one timing row per user, with database
uniqueness and a cascading user foreign key. Activity writes and challenge joins
serialize per user and commit their timing updates in the same transaction.
Leaderboard reads and all activity/challenge/follow writes share a PostgreSQL advisory
transaction lock. Pending past weeks are finalized before mutations or clock rollover.
Live reads never create score timing metadata. XP totals remain derived.

Add `week=YYYY-MM-DD` (a Monday) to read a finalized week. `GET /leaderboards/weeks`
returns selectable finalized weeks and the current week. Historical Global scores,
ranks, tie order, usernames and mutual Friends membership are frozen together.
Friends ranks are derived from that frozen order and membership, including self;
users registered after the selected week have no historical rank.

Startup and a one-minute scheduled job finalize pending weeks; reads/writes provide
fallbacks. Snapshot insert and archive cursor advancement commit atomically. A week
primary key and shared lock prevent concurrent duplicate finalization. Database
triggers reject snapshot UPDATE/DELETE/TRUNCATE and changes to activity logging dates.
Finalization failures block dependent score-changing writes rather than lose history.

`1791504000000-weekly-leaderboard-snapshots` is prepared, not applied. It adds
immutable `loggedAt` and `legacyScoringDate`, snapshot storage, and a singleton cursor.
Existing activities retain all metrics and an explicit copy of their original date
for legacy scoring; no logging timestamp or past leaderboard result is invented.
New saves receive a server timestamp, even when exercise dates are backdated.
Walking scoring aggregates Singapore logging days; challenges use logging weeks.
Summary, Goals, Records and streaks retain their existing exercise-date semantics.
The archive starts in the migration's Singapore week, not earlier weeks. Score clocks
reset to a common migration baseline because the timezone/eligibility policy changed;
previous unknown attainment order cannot be preserved. Subsequent transitions use the
existing latest-current-score timing policy. Review all earlier pending migrations.
The updated backend requires this migration before startup. Rollback is intentionally
blocked because it would destroy immutable history; use a reviewed backup strategy.

Pre-feature attainment times cannot be reconstructed safely. Existing users
receive a shared migration-time baseline (clamped to the current week's start)
for previously untracked scores, with user ID breaking ties. No historical
activity chronology is invented.

Migration prepared, not applied. After reviewing local database configuration,
run `npm run migration:run` from `backend` before starting the updated backend.
This runs all pending migrations, including any earlier unapplied migrations.


### Gym and Bodyweight workout sessions

One Activity row is one workout session, with a shared category, date and notes.
New Gym/Bodyweight forms submit an `exercises` array, each entry containing an
exercise and its existing `setGroups`. Example:

```json
{
  "activityType": "GYM",
  "date": "2026-10-06",
  "exercises": [
    { "exercise": "SQUAT", "setGroups": [{ "setCount": 3, "reps": 8, "weightKg": 60 }] },
    { "exercise": "BENCH_PRESS", "setGroups": [{ "setCount": 2, "reps": 10, "weightKg": 40 }] }
  ]
}
```

At least one exercise and one valid set group per exercise are required.
Exercises must belong to the session category and cannot repeat: use additional
set groups for the same exercise. Gym requires nonnegative weightKg; Bodyweight
forbids it. Cardio/Walking retain their existing top-level metrics. Session
requests cannot mix nested metrics with top-level exercise/setGroups/cardio metrics.
PATCH replaces the whole exercises list, preserving the parent Activity ID.
When changing representation/category, explicitly null incompatible top-level
metrics (or exercises when switching to Cardio); the frontend does this.

General activity-count goals, category challenge counts and summary totals count parent rows.
Activity XP and leaderboard activity points use the Workout Points tiers below. Exercise-specific
records, achievements, goals and recommendations read the nested exercise metrics
with the parent's date. Bodyweight session-rep records and Gym reps-at-weight
remain per exercise within one session. Leaderboard tie logic is unchanged.

Migration `1791245200000-workout-sessions` adds a nullable JSONB column only. It
has not been applied. Existing rows remain separate single-exercise sessions;
no same-day grouping is inferred, no values/units are invented, and historical
XP is not retroactively consolidated. Old single-exercise payloads remain valid
as one-exercise sessions for compatibility. Editing one in the current UI converts
it to the nested representation without changing its ID. Unknown/incomplete
legacy values retain existing eligibility rules until corrected by the user.

After reviewing local configuration and all pending migrations, run
`npm run migration:run` from `backend`. Rollback is deliberately refused because
dropping the new column would lose performed exercises. No migration is run by
the application automatically.


### Finalized Workout Points

`activityPoints` is the shared pure calculation for lifetime Activity XP and
current-week leaderboard activity points. It never changes activity validation
or Records/Goal eligibility. Missing/unknown legacy units are not inferred.

| Metric | 10 points | 15 points | 20 points |
| --- | --- | --- | --- |
| Gym/Bodyweight qualifying sets (reps >= 5) | 1 | 2–3 | 4+ |
| Cardio duration | 10 min | 30 min | 60 min |
| Running distance | 1 km | 3 km | 5 km |
| Cycling distance | 3 km | 10 km | 20 km |
| Swimming distance | 0.25 km | 0.5 km | 1 km |
| Walking steps per local day | 5,000 | 10,000 | 20,000 |

Below the first threshold earns zero. Strength sums qualifying `setCount` across
all exercises, capped at 20 points per parent workout. Cardio takes the higher
of distance and duration, not their sum. Walking combines saved walks by their immutable Singapore logging day, capped at 20 points per day;
History remains unchanged. Edits/deletions recalculate these values. Challenges
remain 50 points each when currently completed and joined; Goals/Achievements
remain zero XP. Low-rep sets, including 1RM, retain existing PR/Goal eligibility.

`1791245300000-workout-score-timing` is a prepared, unapplied data migration that
clears only obsolete count-based/retained-first-attainment timing checkpoints and establishes one shared
rollout baseline. Historical attainment under the new scoring cannot be inferred.
The latest-current-score policy uses exact score transitions (including 15-point
totals), with stable user ID as the final tie-breaker. The reset cannot preserve
unknown historical latest-attainment order; existing scores share a rollout baseline. Activity rows, challenge state and exercise metrics
are untouched. Review all pending migrations before running `npm run migration:run`
from `backend`; none were applied during implementation.

Profile links to `/guide`. Weight conventions are per dumbbell, total bar + plates,
or displayed machine resistance. Equipment is not a separate model field, so no
equipment type is inferred; comparisons require a consistent setup.
