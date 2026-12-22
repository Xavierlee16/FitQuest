import { UserGuide } from './guide/UserGuide'
import { Leaderboard } from './leaderboards/Leaderboard'
import { Challenges } from './challenges/Challenges'
import { Profile } from './profile/Profile'
import { ActivityAchievements, AchievementsPage } from './activities/ActivityAchievements'
import './App.css'
import { Link, NavLink, Route, Routes } from 'react-router-dom'
import { Recommendation } from './recommendations/Recommendation'
import { Dashboard } from './activities/Dashboard'
import { AddActivity } from './activities/AddActivity'
import { EditActivity } from './activities/EditActivity'
import { ActivityHistory } from './activities/ActivityHistory'

import { OutlineIcon } from './shared/OutlineIcon'

const pages = [
  { to: '/', label: 'Dashboard', icon: 'dashboard' },
  { to: '/activities', label: 'Activities', icon: 'activities' },
  { to: '/challenges', label: 'Challenges', icon: 'challenges' },
  { to: '/leaderboard', label: 'Leaderboard', icon: 'leaderboard' },
  { to: '/profile', label: 'Profile', icon: 'profile' },
] as const

function MainNavigation() {
  return <nav className="main-navigation" aria-label="Main navigation">
    {pages.map(page => <NavLink key={page.to} to={page.to} end={page.to === '/'}>
      <OutlineIcon name={page.icon} />
      <span>{page.label}</span>
    </NavLink>)}
  </nav>
}

function App({ onLogout, logoutError }: { onLogout?: () => Promise<void>; logoutError?: string }) {
  return (
    <>
      <header className="app-header"><div className="app-navbar">
        <Link className="app-brand" to="/">FitQuest</Link>
        <MainNavigation />
        {onLogout && <button type="button" className="header-logout secondary-button" onClick={() => void onLogout()}>Logout</button>}
      </div></header>
      <main className="app-main">
      {logoutError && <p className="header-logout-error" role="alert">{logoutError}</p>}
      <Routes>
        <Route path="/" element={<div className="dashboard-page"><h1>Dashboard</h1><Dashboard /><div className="dashboard-secondary"><ActivityAchievements /><Recommendation /></div></div>} />
        <Route path="/achievements" element={<AchievementsPage />} />
        <Route path="/challenges" element={<Challenges />} />
        <Route path="/leaderboard" element={<Leaderboard />} />
        <Route path="/guide" element={<UserGuide />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="/activities" element={<ActivityHistory />} />
        <Route path="/activities/new" element={<AddActivity />} />
        <Route path="/activities/:id/edit" element={<EditActivity />} />
        <Route path="*" element={<section className="activity-form-section">
          <h2>Page not found</h2>
          <Link to="/activities">Back to Activity History</Link>
        </section>} />
      </Routes>
    </main>
    </>
  )
}

export default App
