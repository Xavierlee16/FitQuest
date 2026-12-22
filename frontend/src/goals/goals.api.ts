import axios from 'axios'
import type { Category, Exercise } from '../activities/activity-form'

export type GoalCategory = 'GENERAL' | Category
export type GoalMetric = 'activityCount' | 'distanceKm' | 'durationSeconds' | 'steps' | 'totalReps' | 'repsAtWeight' | 'weightKg'
export type GoalFocus = 'ENDURANCE' | 'DURATION' | 'DISTANCE' | 'CONSISTENCY' | 'STEPS' | 'REP_VOLUME' | 'SESSION_FREQUENCY' | 'REPS_AT_WEIGHT' | 'TARGET_WEIGHT'
export interface GoalInput {
  startDate: string
  endDate: string
  weightKg: number | null
  focus: GoalFocus
  category: GoalCategory
  exercise: Exercise | null
  metric: GoalMetric
  target: number
  isActive: boolean
}
export interface Goal extends Omit<GoalInput, 'startDate' | 'endDate'> {
  startDate: string | null
  endDate: string | null
  status: 'ACTIVE' | 'INACTIVE' | 'COMPLETED' | 'EXPIRED'
  daysRemaining: number | null
  timeZone: string
  id: number
  needsReview: boolean
  currentValue: number
  percentage: number
}
export async function getGoals(signal?: AbortSignal): Promise<Goal[]> {
  return (await axios.get<Goal[]>('/api/goals', { signal, timeout: 10000 })).data
}
export async function saveGoal(input: GoalInput, id?: number): Promise<Goal> {
  return id === undefined
    ? (await axios.post<Goal>('/api/goals', input, { timeout: 10000 })).data
    : (await axios.patch<Goal>(`/api/goals/${id}`, input, { timeout: 10000 })).data
}
export async function deleteGoal(id: number): Promise<void> {
  await axios.delete(`/api/goals/${id}`, { timeout: 10000 })
}
export function goalError(error: unknown): string {
  if (axios.isAxiosError<{ message?: unknown }>(error)) {
    const message = error.response?.data?.message
    if (typeof message === 'string') return message
    if (Array.isArray(message) && message.every(value => typeof value === 'string')) return message.join(' ')
  }
  return error instanceof Error && !axios.isAxiosError(error) ? error.message : 'Could not save this change. Please try again.'
}

export function metricsFor(category: GoalCategory, exercise: string | null, focus: GoalFocus = 'SESSION_FREQUENCY'): GoalMetric[] {
  if (category === 'GENERAL') return ['activityCount']
  if (category === 'GYM') return focus === 'REPS_AT_WEIGHT' ? ['repsAtWeight'] : focus === 'TARGET_WEIGHT' ? ['weightKg'] : focus === 'SESSION_FREQUENCY' ? ['activityCount'] : []
  if (!exercise) return []
  if (category === 'CARDIO' && exercise === 'WALKING') return focus === 'STEPS' ? ['steps'] : []
  if (focus === 'SESSION_FREQUENCY') return ['activityCount']
  if (category === 'BODYWEIGHT') return focus === 'REP_VOLUME' ? ['totalReps'] : []
  return focus === 'DISTANCE' ? ['distanceKm'] : focus === 'DURATION' ? ['durationSeconds'] : []
}
export const metricLabels: Record<GoalMetric, string> = {
  activityCount: 'Activities / sessions', distanceKm: 'Distance (km)', durationSeconds: 'Duration (HH:MM:SS)', steps: 'Steps', totalReps: 'Total reps', repsAtWeight: 'Reps in one session', weightKg: 'Weight (kg)',
}

export function focusesFor(category: GoalCategory, exercise: string | null): GoalFocus[] {
  if (category === 'GENERAL') return ['CONSISTENCY']
  if (!exercise) return []
  if (category === 'CARDIO') return exercise === 'WALKING' ? ['STEPS'] : ['DISTANCE', 'DURATION', 'SESSION_FREQUENCY']
  if (category === 'BODYWEIGHT') return ['REP_VOLUME', 'SESSION_FREQUENCY']
  return ['SESSION_FREQUENCY', 'REPS_AT_WEIGHT', 'TARGET_WEIGHT']
}
export const focusLabels: Record<GoalFocus, string> = {
  DURATION: 'Duration', ENDURANCE: 'Endurance (legacy)', DISTANCE: 'Distance', CONSISTENCY: 'Consistency', STEPS: 'Steps', REP_VOLUME: 'Rep volume', SESSION_FREQUENCY: 'Session frequency', REPS_AT_WEIGHT: 'Reps at weight', TARGET_WEIGHT: 'Target weight',
}

export async function finishGoal(id: number): Promise<{ result: Goal | null }> {
  return (await axios.post<{ result: Goal | null }>(`/api/goals/${id}/finish`, {}, { timeout: 10000 })).data
}

export const goalDeleteConfirmation = 'Delete this goal?\nThis permanently removes the goal.\nYour logged activities will not be affected.'

export { singaporeDate as localGoalDate, inclusiveEndDate as goalEndDate } from '../shared/calendar'
