import { useRef } from 'react'

const GRID = 6
const COLOR_HEX = {
  red:    '#ef4444',
  yellow: '#facc15',
  green:  '#22c55e',
  blue:   '#3b82f6',
}
const HINT_STROKE = '#374151'
const HINT_FILL = '#fff7ed'

function cellKey(r, c) { return `${r},${c}` }

export function Grid({ puzzle, drawnPaths, hintCells = {}, activeColor, solved,
                       handlePointerDown, handlePointerMove,
                       handlePointerUp, isEndpoint, occupiedByColor }) {
  const gridRef = useRef(null)
  const occupied = occupiedByColor()
  // map solution cell -> its color for quick lookup
  const solutionColor = {}
  puzzle?.paths?.forEach(p => p.cells.forEach(([r,c]) => { solutionColor[cellKey(r,c)] = p.color }))
  // endpoint lookup set
  const endpointsSet = new Set()
  puzzle?.paths?.forEach(p => p.endpoints.forEach(([r,c]) => endpointsSet.add(cellKey(r,c))))
  const cellPct = 100 / GRID

  function onDown(e) { e.preventDefault(); handlePointerDown(e, gridRef.current) }
  function onMove(e) { e.preventDefault(); handlePointerMove(e, gridRef.current) }
  function onUp(e)   { e.preventDefault(); handlePointerUp() }

  return (
    <div style={{ width: '75vw', height: '75vw', maxWidth: '480px', maxHeight: '480px', margin: '0 auto' }}>
      <div
        ref={gridRef}
        onMouseDown={onDown} onMouseMove={onMove} onMouseUp={onUp} onMouseLeave={onUp}
        onTouchStart={onDown} onTouchMove={onMove} onTouchEnd={onUp}
        style={{
          position: 'relative',
          width: '100%',
          height: '100%',
          userSelect: 'none',
          touchAction: 'none',
          border: '2px solid #d1d5db',
          borderRadius: '12px',
          overflow: 'hidden',
          background: '#fff',
        }}
      >
        {/* Grid cells */}
        {Array.from({ length: GRID }).map((_, r) =>
          Array.from({ length: GRID }).map((_, c) => {
            const k = cellKey(r, c)
            const occ = occupied[k]
            const isColor = occ && COLOR_HEX[occ]
            // if not occupied by drawn color but is a global hint, show its solution color
            const isGlobalHint = !isColor && (hintCells && hintCells._global || []).some(([hr,hc]) => `${hr},${hc}` === k)
            const solColor = isGlobalHint ? solutionColor[k] : null
            const isEndpointCell = endpointsSet.has(k)
            const bg = isColor ? COLOR_HEX[occ] : (solColor ? COLOR_HEX[solColor] : (isEndpointCell ? COLOR_HEX[solutionColor[k]] : null))
            const opacity = isColor ? 0.35 : (solColor ? 0.35 : (isEndpointCell ? 0.45 : 1))
            return (
              <div
                key={k}
                style={{
                  position: 'absolute',
                  left:   `${c * cellPct}%`,
                  top:    `${r * cellPct}%`,
                  width:  `${cellPct}%`,
                  height: `${cellPct}%`,
                  boxSizing: 'border-box',
                  border: '1px solid #e5e7eb',
                  background: bg || '#fff',
                  opacity,
                }}
              />
            )
          })
        )}

        {/* SVG: lines + endpoints */}
        <svg
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
        >
          {/* User-drawn path connector lines */}
          {Object.entries(drawnPaths).map(([color, cells]) =>
            (cells || []).slice(1).map((cell, i) => {
              const [r1, c1] = cells[i]
              const [r2, c2] = cell
              return (
                <line
                  key={`${color}-drawn-${i}`}
                  x1={c1 * cellPct + cellPct / 2}
                  y1={r1 * cellPct + cellPct / 2}
                  x2={c2 * cellPct + cellPct / 2}
                  y2={r2 * cellPct + cellPct / 2}
                  stroke={COLOR_HEX[color]}
                  strokeWidth="4"
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                />
              )
            })
          )}

          {/* Persistent hint connector lines (follow puzzle solution order) */}
          {puzzle?.paths.map(({ color, cells: solutionCells }) => {
            const hints = (hintCells && hintCells[color]) || []
            if (!hints.length) return null
            const present = new Set(hints.map(([r,c]) => `${r},${c}`))
            const ordered = solutionCells.filter(([r,c]) => present.has(`${r},${c}`))
            return ordered.slice(1).map((cell, i) => {
              const [r1, c1] = ordered[i]
              const [r2, c2] = cell
              return (
                <line
                  key={`${color}-hint-${i}`}
                  x1={c1 * cellPct + cellPct / 2}
                  y1={r1 * cellPct + cellPct / 2}
                  x2={c2 * cellPct + cellPct / 2}
                  y2={r2 * cellPct + cellPct / 2}
                  stroke={COLOR_HEX[color]}
                  strokeWidth="4"
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                  opacity="0.9"
                />
              )
            })
          })}

          {/* Hint markers (color-specific and global) */}
          {Object.entries(hintCells || {}).map(([color, cells]) =>
            (cells || []).map(([r,c], i) => {
              if (color === '_global') return null
              return (
                <circle
                  key={`hint-marker-${color}-${i}`}
                  cx={c * cellPct + cellPct / 2}
                  cy={r * cellPct + cellPct / 2}
                  r="2.5"
                  fill="white"
                  stroke={COLOR_HEX[color]}
                  strokeWidth="1.5"
                  vectorEffect="non-scaling-stroke"
                />
              )
            })
          )}

          {/* Endpoint circles */}
          {puzzle?.paths.map(({ color, endpoints }) =>
            endpoints.map(([r, c], i) => (
              <circle
                key={`${color}-ep-${i}`}
                cx={c * cellPct + cellPct / 2}
                cy={r * cellPct + cellPct / 2}
                r="5"
                fill={COLOR_HEX[color]}
                stroke="#fff"
                strokeWidth="1.5"
                vectorEffect="non-scaling-stroke"
              />
            ))
          )}
        </svg>

        {/* Solved overlay */}
        {solved && (
          <div style={{
            position: 'absolute', inset: 0,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: 'rgba(255,255,255,0.6)',
            fontSize: '2rem', fontWeight: 'bold', color: '#1f2937',
          }}>
            ✓ Solved!
          </div>
        )}
      </div>
    </div>
  )
}