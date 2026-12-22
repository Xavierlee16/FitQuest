import { activityCalendarDate } from '../shared/calendar'
export const exercises = {
  CARDIO: ['RUNNING', 'CYCLING', 'SWIMMING', 'WALKING'],
  BODYWEIGHT: ['PUSH_UP', 'SIT_UP', 'PULL_UP', 'MUSCLE_UP'],
  GYM: ['SQUAT', 'BENCH_PRESS', 'DEADLIFT', 'SHOULDER_PRESS', 'LAT_PULLDOWN', 'LEG_PRESS', 'BICEP_CURL', 'TRICEP_EXTENSION'],
} as const

export type Category = keyof typeof exercises
export const activityCategories = ['GYM', 'BODYWEIGHT', 'CARDIO'] as const satisfies readonly Category[]
export type Exercise = (typeof exercises)[Category][number]
export interface ActivityInput {
  activityType: Category
  exercise?: Exercise | null
  date: string
  notes?: string
  steps?: number
  durationSeconds?: number
  distanceKm?: number
  exercises?: WorkoutExercise[]
  setGroups?: { setCount: number; reps: number; weightKg?: number }[]
}

export function durationToSeconds(value: string): number {
  if (!/^\d{2,}:[0-5]\d:[0-5]\d$/.test(value)) {
    throw new Error('Enter duration as HH:MM:SS, with minutes and seconds from 00 to 59.')
  }
  const [hours, minutes, seconds] = value.split(':').map(Number)
  const total = hours * 3600 + minutes * 60 + seconds
  if (!Number.isSafeInteger(total) || total <= 0) throw new Error('Duration must be greater than zero.')
  return total
}

export function formatDuration(seconds: number): string {
  // Do not silently round pre-existing fractional values during editing.
  if (!Number.isSafeInteger(seconds) || seconds <= 0) return ''
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const remainder = seconds % 60
  return [hours, minutes, remainder].map(value => String(value).padStart(2, '0')).join(':')
}

export function label(value: string): string {
  return value.toLowerCase().replaceAll('_', ' ')
}

export function formatPace(minutesPerKm: number): string {
  const totalSeconds = Math.round(minutesPerKm * 60)
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')} /km`
}

export function readSetGroups(data: FormData, groupIds: number[], isGym: boolean, prefix = ''): NonNullable<ActivityInput['setGroups']> {
  if (groupIds.length === 0) throw new Error('Add at least one set group.')
  let sessionReps = 0
  return groupIds.map(id => {
    const setCount = Number(data.get(`setCount-${prefix}${id}`))
    const reps = Number(data.get(`reps-${prefix}${id}`))
    if (!Number.isSafeInteger(setCount) || setCount <= 0 || !Number.isSafeInteger(reps) || reps <= 0) {
      throw new Error('Sets and reps must be positive whole numbers.')
    }
    const groupReps = setCount * reps
    if (!Number.isSafeInteger(groupReps) || !Number.isSafeInteger(sessionReps + groupReps)) throw new Error('Set-group and session rep totals must be safe integers.')
    sessionReps += groupReps
    if (!isGym) return { setCount, reps }
    const rawWeight = data.get(`weightKg-${prefix}${id}`)
    const weightKg = Number(rawWeight)
    if (rawWeight == null || String(rawWeight).trim() === '' || !Number.isFinite(weightKg) || weightKg < 0) {
      throw new Error('Enter a weight of zero kilograms or greater for each group.')
    }
    return { setCount, reps, weightKg }
  })
}

export type ActivityPatch = Omit<ActivityInput, 'steps' | 'durationSeconds' | 'distanceKm' | 'setGroups' | 'exercises'> & {
  steps: number | null
  durationSeconds: number | null
  distanceKm: number | null
  setGroups: ActivityInput['setGroups'] | null
  exercises: WorkoutExercise[] | null
}

export function toActivityPatch(input: ActivityInput, originalDate: string | null): ActivityPatch {
  return {
    ...input,
    // Preserve any existing time component when the calendar date was not edited.
    date: originalDate && activityCalendarDate(originalDate) === input.date ? originalDate : input.date,
    notes: input.notes ?? '',
    steps: input.steps ?? null,
    durationSeconds: input.durationSeconds ?? null,
    distanceKm: input.distanceKm ?? null,
    setGroups: input.setGroups ?? null,
    exercises: input.exercises ?? null,
    exercise: input.exercise ?? null,
  }
}


export interface WorkoutExercise {
  exercise: Exercise
  setGroups: NonNullable<ActivityInput['setGroups']>
}
export interface WorkoutRow {
  id: number
  exercise: Exercise | ''
  groupIds: number[]
  initialGroups: NonNullable<ActivityInput['setGroups']>
}
export function workoutRows(activity?: { exercises?: WorkoutExercise[] | null; exercise: string | null; setGroups: ActivityInput['setGroups'] | null }): WorkoutRow[] {
  const entries = activity?.exercises ?? (activity?.exercise ? [{ exercise: activity.exercise as Exercise, setGroups: activity.setGroups ?? [] }] : [])
  return (entries.length ? entries : [{ exercise: '' as const, setGroups: [] }]).map((entry, id) => ({
    id, exercise: entry.exercise, groupIds: entry.setGroups.length ? entry.setGroups.map((_, index) => index) : [0], initialGroups: entry.setGroups,
  }))
}
export function readWorkoutExercises(data: FormData, rows: WorkoutRow[], category: 'GYM' | 'BODYWEIGHT'): WorkoutExercise[] {
  if (!rows.length) throw new Error('Add at least one exercise.')
  const seen = new Set<Exercise>()
  return rows.map(row => {
    if (!row.exercise || !exercises[category].some(value => value === row.exercise)) throw new Error('Choose an exercise for every row.')
    if (seen.has(row.exercise)) throw new Error('Use set groups for repeated sets of the same exercise.')
    seen.add(row.exercise)
    return { exercise: row.exercise, setGroups: readSetGroups(data, row.groupIds, category === 'GYM', row.id + '-') }
  })
}
