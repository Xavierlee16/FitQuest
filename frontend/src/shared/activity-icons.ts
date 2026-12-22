import type { IconName } from './OutlineIcon'

export const activityIcons = {
  GENERAL: 'general',
  GYM: 'gym',
  BODYWEIGHT: 'bodyweight',
  CARDIO: 'cardio',
  RUNNING: 'running',
  CYCLING: 'cycling',
  SWIMMING: 'swimming',
  WALKING: 'walking',
} as const satisfies Record<string, IconName>
