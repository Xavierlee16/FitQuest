import { useCallback, useEffect, useRef } from 'react'
import { useBlocker } from 'react-router-dom'

type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement

function fields(scope: ParentNode | null): Field[] {
  return Array.from(scope?.querySelectorAll<Field>('input[name], select[name], textarea[name]') ?? [])
}

export function useActivityDraft(isEditing: boolean) {
  const form = useRef<HTMLFormElement | null>(null)
  const metricsRef = useRef<HTMLDivElement | null>(null)
  const initial = useRef(new Map<string, string>())
  const leaving = useRef(false)
  const formRef = useCallback((element: HTMLFormElement | null) => {
    form.current = element
    if (element) initial.current = new Map(fields(element).map(field => [field.name, field.value]))
  }, [])

  // Read current values at the point of navigation, including incomplete fields.
  const isDirty = useCallback(() => {
    if (!form.current || leaving.current) return false
    const current = fields(form.current)
    return current.length !== initial.current.size || current.some(field => initial.current.get(field.name) !== field.value)
  }, [])
  const blocker = useBlocker(isDirty)
  useEffect(() => {
    if (blocker.state !== 'blocked') return
    const message = isEditing ? 'Leave without saving your changes to this activity?' : 'Leave without saving this new activity?'
    if (window.confirm(message)) blocker.proceed()
    else blocker.reset()
  }, [blocker, isEditing])

  useEffect(() => {
    function beforeUnload(event: BeforeUnloadEvent) {
      if (!isDirty()) return
      event.preventDefault()
      event.returnValue = true
    }
    window.addEventListener('beforeunload', beforeUnload)
    return () => window.removeEventListener('beforeunload', beforeUnload)
  }, [isDirty])

  function confirmReset(scope: ParentNode | null, message: string) {
    const changed = fields(scope).some(field => {
      const original = initial.current.get(field.name)
      if (original !== undefined) return original !== field.value
      // An untouched new set group starts with one set and blank metrics.
      return field.value !== (field.name.startsWith('setCount-') ? '1' : '')
    })
    return !changed || window.confirm(message)
  }

  function confirmCancel() {
    const message = isEditing ? 'Discard your changes to this activity?' : 'Discard this new activity?'
    if (isDirty() && !window.confirm(message)) return false
    leaving.current = true
    return true
  }

  return { formRef, metricsRef, confirmReset, confirmCancel, markSaved: () => { leaving.current = true } }
}
