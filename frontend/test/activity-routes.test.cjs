const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { test } = require('node:test')
const ts = require('typescript')

// Use the installed TypeScript compiler with Node's test runner; no test dependency needed.
for (const extension of ['.ts', '.tsx']) {
  require.extensions[extension] = (module, filename) => {
    const { outputText } = ts.transpileModule(readFileSync(filename, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
    })
    module._compile(outputText, filename)
  }
}
require.extensions['.css'] = () => {}

const React = require('react')
const { renderToStaticMarkup } = require('react-dom/server')
const { MemoryRouter, createMemoryRouter, RouterProvider } = require('react-router-dom')
const { QueryClient, QueryClientProvider } = require('@tanstack/react-query')
const App = require('../src/App.tsx').default
const { durationToSeconds, formatDuration, toActivityPatch, readSetGroups } = require('../src/activities/activity-form.ts')

const running = {
  id: 7, activityType: 'CARDIO', exercise: 'RUNNING', date: '2026-09-16T12:30:00.000Z',
  durationSeconds: 3723, distanceKm: 5.25, steps: null, setGroups: null, notes: 'Morning run',
}

function renderRoute(path, activities, error) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, retryOnMount: false } } })
  if (activities) client.setQueryData(['activities'], activities)
  if (error) client.getQueryCache().build(client, { queryKey: ['activities'] }).setState({
    status: 'error', fetchStatus: 'idle', error,
  })
  try {
    return renderToStaticMarkup(React.createElement(QueryClientProvider, { client },
      React.createElement(RouterProvider, { router: createMemoryRouter([{ path: '*', element: React.createElement(App) }], { initialEntries: [path] }) })))
  } finally { client.clear() }
}

test('History and Add are separate pages with no embedded edit form', () => {
  const history = renderRoute('/activities', [{ ...running, distanceKm: 5 }])
  assert.match(history, /Activity history/)
  assert.match(history, /Distance \(km\)<\/dt><dd>5\.00<\/dd>/)
  assert.match(history, />Add activity<\/button>/)
  assert.match(history, />Edit<\/span><\/button>/)
  assert.doesNotMatch(history, /<form/)
  const add = renderRoute('/activities/new')
  assert.match(add, /id="add-activity-title"/)
  assert.match(add, /Save activity/)
  assert.match(add, /Cancel/)
  assert.doesNotMatch(add, /id="activity-history-title"/)
})

test('a direct edit route selects only its ID and prefills cardio values', () => {
  const html = renderRoute('/activities/7/edit', [{ ...running, id: 8, notes: 'Wrong activity' }, running])
  assert.match(html, /id="edit-activity-7"/)
  assert.match(html, /value="RUNNING" selected=""/)
  assert.match(html, /value="01:02:03"/)
  assert.match(html, /value="5.25"/)
  assert.match(html, /value="2026-09-16"/)
  assert.match(html, /Morning run/)
  assert.doesNotMatch(html, /Wrong activity/)
})

test('edit prefills walking, bodyweight and gym using their existing dynamic fields', () => {
  const walking = renderRoute('/activities/7/edit', [{ ...running, exercise: 'WALKING', steps: 1200 }])
  assert.match(walking, /name="steps"[^>]*value="1200"/)
  assert.doesNotMatch(walking, /name="duration"/)
  assert.match(walking, /value="CARDIO" selected=""/)
  assert.match(walking, /Cardio exercise.*value="RUNNING".*value="CYCLING".*value="SWIMMING".*value="WALKING" selected=""/)
  for (const category of ['BODYWEIGHT', 'GYM']) {
    const html = renderRoute('/activities/7/edit', [{ ...running, activityType: category,
      exercise: category === 'GYM' ? 'BENCH_PRESS' : 'PUSH_UP',
      setGroups: [{ setCount: 3, reps: 10, weightKg: 40.5 }, { setCount: 2, reps: 8, weightKg: 45 }],
    }])
    assert.match(html, /name="setCount-0-0"[^>]*value="3"/)
    assert.match(html, /name="reps-0-1"[^>]*value="8"/)
    assert.match(html, /Remove exercise 1 group 2/)
    if (category === 'GYM') assert.match(html, /name="weightKg-0-0"[^>]*value="40.5"/)
    else assert.doesNotMatch(html, /name="weightKg-/)
  }
})

test('invalid IDs, missing records, loading and fetch errors have distinct states', () => {
  for (const id of ['abc', '0', '-1', '1.5', '9007199254740992']) {
    const html = renderRoute(`/activities/${id}/edit`, [running])
    assert.match(html, /Invalid activity ID/)
    assert.doesNotMatch(html, /<form/)
    assert.match(html, /href="\/activities"/)
  }
  assert.match(renderRoute('/activities/99/edit', [running]), /Activity not found/)
  assert.match(renderRoute('/activities/7/edit'), /Loading activity/)
  const failure = renderRoute('/activities/7/edit', undefined, new Error('Offline'))
  assert.match(failure, /Could not load the activity/)
  assert.match(failure, /Try again/)
  assert.match(renderRoute('/activities/edit'), /Page not found/)
})

test('shared form conversion and validation preserve whole seconds and grouped metrics', () => {
  assert.equal(durationToSeconds(formatDuration(3723)), 3723)
  assert.throws(() => durationToSeconds('01:02:03.5'))
  assert.throws(() => durationToSeconds('00:00:00'))
  const data = new FormData()
  data.set('setCount-0', '3'); data.set('reps-0', '10'); data.set('weightKg-0', '40.5')
  assert.deepEqual(readSetGroups(data, [0], true), [{ setCount: 3, reps: 10, weightKg: 40.5 }])
  assert.deepEqual(readSetGroups(data, [0], false), [{ setCount: 3, reps: 10 }])
  data.set('reps-0', '0')
  assert.throws(() => readSetGroups(data, [0], true))
  const patch = toActivityPatch({ activityType: 'CARDIO', exercise: 'WALKING', date: '2026-09-16', steps: 1000 }, running.date)
  assert.equal(patch.date, running.date)
  assert.equal(patch.durationSeconds, null)
  assert.equal(patch.distanceKm, null)
  assert.equal(patch.setGroups, null)
})

test('navigation includes Profile and marks Activities active on nested routes', () => {
  const html = renderRoute('/activities/new')
  assert.match(html, /aria-label="Main navigation"/)
  assert.match(html, /aria-current="page"[^>]*href="\/activities"/)
  assert.match(html, /href="\/profile"/)
  assert.doesNotMatch(html, /aria-current="page"[^>]*href="\/"/)
})

test('Dashboard keeps goals and achievements visible and leaves XP and streaks on Profile', () => {
  const html = renderRoute('/')
  assert.match(html, /class="dashboard-secondary"/)
  assert.match(html, /Active Goals/)
  assert.match(html, /id="achievements-title"/)
  assert.doesNotMatch(html, /id="progression-title"|id="streaks-title"/)
  const profile = renderRoute('/profile', [])
  assert.match(profile, /id="progression-title"/)
  assert.match(profile, /id="streaks-title"/)
  assert.match(profile, /Total Activities/)
  assert.match(profile, /class="profile-stat">0</)
  assert.match(profile, /Loading profile/); assert.doesNotMatch(profile, /Stored only on this browser/)
})

test('Profile reuses cached server values and counts unlocked achievements', () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(['profile'], { id: 1, username: 'local_athlete', createdAt: '2026-01-01' })
  client.setQueryData(['activities'], [running, { ...running, id: 8 }])
  client.setQueryData(['activities', 'progression'], { currentLevel: 7, totalXp: 640, challengeXp: 600, activityXp: 40, xpIntoLevel: 40, xpNeededForNextLevel: 60 })
  client.setQueryData(['activities', 'streaks'], { currentStreak: 3, longestStreak: 9 })
  client.setQueryData(['activities', 'achievements'], { achievements: [{ unlocked: true }, { unlocked: false }] })
  try {
    const html = renderToStaticMarkup(React.createElement(QueryClientProvider, { client },
      React.createElement(MemoryRouter, { initialEntries: ['/profile'] }, React.createElement(App))))
    for (const value of ['local_athlete', 'Level 7', '640 total XP', '3 days', '9 days', 'class="profile-stat">2<', 'class="profile-stat">1<']) assert.ok(html.includes(value), value)
  } finally { client.clear() }
})

test('Profile provides loading and retry states for lifetime data', () => {
  assert.match(renderRoute('/profile'), /Loading total activities/)
  const html = renderRoute('/profile', undefined, new Error('Offline'))
  assert.match(html, /Could not load total activities/)
  assert.match(html, /Try again/)
  assert.doesNotMatch(html, /class="profile-stat">0</)
})

test('multi-exercise sessions prefill every exercise and History shares one table without merging set groups', () => {
  const session = { ...running, activityType: 'GYM', exercise: null, setGroups: null, durationSeconds: null, distanceKm: null, exercises: [
    { exercise: 'SQUAT', setGroups: [{ setCount: 3, reps: 8, weightKg: 60 }, { setCount: 1, reps: 5, weightKg: 65 }] },
    { exercise: 'BENCH_PRESS', setGroups: [{ setCount: 2, reps: 10, weightKg: 40 }] },
  ] }
  const edit = renderRoute('/activities/7/edit', [session])
  assert.match(edit, /name="weightKg-0-0"[^>]*value="60"/)
  assert.match(edit, /name="weightKg-1-0"[^>]*value="40"/)
  assert.match(edit, /\+ Add Exercise/)
  const history = renderRoute('/activities', [session])
  assert.match(history, /<details class="history-exercises" name="history-workout-details"><summary>2 exercises · Squat, Bench Press/)
  assert.match(history, /<\/details>.*<div class="history-actions">.*class="history-edit"[^>]*aria-label="Edit [^"]+"><svg[^]*?<span>Edit<\/span><\/button>.*class="history-delete"[^>]*aria-label="Delete [^"]+"><svg[^]*?<span>Delete<\/span><\/button>/)
  assert.equal((history.match(/class="activity-card(?: history-workout)?"/g) ?? []).length, 1)
  assert.equal((history.match(/<thead>/g) ?? []).length, 1)
  assert.match(history, /<th scope="col">Exercise<\/th><th scope="col">Sets<\/th><th scope="col">Kg<\/th><th scope="col">Reps<\/th>/)
  assert.match(history, /<th scope="rowgroup" rowSpan="2">Squat<\/th><td>3<\/td><td>60<\/td><td>8<\/td><\/tr><tr><td>1<\/td><td>65<\/td><td>5<\/td>/)
  assert.match(history, /<th scope="rowgroup" rowSpan="1">Bench Press<\/th><td>2<\/td><td>40<\/td><td>10<\/td>/)
  assert.doesNotMatch(history, /set groups/i)
})

test('session submission reads only surviving rows and clears incompatible old metrics in PATCH', () => {
  const { readWorkoutExercises, workoutRows } = require('../src/activities/activity-form.ts')
  const rows = workoutRows({ exercise: null, setGroups: null, exercises: [
    { exercise: 'SQUAT', setGroups: [{ setCount: 2, reps: 8, weightKg: 50 }] },
    { exercise: 'BENCH_PRESS', setGroups: [{ setCount: 1, reps: 10, weightKg: 40 }] },
  ] })
  const data = new FormData()
  for (const row of rows) { data.set(`setCount-${row.id}-0`, '2'); data.set(`reps-${row.id}-0`, '8'); data.set(`weightKg-${row.id}-0`, '40.5') }
  const exercises = readWorkoutExercises(data, [rows[1]], 'GYM')
  assert.deepEqual(exercises, [{ exercise: 'BENCH_PRESS', setGroups: [{ setCount: 2, reps: 8, weightKg: 40.5 }] }])
  const patch = toActivityPatch({ activityType: 'GYM', date: '2026-09-16', exercises }, running.date)
  for (const key of ['exercise', 'setGroups', 'steps', 'distanceKm', 'durationSeconds']) assert.equal(patch[key], null)
  assert.equal(patch.date, running.date)
  assert.throws(() => readWorkoutExercises(data, [], 'GYM'), /at least one/)
  assert.throws(() => readWorkoutExercises(data, [rows[0], rows[0]], 'GYM'), /same exercise/)
  assert.throws(() => readWorkoutExercises(data, [{ ...rows[0], exercise: '' }], 'GYM'), /Choose/)
  assert.throws(() => readWorkoutExercises(data, [{ ...rows[0], exercise: 'PUSH_UP' }], 'GYM'), /Choose/)
  const bodyweight = readWorkoutExercises(data, [{ ...rows[0], exercise: 'PUSH_UP' }], 'BODYWEIGHT')
  assert.equal(bodyweight[0].setGroups[0].weightKg, undefined)
})

test('exercise changes clear old set defaults, removal preserves other row identities, last row is protected', () => {
  const { WorkoutFields } = require('../src/activities/WorkoutFields.tsx')
  const { workoutRows } = require('../src/activities/activity-form.ts')
  let rows = workoutRows({ exercise: null, setGroups: null, exercises: [
    { exercise: 'SQUAT', setGroups: [{ setCount: 2, reps: 8, weightKg: 50 }] },
    { exercise: 'BENCH_PRESS', setGroups: [{ setCount: 1, reps: 10, weightKg: 40 }] },
  ] })
  const walk = node => React.isValidElement(node) ? [node, ...React.Children.toArray(node.props.children).flatMap(walk)] : []
  let allowDiscard = false
  const nodes = () => walk(WorkoutFields({ category: 'GYM', rows, setRows: update => { rows = update(rows) }, confirmReset: () => allowDiscard, addRow() {} }))
  const event = { target: { value: 'DEADLIFT' }, currentTarget: { closest: () => null } }
  nodes().find(node => node.type === 'select').props.onChange(event)
  nodes().find(node => node.props['aria-label'] === 'Remove exercise 1').props.onClick(event)
  assert.equal(rows.length, 2)
  assert.equal(rows[0].exercise, 'SQUAT')
  allowDiscard = true
  nodes().find(node => node.type === 'select').props.onChange(event)
  assert.deepEqual(rows[0].initialGroups, [])
  assert.deepEqual(rows[0].groupIds, [0])
  nodes().find(node => node.props['aria-label'] === 'Remove exercise 1').props.onClick(event)
  assert.equal(rows[0].id, 1)
  assert.equal(rows[0].exercise, 'BENCH_PRESS')
  assert.equal(nodes().find(node => node.props['aria-label'] === 'Remove exercise 1').props.disabled, true)
})

test('Profile links to concise guide with finalized tiers and weight conventions', () => {
  const guide = renderRoute('/guide', [])
  for (const heading of ['Workout Points', 'Recording Weight', 'PRs / low-rep sets', 'Cardio + intervals', 'Walking', 'XP / Challenges', 'Goals', 'Achievements', 'Leaderboard', 'Streaks']) assert.ok(guide.includes(heading), heading)
  for (const phrase of ['250 m', '500 m', '20 maximum per workout', '20 maximum per day', 'weight per dumbbell', 'total bar + plates', 'displayed resistance', 'intensity is not measured', 'total session distance + duration', 'even if it earns 0 workout points', 'Scoring rules do not decide whether an activity is valid']) assert.ok(guide.includes(phrase), phrase)
  assert.match(renderRoute('/profile', []), /href="\/guide"/)
  assert.doesNotMatch(renderRoute('/profile', []), /Each saved activity contributes 10 XP/)
})

function draftHarness(isEditing = false) {
  const { Module, createRequire } = require('node:module')
  const filename = require.resolve('../src/activities/useActivityDraft.ts')
  const isolated = new Module(filename)
  const realRequire = createRequire(filename)
  const effects = []
  let shouldBlock
  const blocker = { state: 'unblocked', proceed() { blocker.state = 'proceeding' }, reset() { blocker.state = 'unblocked' } }
  isolated.require = id => {
    if (id === 'react') return { useRef: current => ({ current }), useCallback: callback => callback, useEffect: effect => effects.push(effect) }
    if (id === 'react-router-dom') return { useBlocker: callback => { shouldBlock = callback; return blocker } }
    return realRequire(id)
  }
  require.extensions['.ts'](isolated, filename)
  return { ...isolated.exports.useActivityDraft(isEditing), shouldBlock, blocker, effects }
}

const fieldScope = (...fields) => ({ querySelectorAll: () => fields })

test('activity draft stays clean when unchanged, reverted or saved', () => {
  const draft = draftHarness()
  const field = { name: 'notes', value: 'Original' }
  draft.formRef(fieldScope(field))
  assert.equal(draft.shouldBlock(), false)
  field.value = 'Draft'
  assert.equal(draft.shouldBlock(), true)
  field.value = 'Original'
  assert.equal(draft.shouldBlock(), false)
  field.value = 'Saved edit'
  draft.markSaved()
  assert.equal(draft.shouldBlock(), false)
})

test('navigation can be cancelled or confirmed and field resets prompt only for changed input', t => {
  const draft = draftHarness()
  const metric = { name: 'distanceKm', value: '5' }
  draft.formRef(fieldScope(metric))
  const confirm = t.mock.fn(() => false)
  const listeners = new Map()
  globalThis.window = { confirm, addEventListener: (event, callback) => listeners.set(event, callback), removeEventListener: event => listeners.delete(event) }
  t.after(() => { delete globalThis.window })
  const [, installUnload] = draft.effects
  const cleanup = installUnload()
  const clean = { preventDefault: t.mock.fn() }
  listeners.get('beforeunload')(clean)
  assert.equal(clean.preventDefault.mock.callCount(), 0)
  assert.equal(draft.confirmReset(fieldScope(metric), 'Change exercise and clear the metrics you entered?'), true)
  assert.equal(draft.confirmReset(fieldScope({ name: 'setCount-1-0', value: '1' }), 'Remove this set group?'), true)
  assert.equal(confirm.mock.callCount(), 0)
  metric.value = '8'
  assert.equal(draft.confirmReset(fieldScope(metric), 'Change exercise and clear the metrics you entered?'), false)
  const dirty = { preventDefault: t.mock.fn() }
  listeners.get('beforeunload')(dirty)
  assert.equal(dirty.preventDefault.mock.callCount(), 1)
  draft.blocker.state = 'blocked'
  draft.effects[0]()
  assert.equal(draft.blocker.state, 'unblocked')
  assert.deepEqual(confirm.mock.calls.map(call => call.arguments[0]), [
    'Change exercise and clear the metrics you entered?',
    'Leave without saving this new activity?',
  ])
  confirm.mock.mockImplementation(() => true)
  draft.blocker.state = 'blocked'
  draft.effects[0]()
  assert.equal(draft.blocker.state, 'proceeding')
  assert.equal(draft.confirmReset(fieldScope(metric), 'Change exercise and clear the metrics you entered?'), true)
  cleanup()
  assert.equal(listeners.size, 0)
})


test('History groups by Singapore workout date, newest first, without a separate filter', () => {
  const activities = [
    { ...running, notes: 'Older run' },
    { ...running, id: 8, date: '2026-09-17T17:00:00Z', notes: 'Late run' },
    { ...running, id: 9, date: '2026-09-18', activityType: 'BODYWEIGHT', exercise: 'PUSH_UP',
      setGroups: [{ setCount: 2, reps: 10 }], notes: 'Push workout' },
    { ...running, id: 10, date: null, notes: 'Undated run' },
    { ...running, id: 11, date: '2026-09-18', notes: 'Same-day run' },
  ]
  const html = renderRoute('/activities', activities)
  assert.doesNotMatch(html, /<select/)
  assert.equal((html.match(/id="activity-date-RUNNING-2026-09-18"/g) ?? []).length, 1)
  assert.match(html, /<time dateTime="2026-09-18">18 Sep(?:t)? 2026<\/time>/)
  const order = ['id="activity-date-RUNNING-2026-09-18"', 'Same-day run', 'Late run', 'dateTime="2026-09-16"', 'Older run', 'Undated run']
  let previous = -1
  for (const text of order) {
    const index = html.indexOf(text)
    assert.ok(index > previous, text)
    previous = index
  }
  assert.match(html, /class="activity-card history-workout"/)
  assert.match(html, /1 exercise · Push Up/)
  assert.match(html, /<dl class="history-metrics">/)
  assert.match(renderRoute('/activities', []), /No activities yet/)
})

test('History renders independent closed category and cardio exercise sections', () => {
  const activities = [running,
    { ...running, id: 31, exercise: 'CYCLING', notes: 'Bike ride' },
    { ...running, id: 32, exercise: 'SWIMMING', notes: 'Pool session' },
    { ...running, id: 33, exercise: 'WALKING', notes: 'Evening walk' },
    { ...running, id: 34, exercise: null, notes: 'Legacy cardio' },
    { ...running, id: 35, activityType: null, exercise: null, notes: 'Legacy activity' },
  ]
  const html = renderRoute('/activities', activities)
  const headings = kind => [...html.matchAll(new RegExp(`<details class="history-${kind}" name="history-(?:category|cardio)"><summary>.*?<span class="history-section-title">([^<]+)</span><span class="history-session-count">([^<]+)</span></summary>`, 'g'))]
    .map(match => match.slice(1))
  assert.deepEqual(headings('section'), [['gym', '0 sessions'], ['bodyweight', '0 sessions'], ['cardio', '5 sessions'], ['Other activities', '1 session']])
  assert.deepEqual(headings('subsection'), [['running', '1 session'], ['cycling', '1 session'], ['swimming', '1 session'], ['walking', '1 session'], ['Other cardio', '1 session']])
  assert.match(html, /<span class="history-category-icon" aria-hidden="true"><svg class="outline-icon"/)
  assert.match(html, /<span class="history-section-title">cardio<\/span>[^]*?<\/summary><div class="history-subsections"><details class="history-subsection" name="history-cardio"><summary>/)
  assert.match(html, /<span class="history-section-title">walking<\/span>.*Evening walk/)
  assert.match(html, /<span class="history-section-title">Other cardio<\/span>.*Legacy cardio/)
  assert.match(html, /<span class="history-section-title">Other activities<\/span>.*Legacy activity/)
  assert.doesNotMatch(html, /<details[^>]*open=/)

})

test('History reveals the next ten sessions in only the selected group', () => {
  const { Module, createRequire } = require('node:module')
  const filename = require.resolve('../src/activities/ActivityHistory.tsx')
  const isolated = new Module(filename)
  const realRequire = createRequire(filename)
  let counts = {}
  const data = Array.from({ length: 23 }, (_, index) => ({
    ...running, id: index + 1, date: `2026-09-${String(index + 1).padStart(2, '0')}`,
    notes: `Run marker ${index + 1}.`,
  }))
  data.push(...data.map(activity => ({ ...activity, id: activity.id + 100, exercise: 'CYCLING', notes: `Ride marker ${activity.id}.` })))
  isolated.require = id => {
    if (id === 'react') return { useState: () => [counts, update => { counts = update(counts) }] }
    if (id === 'react-router-dom') return { useNavigate: () => () => {} }
    if (id === '@tanstack/react-query') return { useQueryClient: () => ({}), useMutation: () => ({}), useQuery: () => ({ data }) }
    return realRequire(id)
  }
  require.extensions['.tsx'](isolated, filename)
  const tree = () => isolated.exports.ActivityHistory()
  const walk = node => React.isValidElement(node) ? [node, ...React.Children.toArray(node.props.children).flatMap(walk)] : []
  const more = () => walk(tree()).find(node => node.props['aria-label'] === 'Show more running sessions')
  const text = () => renderToStaticMarkup(tree())
  const displayed = (html, label) => [...html.matchAll(new RegExp(`${label} marker (\\d+)\\.`, 'g'))].map(match => Number(match[1]))
  const newest = count => Array.from({ length: count }, (_, index) => 23 - index)
  assert.deepEqual(displayed(text(), 'Run'), newest(10))
  more().props.onClick()
  assert.deepEqual(displayed(text(), 'Run'), newest(20))
  assert.deepEqual(displayed(text(), 'Ride'), newest(10))
  more().props.onClick()
  assert.deepEqual(displayed(text(), 'Run'), newest(23))
  assert.equal(more(), undefined)
})

test('shared navigation has five outline links and Logout is in the header on every page', () => {
  const client = new QueryClient()
  const app = path => renderToStaticMarkup(React.createElement(QueryClientProvider, { client },
    React.createElement(MemoryRouter, { initialEntries: [path] }, React.createElement(App, { onLogout: async () => {} }))))
  try {
    const activities = app('/activities')
    const nav = activities.match(/<nav class="main-navigation"[^>]*>(.*?)<\/nav>/)[1]
    assert.deepEqual([...nav.matchAll(/href="([^"]+)"/g)].map(match => match[1]), ['/', '/activities', '/challenges', '/leaderboard', '/profile'])
    assert.equal((nav.match(/<svg class="outline-icon"/g) ?? []).length, 5)
    assert.match(nav, /aria-current="page"[^>]*href="\/activities"/)
    for (const html of [activities, app('/profile')]) {
      assert.match(html, /<header[^]*class="header-logout secondary-button">Logout<\/button>[^]*?<\/header>/)
      assert.equal((html.match(/>Logout<\/button>/g) ?? []).length, 1)
    }
  } finally { client.clear() }
})

test('Dashboard places Walking inside Cardio with the shared category icons', () => {
  const client = new QueryClient()
  client.setQueryData(['activities', 'summary'], {
    week: { startDate: '2026-09-14', endDate: '2026-09-20', timeZone: 'Asia/Singapore' },
    totalActivities: 2,
    categories: [
      { category: 'CARDIO', activityCount: 2, totals: { distanceKm: 5, durationSeconds: 600, steps: 5000 }, exercises: [{ exercise: 'WALKING', activityCount: 1 }, { exercise: 'RUNNING', activityCount: 1 }] },
      { category: 'GYM', activityCount: 0, exercises: [] },
      { category: 'BODYWEIGHT', activityCount: 0, exercises: [] },
    ],
  })
  try {
    const html = renderToStaticMarkup(React.createElement(QueryClientProvider, { client },
      React.createElement(MemoryRouter, null, React.createElement(App))))
    const categories = [...html.matchAll(/class="dashboard-category"><h3><span class="activity-kind-icon" aria-hidden="true"><svg[^]*?<\/svg><\/span>([^<]+)/g)]
    assert.deepEqual(categories.map(match => match[1]), ['gym', 'bodyweight', 'cardio'])
    assert.match(html, /Total distance<\/dt><dd>5\.00 km<\/dd>/)
    assert.match(html, /Cardio exercises.*<dt>running<\/dt>.*<dt>walking<\/dt>/)
    assert.match(html, /class="dashboard-week">14\s*[–-]\s*20 Sep(?:t)? 2026<\/p>/)
    assert.doesNotMatch(html, /Asia\/Singapore/)
    assert.match(html, /class="text-action"[^>]*>View More<\/button>/)
  } finally { client.clear() }
})

test('Cancel uses distinct add and edit prompts and confirm permits navigation without a second prompt', t => {
  const confirm = t.mock.fn(() => false)
  globalThis.window = { confirm }
  t.after(() => { delete globalThis.window })
  for (const [isEditing, copy] of [[false, 'Discard this new activity?'], [true, 'Discard your changes to this activity?']]) {
    const draft = draftHarness(isEditing)
    const notes = { name: 'notes', value: '' }
    draft.formRef(fieldScope(notes))
    notes.value = 'Unsaved'
    confirm.mock.mockImplementation(() => false)
    assert.equal(draft.confirmCancel(), false)
    assert.equal(draft.shouldBlock(), true)
    assert.equal(confirm.mock.calls.at(-1).arguments[0], copy)
    confirm.mock.mockImplementation(() => true)
    assert.equal(draft.confirmCancel(), true)
    assert.equal(draft.shouldBlock(), false)
  }
})
