import { formatDistanceKm } from '../shared/distance'
import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { formatDuration, label } from '../activities/activity-form'
import { GoalForm } from './GoalForm'
import { deleteGoal, getGoals, goalError, finishGoal, goalDeleteConfirmation, focusLabels, metricLabels } from './goals.api'
import type { Goal, GoalMetric } from './goals.api'
import './goals.css'

function valueLabel(value: number, metric: GoalMetric) {
  if (metric === 'durationSeconds') return value === 0 ? '00:00:00' : formatDuration(value)
  if (metric === 'weightKg') return `${value} kg`
  if (metric === 'repsAtWeight') return `${value.toLocaleString()} reps`
  return metric === 'distanceKm' ? `${formatDistanceKm(value)} km` : value.toLocaleString()
}

export function Goals() {
  const client = useQueryClient()
  const [editor, setEditor] = useState<Goal | 'new' | null>(null)
  const query = useQuery({ queryKey: ['activities', 'goals'], queryFn: ({ signal }) => getGoals(signal), retry: 1, refetchInterval: 60_000 })
  const deletion = useMutation({ mutationFn: deleteGoal, onSuccess: () => client.invalidateQueries({ queryKey: ['activities', 'goals'] }) })
  const [feedback, setFeedback] = useState<Goal[]>([])
  const attempted = useRef(new Set<number>())
  const finishing = useMutation({
    mutationFn: finishGoal,
    onSuccess: async ({ result }) => {
      if (result) setFeedback(values => values.some(value => value.id === result.id) ? values : [...values, result])
      await client.invalidateQueries({ queryKey: ['activities', 'goals'] })
    },
  })
  const { mutate: finish, isPending: finishingPending } = finishing
  useEffect(() => {
    if (finishingPending) return
    for (const goal of query.data ?? []) {
      if (goal.status === 'ACTIVE' || goal.status === 'INACTIVE') attempted.current.delete(goal.id)
    }
    const ended = query.data?.find(goal => (goal.status === 'COMPLETED' || goal.status === 'EXPIRED') && !attempted.current.has(goal.id))
    if (ended) { attempted.current.add(ended.id); finish(ended.id) }
  }, [query.data, finish, finishingPending])
  const visible = query.data?.filter(goal => goal.status === 'ACTIVE' || goal.status === 'INACTIVE')
  return <section className="goals" aria-labelledby="goals-title">
    <div className="goals-heading"><div className="dashboard-section-heading"><h2 id="goals-title">Active Goals</h2><p>Your targets, within your chosen dates.</p></div><button type="button" disabled={editor !== null || deletion.isPending || finishingPending} onClick={() => setEditor('new')}>Add goal</button></div>
    {feedback.map(result => <div role="status" key={result.id}>
      <p>{result.exercise ? label(result.exercise) : 'Activities'}: {result.status === 'COMPLETED' ? 'Goal completed!' : `Goal ended. You completed ${result.percentage}% of your goal.`}</p>
      <p>Final progress: {valueLabel(result.currentValue, result.metric)} / {valueLabel(result.target, result.metric)}</p>
      <button type="button" onClick={() => setFeedback(values => values.filter(value => value.id !== result.id))}>Dismiss</button>
    </div>)}
    {finishing.isError && <div role="alert"><p>Could not finish this goal. Your goal has been kept if removal did not succeed.</p><button type="button" onClick={() => finish(finishing.variables)}>Try again</button></div>}
    {editor && <GoalForm key={editor === 'new' ? 'new' : editor.id} goal={editor === 'new' ? undefined : editor} onClose={() => setEditor(null)} />}
    {query.isPending && <p role="status">Loading goals…</p>}
    {query.isError && <div role="alert"><p>Could not load goals.</p><button type="button" disabled={query.isFetching} onClick={() => void query.refetch()}>Try again</button></div>}
    {visible?.length === 0 && <p>No active goals. Add a target to track your progress.</p>}
    {visible && visible.length > 0 && <>
      <div className="goals-grid">{visible.map(goal => <article className="goal-card" key={goal.id}>
        <p className="goal-category">{goal.category}{!goal.isActive && ' · Inactive'}</p>
        <h3>{goal.exercise ? label(goal.exercise) : 'Activity target'}</h3>
        <p className="goal-description">{focusLabels[goal.focus]} · {metricLabels[goal.metric]}</p>
        {goal.focus === 'REPS_AT_WEIGHT' && goal.weightKg !== null && <p className="goal-description">At exactly {goal.weightKg} kg</p>}
        {goal.needsReview ? <p role="status">Preserved goal · needs review. Original target: {valueLabel(goal.target, goal.metric)}. Choose dates, a goal type and a target before activating.</p> : <>
        <p className="goal-description">{goal.startDate} – {goal.endDate} · {goal.timeZone}</p>
        <p>{goal.daysRemaining === 0 ? 'Ends today' : `${goal.daysRemaining} days remaining`}</p>
        <p className="goal-values">{valueLabel(goal.currentValue, goal.metric)} / {valueLabel(goal.target, goal.metric)}</p>
        <progress max="100" value={Math.min(goal.percentage, 100)} aria-label={`${goal.exercise ? label(goal.exercise) : 'Activity target'} progress`} />
        <p className="goal-progress-label">{goal.percentage}%{goal.currentValue >= goal.target ? ' · Target reached' : ''}</p>
        </>}
        <div className="goal-actions">
          <button type="button" disabled={editor !== null || deletion.isPending || finishingPending} onClick={() => setEditor(goal)}>Edit</button>
          <button type="button" disabled={editor !== null || deletion.isPending || finishingPending} onClick={() => {
            if (window.confirm(goalDeleteConfirmation)) deletion.mutate(goal.id)
          }}>{deletion.isPending && deletion.variables === goal.id ? 'Deleting…' : 'Delete'}</button>
        </div>
        {deletion.isError && deletion.variables === goal.id && <p role="alert">{goalError(deletion.error)}</p>}
      </article>)}</div>
    </>}
  </section>
}
