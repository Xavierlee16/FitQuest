const paths = {
  dashboard: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  activities: 'M7 4H5v17h14V4h-2 M9 3h6v4H9z M8 12h8 M8 16h8',
  challenges: 'M8 3h8v6a4 4 0 0 1-8 0z M8 5H4v2a4 4 0 0 0 4 4 M16 5h4v2a4 4 0 0 1-4 4 M12 13v6 M8 21h8 M9 21v-2h6v2',
  leaderboard: 'M3 21h18 M4 21v-7h5v7 M9 21V5h6v16 M15 21V10h5v11',
  profile: 'M16 8a4 4 0 1 0-8 0 4 4 0 0 0 8 0z M4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2',
  gym: 'M3 10v4 M6 7h3v10H6z M9 12h6 M15 7h3v10h-3z M21 10v4',
  bodyweight: 'M16 5a2 2 0 1 0 4 0 2 2 0 0 0-4 0z M3 17l9-6 3 1 2 5h4 M3 21h18',
  cardio: 'M20 5a5 5 0 0 0-8 1 5 5 0 0 0-8-1C0 9 5 14 12 21c7-7 12-12 8-16z M4 11h4l2-3 3 6 2-3h5',
  running: 'M15 4a1.5 1.5 0 1 0 3 0 1.5 1.5 0 0 0-3 0z M5 10l5-3 5 2 2 3h4 M14 9l-3 5 4 3v4 M11 14l-4 4H3',
  cycling: 'M9 17a4 4 0 1 0-8 0 4 4 0 0 0 8 0z M23 17a4 4 0 1 0-8 0 4 4 0 0 0 8 0z M15 4a1.5 1.5 0 1 0 3 0 1.5 1.5 0 0 0-3 0z M10 19v-4l-3-3 5-5 4 4h4',
  swimming: 'M15 8a2 2 0 1 0 4 0 2 2 0 0 0-4 0z M6 14l5-4-3-4h6 M2 17q2.5-3 5 0t5 0 5 0 5 0 M2 21q2.5-3 5 0t5 0 5 0 5 0',
  walking: 'M13 4a1.5 1.5 0 1 0 3 0 1.5 1.5 0 0 0-3 0z M6 13l3-4 4-1 3 4h4 M13 8l-2 6 4 3 1 4 M11 14l-4 7',
  pencil: 'm4 16-1 5 5-1L21 7l-4-4z M14 6l4 4',
  trash: 'M3 6h18 M9 6V3h6v3 M5 6l1 15h12l1-15 M10 10v7 M14 10v7',
  general: 'M12 3l2.4 5.8 6.3.5-4.8 4.1 1.5 6.1-5.4-3.3-5.4 3.3 1.5-6.1-4.8-4.1 6.3-.5z',
}

export type IconName = keyof typeof paths

export function OutlineIcon({ name }: { name: IconName }) {
  return <svg className="outline-icon" aria-hidden="true" viewBox="0 0 24 24" width="20" height="20"
    fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
    <path d={paths[name]} />
  </svg>
}
