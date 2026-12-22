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


const { ActivityStreaks } = require('../src/activities/ActivityStreaks.tsx')
const { getActivityStreaks, streaksQueryKey } = require('../src/activities/activities.api.ts')
const response = { currentStreak: 2, longestStreak: 5 }
function render(data, error) {
  const client = new QueryClient({ defaultOptions: { queries: { retryOnMount: false, refetchOnMount: false } } })
  if (data) client.setQueryData(streaksQueryKey, data)
  if (error) client.getQueryCache().build(client, { queryKey: streaksQueryKey }).setState({ status: 'error', fetchStatus: 'idle', error })
  try { return renderToStaticMarkup(React.createElement(QueryClientProvider, { client }, React.createElement(ActivityStreaks))) }
  finally { client.clear() }
}
test('renders current and longest streaks, zero and singular states', () => {
  const html = render(response)
  for (const text of ['Current Streak', 'Longest Streak', '2 days', '5 days']) assert.ok(html.includes(text))
  assert.match(render({ currentStreak: 0, longestStreak: 0 }), /start your first streak/)
  assert.match(render({ currentStreak: 1, longestStreak: 1 }), /1 day</)
  assert.doesNotMatch(render({ currentStreak: 0, longestStreak: 5 }), /start your first streak/)
})
test('shows loading and retryable errors without stale values', () => {
  assert.match(render(), /Loading streaks/)
  const html = render(response, new Error('Offline'))
  assert.match(html, /role="alert"/)
  assert.match(html, /Try again/)
  assert.doesNotMatch(html, /5 days/)
})
test('Axios fetches streaks with cancellation and timeout', async () => {
  const adapter = axios.defaults.adapter
  const controller = new AbortController()
  axios.defaults.adapter = async config => {
    assert.equal(config.url, '/api/activities/streaks')
    assert.equal(config.signal, controller.signal)
    assert.equal(config.timeout, 10000)
    return { data: response, status: 200, statusText: 'OK', headers: {}, config }
  }
  try { assert.deepEqual(await getActivityStreaks(controller.signal), response) }
  finally { axios.defaults.adapter = adapter }
})
test('activity invalidation refreshes mounted streaks and marks unmounted streaks stale', async () => {
  const client = new QueryClient()
  let reads = 0
  const options = { queryKey: streaksQueryKey, staleTime: Infinity, queryFn: async () => { reads++; return response } }
  const observer = new QueryObserver(client, options)
  const unsubscribe = observer.subscribe(() => {})
  try {
    await client.fetchQuery(options)
    await client.invalidateQueries({ queryKey: ['activities'] })
    assert.equal(reads, 2)
    unsubscribe()
    await client.invalidateQueries({ queryKey: ['activities'] })
    assert.equal(client.getQueryState(streaksQueryKey).isInvalidated, true)
  } finally { unsubscribe(); client.clear() }
})
