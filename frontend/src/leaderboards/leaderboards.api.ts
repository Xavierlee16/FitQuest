import axios from 'axios'
export type LeaderboardScope = 'global' | 'friends'
export interface LeaderboardEntry { id: number; username: string; score: number; rank: number; isCurrentUser: boolean }
export interface LeaderboardData {
  scope: LeaderboardScope
  week: { startDate: string; endDate: string; timeZone: string }
  totalUsers: number
  entries: LeaderboardEntry[]
  finalized?: boolean
  currentUser: LeaderboardEntry | null
  cutoffScore: number | null
}
export const leaderboardsQueryKey = ['activities', 'leaderboards'] as const
export async function getLeaderboard(scope: LeaderboardScope, signal?: AbortSignal, week?: string): Promise<LeaderboardData> {
  const { data } = await axios.get<LeaderboardData>('/api/leaderboards', { params: { scope, ...(week ? { week } : {}) }, signal })
  return data
}

export const leaderboardWeeksQueryKey = ['activities', 'leaderboard-weeks'] as const
export interface LeaderboardWeeks { currentWeek: string; finalizedWeeks: string[] }
export async function getLeaderboardWeeks(signal?: AbortSignal): Promise<LeaderboardWeeks> {
  return (await axios.get<LeaderboardWeeks>('/api/leaderboards/weeks', { signal })).data
}
