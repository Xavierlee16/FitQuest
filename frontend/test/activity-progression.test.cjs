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

const { ActivityProgression } = require('../src/activities/ActivityProgression.tsx')
const { getActivityProgression, progressionQueryKey } = require('../src/activities/activities.api.ts')
const response = { totalXp: 140, challengeXp: 100, activityXp: 40, currentLevel: 2, xpIntoLevel: 40, xpNeededForNextLevel: 60 }
function render(data, error) {
  const client = new QueryClient({ defaultOptions: { queries: { retryOnMount: false, refetchOnMount: false } } })
  if (data) client.setQueryData(progressionQueryKey, data)
  if (error) client.getQueryCache().build(client, { queryKey: progressionQueryKey }).setState({ status: 'error', fetchStatus: 'idle', error })
  try { return renderToStaticMarkup(React.createElement(QueryClientProvider, { client }, React.createElement(ActivityProgression))) }
  finally { client.clear() }
}
test('renders server progression, accessible bar, and level-one empty state', () => {
  const html = render(response)
  for (const text of ['Level 2', '140 total XP', '60 XP to next level', 'max="100" value="40"']) assert.ok(html.includes(text), text)
  assert.match(html, /aria-label="XP progress toward next level"/)
  const empty = render({ totalXp: 0, challengeXp: 0, activityXp: 0, currentLevel: 1, xpIntoLevel: 0, xpNeededForNextLevel: 100 })
  assert.match(empty, /Level 1/)
  assert.match(empty, /Reach a workout or walking threshold/)
  assert.match(empty, /max="100" value="0"/)
})
test('shows loading and retryable errors without presenting stale XP', () => {
  assert.match(render(), /Loading progression/)
  const html = render(response, new Error('Offline'))
  assert.match(html, /role="alert"/)
  assert.match(html, /Try again/)
  assert.doesNotMatch(html, /140 total XP/)
})
test('Axios reads progression with cancellation and timeout', async () => {
  const adapter = axios.defaults.adapter
  const controller = new AbortController()
  axios.defaults.adapter = async config => {
    assert.equal(config.method, 'get')
    assert.equal(config.url, '/api/activities/progression')
    assert.equal(config.signal, controller.signal)
    assert.equal(config.timeout, 10000)
    return { data: response, status: 200, statusText: 'OK', headers: {}, config }
  }
  try { assert.deepEqual(await getActivityProgression(controller.signal), response) }
  finally { axios.defaults.adapter = adapter }
})
test('activity invalidation refreshes active progression and marks unmounted progression stale', async () => {
  const client = new QueryClient()
  let reads = 0
  const options = { queryKey: progressionQueryKey, staleTime: Infinity, queryFn: async () => ({ ...response, totalXp: ++reads * 10 }) }
  const observer = new QueryObserver(client, options)
  const unsubscribe = observer.subscribe(() => {})
  try {
    await client.fetchQuery(options)
    for (const expected of [2, 3, 4]) {
      await client.invalidateQueries({ queryKey: ['activities'] })
      assert.equal(reads, expected)
      assert.equal(client.getQueryData(progressionQueryKey).totalXp, expected * 10)
    }
    unsubscribe()
    await client.invalidateQueries({ queryKey: ['activities'] })
    assert.equal(client.getQueryState(progressionQueryKey).isInvalidated, true)
  } finally { unsubscribe(); client.clear() }
})


test('renders the server XP breakdown and explains current Challenge XP', () => {
  const html = render(response)
  assert.match(html, /Activity XP<\/dt><dd>40<\/dd>/)
  assert.match(html, /Challenge XP<\/dt><dd>100<\/dd>/)
  assert.match(html, /workout tiers/)
  assert.match(html, /currently completed joined challenge contributes 50 XP/)
  assert.match(html, /Editing or deleting activities can reduce Activity and Challenge XP/)
  assert.doesNotMatch(html, /20 XP|Goal XP|Achievement XP/)
  const deleted = render({ ...response, activityXp: 0, totalXp: 0, challengeXp: 0, currentLevel: 1, xpIntoLevel: 0, xpNeededForNextLevel: 100 })
  assert.match(deleted, /0 total XP/)
  assert.doesNotMatch(deleted, /Achievement XP/)
  assert.match(deleted, /Activity XP<\/dt><dd>0<\/dd>/)
})

test('Profile includes completed Challenge XP in the server-provided breakdown', () => {
  const html = render({ ...response, challengeXp: 150, totalXp: 190, xpIntoLevel: 90, xpNeededForNextLevel: 10 })
  assert.match(html, /Challenge XP<\/dt><dd>150<\/dd>/)
  assert.match(html, /190 total XP/)
  assert.match(html, /Editing or deleting activities can reduce Activity and Challenge XP/)
})
