import { formatDistanceKm } from '../shared/distance'
import './guide.css'

export function UserGuide() {
  return <div className="user-guide">
    <header><h1>How FitQuest Works</h1><p>A quick guide to logging, progress and points.</p></header>
    <section className="surface"><h2>Workout Points</h2>
      <p>Scoring rules do not decide whether an activity is valid. A valid session can earn zero points.</p>
      <div className="guide-table"><table><caption>Gym &amp; Bodyweight — sets with at least 5 reps, across the whole workout</caption><thead><tr><th>Qualifying sets</th><th>Points</th></tr></thead><tbody>
        <tr><td>0</td><td>0</td></tr><tr><td>1</td><td>10</td></tr><tr><td>2–3</td><td>15</td></tr><tr><td>4+</td><td>20 maximum per workout</td></tr>
      </tbody></table></div>
      <p>Log all performed exercises in one workout. A group of 3 sets × 8 reps contributes 3 qualifying sets.</p>
    </section>
    <section className="surface"><h2>Cardio + intervals</h2><p>Earn the higher tier from total distance OR duration, never both added together.</p>
      <div className="guide-table"><table><caption>Minimum distance or duration for each tier</caption><thead><tr><th>Metric</th><th>10 points</th><th>15 points</th><th>20 points</th></tr></thead><tbody>
        <tr><th>Duration</th><td>10 min</td><td>30 min</td><td>60 min</td></tr>
        <tr><th>Running</th><td>{formatDistanceKm(1)} km</td><td>{formatDistanceKm(3)} km</td><td>{formatDistanceKm(5)} km</td></tr>
        <tr><th>Cycling</th><td>{formatDistanceKm(3)} km</td><td>{formatDistanceKm(10)} km</td><td>{formatDistanceKm(20)} km</td></tr>
        <tr><th>Swimming</th><td>250 m</td><td>500 m</td><td>{formatDistanceKm(1)} km</td></tr>
      </tbody></table></div>
      <p>Below both first thresholds = 0 points. Maximum 20 per session. Enter swimming distance in km: 250 m = {formatDistanceKm(0.25)} km.</p>
      <p>Intervals use total session distance + duration under Running, Cycling or Swimming. Sprint-focused sessions may earn fewer points because intensity is not measured.</p>
    </section>
    <section className="surface"><h2>Walking</h2><p>All walks logged on the same Singapore calendar day share one daily score. Individual walks remain in History.</p>
      <div className="guide-table"><table><thead><tr><th>Total daily steps</th><th>Points</th></tr></thead><tbody>
        <tr><td>Below 5,000</td><td>0</td></tr><tr><td>5,000–9,999</td><td>10</td></tr><tr><td>10,000–19,999</td><td>15</td></tr><tr><td>20,000+</td><td>20 maximum per day</td></tr>
      </tbody></table></div><p>Scoring uses server logging dates in Asia/Singapore, not backdated activity dates.</p>
    </section>
    <div className="guide-grid">
      <section className="surface"><h2>Recording Weight</h2><ul><li>Dumbbells: weight per dumbbell.</li><li>Barbell: total bar + plates.</li><li>Machine: displayed resistance.</li></ul><p>Equipment is not tracked separately. Use a consistent setup when comparing records or exact-weight goals; FitQuest cannot distinguish equipment variants.</p></section>
      <section className="surface"><h2>PRs / low-rep sets</h2><p>A one-rep max (1RM) can still count as a PR even if it earns 0 workout points. Low-rep sets remain valid and still contribute to Records and Goals under their existing metric rules.</p></section>
      <section className="surface"><h2>XP / Challenges</h2><p>Activity XP uses Workout Points. Each currently completed joined challenge adds 50 XP. Goals and Achievements give 0 XP.</p><p>Every 100 total XP advances a level. Edits/deletions can reduce points and challenge completion.</p></section>
      <section className="surface"><h2>Goals</h2><p>Create a personal target with a start date and inclusive deadline. Only activity within that window contributes. Finished goals show a result and are removed; they give no XP.</p></section>
      <section className="surface"><h2>Achievements</h2><p>All-time milestones derived from surviving history. Deleting qualifying activity may relock them. They award no XP.</p></section>
      <section className="surface"><h2>Leaderboard</h2>
        <p>Weeks run Monday–Sunday in Asia/Singapore. Scores combine Workout Points + 50 per completed joined challenge. New activities score in their server-recorded logging week, even if backdated.</p>
        <p>Global includes all registered users; Friends includes you and mutual follows. Each view shows the Top 20 and your separate rank if outside it. Score above the cutoff to enter the current Top 20.</p>
        <p>Use the week selector for current or historical results. The current week updates; finalized weeks freeze scores, tie order and Friends membership. Ties use the latest time you reached your current score, then user ID. Later edits/deletions change XP and challenge progress, never finalized rankings.</p>
      </section>
      <section className="surface"><h2>Streaks</h2><p>One or more saved activities on a date make one active day, even with 0 workout points. Your current streak can end today or yesterday; your longest streak covers all history.</p></section>
    </div>
  </div>
}
