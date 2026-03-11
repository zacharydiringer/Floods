import { useState, useEffect } from 'react'

const COLORS = ['red', 'yellow', 'green', 'blue']

function todayKey() {
  return new Date().toISOString().slice(0, 10)
}

export function usePuzzle(isBonus = false) {
  const [puzzle, setPuzzle] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [dayKey, setDayKey] = useState(todayKey())

  // Reload puzzle on mount, when `isBonus` changes, or when the day changes.
  useEffect(() => {
    async function load() {
      setLoading(true)
      setError(null)
      try {
        const res = await fetch('/puzzles.json')
        if (!res.ok) throw new Error('Failed to load puzzles.json')
        const data = await res.json()

        const entry = data[dayKey]
        if (!entry) throw new Error(`No puzzle found for ${dayKey}`)

        // Sundays: array of [regular, bonus], other days: single object
        let raw
        if (Array.isArray(entry)) {
          raw = isBonus ? entry.find(p => p.is_bonus) : entry.find(p => !p.is_bonus)
        } else {
          raw = entry
        }

        if (!raw) throw new Error('Puzzle entry missing')

        const paths = raw.paths.map((cells, i) => ({
          color: COLORS[i],
          cells,
          endpoints: [cells[0], cells[8]],
        }))

        setPuzzle({
          id: raw.id,
          turnCount: raw.turn_count,
          isBonus: !!raw.is_bonus,
          paths,
        })
      } catch (e) {
        setError(e.message)
        setPuzzle(null)
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [isBonus, dayKey])

  // Schedule an update exactly at next midnight, and also refresh when tab
  // becomes visible (in case the app missed the timer while in background).
  useEffect(() => {
    // calculate ms until next midnight
    function msUntilNextMidnight() {
      const now = new Date()
      const next = new Date(now)
      next.setDate(now.getDate() + 1)
      next.setHours(0, 0, 0, 0)
      return next - now
    }

    let timeoutId = null
    function schedule() {
      const ms = msUntilNextMidnight()
      timeoutId = setTimeout(() => {
        setDayKey(todayKey())
        // schedule the following midnight
        schedule()
      }, ms)
    }
    schedule()

    // If the user switches back to the tab, ensure we update immediately
    function handleVisibility() {
      if (document.visibilityState === 'visible') setDayKey(todayKey())
    }
    document.addEventListener('visibilitychange', handleVisibility)

    return () => {
      if (timeoutId) clearTimeout(timeoutId)
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [])

  return { puzzle, loading, error }
}