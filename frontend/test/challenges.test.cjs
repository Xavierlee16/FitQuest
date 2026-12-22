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
const { MemoryRouter } = require('react-router-dom')
const axios = require('axios')
const { Challenges } = require('../src/challenges/Challenges.tsx')
const { getChallenges, joinChallenge, challengesQueryKey, challengeError } = require('../src/challenges/challenges.api.ts')
const { progressionQueryKey } = require('../src/activities/activities.api.ts')
const App = require('../src/App.tsx').default
const card = { key: 'run-10km', category: 'CARDIO', exercise: 'RUNNING', metric: 'distanceKm', target: 10, title: 'Run 10 km', description: 'Run this week.', status: 'AVAILABLE', currentValue: 0, remaining: 10, percentage: 0, rewardXp: 50 }
const response = { week: { startDate: '2026-09-21', endDate: '2026-09-27', timeZone: 'Asia/Singapore' }, challenges: [card] }
function render(data, error, route = false) {
  const client = new QueryClient({ defaultOptions: { queries: { retryOnMount: false } } })
  if (data) client.setQueryData(challengesQueryKey, data)
  if (error) client.getQueryCache().build(client, { queryKey: challengesQueryKey }).setState({ status: 'error', fetchStatus: 'idle', error })
  try {
    return renderToStaticMarkup(React.createElement(QueryClientProvider, { client }, route
      ? React.createElement(MemoryRouter, { initialEntries: ['/challenges'] }, React.createElement(App))
      : React.createElement(Challenges)))
  } finally { client.clear() }
}
test('cards show available, server-derived joined progress, and completed reward states', () => {
  const html = render({ ...response, challenges: [card,
    { ...card, key: 'walk', title: 'Walk 30,000 steps', status: 'JOINED', metric: 'steps', target: 30000, currentValue: 12000, remaining: 18000, percentage: 40 },
    { ...card, key: 'active', category: 'GENERAL', metric: 'activityCount', title: 'Complete 3 activities', target: 3, status: 'JOINED', currentValue: 1, remaining: 2, percentage: 33 },
    { ...card, key: 'done', title: 'Complete a run', status: 'COMPLETED' }] })
  for (const text of ['+50 XP', '>Join<', '12000 of 30000 steps', '1 of 3 activities', '33%', '2 activities remaining', 'In progress', 'Challenge complete', '50 XP earned']) {
    assert.ok(html.replaceAll(',', '').includes(text), text)
  }
  assert.match(html, /class="challenge-action-row"><p class="challenge-target">Target: 10\.00 km<\/p><button/)
  assert.equal((html.match(/Target:/g) ?? []).length, 1)
  assert.doesNotMatch(html, /Ends Sunday/)
  assert.match(html, /value="40"/)
  assert.match(html, /class="challenge-progress challenge-complete"[^>]*>.*<progress [^>]*value="100"/)
  const singular = render({ ...response, challenges: [{ ...card, category: 'GYM', metric: 'activityCount',
    target: 1, currentValue: 0, remaining: 1, status: 'JOINED', title: 'Gym visit' }] })
  assert.match(singular, /0 of 1 session/)
  assert.match(singular, /1 session remaining/)
  assert.doesNotMatch(singular, /1 sessions/)
  const distance = render({ ...response, challenges: [{ ...card, status: 'JOINED', currentValue: 1.5, remaining: 8.5 }] })
  assert.match(distance, /Run 10\.00 km/)
  assert.match(distance, /1\.50 of 10\.00 km/)
  assert.match(distance, /8\.50 km remaining/)
  assert.match(html, /aria-label="Walk 30,000 steps progress"/)
  assert.equal((html.match(/>Join<\/button>/g) ?? []).length, 1)
})
test('cards use the shared week range and readable category and title casing', () => {
  const html = render({ ...response, challenges: [
    { ...card, category: 'GYM', title: 'Complete 2 GYM sessions' },
    { ...card, key: 'bodyweight', category: 'BODYWEIGHT', title: 'Complete 2 BODYWEIGHT sessions' },
  ] })
  assert.match(html, /21\s*[–-]\s*27 Sep(?:t)? 2026/)
  assert.match(html, /<h2>Complete 2 gym sessions<\/h2>/)
  assert.match(html, /<h2>Complete 2 bodyweight sessions<\/h2>/)
  assert.match(html, / Gym<\/span>/)
  assert.match(html, / Bodyweight<\/span>/)
  assert.doesNotMatch(html, /This Week|Asia\/Singapore|GYM|BODYWEIGHT/)
})

test('the styled status selector exposes combobox and single-selection listbox semantics', () => {
  const html = render(response)
  assert.match(html, /data-part="label"[^>]*>Challenge status<\/label>/)
  assert.match(html, /role="combobox"[^>]*aria-expanded="false"[^>]*aria-haspopup="listbox"/)
  assert.match(html, /role="listbox"/)
  assert.match(html, /role="option"[^>]*data-value="ALL"[^>]*aria-selected="true"/)
  for (const status of ['AVAILABLE', 'JOINED', 'COMPLETED']) {
    assert.match(html, new RegExp(`role="option"[^>]*data-value="${status}"[^>]*aria-selected="false"`))
  }
  assert.doesNotMatch(html, /<select |data-part="item-indicator"/)
})

test('status filters follow server results and update when a challenge moves between states', async () => {
  const { Module, createRequire } = require('node:module')
  const filename = require.resolve('../src/challenges/Challenges.tsx')
  const realRequire = createRequire(filename)
  const isolated = new Module(filename)
  const client = new QueryClient()
  const joined = { ...card, key: 'joined', title: 'In progress challenge', status: 'JOINED' }
  const completed = { ...card, key: 'completed', title: 'Finished challenge', status: 'COMPLETED' }
  client.setQueryData(challengesQueryKey, { ...response, challenges: [card, joined, completed] })
  let selected
  let joinedResponse
  let joining
  isolated.require = id => {
    if (id === 'react') return { ...React, useState: initial => [selected ?? initial, value => { selected = value }] }
    if (id === '@tanstack/react-query') return {
      useQuery: () => ({ data: client.getQueryData(challengesQueryKey) }),
      useQueryClient: () => client,
      useMutation: options => ({ mutate: () => { joining = options.onSuccess(joinedResponse) } }),
    }
    return realRequire(id)
  }
  require.extensions['.tsx'](isolated, filename)
  const tree = () => isolated.exports.Challenges()
  const walk = node => React.isValidElement(node) ? [node, ...React.Children.toArray(node.props.children).flatMap(walk)] : []
  const click = label => walk(tree()).find(node => node.type === 'button' && node.props.children === label).props.onClick()
  const selector = () => walk(tree()).find(node => node.type.name === 'ChallengeStatusSelect')
  const choose = value => selector().props.onChange(value)
  const html = () => renderToStaticMarkup(tree())
  const titles = () => [...html().matchAll(/<h2>([^<]+)<\/h2>/g)].map(match => match[1])
  try {
    assert.equal(selector().props.value, 'ALL')
    assert.deepEqual(titles(), ['Run 10.00 km', 'In progress challenge', 'Finished challenge'])
    choose('AVAILABLE')
    assert.deepEqual(titles(), ['Run 10.00 km'])
    joinedResponse = { ...response, challenges: [{ ...card, status: 'JOINED' }, joined, completed] }
    click('Join')
    assert.match(html(), /No unjoined challenges this week/)
    await joining
    choose('JOINED')
    assert.deepEqual(titles(), ['Run 10.00 km', 'In progress challenge'])
    client.setQueryData(challengesQueryKey, { ...response, challenges: [{ ...card, status: 'COMPLETED' }] })
    assert.match(html(), /No challenges in progress this week/)
    choose('COMPLETED')
    assert.deepEqual(titles(), ['Run 10.00 km'])
    client.setQueryData(challengesQueryKey, response)
    assert.match(html(), /No completed challenges this week/)
  } finally { client.clear() }
})

test('loading, errors and empty catalogue remain distinct', () => {
  assert.match(render(), /Loading challenges/)
  const failed = render(response, new Error('Offline'))
  assert.match(failed, /Could not load challenges/)
  assert.match(failed, /Try again/)
  assert.doesNotMatch(failed, /Run 10\.00 km/)
  assert.match(render({ ...response, challenges: [] }), /No challenges available/)
  assert.equal(challengeError(new Error()), 'Could not join this challenge. Please try again.')
})
test('Challenges route and navbar keep the requested order and active state', () => {
  const html = render(response, undefined, true)
  const links = ['href="/"', 'href="/activities"', 'href="/challenges"', 'href="/profile"'].map(text => html.indexOf(text))
  assert.deepEqual(links, [...links].sort((a, b) => a - b))
  assert.match(html, /aria-current="page"[^>]*href="\/challenges"/)
  assert.match(html, /Weekly Challenges/)
  assert.doesNotMatch(html, /id="progression-title"/)
})
test('Axios fetches with cancellation and joins with only the server catalogue key', async () => {
  const adapter = axios.defaults.adapter
  const controller = new AbortController()
  const requests = []
  axios.defaults.adapter = async config => { requests.push(config); return { data: response, status: 200, statusText: 'OK', headers: {}, config } }
  try {
    assert.deepEqual(await getChallenges(controller.signal), response)
    assert.deepEqual(await joinChallenge('run-10km'), response)
    assert.equal(requests[0].url, '/api/challenges')
    assert.equal(requests[0].signal, controller.signal)
    assert.equal(requests[1].url, '/api/challenges/run-10km/join')
    assert.equal(requests[1].method, 'post')
    assert.deepEqual(JSON.parse(requests[1].data), {})
    assert.equal(requests[1].timeout, 10000)
  } finally { axios.defaults.adapter = adapter }
})
test('activity invalidation refreshes challenges and progression; join invalidations refresh each', async () => {
  const client = new QueryClient()
  const counts = [0, 0]
  const keys = [challengesQueryKey, progressionQueryKey]
  const options = keys.map((queryKey, index) => ({ queryKey, staleTime: Infinity, queryFn: async () => ++counts[index] }))
  const stops = options.map(option => new QueryObserver(client, option).subscribe(() => {}))
  try {
    await Promise.all(options.map(option => client.fetchQuery(option)))
    await client.invalidateQueries({ queryKey: ['activities'] })
    assert.deepEqual(counts, [2, 2])
    await Promise.all(keys.map(queryKey => client.invalidateQueries({ queryKey })))
    assert.deepEqual(counts, [3, 3])
  } finally { stops.forEach(stop => stop()); client.clear() }
})
