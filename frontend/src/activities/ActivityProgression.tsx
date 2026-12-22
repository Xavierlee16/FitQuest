import { useQuery } from '@tanstack/react-query'
import { getActivityProgression, progressionQueryKey } from './activities.api'

export function ActivityProgression() {
  const query = useQuery({
    queryKey: progressionQueryKey,
    queryFn: ({ signal }) => getActivityProgression(signal),
    retry: 1,
  })
  return <section className="activity-progression" aria-labelledby="progression-title">
    <div className="dashboard-section-heading"><h2 id="progression-title">XP &amp; Level</h2><p>Activity XP follows workout tiers, with walking scored once per day. Each currently completed joined challenge contributes 50 XP.</p></div>
    {query.isPending && <p role="status">Loading progression…</p>}
    {query.isError && <div role="alert"><p>Could not load your progression.</p><button type="button" disabled={query.isFetching} onClick={() => void query.refetch()}>Try again</button></div>}
    {!query.isError && query.data && <>
      <div className="progression-values"><strong>Level {query.data.currentLevel}</strong><span>{query.data.totalXp.toLocaleString()} total XP</span></div>
      <progress aria-label="XP progress toward next level" max={query.data.xpIntoLevel + query.data.xpNeededForNextLevel} value={query.data.xpIntoLevel} />
      <dl className="xp-breakdown">
        <div><dt>Activity XP</dt><dd>{query.data.activityXp.toLocaleString()}</dd></div>
        <div><dt>Challenge XP</dt><dd>{query.data.challengeXp.toLocaleString()}</dd></div>
      </dl>
      <p className="muted">XP reflects your current activity history. Editing or deleting activities can reduce Activity and Challenge XP.</p>
      <p>{query.data.xpIntoLevel} / {query.data.xpIntoLevel + query.data.xpNeededForNextLevel} XP · {query.data.xpNeededForNextLevel} XP to next level</p>
      {query.data.totalXp === 0 && <p>Reach a workout or walking threshold to earn Activity XP.</p>}
    </>}
  </section>
}
