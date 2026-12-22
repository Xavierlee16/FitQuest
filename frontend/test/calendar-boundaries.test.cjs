const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { test } = require('node:test')
const ts = require('typescript')
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, filename)
const { singaporeDate, activityCalendarDate, inclusiveEndDate } = require('../src/shared/calendar.ts')
const { localGoalDate, goalEndDate } = require('../src/goals/goals.api.ts')
const { readSetGroups, toActivityPatch } = require('../src/activities/activity-form.ts')

test('Singapore defaults, date prefill and inclusive presets are independent of browser/host timezone', () => {
  const previous = process.env.TZ
  try {
    for (const zone of ['UTC', 'America/New_York', 'Asia/Singapore']) {
      process.env.TZ = zone
      const midnight = new Date('2026-09-27T16:00:00Z')
      assert.equal(singaporeDate(midnight), '2026-09-28')
      assert.equal(localGoalDate(midnight), '2026-09-28')
      assert.equal(activityCalendarDate('2026-09-27T16:00:00Z'), '2026-09-28')
      assert.equal(activityCalendarDate('2026-09-28T00:00:00'), '2026-09-28')
      assert.equal(activityCalendarDate('2026-09-27T23:00:00-04:00'), '2026-09-28')
      assert.equal(activityCalendarDate('2026-02-30'), '')
      assert.equal(goalEndDate('2026-03-07', 7), '2026-03-13')
      assert.equal(goalEndDate('2026-12-31', 1), '2026-12-31')
      assert.equal(inclusiveEndDate('2024-02-28', 3), '2024-03-01')
      assert.equal(inclusiveEndDate('2026-02-30', 7), '')
      assert.equal(toActivityPatch({ activityType: 'CARDIO', exercise: 'RUNNING', date: '2026-09-28', durationSeconds: 600, distanceKm: 1 }, '2026-09-27T16:00:00Z').date, '2026-09-27T16:00:00Z')
    }
  } finally { if (previous === undefined) delete process.env.TZ; else process.env.TZ = previous }
})
test('set entry rejects unsafe integers and rep totals while preserving low-rep decimal-weight records', () => {
  const data = new FormData()
  data.set('setCount-0', '1'); data.set('reps-0', '1'); data.set('weightKg-0', '100.125')
  assert.deepEqual(readSetGroups(data, [0], true), [{ setCount: 1, reps: 1, weightKg: 100.125 }])
  data.set('reps-0', String(Number.MAX_SAFE_INTEGER + 1))
  assert.throws(() => readSetGroups(data, [0], true))
  data.set('reps-0', String(Number.MAX_SAFE_INTEGER)); data.set('setCount-0', '2')
  assert.throws(() => readSetGroups(data, [0], true))
  data.set('setCount-0', '1'); data.set('setCount-1', '1'); data.set('reps-1', '1')
  assert.throws(() => readSetGroups(data, [0, 1], false))
})
