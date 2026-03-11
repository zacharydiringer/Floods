import { useState } from 'react'

const COLORS = ['red', 'yellow', 'green', 'blue']
const COLOR_HEX = {
  red:    '#ef4444',
  yellow: '#facc15',
  green:  '#22c55e',
  blue:   '#3b82f6',
}
const COLOR_LIGHT = {
  red:    '#fee2e2',
  yellow: '#fef9c3',
  green:  '#dcfce7',
  blue:   '#dbeafe',
}

function GameBoardVisual({ highlightCells = [], showPath = null, size = 240 }) {
  const GRID = 6
  const cellSize = size / GRID
  
  const TEST_PUZZLE = {
    paths: [
      { color: 'red',    cells: [[0,0],[1,0],[2,0],[3,0],[4,0],[5,0],[5,1],[5,2],[5,3]] },
      { color: 'yellow', cells: [[0,1],[0,2],[0,3],[0,4],[0,5],[1,5],[1,4],[1,3],[1,2]] },
      { color: 'green',  cells: [[1,1],[2,1],[2,2],[2,3],[2,4],[2,5],[3,5],[4,5],[5,5]] },
      { color: 'blue',   cells: [[3,1],[3,2],[3,3],[3,4],[4,4],[4,3],[4,2],[4,1],[5,4]] },
    ]
  }

  const cellColor = {}
  const endpoints = {}
  TEST_PUZZLE.paths.forEach(({ color, cells }) => {
    cells.forEach(([r, c]) => { cellColor[`${r},${c}`] = color })
    endpoints[`${cells[0][0]},${cells[0][1]}`] = color
    endpoints[`${cells[8][0]},${cells[8][1]}`] = color
  })

  return (
    <div style={{ position: 'relative', width: size, height: size, margin: '0 auto',
                  border: '1px solid #e5e7eb', borderRadius: 8,
                  overflow: 'hidden', background: '#fff' }}>
      {Array.from({ length: GRID }).map((_, r) =>
        Array.from({ length: GRID }).map((_, c) => {
          const key = `${r},${c}`
          const color = cellColor[key]
          const isHighlight = highlightCells.includes(key)
          const style = color ? COLOR_LIGHT[color] : null
          return (
            <div key={key} style={{
              position: 'absolute',
              left: c * cellSize, top: r * cellSize,
              width: cellSize, height: cellSize,
              background: isHighlight ? COLOR_HEX[color] : (style || '#fff'),
              border: '1px solid #e5e7eb',
              boxSizing: 'border-box',
              opacity: isHighlight ? 0.7 : 0.35,
            }} />
          )
        })
      )}

      <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%',
                    pointerEvents: 'none' }}>
        {showPath && TEST_PUZZLE.paths.map(({ color, cells }) => {
          if (showPath !== 'all' && color !== showPath) return null
          return cells.slice(1).map(([r, c], i) => {
            const [pr, pc] = cells[i]
            return (
              <line key={`${color}-${i}`}
                x1={(pc + 0.5) * cellSize} y1={(pr + 0.5) * cellSize}
                x2={(c  + 0.5) * cellSize} y2={(r  + 0.5) * cellSize}
                stroke={COLOR_HEX[color]} strokeWidth={cellSize * 0.35}
                strokeLinecap="round" opacity={showPath === 'all' || showPath === color ? 0.9 : 0.3} />
            )
          })
        })}
      </svg>

      {TEST_PUZZLE.paths.map(({ color, cells }) => {
        if (showPath && showPath !== 'all' && showPath !== color) return null
        return [cells[0], cells[8]].map(([r, c], i) => {
          const pad = cellSize * 0.15
          return (
            <div key={`${color}-ep-${i}`} style={{
              position: 'absolute',
              left: c * cellSize + pad, top: r * cellSize + pad,
              width: cellSize - pad * 2, height: cellSize - pad * 2,
              background: COLOR_HEX[color], borderRadius: '50%',
              border: '2px solid rgba(255,255,255,0.8)',
              zIndex: 10,
            }} />
          )
        })
      })}
    </div>
  )
}

const slides = [
  {
    title: '🎯 Welcome to Floods',
    subtitle: 'Connect colored paths across the grid',
    description: 'Your mission: link each pair of colored endpoints with a path exactly 9 cells long. Complete all four colors to solve the puzzle.',
    visual: <GameBoardVisual showPath="all" />
  },
  {
    title: '✏️ How to Draw',
    subtitle: 'Build your paths step by step',
    description: 'Click an endpoint to start. Drag to adjacent cells (up, down, left, right). Drag backward to retract. Connect both endpoints of a color to complete it.',
    visual: <GameBoardVisual showPath="red" />
  },
  {
    title: '🚫 Path Rules',
    subtitle: 'Keep paths separated',
    description: 'Paths cannot overlap with other colors. Each path must be exactly 9 cells. You cannot move diagonally. Paths cannot revisit their own cells.',
    visual: <GameBoardVisual highlightCells={['0,0','1,0','2,0','3,0','4,0','5,0','5,1','5,2','5,3']} />
  },
  {
    title: '💡 Use Hints',
    subtitle: 'Get unstuck strategically',
    description: 'Press the Hint button to reveal a random unrevealed cell on the solution path. Hints persist across undo and reset. Use them wisely!',
    visual: <GameBoardVisual highlightCells={['2,0','3,0']} showPath="red" />
  },
  {
    title: '↩️ Undo & Reset',
    subtitle: 'Fix your mistakes',
    description: 'Undo reverts your entire last stroke. Reset clears a path completely but keeps your hints. Smart use of these tools wins games.',
    visual: <GameBoardVisual />
  },
  {
    title: '📊 Track Progress',
    subtitle: '4×9 grid shows your journey',
    description: 'Bottom of screen displays a grid with one row per color. Filled circles show how many cells you\'ve drawn for that path. Reach 9 for each to win!',
    visual: <GameBoardVisual showPath="all" />
  },
  {
    title: '⏱️ Time & Stats',
    subtitle: 'Your performance metrics',
    description: 'Timer tracks solve time. Backtracks count retractions. Hints used shows total hints revealed. Better stats = better mastery!',
    visual: <GameBoardVisual />
  },
  {
    title: '🚀 Ready to Play?',
    subtitle: 'You\'ve got this!',
    description: 'Head to Play to tackle today\'s puzzle or try the bonus challenge. Plan ahead, use hints strategically, and enjoy the flow.',
    visual: <GameBoardVisual showPath="all" />
  }
]

export function Rules({ compact = false }) {
  const [current, setCurrent] = useState(0)

  const goNext = () => setCurrent((c) => (c + 1) % slides.length)
  const goPrev = () => setCurrent((c) => (c - 1 + slides.length) % slides.length)

  const slide = slides[current]

  if (compact) {
    return (
      <div className="w-full"
           style={{ animation: 'fadeIn 0.3s ease-in-out' }}>
        
        {/* Header Panel */}
        <div className="bg-gradient-to-r from-blue-50 to-indigo-50 rounded-lg border-2 border-blue-300 p-6 mb-4">
          <h1 className="text-2xl font-bold text-gray-900 mb-1">{slide.title}</h1>
          <p className="text-sm text-blue-700 font-semibold">{slide.subtitle}</p>
        </div>

        {/* Content Panel */}
        <div className="bg-white rounded-lg border-2 border-gray-300 p-6 mb-4">
          <p className="text-gray-700 leading-relaxed text-sm">
            {slide.description}
          </p>
        </div>

        {/* Visual Panel */}
        <div className="bg-white rounded-lg border-2 border-gray-300 p-6 mb-4 flex justify-center"
             style={{ animation: 'slideUp 0.4s ease-out' }}>
          <div style={{ transform: 'scale(0.75)', transformOrigin: 'top' }}>
            {slide.visual}
          </div>
        </div>

        {/* Navigation */}
        <div className="flex items-center justify-between gap-2">
          <button
            onClick={goPrev}
            className="px-4 py-2 rounded-lg bg-gray-100 text-gray-700 font-medium text-sm
                       hover:bg-gray-200 transition-all"
          >
            ← Back
          </button>
          
          <div className="flex gap-1">
            {slides.map((_, i) => (
              <button
                key={i}
                onClick={() => setCurrent(i)}
                className={`transition-all duration-300
                  ${i === current 
                    ? 'w-6 h-1.5 bg-gradient-to-r from-blue-600 to-indigo-600 rounded-full' 
                    : 'w-1.5 h-1.5 bg-gray-300 rounded-full hover:bg-gray-400'}`}
              />
            ))}
          </div>

          <button
            onClick={goNext}
            className="px-4 py-2 rounded-lg bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-medium text-sm
                       hover:from-blue-700 hover:to-indigo-700 transition-all"
          >
            Next →
          </button>
        </div>

        <style>{`
          @keyframes fadeIn {
            from { opacity: 0; }
            to { opacity: 1; }
          }
          @keyframes slideUp {
            from { 
              opacity: 0;
              transform: translateY(20px);
            }
            to { 
              opacity: 1;
              transform: translateY(0);
            }
          }
        `}</style>
      </div>
    )
  }

  return (
    <div className="flex flex-col items-center justify-center px-6 py-8">
      <div className="w-full max-w-2xl">
        {/* Slide Container */}
        <div className="mb-8"
             style={{ animation: 'fadeIn 0.3s ease-in-out' }}>
          
          {/* Header Panel */}
          <div className="bg-gradient-to-r from-blue-50 to-indigo-50 rounded-lg border-2 border-blue-300 shadow-sm p-8 mb-6">
            <h1 className="text-4xl font-bold text-gray-900 mb-2">{slide.title}</h1>
            <p className="text-lg text-blue-700 font-semibold">{slide.subtitle}</p>
          </div>

          {/* Content Panel */}
          <div className="bg-white rounded-lg border-2 border-gray-300 shadow-sm p-8 mb-6">
            <p className="text-gray-700 leading-relaxed text-center max-w-xl mx-auto">
              {slide.description}
            </p>
          </div>

          {/* Visual Panel */}
          <div className="bg-white rounded-lg border-2 border-gray-300 shadow-sm p-8 mb-6 flex justify-center"
               style={{ animation: 'slideUp 0.4s ease-out' }}>
            {slide.visual}
          </div>
        </div>

        {/* Navigation Dots */}
        <div className="flex justify-center gap-2 mb-8">
          {slides.map((_, i) => (
            <button
              key={i}
              onClick={() => setCurrent(i)}
              className={`transition-all duration-300
                ${i === current 
                  ? 'w-8 h-2.5 bg-gradient-to-r from-blue-600 to-indigo-600 rounded-full' 
                  : 'w-2.5 h-2.5 bg-gray-300 rounded-full hover:bg-gray-400'}`}
              aria-label={`Go to slide ${i + 1}`}
            />
          ))}
        </div>

        {/* Navigation Controls */}
        <div className="flex items-center justify-between gap-4">
          <button
            onClick={goPrev}
            className="px-6 py-2.5 rounded-lg bg-gray-100 text-gray-700 font-medium
                       hover:bg-gray-200 transition-all shadow-sm"
            aria-label="Previous slide"
          >
            ← Back
          </button>
          
          <span className="text-sm text-gray-600 font-semibold bg-gray-100 px-4 py-2 rounded-lg">
            {current + 1} / {slides.length}
          </span>

          <button
            onClick={goNext}
            className="px-6 py-2.5 rounded-lg bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-medium
                       hover:from-blue-700 hover:to-indigo-700 transition-all shadow-sm"
            aria-label="Next slide"
          >
            Next →
          </button>
        </div>
      </div>

      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes slideUp {
          from { 
            opacity: 0;
            transform: translateY(20px);
          }
          to { 
            opacity: 1;
            transform: translateY(0);
          }
        }
      `}</style>
    </div>
  )
}

