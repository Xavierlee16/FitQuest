import axios from 'axios'
import type { Exercise } from '../activities/activity-form'
import type { GoalCategory, GoalFocus } from '../goals/goals.api'

export interface RecommendationResponse {
  week: { startDate: string; endDate: string; timeZone: string }
  recommendation: {
    key: string
    title: string
    message: string
    category: GoalCategory
    priority: number
    goalId: number
    exercise: Exercise | null
    weightKg?: number
    focus: GoalFocus
  } | null
}

// Both ['activities'] and ['activities', 'goals'] invalidations refresh this dependent query.
export const recommendationQueryKey = ['activities', 'goals', 'recommendation'] as const

export async function getRecommendation(signal?: AbortSignal): Promise<RecommendationResponse> {
  const { data } = await axios.get<RecommendationResponse>('/api/recommendations', { signal, timeout: 10000 })
  return data
}
