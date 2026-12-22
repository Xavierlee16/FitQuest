import { useState } from 'react'
import type { FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { durationToSeconds, exercises, formatDuration, label } from '../activities/activity-form'
import type { Exercise } from '../activities/activity-form'
import { focusesFor, focusLabels, goalError, metricLabels, metricsFor, saveGoal, localGoalDate, goalEndDate } from './goals.api'
import type { Goal, GoalFocus, GoalCategory, GoalInput, GoalMetric } from './goals.api'

export function GoalForm({ goal, onClose }: { goal?: Goal; onClose: () => void }) {
  const client = useQueryClient()
  const [category, setCategory] = useState<GoalCategory | ''>(goal?.category ?? '')
  const [exercise, setExercise] = useState<Exercise | ''>(goal?.exercise ?? '')
  const [focus, setFocus] = useState<GoalFocus | ''>(goal?.needsReview ? '' : goal?.focus ?? '')
  const [metric, setMetric] = useState<GoalMetric | ''>(goal?.needsReview ? '' : goal?.metric ?? '')
  const [target, setTarget] = useState(goal && !goal.needsReview ? goal.metric === 'durationSeconds' ? formatDuration(goal.target) : String(goal.target) : '')
  const [weightKg, setWeightKg] = useState(goal?.weightKg != null ? String(goal.weightKg) : '')
  const [startDate, setStartDate] = useState(goal?.startDate ?? localGoalDate())
  const [duration, setDuration] = useState(goal?.endDate ? 'custom' : '')
  const [endDate, setEndDate] = useState(goal?.endDate ?? '')
  const [error, setError] = useState('')
  const mutation = useMutation({
    mutationFn: (input: GoalInput) => saveGoal(input, goal?.id),
    onSuccess: () => client.invalidateQueries({ queryKey: ['activities', 'goals'] }),
  })
  const repsAtWeight = category === 'GYM' && focus === 'REPS_AT_WEIGHT'
  const targetLabel = category !== 'GYM' ? 'Target for this goal' : focus === 'REPS_AT_WEIGHT' ? 'Target reps in one session' : focus === 'TARGET_WEIGHT' ? 'Target weight (kg)' : 'Sessions within goal dates'
  function resetCategory(next: GoalCategory | '') {
    setCategory(next)
    setExercise('')
    setFocus(next === 'GENERAL' ? 'CONSISTENCY' : '')
    setMetric(next === 'GENERAL' ? 'activityCount' : '')
    setTarget('')
    setWeightKg('')
    setDuration('')
    setStartDate(localGoalDate())
    setEndDate('')
    setError('')
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (mutation.isPending || !category || !metric || !focus) return
    setError('')
    try {
      if (!duration) throw new Error('Select duration for completing the goal.')
      const targetValue = metric === 'durationSeconds' ? durationToSeconds(target) : Number(target)
      if (!Number.isFinite(targetValue) || targetValue <= 0) throw new Error('Target must be greater than zero.')
      if (metric !== 'weightKg' && metric !== 'distanceKm' && !Number.isSafeInteger(targetValue)) throw new Error('Target must be a positive safe whole number.')
      if (metric === 'distanceKm' && !Number.isSafeInteger(Math.round(targetValue * 100))) throw new Error('Distance target must fit safely in integer hundredths.')
      if (repsAtWeight && (weightKg.trim() === '' || !Number.isFinite(Number(weightKg)) || Number(weightKg) < 0)) throw new Error('Choose a weight of zero kilograms or greater.')
      await mutation.mutateAsync({ startDate, endDate, category, focus, exercise: category === 'GENERAL' ? null : exercise as Exercise, metric,
        weightKg: repsAtWeight ? Number(weightKg) : null,
        target: targetValue, isActive: true })
      onClose()
    } catch (err) { setError(goalError(err)) }
  }
  return <form className="goal-form" onSubmit={submit} aria-label={goal ? 'Edit goal' : 'Create goal'}>
    <h3>{goal ? 'Edit goal' : 'New goal'}</h3>
    {goal?.needsReview && <p>This goal needs review. Choose its dates, goal type and target explicitly before activating.</p>}
    <fieldset disabled={mutation.isPending}>
      <label className="goal-form-wide">Category<select required value={category} onChange={event => resetCategory(event.target.value as GoalCategory | '')}>
        <option value="" disabled>Select category</option>
        {['GENERAL', ...Object.keys(exercises)].map(value => <option key={value} value={value}>{value}</option>)}
      </select></label>
      {category && <>
      {category !== 'GENERAL' && <label>Exercise Type<select required value={exercise} onChange={event => {
        const next = event.target.value as Exercise
        const nextFocus = next ? (category === 'CARDIO' && next !== 'WALKING' ? 'DISTANCE' : focusesFor(category, next)[0]) : ''
        setExercise(next); setFocus(nextFocus); setMetric(next && nextFocus ? metricsFor(category, next, nextFocus)[0] : ''); setTarget(''); setWeightKg(''); setError('')
      }}><option value="">Choose an exercise</option>{exercises[category].map(value => <option key={value} value={value}>{label(value)}</option>)}</select></label>}
      <label className={category === 'GENERAL' ? 'goal-form-wide' : undefined}>Goal type<select required disabled={category !== 'GENERAL' && !exercise} value={focus} onChange={event => {
        const next = event.target.value as GoalFocus | ''
        setFocus(next)
        setMetric(next ? metricsFor(category, exercise, next)[0] : ''); setTarget(''); setWeightKg(''); setError('')
      }}>
        <option value="">{category !== 'GENERAL' && !exercise ? 'Choose an exercise first' : 'Choose a goal type'}</option>
        {focusesFor(category, exercise).map(value => <option key={value} value={value}>{focusLabels[value]}</option>)}
      </select></label>
      {category !== 'GYM' && metric && <p className="goal-form-wide">{metricLabels[metric]} within goal dates</p>}
      {category === 'GYM' && focus && <p className="goal-form-wide">{focus === 'SESSION_FREQUENCY' ? 'Matching sessions within the selected dates.' : focus === 'REPS_AT_WEIGHT' ? 'Your best single-session total at exactly this weight, within the selected dates.' : 'Your heaviest recorded set for this exercise, within the selected dates.'}</p>}
      {repsAtWeight && <label>Exact weight (kg)<input required type="number" min="0" step="any" value={weightKg} onChange={event => setWeightKg(event.target.value)} /></label>}
      <label className={repsAtWeight ? undefined : 'goal-form-wide'}>{targetLabel}{metric === 'durationSeconds'
        ? <input required value={target} onChange={event => setTarget(event.target.value)} placeholder="01:00:00" pattern="[0-9]{2,}:[0-5][0-9]:[0-5][0-9]" />
        : <input required type="number" min={metric === 'distanceKm' ? '0.01' : metric === 'weightKg' ? '0' : '1'} step={metric === 'distanceKm' ? '0.01' : metric === 'weightKg' ? 'any' : '1'} value={target} onChange={event => setTarget(event.target.value)} />}</label>
      <label className="goal-form-wide">Duration<select required value={duration} onChange={event => {
        const next = event.target.value
        setDuration(next)
        if (next && next !== 'custom') setEndDate(goalEndDate(startDate, Number(next)))
      }}>
        <option value="" disabled>Select duration for completing the goal</option>
        {[1, 7, 14, 30].map(days => <option key={days} value={days}>{days} {days === 1 ? 'day' : 'days'}</option>)}
        <option value="custom">Custom</option>
      </select></label>
      {duration && <div className="goal-date-row goal-form-wide">
        <label>Start date<input type="date" required max={localGoalDate()} value={startDate} onChange={event => {
          setStartDate(event.target.value)
          if (duration !== 'custom') setEndDate(goalEndDate(event.target.value, Number(duration)))
        }} /></label>
        <label>End date (inclusive)<input type="date" required min={startDate} value={endDate} readOnly={duration !== 'custom'} onChange={event => setEndDate(event.target.value)} /></label>
      </div>}
      </>}
      <div className="goal-form-actions goal-form-wide">
        <button className="goal-cancel" type="button" onClick={onClose}>Cancel</button>
        {category && <button className="goal-submit" type="submit">{mutation.isPending ? 'Saving…' : goal ? 'Save Goal' : 'Create Goal'}</button>}
      </div>
    </fieldset>
    {error && <p role="alert">{error}</p>}
  </form>
}
