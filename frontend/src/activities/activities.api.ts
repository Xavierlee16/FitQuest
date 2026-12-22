import axios from 'axios'
import type { ActivityInput, ActivityPatch, Category, Exercise, WorkoutExercise } from './activity-form'

export interface Activity {
  id: number
  activityType: string | null
  date: string | null
  exercise: string | null
  durationSeconds: number | null
  distanceKm: number | null
  pace?: number | null
  steps: number | null
  setGroups: { setCount: number; reps: number; weightKg?: number }[] | null
  exercises?: WorkoutExercise[] | null
  notes: string | null
}

export async function getActivities(signal?: AbortSignal): Promise<Activity[]> {
  const { data } = await axios.get<Activity[]>('/api/activities', {
    signal,
    timeout: 10000,
  })
  return data
}

export async function createActivity(input: ActivityInput): Promise<Activity> {
  const { data } = await axios.post<Activity>('/api/activities', input, { timeout: 10000 })
  return data
}

export function activityErrorMessage(error: unknown, action: 'save' | 'delete' = 'save'): string {
  if (axios.isAxiosError<{ message?: unknown }>(error)) {
    const message = error.response?.data?.message
    if (typeof message === 'string') return message
    if (Array.isArray(message) && message.every(item => typeof item === 'string')) return message.join(' ')
    return `Could not ${action} the activity. Please check your connection and try again.`
  }
  return error instanceof Error ? error.message : `Could not ${action} the activity. Please try again.`
}

export async function updateActivity(id: number, input: ActivityPatch): Promise<Activity> {
  const { data } = await axios.patch<Activity>(`/api/activities/${id}`, input, { timeout: 10000 })
  return data
}

export async function deleteActivity(id: number): Promise<void> {
  await axios.delete(`/api/activities/${id}`, { timeout: 10000 })
}

export interface ActivitySummary {
  week: { startDate: string; endDate: string; timeZone: string }
  totalActivities: number
  categories: {
    category: Category
    activityCount: number
    exercises: { exercise: Exercise; activityCount: number }[]
    totals?: { distanceKm: number; durationSeconds: number; steps: number }
  }[]
}

export async function getActivitySummary(signal?: AbortSignal): Promise<ActivitySummary> {
  const { data } = await axios.get<ActivitySummary>('/api/activities/summary', { signal, timeout: 10000 })
  return data
}

export interface ActivityRecordsResponse {
  cardio: {
    exercise: Exercise
    milestones: { distanceKm: number; completionCount: number; fastestDurationSeconds: number | null }[]
  }[]
  bodyweight: {
    exercise: Exercise
    highestRepsInSet: number | null
    highestTotalRepsInSession: number | null
  }[]
  gym: {
    exercise: Exercise
    heaviestWeightKg: number | null
  }[]
}

export const activityRecordsQueryKey = ['activities', 'records'] as const

export async function getActivityRecords(signal?: AbortSignal): Promise<ActivityRecordsResponse> {
  const { data } = await axios.get<ActivityRecordsResponse>('/api/activities/records', { signal, timeout: 10000 })
  return data
}

export interface ActivityProgression {
  challengeXp: number
  activityXp: number
  totalXp: number
  currentLevel: number
  xpIntoLevel: number
  xpNeededForNextLevel: number
}

export const progressionQueryKey = ['activities', 'progression'] as const

export async function getActivityProgression(signal?: AbortSignal): Promise<ActivityProgression> {
  const { data } = await axios.get<ActivityProgression>('/api/activities/progression', { signal, timeout: 10000 })
  return data
}

export interface Achievement {
  key: string
  category: 'GENERAL' | Category
  exercise: Exercise | null
  threshold: number
  unit: 'activities' | 'km' | 'reps' | 'kg'
  currentValue: number
  target: number
  unlocked: boolean
}
export const achievementsQueryKey = ['activities', 'achievements'] as const
export async function getActivityAchievements(signal?: AbortSignal): Promise<{ achievements: Achievement[] }> {
  return (await axios.get<{ achievements: Achievement[] }>('/api/activities/achievements', { signal, timeout: 10000 })).data
}

export interface ActivityStreaksResponse {
  currentStreak: number
  longestStreak: number
}
export const streaksQueryKey = ['activities', 'streaks'] as const
export async function getActivityStreaks(signal?: AbortSignal): Promise<ActivityStreaksResponse> {
  return (await axios.get<ActivityStreaksResponse>('/api/activities/streaks', { signal, timeout: 10000 })).data
}
