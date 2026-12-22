import { formatDistanceKm } from '../shared/distance'
import { useQuery } from '@tanstack/react-query'
import { activityRecordsQueryKey, getActivityRecords } from './activities.api'
import type { ActivityRecordsResponse } from './activities.api'
import { formatDuration, label } from './activity-form'
import type { Category } from './activity-form'

function CardioRecords({ records }: { records: ActivityRecordsResponse['cardio'] }) {
  return <>{records.map(record => <section className="activity-record-exercise" key={record.exercise} aria-label={`${label(record.exercise)} records`}>
    <h5>{label(record.exercise)}</h5>
    <div className="activity-record-table-scroll" role="region" aria-label={`${label(record.exercise)} milestone records`} tabIndex={0}>
      <table className="activity-record-table cardio-record-table">
        <thead><tr><th scope="col">Distance</th><th scope="col">Completed</th><th scope="col">Fastest</th></tr></thead>
        <tbody>{record.milestones.map(milestone => <tr key={milestone.distanceKm}>
          <th scope="row">{formatDistanceKm(milestone.distanceKm)} km</th>
          <td>{milestone.completionCount.toLocaleString()}</td>
          <td>{milestone.fastestDurationSeconds === null ? <span aria-label="Not recorded">—</span> : formatDuration(milestone.fastestDurationSeconds)}</td>
        </tr>)}</tbody>
      </table>
    </div>
  </section>)}</>
}

function BodyweightRecords({ records, unrecorded }: { records: ActivityRecordsResponse['bodyweight']; unrecorded?: boolean }) {
  return <>{records.map(record => <section className="activity-record-exercise" key={record.exercise} aria-label={`${label(record.exercise)} records`}>
    <h5>{label(record.exercise)}</h5>
    <dl className="activity-record-metrics">
      {(record.highestRepsInSet === null) === Boolean(unrecorded) && <div><dt>Best Set</dt><dd>{record.highestRepsInSet === null ? 'Not recorded' : `${record.highestRepsInSet.toLocaleString()} reps`}</dd></div>}
      {(record.highestTotalRepsInSession === null) === Boolean(unrecorded) && <div><dt>Best Session</dt><dd>{record.highestTotalRepsInSession === null ? 'Not recorded' : `${record.highestTotalRepsInSession.toLocaleString()} reps`}</dd></div>}
    </dl>
  </section>)}</>
}

function GymRecords({ records }: { records: ActivityRecordsResponse['gym'] }) {
  return <>{records.map(record => <section className="activity-record-exercise" key={record.exercise} aria-label={`${label(record.exercise)} records`}>
    <h5>{label(record.exercise)}</h5>
    <dl className="activity-record-metrics">
      <div><dt>Heaviest Weight</dt><dd>{record.heaviestWeightKg === null ? 'Not recorded' : `${record.heaviestWeightKg} kg`}</dd></div>
    </dl>

  </section>)}</>
}

function CategoryRecords({ category, data }: { category: Category; data: ActivityRecordsResponse }) {
  let achieved
  let unrecorded
  if (category === 'CARDIO') {
    const milestones = (completed: boolean) => data.cardio
      .filter(record => record.exercise !== 'WALKING')
      .map(record => ({ ...record, milestones: record.milestones.filter(item => (item.completionCount > 0) === completed) }))
      .filter(record => record.milestones.length > 0)
    const completed = milestones(true)
    const pending = milestones(false)
    achieved = completed.length > 0 && <CardioRecords records={completed} />
    unrecorded = pending.length > 0 && <CardioRecords records={pending} />
  } else if (category === 'BODYWEIGHT') {
    const completed = data.bodyweight.filter(record => record.highestRepsInSet !== null || record.highestTotalRepsInSession !== null)
    const pending = data.bodyweight.filter(record => record.highestRepsInSet === null || record.highestTotalRepsInSession === null)
    achieved = completed.length > 0 && <BodyweightRecords records={completed} />
    unrecorded = pending.length > 0 && <BodyweightRecords records={pending} unrecorded />
  } else {
    const completed = data.gym.filter(record => record.heaviestWeightKg !== null)
    const pending = data.gym.filter(record => record.heaviestWeightKg === null)
    achieved = completed.length > 0 && <GymRecords records={completed} />
    unrecorded = pending.length > 0 && <GymRecords records={pending} />
  }

  return <>
    {achieved || <p>No {label(category)} records yet.</p>}
    {unrecorded && <details className="unrecorded-milestones">
      <summary>Unrecorded milestones</summary>
      {unrecorded}
    </details>}
  </>
}

export function ActivityRecords({ category }: { category: Category }) {
  const query = useQuery({
    queryKey: activityRecordsQueryKey,
    queryFn: ({ signal }) => getActivityRecords(signal),
    retry: 1,
  })

  return <section className="activity-records" aria-label={`${label(category)} progress and records`}>
    <h4>Progress &amp; Records <span>All-time</span></h4>
    {query.isPending && <p role="status">Loading records…</p>}
    {query.isError && <div role="alert">
      <p>Could not load records. Please try again.</p>
      <button type="button" disabled={query.isFetching} onClick={() => void query.refetch()}>{query.isFetching ? 'Retrying…' : 'Try again'}</button>
    </div>}
    {!query.isError && query.data && <CategoryRecords category={category} data={query.data} />}
  </section>
}
