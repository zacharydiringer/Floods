import { useEffect } from 'react'

const LABELS = {
  first_solve:    { label: 'First Solve!',    icon: '🎉' },
  no_hints:       { label: 'No Hints!',       icon: '🧠' },
  no_backtracks:  { label: 'Clean Solve!',    icon: '✨' },
  speed_demon:    { label: 'Speed Demon!',    icon: '⚡' },
  bonus_complete: { label: 'Bonus Complete!', icon: '⭐' },
}

export function AchievementToast({ achievementKey, onDismiss }) {
  const { label, icon } = LABELS[achievementKey] || { label: achievementKey, icon: '🏅' }

  useEffect(() => {
    const t = setTimeout(onDismiss, 3000)
    return () => clearTimeout(t)
  }, [])

  return (
    <div className="fixed top-6 left-1/2 -translate-x-1/2 z-50
                    flex items-center gap-3 bg-white border border-gray-200
                    shadow-lg rounded-2xl px-5 py-3">
      <span className="text-2xl">{icon}</span>
      <div>
        <div className="text-xs text-gray-400 font-medium">Achievement Unlocked</div>
        <div className="text-gray-800 font-semibold text-sm">{label}</div>
      </div>
    </div>
  )
}