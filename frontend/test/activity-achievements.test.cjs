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
const { MemoryRouter, createMemoryRouter } = require('react-router-dom')

const { ActivityAchievements, AchievementsPage } = require('../src/activities/ActivityAchievements.tsx')
const { achievementsQueryKey, getActivityAchievements } = require('../src/activities/activities.api.ts')
const milestone = (threshold, unlocked = false) => ({ key: `count_${threshold}`, category: 'GENERAL', exercise: null, threshold, unit: 'activities', currentValue: 5, target: threshold, unlocked })
const response = { achievements: [milestone(1, true), milestone(5, true), milestone(10), milestone(20)] }
function render(data, error, path) {
  const client = new QueryClient({ defaultOptions: { queries: { retryOnMount: false, refetchOnMount: false } } })
  if (data) client.setQueryData(achievementsQueryKey, data)
  if (error) client.getQueryCache().build(client, { queryKey: achievementsQueryKey }).setState({ status: 'error', fetchStatus: 'idle', error })
  try { return renderToStaticMarkup(React.createElement(QueryClientProvider, { client }, React.createElement(MemoryRouter, { initialEntries: [path ?? '/'] }, React.createElement(path ? AchievementsPage : ActivityAchievements)))) }
  finally { client.clear() }
}
test('Dashboard shows collection progress and at most three unlocked highlights, without a catalogue', () => {
  const html = render(response)
  assert.match(html, /2 \/ 4 unlocked/)
  assert.match(html, /50% complete/)
  assert.match(html, /value="50"/)
  assert.match(html, /href="\/achievements"/)
  assert.match(html, /Unlocked highlights/)
  assert.doesNotMatch(html, /10 activities|20 activities|Next milestones|<details|XP/)
  const preview = render({ achievements: [1, 5, 10, 20].map(value => milestone(value, true)) })
  assert.doesNotMatch(preview, /20 activities/)
})
test('collection filters display backend unlock states, milestone requirements and overall totals', () => {
  const data = { achievements: [...response.achievements,
    { ...milestone(5), key: 'run', category: 'CARDIO', exercise: 'RUNNING', unit: 'km', currentValue: 0, target: 1 },
    { ...milestone(25), key: 'push', category: 'BODYWEIGHT', exercise: 'PUSH_UP', unit: 'reps', currentValue: 20, target: 25 },
    { ...milestone(40, true), key: 'gym', category: 'GYM', exercise: 'SQUAT', unit: 'kg' },
  ] }
  const all = render(data, undefined, '/achievements')
  assert.match(all, /3 \/ 7 unlocked/)
  assert.match(all, /43% complete/)
  assert.match(all, /Complete exactly 5\.00 km/)
  assert.match(all, /25 reps in one session/)
  assert.match(all, /40 kg or heavier/)
  assert.match(all, /is-unlocked/)
  assert.match(all, /is-locked/)
  assert.doesNotMatch(all, /XP/)
  for (const [filter, present, absent] of [['CARDIO', 'First 5.00 km completion', '25 reps in one session'], ['BODYWEIGHT', '25 reps in one session', 'First 5.00 km completion'], ['GYM', '40 kg or heavier', 'First 5.00 km completion']]) {
    const html = render(data, undefined, `/achievements?category=${filter}`)
    assert.ok(html.includes(present))
    assert.ok(!html.includes(absent))
    assert.match(html, /3 \/ 7 unlocked/)
    assert.doesNotMatch(html, /Log 20 activities/)
  }
  assert.match(render(data, undefined, '/achievements?category=invalid'), /Log 20 activities/)
})
test('handles loading, errors, no unlocks, and fully unlocked history', () => {
  assert.match(render(), /Loading achievements/)
  assert.match(render(undefined, new Error('Offline')), /Try again/)
  assert.doesNotMatch(render(response, new Error('Offline')), /Next milestones/)
  assert.match(render({ achievements: [milestone(1)] }), /No achievements unlocked yet/)
  assert.match(render({ achievements: [milestone(1, true)] }), /All milestones unlocked/)
  assert.match(render({ achievements: [] }, undefined, '/achievements'), /0% complete/)
  assert.match(render({ achievements: [] }, undefined, '/achievements'), /No achievements available/)
  assert.match(render({ achievements: [milestone(1)] }), /0 \/ 1 unlocked/)
})
test('Axios fetches achievements with cancellation and timeout', async () => {
  const adapter = axios.defaults.adapter
  const controller = new AbortController()
  axios.defaults.adapter = async config => {
    assert.equal(config.url, '/api/activities/achievements')
    assert.equal(config.signal, controller.signal)
    assert.equal(config.timeout, 10000)
    return { data: response, status: 200, statusText: 'OK', headers: {}, config }
  }
  try { assert.deepEqual(await getActivityAchievements(controller.signal), response) }
  finally { axios.defaults.adapter = adapter }
})
test('activity invalidation refetches mounted achievements and marks unmounted data stale', async () => {
  const client = new QueryClient()
  let reads = 0
  const options = { queryKey: achievementsQueryKey, staleTime: Infinity, queryFn: async () => { reads++; return response } }
  const observer = new QueryObserver(client, options)
  const unsubscribe = observer.subscribe(() => {})
  try {
    await client.fetchQuery(options)
    await client.invalidateQueries({ queryKey: ['activities'] })
    assert.equal(reads, 2)
    unsubscribe()
    await client.invalidateQueries({ queryKey: ['activities'] })
    assert.equal(client.getQueryState(achievementsQueryKey).isInvalidated, true)
  } finally { unsubscribe(); client.clear() }
})


test('Achievements links to Dashboard even when opened directly or still loading', () => {
  assert.match(render(undefined, undefined, '/achievements'), /href="\/"[^>]*>← Back to Dashboard<\/a>/)
  assert.doesNotMatch(render(response), /Back to Dashboard/)
})

test('filter history replaces the current Achievements entry so Back returns to Dashboard', async () => {
  const router = createMemoryRouter([{ path: '*' }])
  const links = []
  const { Module, createRequire } = require('node:module')
  const filename = require.resolve('../src/activities/ActivityAchievements.tsx')
  const isolated = new Module(filename)
  const realRequire = createRequire(filename)
  isolated.require = id => id === 'react-router-dom' ? {
    ...realRequire(id), Link: props => { links.push(props); return React.createElement('a', { href: props.to }, props.children) },
  } : realRequire(id)
  require.extensions['.tsx'](isolated, filename)
  const { ActivityAchievements: Collection } = isolated.exports
  const client = new QueryClient()
  client.setQueryData(achievementsQueryKey, response)
  try {
    renderToStaticMarkup(React.createElement(QueryClientProvider, { client },
      React.createElement(MemoryRouter, null, React.createElement(Collection))))
    const viewAll = links.find(link => link.to === '/achievements')
    assert.ok(viewAll)
    await router.navigate(viewAll.to, { replace: viewAll.replace })
    links.length = 0
    renderToStaticMarkup(React.createElement(QueryClientProvider, { client },
      React.createElement(MemoryRouter, null, React.createElement(Collection, { collection: true }))))
    const cardio = links.find(link => link.to === '/achievements?category=CARDIO')
    assert.ok(cardio)
    await router.navigate(cardio.to, { replace: cardio.replace })
    assert.equal(router.state.location.search, '?category=CARDIO')
    await router.navigate(-1)
    assert.equal(router.state.location.pathname, '/')
  } finally { router.dispose(); client.clear() }
})


test('activity milestones and exact-distance progress use the correct singular labels', () => {
  assert.match(render(response), /1 activity<\/li>/)
  assert.match(render(response), /class="text-action achievement-view-all"[^>]*>View All/)
  const data = { achievements: [...response.achievements,
    { ...milestone(5), key: 'run-label', category: 'CARDIO', exercise: 'RUNNING', unit: 'km', currentValue: 0, target: 1 },
  ] }
  const html = render(data, undefined, '/achievements')
  assert.match(html, /Log 1 activity\./)
  assert.match(html, /Log 5 activities\./)
  assert.match(html, /0 \/ 1 exact-distance completion<\/p>/)
  assert.doesNotMatch(html, /\b1 activities/)
})
