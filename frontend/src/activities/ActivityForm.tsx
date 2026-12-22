import { OutlineIcon } from '../shared/OutlineIcon'
import { singaporeDate as localDate, activityCalendarDate } from '../shared/calendar'
import { activityIcons } from '../shared/activity-icons'
import { WorkoutFields } from './WorkoutFields'
import { useRef, useState } from 'react'
import { useActivityDraft } from './useActivityDraft'
import type { FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { activityErrorMessage, createActivity, updateActivity } from './activities.api'
import type { Activity } from './activities.api'
import { durationToSeconds, formatDuration, toActivityPatch, activityCategories, exercises, label, workoutRows, readWorkoutExercises } from './activity-form'
import type { ActivityInput, Category, Exercise } from './activity-form'
import './activities.css'

export function ActivityForm({ activity, onClose }: { activity?: Activity; onClose: () => void }) {
  const titleId = activity ? `edit-activity-${activity.id}` : 'add-activity-title'
  const initialCategory = activity?.activityType && Object.hasOwn(exercises, activity.activityType) ? activity.activityType as Category : ''
  const initialExercise = initialCategory && exercises[initialCategory].some(value => value === activity?.exercise) ? activity!.exercise as Exercise : ''
  const [useInitialMetrics, setUseInitialMetrics] = useState(true)
  const queryClient = useQueryClient()
  const [category, setCategory] = useState<Category | ''>(initialCategory)
  const [exercise, setExercise] = useState<Exercise | ''>(initialExercise)
  const [rows, setRows] = useState(() => workoutRows(initialCategory === 'GYM' || initialCategory === 'BODYWEIGHT' ? activity : undefined))
  const nextRowId = useRef(rows.length)
  const [error, setError] = useState('')
  const { formRef, metricsRef, confirmReset, confirmCancel, markSaved } = useActivityDraft(Boolean(activity))
  const mutation = useMutation({
    mutationFn: (input: ActivityInput) => activity
      ? updateActivity(activity.id, toActivityPatch(input, activity.date))
      : createActivity(input),
    onSuccess: () => {
      // Mark History, Dashboard and Goals stale before returning to History.
      return queryClient.invalidateQueries({ queryKey: ['activities'] })
    },
  })

  function resetMetrics() {
    setUseInitialMetrics(false)
    setRows([{ id: nextRowId.current++, exercise: '', groupIds: [0], initialGroups: [] }])
    setError('')
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (mutation.isPending || !category || (category === 'CARDIO' && !exercise)) return
    const form = event.currentTarget
    const data = new FormData(form)
    setError('')
    try {
      const input: ActivityInput = { activityType: category, ...(category === 'CARDIO' ? { exercise: exercise as Exercise } : {}), date: String(data.get('date')) }
      input.notes = String(data.get('notes') ?? '')
      if (category === 'CARDIO' && exercise === 'WALKING') {
        input.steps = Number(data.get('steps'))
        if (!Number.isSafeInteger(input.steps) || input.steps <= 0 || input.steps > 2147483647) throw new Error('Steps must be a whole number from 1 to 2147483647.')
      } else if (category === 'CARDIO') {
        input.durationSeconds = durationToSeconds(String(data.get('duration')))
        const distance = String(data.get('distanceKm'))
        if (!/^\d+(\.\d{1,2})?$/.test(distance) || Number(distance) <= 0 || !Number.isSafeInteger(Math.round(Number(distance) * 100))) {
          throw new Error('Distance must be greater than zero with at most 2 decimal places.')
        }
        input.distanceKm = Number(distance)
      } else {
        input.exercises = readWorkoutExercises(data, rows, category)
      }
      await mutation.mutateAsync(input)
      markSaved()
      onClose()
    } catch (err) {
      setError(activityErrorMessage(err))
    }
  }

  return (
    <section className="activity-form-section" aria-labelledby={titleId}>
      <h2 id={titleId}>{activity ? 'Edit activity' : 'Add activity'}</h2>
      <form ref={formRef} onSubmit={submit}>
        <fieldset disabled={mutation.isPending} className="activity-form-fields">
          <div className="activity-category-fields">
            <label><span>{category && <span className="activity-kind-icon" aria-hidden="true"><OutlineIcon name={activityIcons[category]} /></span>}Category</span>
              <select name="category" required value={category} onChange={event => {
                if (!confirmReset(metricsRef.current, 'Change category and clear the workout details you entered?')) return
                setCategory(event.target.value as Category | '')
                setExercise('')
                resetMetrics()
              }}>
                <option value="">Choose a category</option>
                {activityCategories.map(value => <option key={value} value={value}>{label(value)}</option>)}
              </select>
            </label>
            {(category === 'CARDIO' || !category) && <label><span>{exercise && exercise in activityIcons && <span className="activity-kind-icon" aria-hidden="true"><OutlineIcon name={activityIcons[exercise as keyof typeof activityIcons]} /></span>}Cardio exercise</span>
              <select name="exercise" required disabled={!category} value={exercise} onChange={event => {
                if (!confirmReset(metricsRef.current, 'Change exercise and clear the metrics you entered?')) return
                setExercise(event.target.value as Exercise | '')
                resetMetrics()
              }}>
                <option value="">Choose an exercise</option>
                {category && exercises[category].map(value => <option key={value} value={value}>{label(value)}</option>)}
              </select>
            </label>}
          </div>
          <label>Date<input name="date" type="date" required defaultValue={activity ? activity.date ? activityCalendarDate(activity.date) : '' : localDate()} max={localDate()} /></label>
          <p className="muted">Date describes when you exercised. New entries score in the week they are logged (Asia/Singapore); backdating does not move points to an earlier week.</p>
          <div ref={metricsRef} key={`${category}-${exercise}`} className="activity-metrics">
            {exercise === 'WALKING' && <label>Steps<input name="steps" defaultValue={useInitialMetrics ? activity?.steps ?? '' : ''} type="number" min="1" max="2147483647" step="1" required /></label>}
            {category === 'CARDIO' && exercise && exercise !== 'WALKING' && <>
              <label>Duration (HH:MM:SS)<input name="duration" defaultValue={useInitialMetrics && activity?.durationSeconds != null ? formatDuration(activity.durationSeconds) : ''} type="text" placeholder="00:30:00" pattern="[0-9]{2,}:[0-5][0-9]:[0-5][0-9]" required /></label>
              <label>Distance (km)<input name="distanceKm" defaultValue={useInitialMetrics ? activity?.distanceKm ?? '' : ''} type="number" min="0.01" step="0.01" required /></label>
            </>}
            {(category === 'BODYWEIGHT' || category === 'GYM') && <WorkoutFields category={category} rows={rows} setRows={setRows} confirmReset={confirmReset} addRow={() => {
              const id = nextRowId.current++
              setRows(previous => [...previous, { id, exercise: '', groupIds: [0], initialGroups: [] }])
            }} />}
          </div>
          <label>Notes (optional)<textarea defaultValue={activity?.notes ?? ''} name="notes" rows={3} /></label>
          <button type="submit">{mutation.isPending ? 'Saving…' : activity ? 'Save changes' : 'Save activity'}</button>
          <button type="button" onClick={() => { if (confirmCancel()) onClose() }}>Cancel</button>
        </fieldset>
        {error && <p role="alert" className="activity-form-message">{error}</p>}
      </form>
    </section>
  )
}
