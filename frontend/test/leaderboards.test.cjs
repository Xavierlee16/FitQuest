const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { Module, createRequire } = require('node:module')
const { test } = require('node:test')
const ts = require('typescript')
const compilerOptions = { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true }
for (const extension of ['.ts', '.tsx']) require.extensions[extension] = (module, filename) => module._compile(ts.transpileModule(readFileSync(filename, 'utf8'), { compilerOptions }).outputText, filename)
require.extensions['.css'] = () => {}
const React = require('react')
const { renderToStaticMarkup } = require('react-dom/server')
const { QueryClient } = require('@tanstack/react-query')
const axios = require('axios')
const api = require('../src/leaderboards/leaderboards.api.ts')
const self = { id: 22, username: 'runner', rank: 22, score: 0, isCurrentUser: true }
const data = { week: { startDate: '2026-09-21', endDate: '2026-09-27', timeZone: 'Asia/Singapore' }, totalUsers: 22, entries: [{ id: 1, username: 'first', rank: 1, score: 70, isCurrentUser: false }], currentUser: self, cutoffScore: 10 }
function ui(result) {
  const filename = require.resolve('../src/leaderboards/Leaderboard.tsx'), original = createRequire(filename), module = new Module(filename)
  const state = ['global', '']; let cursor = 0
  const reads = []
  module.filename = filename
  module.require = id => id === 'react' ? { ...React, useState: () => { const index = cursor++; return [state[index], value => { state[index] = value }] } } : id === '@tanstack/react-query' ? { useQuery: options => { reads.push(options); return options.queryKey[1] === 'leaderboard-weeks' ? { data: { finalizedWeeks: ['2026-09-21'] }, refetch() {} } : { refetch() {}, ...result } } } : original(id)
  module._compile(ts.transpileModule(readFileSync(filename, 'utf8'), { compilerOptions }).outputText, filename)
  const tree = () => { cursor = 0; return module.exports.Leaderboard() }
  const walk = node => React.isValidElement(node) ? [node, ...React.Children.toArray(node.props.children).flatMap(walk)] : []
  return { html: () => renderToStaticMarkup(tree()), reads, selectWeek: value => walk(tree()).find(node => node.type === 'select').props.onChange({ target: { value } }), click: label => walk(tree()).find(node => node.type === 'button' && node.props.children === label).props.onClick() }
}
test('top20 cutoff and separate self card use server ranking; tabs choose distinct queries', () => {
  const app = ui({ data })
  assert.match(app.html(), /Your ranking/)
  assert.match(app.html(), /Score above 10 points to break into the Top 20\./)
  assert.deepEqual(app.reads.at(-1).queryKey, ['activities', 'leaderboards', 'global', 'current'])
  app.click('Friends')
  assert.match(app.html(), /aria-pressed="true">Friends/)
  assert.deepEqual(app.reads.at(-1).queryKey, ['activities', 'leaderboards', 'friends', 'current'])
  assert.equal(app.reads.at(-1).refetchInterval, 60_000)
  assert.doesNotMatch(app.html(), /10-step|threshold/)
})
test('highlights self inside list and handles no-friends, zero-score, loading and failed states', () => {
  const entry = { ...self, rank: 1 }
  const app = ui({ data: { ...data, totalUsers: 1, entries: [entry], currentUser: entry, cutoffScore: null } })
  app.click('Friends')
  assert.match(app.html(), /leaderboard-self/)
  assert.match(app.html(), /No mutual follows yet/)
  assert.match(app.html(), /No points yet this week/)
  assert.doesNotMatch(app.html(), /Your ranking|Score above/)
  assert.match(ui({ isPending: true }).html(), /Loading leaderboard/)
  const failed = ui({ data, isError: true }).html()
  assert.match(failed, /Could not load leaderboard/)
  assert.doesNotMatch(failed, /Your ranking|<strong>first/)
})
test('zero cutoff is displayed, not treated as absent', () => {
  assert.match(ui({ data: { ...data, cutoffScore: 0 } }).html(), /Score above 0 points/)
})
test('Axios sends scope and abort signal only; activity invalidation covers both boards', async () => {
  const original = axios.defaults.adapter, requests = [], signal = new AbortController().signal
  axios.defaults.adapter = async config => { requests.push(config); return { data, status: 200, statusText: 'OK', config, headers: {} } }
  try {
    assert.deepEqual(await api.getLeaderboard('friends', signal), data)
    assert.equal(requests[0].url, '/api/leaderboards')
    assert.deepEqual(requests[0].params, { scope: 'friends' })
    assert.equal(requests[0].signal, signal)
  } finally { axios.defaults.adapter = original }
  const client = new QueryClient()
  try {
    for (const scope of ['global', 'friends']) client.setQueryData([...api.leaderboardsQueryKey, scope], data)
    await client.invalidateQueries({ queryKey: ['activities'] })
    for (const scope of ['global', 'friends']) assert.equal(client.getQueryState([...api.leaderboardsQueryKey, scope]).isInvalidated, true)
  } finally { client.clear() }
})

test('historical selector scopes queries and shows immutable cutoff and unranked states', () => {
  const app = ui({ data: { ...data, finalized: true } })
  app.selectWeek('2026-09-21')
  assert.match(app.html(), /Finalized/)
  assert.deepEqual(app.reads.at(-1).queryKey, ['activities', 'leaderboards', 'global', '2026-09-21'])
  assert.match(app.html(), /Top 20 cutoff: 10 points\./)
  assert.doesNotMatch(app.html(), /Score above/)
  app.click('Friends')
  assert.match(app.html(), /aria-pressed="true">Friends/)
  assert.deepEqual(app.reads.at(-1).queryKey, ['activities', 'leaderboards', 'friends', '2026-09-21'])
  assert.match(ui({ data: { ...data, finalized: true, currentUser: null } }).html(), /You were not ranked/)
})
test('Axios historical requests include only scope/week and weeks endpoint is reused', async () => {
  const original = axios.defaults.adapter, requests = []
  axios.defaults.adapter = async config => { requests.push(config); return { data, status: 200, statusText: 'OK', config, headers: {} } }
  try {
    await api.getLeaderboard('friends', undefined, '2026-09-21')
    await api.getLeaderboardWeeks()
    assert.deepEqual(requests[0].params, { scope: 'friends', week: '2026-09-21' })
    assert.equal(requests[1].url, '/api/leaderboards/weeks')
  } finally { axios.defaults.adapter = original }
})

test('one week selector keeps current and historical choices without explanatory sections', () => {
  const current = ui({ data }).html()
  assert.equal((current.match(/<select/g) ?? []).length, 1)
  assert.match(current, /<option value=""[^>]*>Current Week<\/option>/)
  assert.match(current, /Week of 2026-09-21/)
  assert.doesNotMatch(current, /Live|Finalized|Previous Weeks|permanently frozen|Asia\/Singapore|Weekly Workout Points/)
  const historical = ui({ data: { ...data, finalized: true } }).html()
  assert.equal((historical.match(/Finalized/g) ?? []).length, 1)
  assert.match(historical, /class="muted"> · Finalized/)
  const guide = readFileSync(require.resolve('../src/guide/UserGuide.tsx'), 'utf8')
  for (const text of ['Asia/Singapore', '50 per completed joined challenge', 'server-recorded logging week', 'mutual follows', 'latest time', 'never finalized rankings']) assert.ok(guide.includes(text), text)
})
