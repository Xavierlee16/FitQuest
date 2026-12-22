import axios from 'axios'

export interface Connection {
  id: number
  username: string
  isFollowing: boolean
  followsYou: boolean
  isFriend: boolean
}
export const socialQueryKey = ['social'] as const
export const connectionsQueryKey = [...socialQueryKey, 'connections'] as const
export const peopleQueryKey = (query: string) => [...socialQueryKey, 'search', query] as const

export async function searchPeople(query: string, signal?: AbortSignal): Promise<Connection[]> {
  return (await axios.get<Connection[]>('/api/users/search', { params: { q: query }, signal, timeout: 10000 })).data
}
export async function getConnections(signal?: AbortSignal): Promise<Connection[]> {
  return (await axios.get<Connection[]>('/api/follows', { signal, timeout: 10000 })).data
}
export async function setFollowing({ id, follow }: { id: number; follow: boolean }): Promise<void> {
  if (follow) await axios.post(`/api/users/${id}/follow`, {}, { timeout: 10000 })
  else await axios.delete(`/api/users/${id}/follow`, { timeout: 10000 })
}
export function socialError(error: unknown): string {
  if (axios.isAxiosError<{ message?: unknown }>(error)) {
    const message = error.response?.data?.message
    if (typeof message === 'string') return message
    if (Array.isArray(message) && message.every(item => typeof item === 'string')) return message.join(' ')
  }
  return 'Could not update this follow. Please try again.'
}
