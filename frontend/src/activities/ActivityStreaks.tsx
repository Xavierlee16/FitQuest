import { useQuery } from '@tanstack/react-query'
import { getActivityStreaks, streaksQueryKey } from './activities.api'

export function ActivityStreaks() {
  const query = useQuery({
    queryKey: streaksQueryKey,
    queryFn: ({ signal }) => getActivityStreaks(signal),
    retry: 1,
    // A streak can expire at midnight without an activity mutation.
    refetchInterval: 60_000,
  })
  return <section className="activity-streaks" aria-labelledby="streaks-title">
    <div className="dashboard-section-heading"><h2 id="streaks-title">Streaks</h2></div>
    {query.isPending && <p role="status">Loading streaks…</p>}
    {query.isError && <div role="alert"><p>Could not load your streaks.</p><button type="button" disabled={query.isFetching} onClick={() => void query.refetch()}>Try again</button></div>}
    {!query.isError && query.data && <>
      <dl className="streak-values">
        <div><dt>Current Streak</dt><dd>{query.data.currentStreak} {query.data.currentStreak === 1 ? 'day' : 'days'}</dd></div>
        <div><dt>Longest Streak</dt><dd>{query.data.longestStreak} {query.data.longestStreak === 1 ? 'day' : 'days'}</dd></div>
      </dl>
      {query.data.longestStreak === 0 ? <p>Log an activity to start your first streak.</p> : <p>One active day counts once. Your current streak can end today or yesterday.</p>}
    </>}
  </section>
}
