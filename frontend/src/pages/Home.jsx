
// ─── Home.jsx ─────────────────────────────────────────────────────────────────
import { useState } from 'react'
import { Game } from './Game'
import { Rules } from './Rules'
import { AchievementToast } from '../components/AchievementToast'
import { StreakBadge } from '../components/StreakBadge'

export function Home() {
  const [view, setView]             = useState('regular') // 'regular' | 'bonus' | 'rules'
  const [newAchievements, setNew]   = useState([])
  const [streak, setStreak]         = useState(0)
  const isBonus                     = view === 'bonus'
  const isSunday                    = new Date().getDay() === 0

  function handleSolved(data) {
    if (data.streak) setStreak(data.streak)
    if (data.new_achievements?.length) setNew(data.new_achievements)
  }

  return (
    <div className="flex flex-col gap-6 py-4">
      <div className="flex items-center justify-between px-6">
        <StreakBadge streak={streak} />
        <div className="flex gap-2">
          <button
            onClick={() => setView('regular')}
            className={`px-3 py-1 rounded-lg text-sm font-medium transition-colors
              ${view === 'regular' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
          >
            Daily
          </button>
          {isSunday && (
            <button
              onClick={() => setView('bonus')}
              className={`px-3 py-1 rounded-lg text-sm font-medium transition-colors
                ${view === 'bonus' ? 'bg-amber-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
            >
              ⭐ Bonus
            </button>
          )}
          <button
            onClick={() => setView('rules')}
            className={`px-3 py-1 rounded-lg text-sm font-medium transition-colors
              ${view === 'rules' ? 'bg-indigo-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
          >
            📖 Learn
          </button>
        </div>
      </div>

      {view === 'rules' ? (
        <Rules />
      ) : (
        <>
          <Game key={view} isBonus={isBonus} onSolved={handleSolved} />

          {newAchievements.map(key => (
            <AchievementToast key={key} achievementKey={key} onDismiss={() =>
              setNew(prev => prev.filter(k => k !== key))
            } />
          ))}
        </>
      )}
    </div>
  )
}