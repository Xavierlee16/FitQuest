import axios from 'axios'

export interface Challenge {
  key: string
  category: 'GENERAL' | 'CARDIO' | 'BODYWEIGHT' | 'GYM'
  exercise: string | null
  metric: 'distanceKm' | 'steps' | 'activityCount'
  target: number
  title: string
  description: string
  status: 'AVAILABLE' | 'JOINED' | 'COMPLETED'
  currentValue: number
  remaining: number
  percentage: number
  rewardXp: number
}
export interface ChallengesResponse {
  week: { startDate: string; endDate: string; timeZone: string }
  challenges: Challenge[]
}
export const challengesQueryKey = ['activities', 'challenges'] as const
export async function getChallenges(signal?: AbortSignal): Promise<ChallengesResponse> {
  return (await axios.get<ChallengesResponse>('/api/challenges', { signal, timeout: 10000 })).data
}
export async function joinChallenge(key: string): Promise<ChallengesResponse> {
  return (await axios.post<ChallengesResponse>(`/api/challenges/${encodeURIComponent(key)}/join`, {}, { timeout: 10000 })).data
}
export function challengeError(error: unknown) {
  if (axios.isAxiosError<{ message?: unknown }>(error)) {
    const message = error.response?.data?.message
    if (typeof message === 'string') return message
    if (Array.isArray(message) && message.every(value => typeof value === 'string')) return message.join(' ')
  }
  return 'Could not join this challenge. Please try again.'
}
