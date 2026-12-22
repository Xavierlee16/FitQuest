const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { test } = require('node:test')
const ts = require('typescript')
for (const extension of ['.ts', '.tsx']) {
  require.extensions[extension] = (module, filename) => {
    module._compile(ts.transpileModule(readFileSync(filename, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
    }).outputText, filename)
  }
}
require.extensions['.css'] = () => {}
const React = require('react')
const { renderToStaticMarkup } = require('react-dom/server')
const { QueryClient, QueryClientProvider, QueryObserver } = require('@tanstack/react-query')
const axios = require('axios')
const { ActivityRecords } = require('../src/activities/ActivityRecords.tsx')
const { Dashboard } = require('../src/activities/Dashboard.tsx')
const { activityRecordsQueryKey, getActivityRecords } = require('../src/activities/activities.api.ts')

const data = {
  cardio: [
    { exercise: 'RUNNING', milestones: [
      { distanceKm: 5, completionCount: 3, fastestDurationSeconds: 1501 },
      { distanceKm: 21.1, completionCount: 1, fastestDurationSeconds: null },
      { distanceKm: 42.2, completionCount: 0, fastestDurationSeconds: null },
    ] },
    { exercise: 'CYCLING', milestones: [{ distanceKm: 100, completionCount: 1, fastestDurationSeconds: 97203 }] },
    { exercise: 'SWIMMING', milestones: [{ distanceKm: 0.5, completionCount: 2, fastestDurationSeconds: 600 }] },
    // Defensive regression: WALKING must never appear, even in an unexpected response.
    { exercise: 'WALKING', milestones: [{ distanceKm: 5, completionCount: 99, fastestDurationSeconds: 1 }] },
  ],
  bodyweight: [
    { exercise: 'PUSH_UP', highestRepsInSet: 25, highestTotalRepsInSession: 46 },
    { exercise: 'PULL_UP', highestRepsInSet: 10, highestTotalRepsInSession: null },
  ],
  gym: [
    { exercise: 'BENCH_PRESS', heaviestWeightKg: 20.125 },
    { exercise: 'SQUAT', heaviestWeightKg: null },
  ],
}

function renderRecords(category, records = data, error) {
  const client = new QueryClient({ defaultOptions: { queries: { retryOnMount: false, refetchOnMount: false } } })
  if (records) client.setQueryData(activityRecordsQueryKey, records)
  if (error) client.getQueryCache().build(client, { queryKey: activityRecordsQueryKey }).setState({ status: 'error', fetchStatus: 'idle', error })
  try {
    return renderToStaticMarkup(React.createElement(QueryClientProvider, { client }, React.createElement(ActivityRecords, { category })))
  } finally { client.clear() }
}

test('cardio renders server milestones/counts, whole-second times and missing durations without other categories', () => {
  const html = renderRecords('CARDIO')
  for (const text of ['running', 'cycling', 'swimming', '21.10 km', '42.20 km', '0.50 km', '00:25:01', '27:00:03', '00:10:00']) assert.ok(html.includes(text), text)
  assert.match(html, /<td>3<\/td>/)
  assert.match(html, /<td>0<\/td>/)
  assert.match(html, /aria-label="Not recorded"/)
  assert.match(html, /All-time/)
  assert.doesNotMatch(html, /walking|99|push up|bench press|Best Set|Heaviest Weight/)
  assert.doesNotMatch(html, /00:00:00/)
})

test('bodyweight renders backend Best Set and Best Session independently with reps units', () => {
  const html = renderRecords('BODYWEIGHT')
  for (const text of ['push up', 'pull up', 'Best Set', 'Best Session', '25 reps', '46 reps', '10 reps', 'Not recorded']) assert.ok(html.includes(text), text)
  assert.doesNotMatch(html, /running|bench press|Completed|Heaviest Weight/)
})

test('gym shows only heaviest weight, preserving decimals, missing values and zero', () => {
  const html = renderRecords('GYM')
  for (const text of ['bench press', 'squat', 'Heaviest Weight', '20.125 kg', 'Not recorded']) assert.ok(html.includes(text), text)
  assert.doesNotMatch(html, /Best Reps|best reps by weight|<table|running|push up|Best Session/)
  const zero = renderRecords('GYM', { ...data, gym: [{ exercise: 'SQUAT', heaviestWeightKg: 0 }] })
  assert.match(zero, /0 kg/)
  assert.doesNotMatch(zero, /No gym records/)
})

test('only achieved records appear outside the closed unrecorded disclosure', () => {
  for (const [category, achieved, pending] of [
    ['CARDIO', /21\.10 km/, /42\.20 km/],
    ['BODYWEIGHT', /46 reps/, /Not recorded/],
    ['GYM', /20\.125 kg/, /squat/],
  ]) {
    const [visible, disclosure] = renderRecords(category).split('<details')
    assert.match(visible, achieved)
    assert.doesNotMatch(visible, pending)
    assert.match(disclosure, /^ class="unrecorded-milestones"><summary>Unrecorded milestones/)
    assert.match(disclosure, pending)
    assert.doesNotMatch(disclosure, achieved)
  }
})

test('loading, failure with retry, and empty states including zero/null backend records are handled', () => {
  assert.match(renderRecords('CARDIO', null), /role="status"[^>]*>Loading records/)
  const failure = renderRecords('CARDIO', data, new Error('Offline'))
  assert.match(failure, /role="alert"/)
  assert.match(failure, /Could not load records/)
  assert.match(failure, /Try again/)
  assert.doesNotMatch(failure, /00:25:01|No cardio records/)
  for (const category of ['CARDIO', 'BODYWEIGHT', 'GYM']) {
    assert.match(renderRecords(category, { cardio: [], bodyweight: [], gym: [] }), new RegExp(`No ${category.toLowerCase()} records yet`))
  }
  const empty = {
    cardio: [{ exercise: 'RUNNING', milestones: [{ distanceKm: 5, completionCount: 0, fastestDurationSeconds: null }] }],
    bodyweight: [{ exercise: 'PUSH_UP', highestRepsInSet: null, highestTotalRepsInSession: null }],
    gym: [{ exercise: 'SQUAT', heaviestWeightKg: null }],
  }
  for (const category of ['CARDIO', 'BODYWEIGHT', 'GYM']) {
    assert.match(renderRecords(category, empty), new RegExp(`No ${category.toLowerCase()} records yet`))
  }
})

test('collapsed Dashboard cards do not mount records or create a records query', () => {
  const client = new QueryClient()
  client.setQueryData(['activities', 'summary'], { week: { startDate: '2026-09-21', endDate: '2026-09-27', timeZone: 'Asia/Singapore' }, totalActivities: 0,
    categories: ['CARDIO', 'BODYWEIGHT', 'GYM'].map(category => ({ category, activityCount: 0, exercises: [] })) })
  try {
    const html = renderToStaticMarkup(React.createElement(QueryClientProvider, { client }, React.createElement(Dashboard)))
    assert.doesNotMatch(html, /Progress &amp; Records|Loading records/)
    assert.equal(client.getQueryState(activityRecordsQueryKey), undefined)
  } finally { client.clear() }
})

test('Axios fetches the records endpoint with cancellation and timeout', async () => {
  const adapter = axios.defaults.adapter
  const controller = new AbortController()
  axios.defaults.adapter = async config => {
    assert.equal(config.method, 'get')
    assert.equal(config.url, '/api/activities/records')
    assert.equal(config.signal, controller.signal)
    assert.equal(config.timeout, 10000)
    return { data, status: 200, statusText: 'OK', headers: {}, config }
  }
  try { assert.deepEqual(await getActivityRecords(controller.signal), data) }
  finally { axios.defaults.adapter = adapter }
})

test('activity invalidations refetch active records and mark collapsed records stale', async () => {
  const client = new QueryClient()
  let reads = 0
  const options = { queryKey: activityRecordsQueryKey, staleTime: Infinity, queryFn: async () => ({ ...data, read: ++reads }) }
  const observer = new QueryObserver(client, options)
  const unsubscribe = observer.subscribe(() => {})
  try {
    await client.fetchQuery(options)
    assert.equal(reads, 1)
    await client.invalidateQueries({ queryKey: ['activities'] })
    assert.equal(reads, 2)
    unsubscribe()
    await client.invalidateQueries({ queryKey: ['activities'] })
    assert.equal(client.getQueryState(activityRecordsQueryKey).isInvalidated, true)
    const stop = observer.subscribe(() => {})
    await client.fetchQuery(options)
    assert.equal(reads, 3)
    stop()
  } finally { unsubscribe(); client.clear() }
})
