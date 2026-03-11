import { useEffect, useRef } from 'react'
import { Grid } from '../components/Grid'
import { PathProgress } from '../components/PathProgress'
import { usePuzzle } from '../hooks/usePuzzle'
import { useGame } from '../hooks/useGame'

const API = import.meta.env.VITE_API_URL

function formatTime(ms) {
  const s = Math.floor(ms / 1000)
  const m = Math.floor(s / 60)
  return `${m}:${String(s % 60).padStart(2, '0')}`
}

export function Game({ isBonus = false, onSolved }) {
  const { puzzle, loading, error } = usePuzzle(isBonus)
  const game = useGame(puzzle)

  // ── ALL hooks must be declared before any early returns ──
  const submittedRef = useRef(false)

  useEffect(() => {
    if (!game.solved || !puzzle || submittedRef.current) return
    submittedRef.current = true

    const today = new Date().toISOString().slice(0, 10)
    fetch(`${API}/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        puzzle_id:          puzzle.id,
        date:               today,
        is_bonus:           puzzle.isBonus,
        completion_time_ms: game.elapsedMs,
        backtracks:         game.backtracks,
        hint_count:         game.hintCount,
        completed:          true,
      }),
    })
      .then(r => r.json())
      .then(data => onSolved?.(data))
      .catch(console.error)
  }, [game.solved])

  // ── Early returns AFTER all hooks ──
  if (loading) return (
    <div className="flex items-center justify-center h-64 text-gray-400">
      Loading puzzle…
    </div>
  )

  if (error) return (
    <div className="flex flex-col items-center justify-center h-64 gap-2 text-red-500 px-4">
      <span className="font-semibold">Puzzle error</span>
      <span className="text-sm text-center">{error}</span>
    </div>
  )

  return (
    <div className="flex flex-col items-center gap-6 w-full max-w-2xl mx-auto px-6 py-8">

      {/* Header */}
      <div className="w-full bg-white rounded-lg p-6 shadow-sm border border-gray-200">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-gray-900">
            {isBonus ? '⭐ Bonus Puzzle' : "Today's Puzzle"}
          </h2>
          <div className="font-mono text-2xl font-bold text-blue-600">
            {formatTime(game.elapsedMs)}
          </div>
        </div>
        
        {/* Stats row */}
        <div className="flex gap-6 text-sm">
          <div className="flex items-center gap-2 text-gray-600">
            <span className="text-base">↩</span>
            <span><strong>{game.backtracks}</strong> backtracks</span>
          </div>
          <div className="flex items-center gap-2 text-gray-600">
            <span className="text-base">💡</span>
            <span><strong>{game.hintCount}</strong> hints used</span>
          </div>
        </div>
      </div>

      {/* Game grid */}
      <div className="w-full max-w-[min(100vw-3rem,480px)] mx-auto rounded-xl overflow-hidden shadow-lg border border-gray-200">
        <Grid
          puzzle={puzzle}
          drawnPaths={game.drawnPaths}
          hintCells={game.hintCells}
          activeColor={game.activeColor}
          solved={game.solved}
          handlePointerDown={game.handlePointerDown}
          handlePointerMove={game.handlePointerMove}
          handlePointerUp={game.handlePointerUp}
          isEndpoint={game.isEndpoint}
          occupiedByColor={game.occupiedByColor}
        />
      </div>

      {/* Path progress dots */}
      <div className="w-full bg-white rounded-lg p-6 shadow-sm border border-gray-200">
        <p className="text-sm text-gray-600 font-medium mb-4">Progress</p>
        <PathProgress drawnPaths={game.drawnPaths} />
      </div>

      {/* Controls */}
      <div className="w-full flex gap-2 justify-center">
        <button
          onClick={game.undo}
          disabled={game.solved}
          className="px-6 py-2.5 rounded-lg bg-gray-100 text-gray-700 text-sm font-medium
                     hover:bg-gray-200 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 shadow-sm"
        >
          ↩ Undo
        </button>
        <button
          onMouseDown={e => e.stopPropagation()}
          onClick={game.useHint}
          disabled={game.solved}
          className="px-6 py-2.5 rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 text-white text-sm font-medium
                     hover:from-amber-600 hover:to-orange-600 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 shadow-sm"
        >
          💡 Hint
        </button>
        <button
          onClick={() => puzzle.paths.forEach(p => game.resetPath(p.color))}
          disabled={game.solved}
          className="px-6 py-2.5 rounded-lg bg-gray-100 text-gray-700 text-sm font-medium
                     hover:bg-gray-200 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 shadow-sm"
        >
          Reset
        </button>
      </div>
    </div>
  )
}