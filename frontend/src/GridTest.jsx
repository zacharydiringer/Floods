import { PathProgress } from './components/PathProgress'

const COLORS = ['red', 'yellow', 'green', 'blue']
const COLOR_STYLES = {
  red:    { cell: '#fee2e2', dot: '#ef4444', line: '#ef4444' },
  yellow: { cell: '#fef9c3', dot: '#eab308', line: '#eab308' },
  green:  { cell: '#dcfce7', dot: '#22c55e', line: '#22c55e' },
  blue:   { cell: '#dbeafe', dot: '#3b82f6', line: '#3b82f6' },
}

const TEST_PUZZLE = {
  paths: [
    { color: 'red',    cells: [[0,0],[1,0],[2,0],[3,0],[4,0],[5,0],[5,1],[5,2],[5,3]] },
    { color: 'yellow', cells: [[0,1],[0,2],[0,3],[0,4],[0,5],[1,5],[1,4],[1,3],[1,2]] },
    { color: 'green',  cells: [[1,1],[2,1],[2,2],[2,3],[2,4],[2,5],[3,5],[4,5],[5,5]] },
    { color: 'blue',   cells: [[3,1],[3,2],[3,3],[3,4],[4,4],[4,3],[4,2],[4,1],[5,4]] },
  ]
}

export default function GridTest() {
  const GRID = 6

  // Build cell color map from solution
  const cellColor = {}
  TEST_PUZZLE.paths.forEach(({ color, cells }) => {
    cells.forEach(([r, c]) => { cellColor[`${r},${c}`] = color })
  })

  // Build endpoints set
  const endpoints = {}
  TEST_PUZZLE.paths.forEach(({ color, cells }) => {
    endpoints[`${cells[0][0]},${cells[0][1]}`] = color
    endpoints[`${cells[8][0]},${cells[8][1]}`] = color
  })

  const size = Math.min(360, window.innerWidth - 80)
  const cellSize = size / GRID

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center',
                  padding: 16, fontFamily: 'system-ui, -apple-system, sans-serif'}}>
      <h2 style={{ marginBottom: 8, fontSize: 24, fontWeight: 700, color: '#111827' }}>Welcome to Floods</h2>
      <p style={{ marginBottom: 24, fontSize: 14, color: '#6b7280', textAlign: 'center' }}>
        Connect colored paths across the grid. Each path must link its two endpoints.
      </p>

      <div style={{ position: 'relative', width: size, height: size,
                    border: '1px solid #e5e7eb', borderRadius: 12,
                    overflow: 'hidden', background: '#fff', boxShadow: '0 1px 3px rgba(0,0,0,0.1)' }}>

        {/* Grid cells */}
        {Array.from({ length: GRID }).map((_, r) =>
          Array.from({ length: GRID }).map((_, c) => {
            const key = `${r},${c}`
            const color = cellColor[key]
            const style = color ? COLOR_STYLES[color] : null
            return (
              <div key={key} style={{
                position: 'absolute',
                left: c * cellSize, top: r * cellSize,
                width: cellSize, height: cellSize,
                background: style ? style.cell : '#fff',
                border: '1px solid #e5e7eb',
                boxSizing: 'border-box',
              }} />
            )
          })
        )}

        {/* SVG lines between consecutive cells */}
        <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%',
                      pointerEvents: 'none' }}>
          {TEST_PUZZLE.paths.map(({ color, cells }) => {
            const s = COLOR_STYLES[color]
            return cells.slice(1).map(([r, c], i) => {
              const [pr, pc] = cells[i]
              return (
                <line key={`${color}-${i}`}
                  x1={(pc + 0.5) * cellSize} y1={(pr + 0.5) * cellSize}
                  x2={(c  + 0.5) * cellSize} y2={(r  + 0.5) * cellSize}
                  stroke={s.line} strokeWidth={cellSize * 0.35}
                  strokeLinecap="round" />
              )
            })
          })}
        </svg>

        {/* Endpoint dots */}
        {TEST_PUZZLE.paths.map(({ color, cells }) => {
          const s = COLOR_STYLES[color]
          return [cells[0], cells[8]].map(([r, c], i) => {
            const pad = cellSize * 0.15
            return (
              <div key={`${color}-ep-${i}`} style={{
                position: 'absolute',
                left: c * cellSize + pad, top: r * cellSize + pad,
                width: cellSize - pad * 2, height: cellSize - pad * 2,
                background: s.dot, borderRadius: '50%',
                border: '3px solid rgba(255,255,255,0.8)',
                zIndex: 10,
              }} />
            )
          })
        })}
      </div>
    </div>
  )
}