const COLOR_MAP = {
  red:    { filled: '#ef4444', empty: '#fee2e2' },
  yellow: { filled: '#eab308', empty: '#fef9c3' },
  green:  { filled: '#22c55e', empty: '#dcfce7' },
  blue:   { filled: '#3b82f6', empty: '#dbeafe' },
}

const COLORS = ['red', 'yellow', 'green', 'blue']
const TOTAL  = 9  // max cells for a path

function cellEq([r1, c1], [r2, c2]) { return r1 === r2 && c1 === c2 }

function getMergedPath(sides) {
  // Handle both formats:
  // 1. Already merged from useGame: array of cells
  // 2. Raw from test: { a: [], b: [] }
  
  if (Array.isArray(sides)) {
    return sides // Already merged
  }
  
  if (!sides) return []
  
  const a = sides.a || []
  const b = sides.b || []
  if (!a.length) return [...b].reverse()
  if (!b.length) return [...a]
  // Check if tips meet
  const aTip = a[a.length - 1]
  const bTip = b[b.length - 1]
  if (cellEq(aTip, bTip)) return [...a, ...[...b].reverse().slice(1)]
  return [...a]
}

export function PathProgress({ drawnPaths }) {
  if (!drawnPaths) return null

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', width: '100%', padding: '8px 0' }}>
      {COLORS.map(color => {
        const mergedPath = getMergedPath(drawnPaths[color])
        const cells = Array.isArray(mergedPath) ? mergedPath.length : 0
        const colorValue = COLOR_MAP[color].filled

        return (
          <div key={color} style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            {Array.from({ length: TOTAL }).map((_, i) => {
              const isFilled = i < cells
              return (
                <div
                  key={i}
                  style={{
                    width: '20px',
                    height: '20px',
                    borderRadius: '50%',
                    border: `2.5px solid ${colorValue}`,
                    backgroundColor: isFilled ? colorValue : 'white',
                    boxSizing: 'border-box',
                  }}
                />
              )
            })}
          </div>
        )
      })}
    </div>
  )
}