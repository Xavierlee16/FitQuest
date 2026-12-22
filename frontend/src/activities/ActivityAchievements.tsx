import { formatDistanceKm } from '../shared/distance'
import { useQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router-dom'
import { achievementsQueryKey, getActivityAchievements } from './activities.api'
import type { Achievement } from './activities.api'
import { label } from './activity-form'
import './achievements.css'

const filters = ['ALL', 'CARDIO', 'BODYWEIGHT', 'GYM'] as const
type Filter = typeof filters[number]

function achievementUnit(unit: Achievement['unit'], count: number) {
  if (count !== 1) return unit
  if (unit === 'activities') return 'activity'
  if (unit === 'reps') return 'rep'
  return unit
}

function milestoneTitle(achievement: Achievement) {
  if (achievement.category === 'GENERAL') return `${achievement.threshold} ${achievementUnit('activities', achievement.threshold)}`
  const exercise = label(achievement.exercise!)
  if (achievement.category === 'CARDIO') return `${exercise} · First ${formatDistanceKm(achievement.threshold)} km completion`
  return `${exercise} · ${achievement.threshold} ${achievementUnit(achievement.unit, achievement.threshold)}${achievement.category === 'BODYWEIGHT' ? ' in one session' : ''}`
}

function requirement(achievement: Achievement) {
  if (achievement.category === 'GENERAL') return `Log ${achievement.threshold} ${achievementUnit('activities', achievement.threshold)}.`
  if (achievement.category === 'CARDIO') return `Complete exactly ${formatDistanceKm(achievement.threshold)} km in one ${label(achievement.exercise!)} activity.`
  if (achievement.category === 'BODYWEIGHT') return `Complete at least ${achievement.threshold} ${achievementUnit('reps', achievement.threshold)} in one ${label(achievement.exercise!)} session.`
  return `Record a ${label(achievement.exercise!)} set at ${achievement.threshold} kg or heavier.`
}

export function AchievementsPage() {
  const [params] = useSearchParams()
  const filter = filters.find(value => value === params.get('category')) ?? 'ALL'
  return <ActivityAchievements collection filter={filter} />
}

export function ActivityAchievements({ collection = false, filter = 'ALL' }: { collection?: boolean; filter?: Filter }) {
  const query = useQuery({ queryKey: achievementsQueryKey, queryFn: ({ signal }) => getActivityAchievements(signal), retry: 1 })
  const achievements = query.data?.achievements ?? []
  const unlocked = achievements.filter(achievement => achievement.unlocked)
  const percentage = achievements.length ? Math.round(unlocked.length / achievements.length * 100) : 0
  const visible = filter === 'ALL' ? achievements : achievements.filter(achievement => achievement.category === filter)
  const Heading = collection ? 'h1' : 'h2'
  return <section className={collection ? 'achievement-collection' : 'activity-achievements'} aria-labelledby="achievements-title">
    {collection && <Link className="dashboard-back-link" to="/">← Back to Dashboard</Link>}
    <div className="dashboard-section-heading"><Heading id="achievements-title">Achievements</Heading><p>Your collection of milestones from activity history.</p></div>
    {query.isPending && <p role="status">Loading achievements…</p>}
    {query.isError && <div role="alert"><p>Could not load achievements.</p><button type="button" disabled={query.isFetching} onClick={() => void query.refetch()}>Try again</button></div>}
    {!query.isError && query.data && <>
      <div className="achievement-collection-progress">
        <p><strong>{unlocked.length} / {achievements.length} unlocked</strong><span>{percentage}% complete</span></p>
        <progress aria-label="Achievement collection progress" max="100" value={percentage} />
      </div>
      {collection ? <>
        <p className="muted">Milestones reflect your saved activities. Editing or deleting an activity may relock one.</p>
        <nav className="achievement-filters" aria-label="Achievement filters">{filters.map(value => <Link key={value} replace to={value === 'ALL' ? '/achievements' : `/achievements?category=${value}`} aria-current={filter === value ? 'page' : undefined}>{label(value)}</Link>)}</nav>
        <p className="muted">All includes general activity-count milestones.</p>
        {visible.length === 0 ? <p>No achievements available in this collection.</p> : <div className="achievement-collection-grid">{visible.map(achievement => <article key={achievement.key} className={`surface achievement-collection-card ${achievement.unlocked ? 'is-unlocked' : 'is-locked'}`}>
          <p className="achievement-state"><span aria-hidden="true">{achievement.unlocked ? '✓' : '○'}</span> {achievement.unlocked ? 'Unlocked' : 'Locked'} · {achievement.category === 'GENERAL' ? 'Activity count' : label(achievement.category)}</p>
          <h2>{milestoneTitle(achievement)}</h2><p>{requirement(achievement)}</p>
          {!achievement.unlocked && <p className="achievement-card-progress">{achievement.currentValue} / {achievement.target} {achievement.category === 'CARDIO'
            ? `exact-distance ${achievement.target === 1 ? 'completion' : 'completions'}`
            : achievementUnit(achievement.unit, achievement.target)}</p>}
        </article>)}</div>}
      </> : <>
        {unlocked.length === 0 ? <p>No achievements unlocked yet. Log an activity to get started.</p> : <>
          <h3 className="achievement-preview-title">Unlocked highlights</h3>
          <ul className="achievement-preview">{unlocked.slice(0, 3).map(achievement => <li key={achievement.key}><span aria-hidden="true">✓</span> {milestoneTitle(achievement)}</li>)}</ul>
        </>}
        {achievements.length > 0 && unlocked.length === achievements.length && <p>All milestones unlocked.</p>}
        {achievements.length === 0 && <p>No milestones available.</p>}
      </>}
    </>}
    {!collection && <Link className="text-action achievement-view-all" to="/achievements">View All<span className="sr-only"> achievements</span> →</Link>}
  </section>
}
