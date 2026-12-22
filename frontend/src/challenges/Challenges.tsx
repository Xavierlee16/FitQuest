import { formatDistanceKm } from '../shared/distance'
import { useState } from 'react'
import { weekDateRange } from '../shared/calendar'
import { OutlineIcon } from '../shared/OutlineIcon'
import { leaderboardsQueryKey } from '../leaderboards/leaderboards.api'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { progressionQueryKey } from '../activities/activities.api'
import { challengeError, challengesQueryKey, getChallenges, joinChallenge } from './challenges.api'
import type { Challenge } from './challenges.api'
import { activityIcons } from '../shared/activity-icons'
import { ChallengeStatusSelect } from './ChallengeStatusSelect'
import type { ChallengeFilter } from './ChallengeStatusSelect'
import './challenges.css'

const emptyMessages: Record<ChallengeFilter, string> = {
  ALL: 'No challenges available this week.',
  AVAILABLE: 'No unjoined challenges this week.',
  JOINED: 'No challenges in progress this week.',
  COMPLETED: 'No completed challenges this week.',
}

const categoryLabels = { GENERAL: 'General', CARDIO: 'Cardio', BODYWEIGHT: 'Bodyweight', GYM: 'Gym' }

function formatValue(value: number) {
  return value.toLocaleString(undefined, { maximumFractionDigits: 2 })
}

function valueLabel(value: number, challenge: Challenge) {
  if (challenge.metric === 'distanceKm') return `${formatDistanceKm(value)} km`
  let unit: string
  if (challenge.metric === 'steps') unit = value === 1 ? 'step' : 'steps'
  else if (challenge.category === 'GENERAL') unit = value === 1 ? 'activity' : 'activities'
  else unit = value === 1 ? 'session' : 'sessions'
  return `${formatValue(value)} ${unit}`
}

export function Challenges() {
  const [filter, setFilter] = useState<ChallengeFilter>('ALL')
  const client = useQueryClient()
  const query = useQuery({ queryKey: challengesQueryKey, queryFn: ({ signal }) => getChallenges(signal), retry: 1, refetchInterval: 60_000 })
  const join = useMutation({
    mutationFn: joinChallenge,
    onSuccess: async data => {
      client.setQueryData(challengesQueryKey, data)
      await Promise.all([
        client.invalidateQueries({ queryKey: challengesQueryKey }),
        client.invalidateQueries({ queryKey: progressionQueryKey }),
        client.invalidateQueries({ queryKey: leaderboardsQueryKey }),
      ])
    },
  })
  const visibleChallenges = query.data?.challenges.filter(challenge =>
    filter === 'ALL' || challenge.status === filter,
  )

  return <div className="challenges-page">
    <header className="challenges-heading">
      <h1>Weekly Challenges</h1>
      <div className="challenges-intro">
        <p>Join a challenge and earn 50 XP for completing it.</p>
        {query.data && <p className="muted">{weekDateRange(query.data.week.startDate, query.data.week.endDate)}</p>}
        <p className="muted">All activities from this week count, even before you join.</p>
      </div>
      {!query.isError && visibleChallenges && <ChallengeStatusSelect value={filter} onChange={setFilter} />}
    </header>
    {query.isPending && <p role="status">Loading challenges…</p>}
    {query.isError && <div role="alert"><p>Could not load challenges.</p><button disabled={query.isFetching} onClick={() => void query.refetch()}>Try again</button></div>}
    {!query.isError && visibleChallenges && <>
      {visibleChallenges.length === 0 && <p role="status">{emptyMessages[filter]}</p>}
      {visibleChallenges.length > 0 && <div className="challenges-grid">{visibleChallenges.map(challenge => {
        const title = challenge.title.replace(/\b(?:GENERAL|CARDIO|BODYWEIGHT|GYM)\b/g, category => category.toLowerCase())
          .replace(/\b(\d+(?:\.\d+)?)\s+km\b/g, (_, distance: string) => `${formatDistanceKm(Number(distance))} km`)
        return <article className="surface challenge-card" key={challenge.key}>
          <div className="challenge-meta"><span><span aria-hidden="true"><OutlineIcon name={activityIcons[challenge.category]} /></span> {categoryLabels[challenge.category]}</span><strong>+{challenge.rewardXp} XP</strong></div>
          <h2>{title}</h2><p>{challenge.description}</p>
          {challenge.status === 'AVAILABLE' ? <div className="challenge-action-row">
            <p className="challenge-target">Target: {valueLabel(challenge.target, challenge)}</p>
            <button className="challenge-join" disabled={join.isPending} onClick={() => join.mutate(challenge.key)}>{join.isPending && join.variables === challenge.key ? 'Joining…' : 'Join'}</button>
          </div> : challenge.status === 'COMPLETED' ? <div className="challenge-progress challenge-complete" role="status">
            <strong><span aria-hidden="true">✓ </span>Challenge complete</strong>
            <progress max="100" value={100} aria-label={`${title} progress`} />
            <p>{challenge.rewardXp} XP earned</p>
          </div> : <div className="challenge-progress">
            <div className="challenge-progress-line">
              <strong>{challenge.metric === 'distanceKm' ? formatDistanceKm(challenge.currentValue) : formatValue(challenge.currentValue)} of {valueLabel(challenge.target, challenge)}</strong>
              <span>{challenge.percentage}%</span>
            </div>
            <progress max="100" value={challenge.percentage} aria-label={`${title} progress`} />
            <div className="challenge-progress-line muted">
              <span>{valueLabel(challenge.remaining, challenge)} remaining</span>
              <span className="challenge-in-progress">In progress</span>
            </div>
          </div>}
          {join.isError && join.variables === challenge.key && <p role="alert">{challengeError(join.error)}</p>}
        </article>
      })}</div>}
    </>}
  </div>
}
