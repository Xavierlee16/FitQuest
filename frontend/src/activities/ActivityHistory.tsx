import { formatDistanceKm } from '../shared/distance'
import { OutlineIcon } from '../shared/OutlineIcon'
import type { IconName } from '../shared/OutlineIcon'
import { useState } from 'react'
import { activityIcons } from '../shared/activity-icons'
import { activityCalendarDate } from '../shared/calendar'
import { useNavigate } from 'react-router-dom'
import type { Activity } from './activities.api'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { activityCategories, exercises, formatDuration, formatPace, label } from './activity-form'
import { activityErrorMessage, deleteActivity, getActivities } from './activities.api'
import './activities.css'

const historyBatchSize = 10

const historyDate = new Intl.DateTimeFormat('en-SG', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Singapore',
})

function formatHistoryDate(day: string) {
  return historyDate.format(new Date(`${day}T00:00:00+08:00`))
}

function exerciseName(value: string | null) {
  return label(value ?? 'Activity').replace(/\b[a-z]/g, letter => letter.toUpperCase())
}

function HistorySummary({ title, count, icon }: { title: string; count: number; icon?: IconName }) {
  return <summary>
    {icon && <span className="history-category-icon" aria-hidden="true"><OutlineIcon name={icon} /></span>}
    <span className="history-section-title">{title}</span>
    <span className="history-session-count">{count} {count === 1 ? 'session' : 'sessions'}</span>
  </summary>
}

function historySection(activity: Activity) {
  if (activity.activityType === 'GYM' || activity.activityType === 'BODYWEIGHT' || activity.activityType === 'CARDIO') return activity.activityType
  return 'OTHER'
}

export function ActivityHistory() {
  const navigate = useNavigate()
  const [visibleCounts, setVisibleCounts] = useState<Record<string, number>>({})
  const queryClient = useQueryClient()
  const deletion = useMutation({
    mutationFn: deleteActivity,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['activities'] }),
  })
  const { data: activities, isPending, isError, isFetching, refetch } = useQuery({
    queryKey: ['activities'],
    queryFn: ({ signal }) => getActivities(signal),
    retry: 1,
  })

  function activityDescription(activity: Activity) {
    const date = activity.date ? activityCalendarDate(activity.date) : ''
    return `${label(activity.exercise ?? activity.activityType ?? 'activity')} on ${date ? formatHistoryDate(date) : 'an unknown date'}`
  }

  function confirmDelete(activity: Activity) {
    if (deletion.isPending) return
    const description = activityDescription(activity)
    if (window.confirm(`Delete ${description}? This cannot be undone.`)) {
      deletion.mutate(activity.id)
    }
  }

  function renderDates(entries: Activity[], section: string) {
    if (entries.length === 0) return <p className="history-section-empty">No {label(section)} activities yet.</p>
    const limit = visibleCounts[section] ?? historyBatchSize
    const dated = entries.map(activity => ({
      activity,
      date: activity.date ? activityCalendarDate(activity.date) : '',
    })).sort((a, b) => b.date.localeCompare(a.date) || b.activity.id - a.activity.id)
    const byDate = new Map<string, Activity[]>()
    for (const { activity, date } of dated.slice(0, limit)) {
      const group = byDate.get(date) ?? []
      group.push(activity)
      byDate.set(date, group)
    }
    return <>{[...byDate].map(([date, group]) => (
      <section key={date} className="activity-date-group" aria-labelledby={`activity-date-${section}-${date || 'unknown'}`}>
        <h3 id={`activity-date-${section}-${date || 'unknown'}`}>{date ? <time dateTime={date}>{formatHistoryDate(date)}</time> : 'Date not recorded'}</h3>
        <ul className="activity-list">
          {group.map(activity => {
            const showTitle = !exercises.CARDIO.some(exercise => exercise === section)
            const isGym = activity.activityType === 'GYM'
            const workout = isGym || activity.activityType === 'BODYWEIGHT'
            const entries = activity.exercises ?? (activity.setGroups?.length ? [{ exercise: activity.exercise, setGroups: activity.setGroups }] : [])
            return <li key={activity.id} className={workout ? 'activity-card history-workout' : 'activity-card'}>
              {showTitle && <h4>{workout ? `${label(activity.activityType ?? 'Activity')} session` : exerciseName(activity.exercise ?? activity.activityType)}</h4>}
              {!workout && <dl className="history-metrics">
                {activity.durationSeconds != null && <div>
                  <dt>Duration</dt><dd>{formatDuration(activity.durationSeconds) || 'Needs whole-second correction'}</dd>
                </div>}
                {activity.distanceKm != null && <div>
                  <dt>Distance (km)</dt><dd>{formatDistanceKm(activity.distanceKm)}</dd>
                </div>}
                {activity.pace != null && Number.isFinite(activity.pace) && activity.pace >= 0 &&
                  ['RUNNING', 'CYCLING', 'SWIMMING'].includes(activity.exercise ?? '') && <div>
                    <dt>Pace</dt><dd>{formatPace(activity.pace)}</dd>
                  </div>}
                {activity.steps != null && <div>
                  <dt>Steps</dt><dd>{activity.steps}</dd>
                </div>}
              </dl>}
              {entries.length > 0 ? <details className="history-exercises" name="history-workout-details">
                <summary>{entries.length} {entries.length === 1 ? 'exercise' : 'exercises'} · {entries.map(entry => exerciseName(entry.exercise)).join(', ')}</summary>
                <div className="set-groups-scroll" tabIndex={0} role="region" aria-label="Exercise sets">
                  <table className="set-groups-table history-groups" aria-label="Exercise sets">
                    <thead><tr>
                      <th scope="col">Exercise</th>
                      <th scope="col">Sets</th>
                      {isGym && <th scope="col">Kg</th>}
                      <th scope="col">Reps</th>
                    </tr></thead>
                    {entries.map((entry, exerciseIndex) => <tbody key={exerciseIndex}>
                      {entry.setGroups.length === 0 ? <tr>
                        <th scope="row">{exerciseName(entry.exercise)}</th>
                        <td colSpan={isGym ? 3 : 2}>Not recorded</td>
                      </tr> : entry.setGroups.map((group, index) => <tr key={index}>
                        {index === 0 && <th scope="rowgroup" rowSpan={entry.setGroups.length}>{exerciseName(entry.exercise)}</th>}
                        <td>{group.setCount}</td>
                        {isGym && <td>{group.weightKg ?? '—'}</td>}
                        <td>{group.reps}</td>
                      </tr>)}
                    </tbody>)}
                  </table>
                </div>
              </details> : workout && <p>Exercise details not recorded.</p>}
              {activity.notes && <p className="activity-notes">{activity.notes}</p>}
              <div className="history-actions">
                <button type="button" className="history-edit" disabled={deletion.isPending} onClick={() => navigate(`/activities/${activity.id}/edit`)} aria-label={`Edit ${activityDescription(activity)}`}><OutlineIcon name="pencil" /><span>Edit</span></button>
                <button type="button" className="history-delete" disabled={deletion.isPending} onClick={() => confirmDelete(activity)} aria-label={`Delete ${activityDescription(activity)}`}>
                  <OutlineIcon name="trash" /><span>{deletion.isPending && deletion.variables === activity.id ? 'Deleting…' : 'Delete'}</span>
                </button>
              </div>
              {deletion.isError && deletion.variables === activity.id && <p role="alert" className="activity-form-message">{activityErrorMessage(deletion.error, 'delete')}</p>}
            </li>
          })}
        </ul>
      </section>
    ))}
      {entries.length > limit && <button className="history-show-more" type="button"
        aria-label={`Show more ${label(section)} sessions`}
        onClick={() => setVisibleCounts(counts => ({ ...counts, [section]: (counts[section] ?? historyBatchSize) + historyBatchSize }))}>
        Show more
      </button>}
    </>
  }

  function renderOtherCardio(entries: Activity[]) {
    const other = entries.filter(activity => !exercises.CARDIO.some(exercise => exercise === activity.exercise))
    return other.length > 0 && <details className="history-subsection" name="history-cardio">
      <HistorySummary title="Other cardio" count={other.length} />
      {renderDates(other, 'OTHER_CARDIO')}
    </details>
  }

  function renderOtherActivities() {
    const other = (activities ?? []).filter(activity => historySection(activity) === 'OTHER')
    return other.length > 0 && <details className="history-section" name="history-category">
      <HistorySummary title="Other activities" count={other.length} icon={activityIcons.GENERAL} />
      {renderDates(other, 'OTHER')}
    </details>
  }

  return (
    <section className="activity-history" aria-labelledby="activity-history-title">
      <h2 id="activity-history-title">Activity history</h2>
      <div className="activity-history-controls">
        <button type="button" className="edit-activity add-activity" onClick={() => navigate('/activities/new')}>Add activity</button>
      </div>
      {isPending && <p role="status">Loading activities…</p>}
      {isError && (
        <div role="alert" className="activity-error">
          <p>Could not load activities. Please try again.</p>
          <button type="button" disabled={isFetching} onClick={() => void refetch()}>
            {isFetching ? 'Retrying…' : 'Try again'}
          </button>
        </div>
      )}
      {!isError && activities?.length === 0 && <p role="status">No activities yet.</p>}
      {activities && activities.length > 0 && <div className="history-sections">
        {activityCategories.map(section => {
          const entries = activities.filter(activity => historySection(activity) === section)
          return <details key={section} className="history-section" name="history-category">
            <HistorySummary title={label(section)} count={entries.length} icon={activityIcons[section]} />
            {section === 'CARDIO' ? <div className="history-subsections">
              {exercises.CARDIO.map(exercise => {
                const sessions = entries.filter(activity => activity.exercise === exercise)
                return <details key={exercise} className="history-subsection" name="history-cardio">
                  <HistorySummary title={label(exercise)} count={sessions.length} icon={activityIcons[exercise]} />
                  {renderDates(sessions, exercise)}
                </details>
              })}
              {renderOtherCardio(entries)}
            </div> : renderDates(entries, section)}
          </details>
        })}
        {renderOtherActivities()}
      </div>}
    </section>
  )
}
