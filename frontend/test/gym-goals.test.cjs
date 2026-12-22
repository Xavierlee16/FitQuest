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
const { GoalForm } = require('../src/goals/GoalForm.tsx')
const { Goals } = require('../src/goals/Goals.tsx')
const { Recommendation } = require('../src/recommendations/Recommendation.tsx')
const { recommendationQueryKey } = require('../src/recommendations/recommendations.api.ts')
const { focusesFor, metricsFor, saveGoal } = require('../src/goals/goals.api.ts')
const week = { startDate: '2026-09-21', endDate: '2026-09-27', timeZone: 'Asia/Singapore' }
const goal = { id: 1, startDate: '2026-09-21', endDate: '2026-09-27', status: 'ACTIVE', daysRemaining: 3, timeZone: 'Asia/Singapore', category: 'GYM', exercise: 'BENCH_PRESS', focus: 'REPS_AT_WEIGHT', metric: 'repsAtWeight', weightKg: 40.125, target: 50, isActive: true, currentValue: 46, percentage: 92, needsReview: false, week }
function render(component, goals = [goal], recommendation) {
  const client = new QueryClient()
  client.setQueryData(['activities', 'goals'], goals)
  if (recommendation) client.setQueryData(recommendationQueryKey, recommendation)
  try { return renderToStaticMarkup(React.createElement(QueryClientProvider, { client }, component)) }
  finally { client.clear() }
}
const form = value => render(React.createElement(GoalForm, { goal: value, onClose() {} }))

test('gym options retain their three types alongside explicit weekly non-gym metrics', () => {
  assert.deepEqual(focusesFor('GYM', 'SQUAT'), ['SESSION_FREQUENCY', 'REPS_AT_WEIGHT', 'TARGET_WEIGHT'])
  assert.deepEqual(metricsFor('GYM', 'SQUAT', 'SESSION_FREQUENCY'), ['activityCount'])
  assert.deepEqual(metricsFor('GYM', 'SQUAT', 'REPS_AT_WEIGHT'), ['repsAtWeight'])
  assert.deepEqual(metricsFor('GYM', 'SQUAT', 'TARGET_WEIGHT'), ['weightKg'])
  assert.deepEqual(metricsFor('GYM', 'SQUAT', 'REP_VOLUME'), [])
  assert.deepEqual(focusesFor('BODYWEIGHT', 'PUSH_UP'), ['REP_VOLUME', 'SESSION_FREQUENCY'])
  assert.deepEqual(metricsFor('CARDIO', 'RUNNING', 'DISTANCE'), ['distanceKm'])
  assert.deepEqual(metricsFor('BODYWEIGHT', 'PUSH_UP', 'REP_VOLUME'), ['totalReps'])
})

test('reps-at-weight edit prefill preserves exact decimals and integer target', () => {
  const html = form(goal)
  assert.match(html, /Exact weight \(kg\)/)
  assert.match(html, /step="any"[^>]*value="40.125"/)
  assert.match(html, /Target reps in one session/)
  assert.match(html, /step="1"[^>]*value="50"/)
  assert.match(html, /value="REPS_AT_WEIGHT" selected=""/)
  assert.match(html, /within the selected dates/)
  assert.doesNotMatch(html, /option value="REP_VOLUME"|option value="CONSISTENCY"/)
  assert.match(form({ ...goal, weightKg: 0 }), /step="any"[^>]*value="0"/)
})

test('target weight uses decimal kg and session frequency uses weekly integer counts', () => {
  const weight = form({ ...goal, focus: 'TARGET_WEIGHT', metric: 'weightKg', weightKg: null, target: 60.125 })
  assert.match(weight, /Target weight \(kg\)/)
  assert.match(weight, /step="any"[^>]*value="60.125"/)
  assert.doesNotMatch(weight, /Exact weight/)
  const sessions = form({ ...goal, focus: 'SESSION_FREQUENCY', metric: 'activityCount', weightKg: null, target: 3 })
  assert.match(sessions, /Sessions within goal dates/)
  assert.match(sessions, /step="1"[^>]*value="3"/)
  assert.doesNotMatch(sessions, /Exact weight/)
})

test('cards distinguish all-time record units from weekly session goals', () => {
  const html = render(React.createElement(Goals), [goal, { ...goal, id: 2, focus: 'TARGET_WEIGHT', metric: 'weightKg', weightKg: null, target: 80.125, currentValue: 60.125 }, { ...goal, id: 3, focus: 'SESSION_FREQUENCY', metric: 'activityCount', weightKg: null, target: 3, currentValue: 2 }])
  assert.match(html, /At exactly 40.125 kg/)
  assert.match(html, /46 reps/)
  assert.match(html, /60.125 kg/)
  assert.match(html, /80.125 kg/)
  assert.match(html, /2026-09-21/)
  assert.match(html, /3 days remaining/)
  assert.doesNotMatch(html, /All-time record|This week/)
})

test('preserved incompatible goals display original targets but require explicit new choices', () => {
  const legacy = { ...goal, focus: 'REP_VOLUME', metric: 'activityCount', weightKg: null, isActive: false, needsReview: true, target: 3 }
  const html = render(React.createElement(Goals), [legacy])
  assert.match(html, /needs review/)
  assert.match(html, /Original target: 3/)
  assert.match(html, /Inactive/)
  assert.doesNotMatch(html, /<progress/)
  const edit = form(legacy)
  assert.match(edit, /Choose its dates/)
  assert.match(edit, /Choose a goal type/)
  assert.doesNotMatch(edit, /value="3"/)
})

test('Axios POST/PATCH preserve selected weight and can explicitly clear it', async () => {
  const original = axios.defaults.adapter
  const requests = []
  axios.defaults.adapter = async config => {
    requests.push({ method: config.method, url: config.url, body: JSON.parse(config.data) })
    return { data: goal, status: 200, statusText: 'OK', headers: {}, config }
  }
  const input = { category: goal.category, exercise: goal.exercise, focus: goal.focus, metric: goal.metric, target: goal.target, weightKg: goal.weightKg, isActive: true }
  try {
    await saveGoal(input)
    await saveGoal({ ...input, focus: 'TARGET_WEIGHT', metric: 'weightKg', weightKg: null, target: 70.125 }, 1)
    assert.deepEqual(requests[0], { method: 'post', url: '/api/goals', body: input })
    assert.equal(requests[1].method, 'patch')
    assert.equal(requests[1].url, '/api/goals/1')
    assert.equal(requests[1].body.weightKg, null)
    assert.equal(requests[1].body.target, 70.125)
  } finally { axios.defaults.adapter = original }
})

test('distance goals display two decimal places without changing gym weight precision', () => {
  const html = render(React.createElement(Goals), [goal, { ...goal, id: 2,
    category: 'CARDIO', exercise: 'RUNNING', focus: 'DISTANCE', metric: 'distanceKm',
    weightKg: null, currentValue: 2.5, target: 10,
  }])
  assert.match(html, /2\.50 km \/ 10\.00 km/)
  assert.match(html, /At exactly 40\.125 kg/)
})

test('recommendation context identifies the exact selected gym weight', () => {
  const html = render(React.createElement(Recommendation), [], { week, recommendation: { key: 'gym_bench_press_reps_at_weight_behind', title: 'Plan a session', message: 'Build your rep total.', category: 'GYM', exercise: 'BENCH_PRESS', focus: 'REPS_AT_WEIGHT', weightKg: 40.125, priority: 40, goalId: 1 } })
  assert.match(html, /Reps at weight/)
  assert.match(html, /40.125 kg/)
})


test('non-gym forms bind each goal type to its metric and preserve duration prefill', () => {
  for (const exercise of ['RUNNING', 'CYCLING', 'SWIMMING']) {
    assert.deepEqual(focusesFor('CARDIO', exercise), ['DISTANCE', 'DURATION', 'SESSION_FREQUENCY'])
    assert.deepEqual(metricsFor('CARDIO', exercise, 'DURATION'), ['durationSeconds'])
    assert.deepEqual(metricsFor('CARDIO', exercise, 'SESSION_FREQUENCY'), ['activityCount'])
    assert.deepEqual(metricsFor('CARDIO', exercise, 'CONSISTENCY'), [])
  }
  assert.deepEqual(focusesFor('CARDIO', 'WALKING'), ['STEPS'])
  assert.deepEqual(metricsFor('CARDIO', 'WALKING', 'SESSION_FREQUENCY'), [])
  assert.deepEqual(metricsFor('BODYWEIGHT', 'PUSH_UP', 'SESSION_FREQUENCY'), ['activityCount'])
  const duration = form({ ...goal, category: 'CARDIO', exercise: 'RUNNING', focus: 'DURATION', metric: 'durationSeconds', target: 3661, weightKg: null })
  assert.match(duration, /value="01:01:01"/)
  assert.doesNotMatch(duration, /option value="ENDURANCE"|option value="CONSISTENCY"|<label>Metric<select/)
  const legacy = { ...goal, category: 'CARDIO', exercise: 'RUNNING', focus: 'ENDURANCE', metric: 'durationSeconds', target: 3661, weightKg: null, needsReview: true, isActive: false }
  assert.doesNotMatch(form(legacy), /value="01:01:01"/)
  assert.match(render(React.createElement(Goals), [legacy]), /Original target: 01:01:01/)
})

test('date presets include the start day and handle month/year/leap boundaries', () => {
  const { goalEndDate } = require('../src/goals/goals.api.ts')
  assert.equal(goalEndDate('2026-09-25', 1), '2026-09-25')
  assert.equal(goalEndDate('2026-09-25', 7), '2026-10-01')
  assert.equal(goalEndDate('2026-12-25', 14), '2027-01-07')
  assert.equal(goalEndDate('2024-02-01', 30), '2024-03-01')
  const html = form(goal)
  for (const text of ['Start date', 'End date (inclusive)', '1 day', '7 days', '14 days', '30 days', 'Custom', 'value="2026-09-21"', 'value="2026-09-27"']) assert.ok(html.includes(text), text)
  assert.doesNotMatch(html, /name="isActive"|per week|Monday/)
})

test('terminal goals leave Active Goals and undated legacy goals stay reviewable', () => {
  const html = render(React.createElement(Goals), [{ ...goal, status: 'COMPLETED' }, { ...goal, id: 2, status: 'EXPIRED' }])
  assert.match(html, /No active goals/)
  assert.doesNotMatch(html, /At exactly 40.125 kg/)
  const legacy = { ...goal, startDate: null, endDate: null, status: 'INACTIVE', isActive: false, needsReview: true }
  assert.match(render(React.createElement(Goals), [legacy]), /needs review/)
})

test('finish is an explicit mutation and manual deletion uses the exact activity-safe confirmation', async () => {
  const { finishGoal, goalDeleteConfirmation } = require('../src/goals/goals.api.ts')
  assert.equal(goalDeleteConfirmation, 'Delete this goal?\nThis permanently removes the goal.\nYour logged activities will not be affected.')
  const original = axios.defaults.adapter
  let calls = 0
  axios.defaults.adapter = async config => {
    assert.equal(config.method, 'post')
    assert.equal(config.url, '/api/goals/1/finish')
    assert.deepEqual(JSON.parse(config.data), {})
    return { data: { result: calls++ === 0 ? { ...goal, status: 'COMPLETED' } : null }, status: 201, statusText: 'Created', headers: {}, config }
  }
  try {
    assert.equal((await finishGoal(1)).result.status, 'COMPLETED')
    assert.equal((await finishGoal(1)).result, null)
  } finally { axios.defaults.adapter = original }
})


test('new goal initially exposes the category selector and Cancel', () => {
  const html = form(undefined)
  assert.match(html, /value="" disabled="" selected="">Select category/)
  assert.equal((html.match(/<select/g) ?? []).length, 1)
  assert.doesNotMatch(html, /type="date"|Target for this goal|>Duration|>Goal type|>Create Goal/)
})

test('existing goal dates remain editable through Custom without changing target prefill', () => {
  const html = form(goal)
  assert.match(html, /value="custom" selected="">Custom/)
  assert.equal((html.match(/type="date"/g) ?? []).length, 2)
  assert.doesNotMatch(html, /readOnly/)
  assert.match(html, /min="2026-09-21"/)
  assert.match(html, /value="2026-09-27"/)
  assert.match(html, />Cancel<.*>Save Goal</)
})

// Exercise the form's event handlers with isolated state/query hooks, without adding a DOM dependency.
function interactiveGoalForm() {
  const { Module, createRequire } = require('node:module')
  const filename = require.resolve('../src/goals/GoalForm.tsx')
  const realRequire = createRequire(filename)
  const state = []
  const submissions = []
  let closes = 0
  let cursor = 0
  const isolated = new Module(filename)
  isolated.filename = filename
  isolated.require = id => {
    if (id === 'react') return { ...React, useState(initial) {
      const index = cursor++
      if (!(index in state)) state[index] = initial
      return [state[index], value => { state[index] = value }]
    } }
    if (id === '@tanstack/react-query') return {
      useQueryClient: () => ({ invalidateQueries: async () => {} }),
      useMutation: () => ({ isPending: false, mutateAsync: async input => { submissions.push(input) } }),
    }
    return realRequire(id)
  }
  isolated._compile(ts.transpileModule(readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText, filename)
  function tree() { cursor = 0; return isolated.exports.GoalForm({ onClose() { closes++ } }) }
  function walk(node) {
    return React.isValidElement(node) ? [node, ...React.Children.toArray(node.props.children).flatMap(walk)] : []
  }
  function field(text) {
    const label = walk(tree()).find(node => node.type === 'label' && React.Children.toArray(node.props.children)[0] === text)
    assert.ok(label, `Missing ${text}`)
    return walk(label).find(node => node.type === 'select' || node.type === 'input')
  }
  return {
    field, submissions,
    get closes() { return closes },
    change(text, value) { field(text).props.onChange({ target: { value } }) },
    html: () => renderToStaticMarkup(tree()),
    cancel() { walk(tree()).find(node => node.props.className === 'goal-cancel').props.onClick() },
    submit: () => tree().props.onSubmit({ preventDefault() {} }),
  }
}

test('progressive dates preserve inclusive presets, editable custom dates', () => {
  const ui = interactiveGoalForm()
  ui.change('Category', 'GENERAL')
  const order = ['Goal type', 'Target for this goal', '>Duration'].map(text => ui.html().indexOf(text))
  assert.deepEqual(order, [...order].sort((a, b) => a - b))
  assert.doesNotMatch(ui.html(), /type="date"/)
  for (const [days, end] of [['1', '2024-02-01'], ['7', '2024-02-07'], ['14', '2024-02-14'], ['30', '2024-03-01']]) {
    ui.change('Duration', days)
    ui.change('Start date', '2024-02-01')
    assert.equal(ui.field('End date (inclusive)').props.value, end)
    assert.equal(ui.field('End date (inclusive)').props.readOnly, true)
  }
  ui.change('Duration', 'custom')
  assert.equal(ui.field('End date (inclusive)').props.readOnly, false)
  ui.change('End date (inclusive)', '2024-04-01')
  assert.equal(ui.field('End date (inclusive)').props.value, '2024-04-01')
})

test('Cancel closes the new goal editor before and after selecting a category', () => {
  for (const category of ['', 'GENERAL']) {
    const ui = interactiveGoalForm()
    if (category) ui.change('Category', category)
    ui.cancel()
    assert.equal(ui.closes, 1)
    assert.equal(ui.submissions.length, 0)
  }
})

test('category and goal-type changes clear incompatible fields before submission', async () => {
  const ui = interactiveGoalForm()
  ui.change('Category', 'GYM')
  ui.change('Exercise Type', 'BENCH_PRESS')
  ui.change('Goal type', 'REPS_AT_WEIGHT')
  ui.change('Exact weight (kg)', '40')
  ui.change('Target reps in one session', '20')
  ui.change('Goal type', 'SESSION_FREQUENCY')
  assert.doesNotMatch(ui.html(), /Exact weight/)
  assert.equal(ui.field('Sessions within goal dates').props.value, '')
  ui.change('Goal type', 'REPS_AT_WEIGHT')
  assert.equal(ui.field('Exact weight (kg)').props.value, '')
  ui.change('Category', 'GENERAL')
  assert.doesNotMatch(ui.html(), /Exercise Type|Exact weight/)
  ui.change('Target for this goal', '3')
  ui.change('Duration', '7')
  ui.change('Start date', '2024-02-01')
  await ui.submit()
  assert.deepEqual(ui.submissions[0], {
    category: 'GENERAL', exercise: null, focus: 'CONSISTENCY', metric: 'activityCount',
    target: 3, weightKg: null, isActive: true, startDate: '2024-02-01', endDate: '2024-02-07',
  })
})
