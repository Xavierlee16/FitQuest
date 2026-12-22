import type { Dispatch, SetStateAction } from 'react'
import { exercises, label } from './activity-form'
import type { Exercise, WorkoutRow } from './activity-form'

export function WorkoutFields({ category, rows, setRows, confirmReset, addRow }: {
  category: 'GYM' | 'BODYWEIGHT'
  rows: WorkoutRow[]
  setRows: Dispatch<SetStateAction<WorkoutRow[]>>
  confirmReset: (scope: ParentNode | null, message: string) => boolean
  addRow: () => void
}) {
  const update = (id: number, change: Partial<WorkoutRow>) => setRows(previous => previous.map(row => row.id === id ? { ...row, ...change } : row))
  return <div className="workout-exercises">
    <p className="muted">One workout session. Add only the exercises you performed.</p>
    {category === 'GYM' && <p className="set-groups-hint">Weight (kg): per dumbbell; total bar + plates for barbells; displayed resistance for machines. Equipment variants are not tracked separately.</p>}
    <p className="set-groups-hint">Sets with 5+ reps earn Workout Points. Lower-rep sets are still valid for Records and Goals.</p>
    {rows.map((row, rowIndex) => <div className="workout-exercise" data-workout-exercise key={row.id}>
      <div className="workout-exercise-heading">
        <label>Exercise {rowIndex + 1}<select name={`workout-exercise-${row.id}`} required value={row.exercise} onChange={event => {
          const groups = event.currentTarget.closest('[data-workout-exercise]')?.querySelector('table') ?? null
          if (confirmReset(groups, 'Change exercise and clear the sets you entered?')) update(row.id, { exercise: event.target.value as Exercise, groupIds: [0], initialGroups: [] })
        }}>
          <option value="">Choose an exercise</option>
          {exercises[category].map(exercise => <option key={exercise} value={exercise} disabled={rows.some(other => other.id !== row.id && other.exercise === exercise)}>{label(exercise)}</option>)}
        </select></label>
        <button type="button" disabled={rows.length === 1} onClick={event => {
          if (confirmReset(event.currentTarget.closest('[data-workout-exercise]'), `Remove ${row.exercise ? label(row.exercise) : 'this exercise'} and discard its unsaved changes?`)) {
            setRows(previous => previous.filter(item => item.id !== row.id))
          }
        }} aria-label={`Remove exercise ${rowIndex + 1}`}>Remove exercise</button>
      </div>
      {row.exercise && <div key={row.exercise}>
        <div className="set-groups-scroll"><table className="set-groups-table">
          <caption>{label(row.exercise)} set groups</caption>
          <thead><tr><th>SETS</th>{category === 'GYM' && <th>KG</th>}<th>REPS</th><th><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>{row.groupIds.map((id, index) => <tr key={id}>
            <td><input aria-label={`Exercise ${rowIndex + 1} group ${index + 1} sets`} name={`setCount-${row.id}-${id}`} type="number" min="1" step="1" defaultValue={row.initialGroups[id]?.setCount ?? 1} required /></td>
            {category === 'GYM' && <td><input aria-label={`Exercise ${rowIndex + 1} group ${index + 1} weight in kilograms`} name={`weightKg-${row.id}-${id}`} type="number" min="0" step="any" defaultValue={row.initialGroups[id]?.weightKg ?? ''} required /></td>}
            <td><input aria-label={`Exercise ${rowIndex + 1} group ${index + 1} reps`} name={`reps-${row.id}-${id}`} type="number" min="1" step="1" defaultValue={row.initialGroups[id]?.reps ?? ''} required /></td>
            <td><button type="button" className="remove-group" disabled={row.groupIds.length === 1} aria-label={`Remove exercise ${rowIndex + 1} group ${index + 1}`} onClick={event => {
              if (confirmReset(event.currentTarget.closest('tr'), 'Remove this set group and discard its unsaved values?')) {
                update(row.id, { groupIds: row.groupIds.filter(value => value !== id) })
              }
            }}>×</button></td>
          </tr>)}</tbody>
        </table></div>
        <button type="button" onClick={() => update(row.id, { groupIds: [...row.groupIds, Math.max(...row.groupIds, row.initialGroups.length - 1) + 1] })}>Add group</button>
      </div>}
    </div>)}
    <button type="button" onClick={addRow} disabled={rows.length >= exercises[category].length}>+ Add Exercise</button>
  </div>
}
