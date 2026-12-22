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
const { MemoryRouter } = require('react-router-dom')
const { QueryClient, QueryClientProvider, QueryObserver } = require('@tanstack/react-query')
const axios = require('axios')
const App = require('../src/App.tsx').default
const { Recommendation } = require('../src/recommendations/Recommendation.tsx')
const { getRecommendation, recommendationQueryKey } = require('../src/recommendations/recommendations.api.ts')
const week = { startDate: '2026-09-21', endDate: '2026-09-27', timeZone: 'Asia/Singapore' }
const response = { week, recommendation: { key: 'cardio_running_distance_distance_behind', title: 'Plan an easy running session',
  message: 'Build distance at a comfortable pace.', exercise: 'RUNNING', focus: 'DISTANCE', category: 'CARDIO', goalId: 1, priority: 70 } }

function renderRecommendation(data, error) {
  const client = new QueryClient({ defaultOptions: { queries: { retryOnMount: false, refetchOnMount: false } } })
  if (data) client.setQueryData(recommendationQueryKey, data)
  if (error) client.getQueryCache().build(client, { queryKey: recommendationQueryKey }).setState({ status: 'error', fetchStatus: 'idle', error })
  try {
    return renderToStaticMarkup(React.createElement(QueryClientProvider, { client }, React.createElement(Recommendation)))
  } finally { client.clear() }
}

test('renders backend title, message and exercise/focus context', () => {
  const html = renderRecommendation(response)
  assert.match(html, /Plan an easy running session/)
  assert.match(html, /Build distance at a comfortable pace\./)
  assert.match(html, />running<\/span>/)
  assert.match(html, />Distance<\/span>/)
  const general = renderRecommendation({ week, recommendation: { ...response.recommendation, exercise: null, focus: 'CONSISTENCY', category: 'GENERAL' } })
  assert.match(general, /Activity target/)
  assert.match(general, /Consistency/)
})

test('loading, empty and error states are distinct; errors do not display stale advice', () => {
  assert.match(renderRecommendation(), /role="status"[^>]*>Loading recommendation/)
  assert.match(renderRecommendation({ week, recommendation: null }), /No recommendation right now/)
  const html = renderRecommendation(response, new Error('Offline'))
  assert.match(html, /role="alert"/)
  assert.match(html, /Could not load your recommendation/)
  assert.match(html, /Try again/)
  assert.doesNotMatch(html, /Plan an easy running session|No recommendation right now/)
})

test('Axios uses the existing endpoint with cancellation and a timeout', async () => {
  const adapter = axios.defaults.adapter
  const controller = new AbortController()
  axios.defaults.adapter = async config => {
    assert.equal(config.method, 'get')
    assert.equal(config.url, '/api/recommendations')
    assert.equal(config.signal, controller.signal)
    assert.equal(config.timeout, 10000)
    return { data: response, status: 200, statusText: 'OK', headers: {}, config }
  }
  try { assert.deepEqual(await getRecommendation(controller.signal), response) }
  finally { axios.defaults.adapter = adapter }
})

test('existing activity and goal invalidations each refetch active recommendations', async () => {
  const client = new QueryClient()
  let reads = 0
  const options = { queryKey: recommendationQueryKey, staleTime: Infinity, queryFn: async () => ({ ...response, read: ++reads }) }
  const observer = new QueryObserver(client, options)
  const unsubscribe = observer.subscribe(() => {})
  try {
    await client.fetchQuery(options)
    assert.equal(reads, 1)
    await client.invalidateQueries({ queryKey: ['activities'] })
    assert.equal(reads, 2)
    await client.invalidateQueries({ queryKey: ['activities', 'goals'] })
    assert.equal(reads, 3)
    unsubscribe()
    await client.invalidateQueries({ queryKey: ['activities'] })
    assert.equal(client.getQueryState(recommendationQueryKey).isInvalidated, true)
  } finally { unsubscribe(); client.clear() }
})

test('Dashboard orders summary and goals, categories, then achievements and recommendation', () => {
  const client = new QueryClient()
  client.setQueryData(['activities', 'summary'], { week, totalActivities: 0,
    categories: ['CARDIO', 'BODYWEIGHT', 'GYM'].map(category => ({ category, activityCount: 0, exercises: [] })) })
  client.setQueryData(['activities', 'goals'], [])
  client.setQueryData(recommendationQueryKey, { week, recommendation: null })
  try {
    const html = renderToStaticMarkup(React.createElement(QueryClientProvider, { client },
      React.createElement(MemoryRouter, { initialEntries: ['/'] }, React.createElement(App))))
    const positions = ['Activities This Week', 'id="goals-title"', 'dashboard-categories', 'id="achievements-title"', 'id="recommendation-title"'].map(text => html.indexOf(text))
    assert.ok(positions.every(position => position >= 0))
    assert.deepEqual(positions, [...positions].sort((a, b) => a - b))
    assert.equal((html.match(/aria-expanded="false"/g) ?? []).length, 3)
    assert.equal((html.match(/hidden=""/g) ?? []).length, 3)
    assert.match(html, /No activities this week/)
    assert.match(html, /class="dashboard-top-row"/)
    assert.match(html, /class="dashboard-secondary"/)
    assert.doesNotMatch(html, /<details[^>]*open/)
  } finally { client.clear() }
})
