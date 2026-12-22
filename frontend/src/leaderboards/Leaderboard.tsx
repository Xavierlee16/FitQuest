import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getLeaderboard, leaderboardsQueryKey, getLeaderboardWeeks, leaderboardWeeksQueryKey } from './leaderboards.api'
import type { LeaderboardScope } from './leaderboards.api'
import './leaderboards.css'

export function Leaderboard() {
  const [scope, setScope] = useState<LeaderboardScope>('global')
  const [week, setWeek] = useState('')
  const weeks = useQuery({ queryKey: leaderboardWeeksQueryKey, queryFn: ({ signal }) => getLeaderboardWeeks(signal), retry: 1, refetchInterval: 60_000 })
  const query = useQuery({
    queryKey: [...leaderboardsQueryKey, scope, week || 'current'],
    queryFn: ({ signal }) => getLeaderboard(scope, signal, week || undefined),
    retry: 1, refetchInterval: 60_000,
  })
  const data = query.data
  return <div className="leaderboard-page">
    <header><h1>Leaderboard</h1></header>
    <label className="leaderboard-week">Week<select value={week} onChange={event => setWeek(event.target.value)}>
      <option value="">Current Week</option>
      {(weeks.data?.finalizedWeeks ?? []).map(start => <option key={start} value={start}>Week of {start}</option>)}
    </select></label>
    {weeks.isError && <p role="alert">Could not load past weeks. <button onClick={() => void weeks.refetch()}>Retry weeks</button></p>}
    <div className="connection-filters" role="group" aria-label="Leaderboard views">
      {(['global', 'friends'] as const).map(view => <button key={view} aria-pressed={scope === view} onClick={() => setScope(view)}>{view === 'global' ? 'Global' : 'Friends'}</button>)}
    </div>
    {query.isPending && <p role="status">Loading leaderboard…</p>}
    {query.isError && <div role="alert"><p>Could not load leaderboard.</p><button disabled={query.isFetching} onClick={() => void query.refetch()}>Try again</button></div>}
    {!query.isError && data && <>
      <p className="muted">{data.week.startDate} – {data.week.endDate}{data.finalized && <span className="muted"> · Finalized</span>}</p>
      {scope === 'friends' && data.totalUsers === 1 && <p>No mutual follows yet. Your score is shown below.</p>}
      {data.entries.every(entry => entry.score === 0) && <p>{data.finalized ? 'No points recorded for this week.' : 'No points yet this week. Log an activity to get started.'}</p>}
      <section className="surface" aria-label="Weekly rankings">
        <ol className="leaderboard-list">{data.entries.map(entry => <li key={entry.id} className={entry.isCurrentUser ? 'leaderboard-self' : undefined}>
          <span aria-label={`Rank ${entry.rank}`}>#{entry.rank}</span>
          <strong>{entry.username}{entry.isCurrentUser && <span className="muted"> · You</span>}</strong>
          <span>{entry.score.toLocaleString()} points</span>
        </li>)}</ol>
      </section>
      {!data.currentUser && <p>You were not ranked in this week.</p>}
      {data.currentUser && data.currentUser.rank > 20 && <section className="surface" aria-labelledby="your-rank">
        <h2 id="your-rank">Your ranking</h2>
        <p><strong>#{data.currentUser.rank} · {data.currentUser.username}</strong> · {data.currentUser.score.toLocaleString()} points</p>
        {data.cutoffScore !== null && <p>{data.finalized ? <>Top 20 cutoff: {data.cutoffScore.toLocaleString()} points.</> : <>Score above {data.cutoffScore.toLocaleString()} points to break into the Top 20.</>}</p>}
      </section>}
    </>}
  </div>
}
