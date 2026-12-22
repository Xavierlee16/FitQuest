import { Link } from 'react-router-dom'
import { leaderboardsQueryKey } from '../leaderboards/leaderboards.api'
import { Connections } from '../social/Connections'
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ActivityProgression } from '../activities/ActivityProgression'
import { ActivityStreaks } from '../activities/ActivityStreaks'
import { achievementsQueryKey, getActivities, getActivityAchievements } from '../activities/activities.api'

import { getProfile, profileQueryKey, updateProfile } from './profile.api'
import { goalError } from '../goals/goals.api'

export function Profile() {
  const [name, setName] = useState<string | null>(null)
  const client = useQueryClient()
  const profile = useQuery({ queryKey: profileQueryKey, queryFn: ({ signal }) => getProfile(signal), retry: 1 })
  const save = useMutation({ mutationFn: updateProfile, onSuccess: data => {
    client.setQueryData(profileQueryKey, data)
    void client.invalidateQueries({ queryKey: leaderboardsQueryKey })
    setName(null)
  } })
  const activities = useQuery({ queryKey: ['activities'], queryFn: ({ signal }) => getActivities(signal), retry: 1 })
  const achievements = useQuery({ queryKey: achievementsQueryKey, queryFn: ({ signal }) => getActivityAchievements(signal), retry: 1 })

  return <div className="profile-page">
    <div><h1>Profile</h1><p>Your fitness journey, at a glance.</p></div>
    <section className="profile-identity surface" aria-labelledby="profile-name-title">
      <h2 id="profile-name-title">Username</h2>
      {profile.isPending && <p role="status">Loading profile…</p>}
      {profile.isError && <div role="alert"><p>Could not load your profile.</p><button onClick={() => void profile.refetch()}>Try again</button></div>}
      {!profile.isError && profile.data && <form onSubmit={event => {
        event.preventDefault()
        save.mutate((name ?? profile.data.username).trim().toLowerCase())
      }}>
        <label htmlFor="display-name">Username</label>
        <div className="profile-name-controls"><input id="display-name" autoComplete="username" required minLength={3} maxLength={40} pattern="[a-zA-Z0-9_]+" disabled={save.isPending} value={name ?? profile.data.username} onChange={event => { setName(event.target.value); save.reset() }} /><button type="submit" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save username'}</button></div>
        <p className="muted">3–40 letters, numbers or underscores. Usernames are unique and saved in lowercase.</p>
        {save.isError && <p role="alert">{goalError(save.error)}</p>}
        {save.isSuccess && <p role="status">Username saved.</p>}
      </form>}
    </section>
    <div className="profile-grid"><ActivityProgression /><ActivityStreaks /></div>
    <section className="surface" aria-labelledby="profile-lifetime-title">
      <h2 id="profile-lifetime-title">Lifetime activity</h2>
      <div className="profile-grid">
        <div><h3>Total Activities</h3>
          {activities.isPending && <p role="status">Loading total activities…</p>}
          {activities.isError && <div role="alert"><p>Could not load total activities.</p><button disabled={activities.isFetching} onClick={() => void activities.refetch()}>Try again</button></div>}
          {!activities.isError && activities.data && <p className="profile-stat">{activities.data.length.toLocaleString()}</p>}
        </div>
        <div><h3>Unlocked Achievements</h3>
          {achievements.isPending && <p role="status">Loading achievements…</p>}
          {achievements.isError && <div role="alert"><p>Could not load achievements.</p><button disabled={achievements.isFetching} onClick={() => void achievements.refetch()}>Try again</button></div>}
          {!achievements.isError && achievements.data && <p className="profile-stat">{achievements.data.achievements.filter(item => item.unlocked).length.toLocaleString()}</p>}
        </div>
      </div>
    </section>
    <section className="surface"><h2>Need a quick guide?</h2><Link to="/guide">How FitQuest Works</Link></section>
    <Connections />

  </div>
}
