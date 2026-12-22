import { useNavigate } from 'react-router-dom'
import { ActivityForm } from './ActivityForm'

export function AddActivity() {
  const navigate = useNavigate()
  return <ActivityForm onClose={() => navigate('/activities')} />
}
