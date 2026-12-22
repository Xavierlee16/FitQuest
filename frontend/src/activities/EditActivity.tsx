import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ActivityForm } from './ActivityForm'
import { getActivities } from './activities.api'

export function EditActivity() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const activityId = Number(id)
  const validId = /^[1-9]\d*$/.test(id ?? '') && Number.isSafeInteger(activityId)
  const query = useQuery({
    queryKey: ['activities'],
    queryFn: ({ signal }) => getActivities(signal),
    select: activities => activities.find(activity => activity.id === activityId),
    enabled: validId,
    retry: 1,
  })

  if (validId && query.isSuccess && query.data) {
    return <ActivityForm key={query.data.id} activity={query.data} onClose={() => navigate('/activities')} />
  }

  return <section className="activity-form-section" aria-labelledby="edit-activity-title">
    <h2 id="edit-activity-title">Edit activity</h2>
    {!validId ? <p role="alert">Invalid activity ID.</p>
      : query.isPending ? <p role="status">Loading activity…</p>
        : query.isError ? <div role="alert">
          <p>Could not load the activity. Please try again.</p>
          <button type="button" disabled={query.isFetching} onClick={() => void query.refetch()}>
            {query.isFetching ? 'Retrying…' : 'Try again'}
          </button>
        </div>
          : <p role="alert">Activity not found. It may have been deleted.</p>}
    <Link to="/activities">Back to Activity History</Link>
  </section>
}
