import { useQuery } from '@tanstack/react-query'
import { label } from '../activities/activity-form'
import { focusLabels } from '../goals/goals.api'
import { getRecommendation, recommendationQueryKey } from './recommendations.api'
import './recommendation.css'

export function Recommendation() {
  const query = useQuery({
    queryKey: recommendationQueryKey,
    queryFn: ({ signal }) => getRecommendation(signal),
    retry: 1,
    refetchInterval: 60_000,
  })
  const recommendation = query.data?.recommendation

  return <section className="recommendation" aria-labelledby="recommendation-title">
    <div className="dashboard-section-heading">
      <h2 id="recommendation-title">Recommendation</h2>
      <p>A next step toward your active goal deadlines.</p>
    </div>
    {query.isPending && <p role="status" className="recommendation-state">Loading recommendation…</p>}
    {query.isError && <div role="alert" className="recommendation-state">
      <p>Could not load your recommendation. Please try again.</p>
      <button type="button" disabled={query.isFetching} onClick={() => void query.refetch()}>
        {query.isFetching ? 'Retrying…' : 'Try again'}
      </button>
    </div>}
    {!query.isError && recommendation && <article className="recommendation-content">
      <p className="recommendation-context">
        <span>{recommendation.exercise ? label(recommendation.exercise) : 'Activity target'}</span>
        <span aria-hidden="true"> · </span>
        <span>{focusLabels[recommendation.focus]}</span>
        {recommendation.weightKg !== undefined && <span> · {recommendation.weightKg} kg</span>}
      </p>
      <h3>{recommendation.title}</h3>
      <p className="recommendation-message">{recommendation.message}</p>
    </article>}
    {!query.isError && query.data?.recommendation === null && <p className="recommendation-state">No recommendation right now</p>}
  </section>
}
