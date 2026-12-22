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
const { QueryClient, QueryObserver } = require('@tanstack/react-query')
const axios = require('axios')
const api = require('../src/social/social.api.ts')
const data = [
  { id: 2, username: 'friend', isFollowing: true, followsYou: true, isFriend: true },
  { id: 3, username: 'outgoing', isFollowing: true, followsYou: false, isFriend: false },
  { id: 4, username: 'incoming', isFollowing: false, followsYou: true, isFriend: false },
  { id: 5, username: 'stranger', isFollowing: false, followsYou: false, isFriend: false },
]
function ui({ initialView = 'Find people', results = data, pending = false, error = false, mutationPending = false } = {}) {
  const filename = require.resolve('../src/social/Connections.tsx'), original = createRequire(filename), module = new Module(filename)
  const state = [initialView, '', '']
  const changes = [], invalidations = [], reads = []
  let cursor = 0, mutation
  module.filename = filename
  module.require = id => id === 'react' ? { ...React, useState() { const i = cursor++; return [state[i], value => { state[i] = value }] } } : id === '@tanstack/react-query' ? {
    useQueryClient: () => ({ invalidateQueries: async options => { invalidations.push(options) } }),
    useQuery: options => { reads.push(options); return { data: results, isPending: pending, isError: error, refetch: async () => {} } },
    useMutation: options => { mutation = options; return { isPending: mutationPending, variables: { id: 2 }, mutate: value => changes.push(value), reset() {} } },
  } : original(id)
  module._compile(ts.transpileModule(readFileSync(filename, 'utf8'), { compilerOptions }).outputText, filename)
  const tree = () => { cursor = 0; return module.exports.Connections() }
  const walk = node => React.isValidElement(node) ? [node, ...React.Children.toArray(node.props.children).flatMap(walk)] : []
  return { changes, invalidations, reads, html: () => renderToStaticMarkup(tree()),
    click: label => walk(tree()).find(node => node.type === 'button' && (node.props['aria-label'] === label || node.props.children === label)).props.onClick(),
    search: text => { walk(tree()).find(node => node.type === 'input').props.onChange({ target: { value: text } }); walk(tree()).find(node => node.type === 'form').props.onSubmit({ preventDefault() {} }) },
    success: () => mutation.onSuccess(),
  }
}

test('initial discovery waits for submitted search, normalizes it and renders server relationship labels', () => {
  const app = ui()
  assert.doesNotMatch(app.html(), /stranger|Loading people/)
  assert.equal(app.reads[0].enabled, false)
  app.search('  BOB_  ')
  assert.match(app.html(), /Results for “bob_”/)
  assert.match(app.html(), /Friends · You follow each other/)
  assert.match(app.html(), /Follow back/)
  assert.match(app.html(), /aria-label="Follow stranger"/)
  const lastSearch = app.reads.at(-2)
  assert.deepEqual(lastSearch.queryKey, ['social', 'search', 'bob_'])
  assert.equal(lastSearch.enabled, true)
})
test('following/follower/friend views use only backend relationship flags and show empty/error/loading states', () => {
  const app = ui({ initialView: 'Friends' })
  assert.match(app.html(), /friend/)
  assert.doesNotMatch(app.html(), /outgoing|incoming|stranger/)
  app.click('Following'); assert.match(app.html(), /outgoing/); assert.doesNotMatch(app.html(), /incoming|stranger/)
  app.click('Followers'); assert.match(app.html(), /incoming/); assert.doesNotMatch(app.html(), /outgoing|stranger/)
  assert.match(ui({ initialView: 'Friends', results: [] }).html(), /No mutual follows yet/)
  assert.match(ui({ initialView: 'Following', results: [] }).html(), /not following anyone/)
  assert.match(ui({ initialView: 'Followers', pending: true, results: undefined }).html(), /Loading people/)
  const failed = ui({ initialView: 'Friends', error: true }).html()
  assert.match(failed, /Could not load people/); assert.doesNotMatch(failed, /You follow each other/)
})
test('follow and unfollow send target/action only and refresh all relationship queries on success', async () => {
  const app = ui({ initialView: 'Followers' })
  app.click('Follow incoming'); app.click('Unfollow friend')
  assert.deepEqual(app.changes, [{ id: 4, follow: true }, { id: 2, follow: false }])
  await app.success()
  assert.deepEqual(app.invalidations, [{ queryKey: ['social'] }, { queryKey: ['activities', 'leaderboards'] }])
  const pending = ui({ initialView: 'Friends', mutationPending: true }).html()
  assert.match(pending, /aria-label="Unfollow friend" disabled=""/)
  assert.match(pending, /Updating…/)
})
test('Axios uses authenticated shared transport, safe search params and no actor payload', async () => {
  const original = axios.defaults.adapter, requests = [], signal = new AbortController().signal
  axios.defaults.adapter = async config => { requests.push(config); return { data, status: 200, statusText: 'OK', config, headers: {} } }
  try {
    await api.searchPeople('bob_', signal); await api.getConnections(signal)
    await api.setFollowing({ id: 2, follow: true }); await api.setFollowing({ id: 2, follow: false })
    assert.equal(requests[0].url, '/api/users/search'); assert.deepEqual(requests[0].params, { q: 'bob_' })
    assert.equal(requests[1].url, '/api/follows'); assert.equal(requests[0].signal, signal); assert.equal(requests[1].signal, signal)
    assert.equal(requests[2].url, '/api/users/2/follow'); assert.equal(requests[2].method, 'post'); assert.deepEqual(JSON.parse(requests[2].data), {})
    assert.equal(requests[3].method, 'delete'); assert.equal(requests[3].data, undefined)
  } finally { axios.defaults.adapter = original }
})
test('social invalidation updates active connections and stales cached searches without invalidating fitness data', async () => {
  const client = new QueryClient()
  let reads = 0
  const options = { queryKey: api.connectionsQueryKey, staleTime: Infinity, queryFn: async () => { reads++; return data } }
  const observer = new QueryObserver(client, options), unsubscribe = observer.subscribe(() => {})
  try {
    await client.fetchQuery(options)
    client.setQueryData(api.peopleQueryKey('bo'), data); client.setQueryData(['activities'], [])
    await client.invalidateQueries({ queryKey: api.socialQueryKey })
    assert.equal(reads, 2)
    assert.equal(client.getQueryState(api.peopleQueryKey('bo')).isInvalidated, true)
    assert.equal(client.getQueryState(['activities']).isInvalidated, false)
  } finally { unsubscribe(); client.clear() }
})
