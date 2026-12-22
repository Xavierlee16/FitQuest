import { formatDistanceKm } from '../shared/distance'
import { weekDateRange } from '../shared/calendar'
import { OutlineIcon } from '../shared/OutlineIcon'
import { activityIcons } from '../shared/activity-icons'
import { Goals } from '../goals/Goals'
import { useState } from 'react'
import { ActivityRecords } from './ActivityRecords'
import { useQuery } from '@tanstack/react-query'
import { getActivitySummary } from './activities.api'
import { activityCategories, exercises, formatDuration, label } from './activity-form'
import type { Category } from './activity-form'
import './dashboard.css'

export function Dashboard() {
  const [expanded, setExpanded] = useState<Category | null>(null)
  const { data, isPending, isError, isFetching, refetch } = useQuery({
    queryKey: ['activities', 'summary'],
    queryFn: ({ signal }) => getActivitySummary(signal),
    retry: 1,
    // Refresh a dashboard left open across the weekly boundary.
    refetchInterval: 60_000,
  })

  return (
    <section className="dashboard-layout" aria-label="Dashboard">
      <div className="dashboard-top-row">
      <div className="dashboard dashboard-summary">
      {isPending && <p role="status">Loading this week’s activities…</p>}
      {isError && <div role="alert" className="dashboard-error">
        <p>Could not load the dashboard. Please try again.</p>
        <button type="button" disabled={isFetching} onClick={() => void refetch()}>{isFetching ? 'Retrying…' : 'Try again'}</button>
      </div>}
      {data && <>
        <div className="dashboard-total">
          <div className="dashboard-total-heading">
            <h2>Activities This Week</h2>
            <p className="dashboard-week">{weekDateRange(data.week.startDate, data.week.endDate)}</p>
          </div>
          <p className="dashboard-total-count">{data.totalActivities}<span>{data.totalActivities === 1 ? 'activity logged' : 'activities logged'}</span></p>
          {data.totalActivities === 0 && <p className="dashboard-empty">No activities this week. Add an activity to get started.</p>}
        </div>
      </>}
      </div>
      <Goals />
      </div>
      {data && <div className="dashboard dashboard-categories">
          {activityCategories.map(kind => {
            const category = data.categories.find(item => item.category === kind)
            if (!category) return null
            const breakdown = kind === 'CARDIO'
              ? exercises.CARDIO.flatMap(exercise => category.exercises.filter(item => item.exercise === exercise))
              : category.exercises
            const isExpanded = expanded === category.category
            const detailsId = `dashboard-${category.category.toLowerCase()}-details`
            return <article className="dashboard-category" key={category.category}>
              <h3><span className="activity-kind-icon" aria-hidden="true"><OutlineIcon name={activityIcons[kind]} /></span>{label(kind)}</h3>
              <p className="dashboard-count">{category.activityCount} <span>{category.activityCount === 1 ? 'activity' : 'activities'}</span></p>
              <button className="text-action" type="button" aria-expanded={isExpanded} aria-controls={detailsId} aria-label={`${isExpanded ? 'View less' : 'View more'} ${category.category.toLowerCase()}`} onClick={() => setExpanded(isExpanded ? null : category.category)}>
                {isExpanded ? 'View Less' : 'View More'}
              </button>
              <div id={detailsId} hidden={!isExpanded} className="dashboard-details">
                {category.category === 'CARDIO' && category.totals && <dl className="dashboard-metrics">
                  <div><dt>Total distance</dt><dd>{formatDistanceKm(category.totals.distanceKm)} km</dd></div>
                  <div><dt>Total duration</dt><dd>{category.totals.durationSeconds === 0 ? '00:00:00' : formatDuration(category.totals.durationSeconds)}</dd></div>
                  <div><dt>Walking steps</dt><dd>{category.totals.steps.toLocaleString()}</dd></div>
                </dl>}
                <h4>{kind === 'CARDIO' ? 'Cardio exercises' : 'Exercise breakdown'}</h4>
                <dl className="dashboard-exercises">
                  {breakdown.map(exercise => <div key={exercise.exercise}>
                    <dt>{label(exercise.exercise)}</dt><dd>{exercise.activityCount}</dd>
                  </div>)}
                </dl>
                {isExpanded && <ActivityRecords category={category.category} />}
              </div>
            </article>
          })}
        </div>}
    </section>
  )
}
