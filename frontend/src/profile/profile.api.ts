import axios from 'axios'

export interface UserProfile { id: number; username: string; createdAt: string }
export const profileQueryKey = ['profile'] as const
export async function getProfile(signal?: AbortSignal): Promise<UserProfile> {
  return (await axios.get<UserProfile>('/api/profile', { signal, timeout: 10000 })).data
}
export async function updateProfile(username: string): Promise<UserProfile> {
  return (await axios.patch<UserProfile>('/api/profile', { username }, { timeout: 10000 })).data
}
