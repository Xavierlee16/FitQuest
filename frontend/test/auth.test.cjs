const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { Module, createRequire } = require('node:module')
const { test } = require('node:test')
const ts = require('typescript')
const options = { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true }
for (const ext of ['.ts', '.tsx']) require.extensions[ext] = (module, filename) => module._compile(ts.transpileModule(readFileSync(filename, 'utf8'), { compilerOptions: options }).outputText, filename)
require.extensions['.css'] = () => {}
const React = require('react')
const axios = require('axios')
const { renderToStaticMarkup } = require('react-dom/server')
const { MemoryRouter } = require('react-router-dom')
const { AuthContext } = require('../src/auth/auth-context.ts')
const { AuthApp } = require('../src/auth/AuthApp.tsx')
const { installApiAuth } = require('../src/auth/api-auth.ts')
const { getProfile, updateProfile } = require('../src/profile/profile.api.ts')

const session = (id = 'alice', token = 'synthetic-alice-token') => ({ user: { id }, access_token: token })
function renderAuth(state, path = '/') {
  return renderToStaticMarkup(React.createElement(MemoryRouter, { initialEntries: [path] }, React.createElement(AuthContext.Provider, { value: state }, React.createElement(AuthApp))))
}

test('configuration/loading/login/signup gates never expose fitness pages before authentication', () => {
  assert.match(renderAuth({ client: null, loading: true, session: null }), /Authentication is not configured/)
  assert.match(renderAuth({ client: {}, loading: true, session: null }), /Restoring your session/)
  const loggedOut = { client: {}, loading: false, session: null }
  for (const path of ['/', '/activities', '/goals', '/challenges', '/profile', '/achievements']) assert.doesNotMatch(renderAuth(loggedOut, path), /Activities This Week|Activity history|Current Streak|Lifetime activity|Unlocked highlights/)
  const login = renderAuth(loggedOut, '/login')
  assert.match(login, /Welcome back/); assert.match(login, /autoComplete="current-password"/)
  assert.match(login, /href="\/signup"/)
  assert.match(renderAuth(loggedOut, '/signup'), /Create your account/)
  assert.match(renderAuth(loggedOut, '/signup'), /autoComplete="new-password"/)
})

test('Axios gets refreshed session tokens, sends them only to API requests, and rejects logged-out calls', async () => {
  let current = session()
  let calls = 0
  const cleanup = installApiAuth({ getSession: async () => ({ data: { session: current }, error: null }), signOut: async () => ({ error: null }) })
  const adapter = axios.defaults.adapter
  axios.defaults.adapter = async config => { calls++; return { data: { authorization: config.headers.get('Authorization') }, status: 200, statusText: 'OK', headers: {}, config } }
  try {
    assert.equal((await axios.get('/api/activities')).data.authorization, 'Bearer synthetic-alice-token')
    current = session('bob', 'synthetic-bob-token')
    assert.equal((await axios.get('/api/goals')).data.authorization, 'Bearer synthetic-bob-token')
    assert.equal((await axios.get('https://example.invalid/api/activities')).data.authorization, undefined)
    assert.equal((await axios.get('/api/activities', { baseURL: 'https://example.invalid' })).data.authorization, undefined)
    current = null
    const before = calls
    await assert.rejects(axios.get('/api/profile'), /Please log in/)
    assert.equal(calls, before)
  } finally { cleanup(); axios.defaults.adapter = adapter }
})

test('401 from an older token cannot clear a new session; a rejected current token signs out locally', async () => {
  let current = session()
  const signedOut = []
  const cleanup = installApiAuth({ getSession: async () => ({ data: { session: current } }), signOut: async options => { signedOut.push(options); return { error: null } } })
  const adapter = axios.defaults.adapter
  let switchAccount = true
  axios.defaults.adapter = async config => {
    if (switchAccount) current = session('bob', 'synthetic-bob-token')
    throw new axios.AxiosError('Unauthorized', 'ERR_BAD_REQUEST', config, null, { status: 401, data: {}, headers: {}, config, statusText: 'Unauthorized' })
  }
  try {
    await assert.rejects(axios.get('/api/activities'))
    assert.equal(signedOut.length, 0)
    switchAccount = false
    await assert.rejects(axios.get('/api/activities'))
    assert.deepEqual(signedOut, [{ scope: 'local' }])
  } finally { cleanup(); axios.defaults.adapter = adapter }
})

// Follow the existing form tests: exercise event handlers without a new DOM dependency.
function isolatedComponent(relative, overrides = {}) {
  const filename = require.resolve(relative), original = createRequire(filename)
  const instance = new Module(filename)
  let cursor = 0
  const values = [], cleanups = [], effects = []
  instance.filename = filename
  instance.require = id => id === 'react' ? { ...React,
    useState(initial) { const index = cursor++; if (!(index in values)) values[index] = typeof initial === 'function' ? initial() : initial; return [values[index], value => { values[index] = typeof value === 'function' ? value(values[index]) : value }] },
    useEffect(effect) { effects.push(effect) },
  } : overrides[id] ?? original(id)
  instance._compile(ts.transpileModule(readFileSync(filename, 'utf8'), { compilerOptions: options }).outputText, filename)
  return { exports: instance.exports, render(component, props) { cursor = 0; return component(props) }, effects, mountEffects() { for (const effect of effects.splice(0)) cleanups.push(effect()) }, dispose() { for (const cleanup of cleanups) cleanup?.() } }
}
function walk(node) { return React.isValidElement(node) ? [node, ...React.Children.toArray(node.props.children).flatMap(walk)] : [] }

test('signup and login delegate credentials to Supabase, including confirmation and failure feedback', async () => {
  const calls = []
  const client = { auth: {
    signUp: async input => { calls.push(['signup', input]); return { data: { session: null }, error: null } },
    signInWithPassword: async input => { calls.push(['login', input]); return { data: {}, error: { message: 'Invalid login credentials' } } },
  } }
  const ui = isolatedComponent('../src/auth/AuthPage.tsx', { './auth-context': { useAuth: () => ({ client, session: null }) } })
  const NativeFormData = global.FormData
  const previousWindow = global.window
  global.window = { location: { origin: 'http://localhost:5173' } }
  global.FormData = class { get(key) { return key === 'email' ? ' runner@example.test ' : 'synthetic-password-only' } }
  try {
    for (const signup of [true, false]) {
      const tree = ui.render(ui.exports.AuthPage, { signup })
      await walk(tree).find(node => node.type === 'form').props.onSubmit({ preventDefault() {}, currentTarget: {} })
      const html = renderToStaticMarkup(React.createElement(MemoryRouter, null, ui.render(ui.exports.AuthPage, { signup })))
      assert.match(html, signup ? /Check your email/ : /Invalid login credentials/)
    }
    assert.equal(calls[0][1].email, 'runner@example.test')
    assert.equal(calls[0][1].options.emailRedirectTo, 'http://localhost:5173/login')
    assert.deepEqual(calls[1], ['login', { email: 'runner@example.test', password: 'synthetic-password-only' }])
  } finally { global.FormData = NativeFormData; global.window = previousWindow }
})

test('auth events win over stale session restoration and unsubscribe on unmount', async () => {
  let listener, resolveInitial, unsubscribed = false
  const client = { auth: { onAuthStateChange(callback) { listener = callback; return { data: { subscription: { unsubscribe() { unsubscribed = true } } } } }, getSession: () => new Promise(resolve => { resolveInitial = resolve }) } }
  const ui = isolatedComponent('../src/auth/AuthProvider.tsx')
  ui.render(ui.exports.AuthProvider, { client, children: null }); ui.mountEffects()
  listener('SIGNED_IN', session('bob'))
  resolveInitial({ data: { session: session('alice') }, error: null })
  await Promise.resolve()
  assert.equal(ui.render(ui.exports.AuthProvider, { client, children: null }).props.value.session.user.id, 'bob')
  listener('SIGNED_OUT', null)
  assert.equal(ui.render(ui.exports.AuthProvider, { client, children: null }).props.value.session, null)
  ui.dispose(); assert.equal(unsubscribed, true)
})

test('account boundaries create separate query caches, clear old data and cancel reads; logout uses Supabase', async () => {
  const logouts = []
  const mount = id => {
    const state = { client: { auth: { signOut: async options => { logouts.push(options); return { error: null } } } }, session: session(id), loading: false, error: null }
    const ui = isolatedComponent('../src/auth/AuthApp.tsx', { './auth-context': { useAuth: () => state } })
    const routes = ui.render(ui.exports.AuthApp)
    const element = React.Children.toArray(routes.props.children).find(route => route.props.path === '/*').props.element
    assert.equal(element.key, id)
    const provider = ui.render(element.type)
    ui.mountEffects()
    return { ui, provider, client: provider.props.client }
  }
  const alice = mount('alice')
  alice.client.setQueryData(['activities'], [{ id: 1 }])
  let signal
  const pending = alice.client.fetchQuery({ queryKey: ['activities', 'records'], queryFn: context => { signal = context.signal; return new Promise(() => {}) } }).catch(() => {})
  const bob = mount('bob')
  assert.equal(bob.client.getQueryData(['activities']), undefined)
  alice.ui.dispose()
  assert.equal(signal.aborted, true)
  assert.equal(alice.client.getQueryData(['activities']), undefined)
  await pending
  await React.Children.toArray(bob.provider.props.children)[0].props.onLogout()
  assert.deepEqual(logouts, [{ scope: 'local' }])
  bob.ui.dispose()
})

test('profile API sends only the username and reuses cancellation for reads', async () => {
  const adapter = axios.defaults.adapter
  const requests = []
  const controller = new AbortController()
  axios.defaults.adapter = async config => { requests.push(config); return { data: { id: 1, username: 'runner', createdAt: '2026-01-01' }, status: 200, statusText: 'OK', headers: {}, config } }
  try {
    assert.equal((await getProfile(controller.signal)).username, 'runner')
    await updateProfile('new_runner')
    assert.equal(requests[0].signal, controller.signal)
    assert.equal(requests[1].url, '/api/profile')
    assert.deepEqual(JSON.parse(requests[1].data), { username: 'new_runner' })
  } finally { axios.defaults.adapter = adapter }
})
