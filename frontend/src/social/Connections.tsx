import { leaderboardsQueryKey } from '../leaderboards/leaderboards.api'
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { connectionsQueryKey, getConnections, peopleQueryKey, searchPeople, setFollowing, socialError, socialQueryKey } from './social.api'
import './social.css'

const views = ['Find people', 'Following', 'Followers', 'Friends'] as const
export function Connections() {
  const [view, setView] = useState<typeof views[number]>('Find people')
  const [input, setInput] = useState('')
  const [query, setQuery] = useState('')
  const client = useQueryClient()
  const search = useQuery({ queryKey: peopleQueryKey(query), queryFn: ({ signal }) => searchPeople(query, signal), enabled: view === 'Find people' && query.length >= 2, retry: 1 })
  const connections = useQuery({ queryKey: connectionsQueryKey, queryFn: ({ signal }) => getConnections(signal), enabled: view !== 'Find people', retry: 1 })
  const change = useMutation({ mutationFn: setFollowing, onSuccess: () => Promise.all([client.invalidateQueries({ queryKey: socialQueryKey }), client.invalidateQueries({ queryKey: leaderboardsQueryKey })]) })
  const results = view === 'Find people' ? search : connections
  const requested = view !== 'Find people' || query.length >= 2
  const people = (results.data ?? []).filter(person => view === 'Following' ? person.isFollowing : view === 'Followers' ? person.followsYou : view === 'Friends' ? person.isFriend : true)

  return <section className="connections surface" aria-labelledby="connections-title">
    <div><h2 id="connections-title">Connections</h2><p>Follow other FitQuest users. When you follow each other, you’re Friends.</p></div>
    <div className="connection-filters" role="group" aria-label="Connection views">
      {views.map(item => <button key={item} type="button" aria-pressed={view === item} disabled={change.isPending} onClick={() => { setView(item); change.reset() }}>{item}</button>)}
    </div>
    {view === 'Find people' && <form className="people-search" onSubmit={event => {
      event.preventDefault()
      if (change.isPending) return
      const next = input.trim().toLowerCase()
      if (next.length < 2) return
      change.reset()
      setQuery(next)
      if (next === query) void search.refetch()
    }}>
      <label htmlFor="people-search">Find by username</label>
      <div><input id="people-search" value={input} onChange={event => setInput(event.target.value)} minLength={2} maxLength={40} pattern="[a-zA-Z0-9_]+" placeholder="Enter at least 2 characters" required /><button type="submit" disabled={change.isPending}>Search</button></div>
    </form>}
    {change.isError && <p role="alert">{socialError(change.error)}</p>}
    {change.isSuccess && <p role="status">{change.variables.follow ? 'Following updated.' : 'Unfollowed.'}</p>}
    {requested && results.isPending && <p role="status">Loading people…</p>}
    {requested && results.isError && <div role="alert"><p>Could not load people.</p><button disabled={results.isFetching} onClick={() => void results.refetch()}>Try again</button></div>}
    {requested && !results.isError && results.data && <>
      {view === 'Find people' && <p className="muted">Results for “{query}”. Up to 20 matches; refine your search if needed.</p>}
      {people.length === 0 && <p>{view === 'Find people' ? 'No matching users.' : view === 'Friends' ? 'No mutual follows yet.' : view === 'Followers' ? 'No followers yet.' : 'You’re not following anyone yet.'}</p>}
      <ul className="connection-list">
        {people.map(person => <li key={person.id}>
          <div><strong>{person.username}</strong><p className="muted">{person.isFriend ? 'Friends · You follow each other' : person.followsYou ? 'Follows you' : person.isFollowing ? 'Following' : 'FitQuest user'}</p></div>
          <button type="button" aria-label={`${person.isFollowing ? 'Unfollow' : 'Follow'} ${person.username}`} disabled={change.isPending} onClick={() => change.mutate({ id: person.id, follow: !person.isFollowing })}>{change.isPending && change.variables.id === person.id ? 'Updating…' : person.isFollowing ? 'Unfollow' : person.followsYou ? 'Follow back' : 'Follow'}</button>
        </li>)}
      </ul>
    </>}
  </section>
}
