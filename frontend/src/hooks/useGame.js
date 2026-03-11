import { useState, useEffect, useRef, useCallback } from 'react'

const GRID = 6
const PATH_CELLS = 9

function cellKey(r, c) { return `${r},${c}` }
function cellEq([r1,c1], [r2,c2]) { return r1===r2 && c1===c2 }
function adjacent([r1,c1], [r2,c2]) { return Math.abs(r1-r2)+Math.abs(c1-c2)===1 }

export function useGame(puzzle) {
  // drawnPaths: { color -> { a: [[r,c],...], b: [[r,c],...] } }
  // 'a' grows from endpoints[0], 'b' grows from endpoints[1]
  const [drawnPaths, setDrawnPaths]   = useState({})
  const historyRef = useRef([])
  const [hintCells, setHintCells] = useState({})
  const [activeColor, setActiveColor] = useState(null)
  const [activeSide, setActiveSide]   = useState(null) // 'a' | 'b'
  const [solved, setSolved]           = useState(false)
  const [backtracks, setBacktracks]   = useState(0)
  const [hintCount, setHintCount]     = useState(0) 
  const [elapsedMs, setElapsedMs]     = useState(0)

  const startTimeRef  = useRef(null)
  const timerRef      = useRef(null)
  const activePathRef = useRef([]) // current side's cells during drag
  const activeMetaRef = useRef({ color: null, side: null })

  // ── Timer ──────────────────────────────────────────────────────────
  useEffect(() => {
    if (!puzzle || solved) return
    startTimeRef.current = Date.now() - elapsedMs
    timerRef.current = setInterval(() => setElapsedMs(Date.now() - startTimeRef.current), 100)
    return () => clearInterval(timerRef.current)
  }, [puzzle, solved, elapsedMs])

  // Clear drawn paths & history when puzzle changes
  useEffect(() => {
    setDrawnPaths({})
    historyRef.current = []
    // load persisted hints & meta for this puzzle if present
    if (puzzle?.id) {
      try {
        const raw = localStorage.getItem(`floods:hints:${puzzle.id}`)
        if (raw) {
          const parsed = JSON.parse(raw)
          setHintCells(parsed)
        }
        else setHintCells({})
      } catch (e) {
        setHintCells({})
      }
      try {
        const metaRaw = localStorage.getItem(`floods:meta:${puzzle.id}`)
        if (metaRaw) {
          const meta = JSON.parse(metaRaw)
          setBacktracks(meta.backtracks || 0)
          setHintCount(meta.hintCount || 0)
          setElapsedMs(meta.elapsedMs || 0)
          setSolved(!!meta.solved)
        } else {
          setBacktracks(0)
          setHintCount(0)
          setElapsedMs(0)
          setSolved(false)
        }
      } catch (e) {
        setBacktracks(0)
        setHintCount(0)
        setElapsedMs(0)
        setSolved(false)
      }
    } else {
      setHintCells({})
      setBacktracks(0)
      setHintCount(0)
      setElapsedMs(0)
    }
    // if no puzzle id or no persisted meta, solved is already false by default

    // Try to load persisted drawnPaths (raw) for this puzzle
    try {
      const saved = localStorage.getItem(`floods:state:${puzzle?.id}`)
      if (saved) {
        const parsed = JSON.parse(saved)
        if (parsed && typeof parsed === 'object') {
          setDrawnPaths(parsed)
        }
      }
    } catch (e) {}
  }, [puzzle])

  // Persist raw drawnPaths per puzzle
  useEffect(() => {
    if (!puzzle?.id) return
    try {
      localStorage.setItem(`floods:state:${puzzle.id}`, JSON.stringify(drawnPaths))
    } catch (e) {}
  }, [drawnPaths, puzzle])

  // Persist hints to localStorage per puzzle id
  useEffect(() => {
    if (!puzzle?.id) return
    try { localStorage.setItem(`floods:hints:${puzzle.id}`, JSON.stringify(hintCells)) } catch (e) {}
  }, [hintCells, puzzle])

  // Persist meta (backtracks, hintCount, elapsedMs) per puzzle
  useEffect(() => {
    if (!puzzle?.id) return
    try {
      const meta = { backtracks, hintCount, elapsedMs, solved }
      localStorage.setItem(`floods:meta:${puzzle.id}`, JSON.stringify(meta))
    } catch (e) {}
  }, [backtracks, hintCount, elapsedMs, solved, puzzle])

  // ── Helpers ────────────────────────────────────────────────────────
  // Merge both sides into one ordered path (a forward + b reversed, excluding duplicate join cell)
  function merged(sides) {
    const a = sides?.a || []
    const b = sides?.b || []
    if (!a.length) return [...b].reverse()
    if (!b.length) return [...a]
    // Check if tips meet
    const aTip = a[a.length-1]
    const bTip = b[b.length-1]
    if (cellEq(aTip, bTip)) return [...a, ...[...b].reverse().slice(1)]
    return [...a] // not joined yet, just return a for occupancy
  }

  // All cells occupied across all colors
  const occupiedByColor = useCallback(() => {
    const map = {}
    // include drawnPaths
    Object.entries(drawnPaths).forEach(([color, sides]) => {
      merged(sides).forEach(([r,c]) => { map[cellKey(r,c)] = color })
    })
    // include permanent hint cells (they should block other colors)
    Object.entries(hintCells).forEach(([color, cells]) => {
      (cells || []).forEach(([r,c]) => {
        if (color === '_global') {
          // do not mark global revealed hints as occupied; allow drawing through them
        } else {
          map[cellKey(r,c)] = color
        }
      })
    })
    return map
  }, [drawnPaths, hintCells])

  // Check if a color's path is complete (length 9 and endpoints connected)
  function isComplete(sides, endpoints) {
    const m = merged(sides)
    if (m.length !== PATH_CELLS) return false
    return cellEq(m[0], endpoints[0]) && cellEq(m[m.length-1], endpoints[1])
        || cellEq(m[0], endpoints[1]) && cellEq(m[m.length-1], endpoints[0])
  }

  // ── Check solved ───────────────────────────────────────────────────
  useEffect(() => {
    if (!puzzle) return
    const allDone = puzzle.paths.every(({ color, endpoints }) => {
      const sides = drawnPaths[color]
      return sides && isComplete(sides, endpoints)
    })
    if (allDone) {
      clearInterval(timerRef.current)
      setSolved(true)
    }
  }, [drawnPaths, puzzle])

  // ── Cell from pointer event ────────────────────────────────────────
  function cellFromEvent(e, gridEl) {
    const rect  = gridEl.getBoundingClientRect()
    const clientX = e.touches ? e.touches[0].clientX : e.clientX
    const clientY = e.touches ? e.touches[0].clientY : e.clientY
    const c = Math.floor((clientX - rect.left)  / (rect.width  / GRID))
    const r = Math.floor((clientY - rect.top)   / (rect.height / GRID))
    if (r < 0 || r >= GRID || c < 0 || c >= GRID) return null
    return [r, c]
  }

  // ── Determine what a pointer-down on a cell means ──────────────────
  function resolveStart(cell) {
    if (!puzzle) return null

    for (const { color, endpoints } of puzzle.paths) {
      const sides = drawnPaths[color] || { a: [], b: [] }

      // Clicking either endpoint resets and starts fresh from that endpoint
      if (cellEq(cell, endpoints[0])) {
        return { color, side: 'a', resetFirst: true, startPath: [cell] }
      }
      if (cellEq(cell, endpoints[1])) {
        return { color, side: 'b', resetFirst: true, startPath: [cell] }
      }

      // Clicking tip of existing partial path 'a' → resume from there
      const aTip = sides.a?.[sides.a.length-1]
      if (aTip && cellEq(cell, aTip) && sides.a.length < PATH_CELLS) {
        return { color, side: 'a', resetFirst: false, startPath: [...sides.a] }
      }

      // Clicking tip of existing partial path 'b' → resume from there
      const bTip = sides.b?.[sides.b.length-1]
      if (bTip && cellEq(cell, bTip) && sides.b.length < PATH_CELLS) {
        return { color, side: 'b', resetFirst: false, startPath: [...sides.b] }
      }
    }
    return null
  }

  // ── Pointer down ───────────────────────────────────────────────────
  function handlePointerDown(e, gridEl) {
    if (solved) return
    const cell = cellFromEvent(e, gridEl)
    if (!cell) return

    const info = resolveStart(cell)
    if (!info) return

    const { color, side, resetFirst, startPath } = info

    setDrawnPaths(prev => {
      // record history for the start of a stroke so undo reverts the whole stroke
      try { historyRef.current.push(JSON.parse(JSON.stringify(prev))) } catch (e) { historyRef.current.push(prev) }
      if (historyRef.current.length > 200) historyRef.current.shift()
      const next = { ...prev }
      if (resetFirst) {
        next[color] = { a: side==='a' ? [cell] : (prev[color]?.a||[]), 
                        b: side==='b' ? [cell] : (prev[color]?.b||[]) }
        // Full reset if clicking endpoint clears both sides
        next[color] = { a: side==='a' ? [cell] : [], b: side==='b' ? [cell] : [] }
      }
      return next
    })

    activePathRef.current = startPath
    activeMetaRef.current = { color, side }
    setActiveColor(color)
    setActiveSide(side)
  }

  // ── Pointer move ───────────────────────────────────────────────────
  function handlePointerMove(e, gridEl) {
    const { color, side } = activeMetaRef.current
    if (!color || solved) return
    const cell = cellFromEvent(e, gridEl)
    if (!cell) return

    const path = activePathRef.current
    if (!path.length) return

    const last = path[path.length-1]
    if (cellEq(cell, last)) return           // same cell
    if (!adjacent(cell, last)) return        // non-adjacent

    // Retract if dragging back over second-to-last cell
    if (path.length >= 2 && cellEq(cell, path[path.length-2])) {
      const newPath = path.slice(0, -1)
      activePathRef.current = newPath
      setBacktracks(b => b+1)
      // Update path without recording interim move history (undo will revert whole stroke)
      setDrawnPaths(prev => ({ ...prev, [color]: { ...prev[color], [side]: newPath } }))
      return
    }

    // Block if cell occupied by another color
    const occupied = occupiedByColor()
    const k = cellKey(...cell)
    if (occupied[k] && occupied[k] !== color) return

    // Block revisiting own cells on this side
    if (path.some(c => cellEq(c, cell))) return

    // Max length check
    if (path.length >= PATH_CELLS) return

    const newPath = [...path, cell]
    activePathRef.current = newPath

    // Update path incrementally; history recorded at pointerDown so undo reverts the whole stroke
    setDrawnPaths(prev => {
      const sides = { ...(prev[color] || { a:[], b:[] }), [side]: newPath }

      // Check if the two sides have met (tips are adjacent or same cell)
      const otherSide = side === 'a' ? 'b' : 'a'
      const otherPath = sides[otherSide] || []
      const otherTip  = otherPath[otherPath.length-1]
      const totalCells = newPath.length + otherPath.length

      if (otherTip && cellEq(cell, otherTip) && totalCells - 1 === PATH_CELLS) {
        // Paths meet exactly at PATH_CELLS total — join is complete
        // Trim duplicate junction cell from one side
        sides[side] = newPath
      }

      return { ...prev, [color]: sides }
    })
  }

  // ── Pointer up ─────────────────────────────────────────────────────
  function handlePointerUp() {
    setActiveColor(null)
    setActiveSide(null)
    activePathRef.current = []
    activeMetaRef.current = { color: null, side: null }
  }

  // ── Reset a path by color ──────────────────────────────────────────
  function resetPath(color) {
    setDrawnPaths(prev => {
      try { historyRef.current.push(JSON.parse(JSON.stringify(prev))) } catch (e) { historyRef.current.push(prev) }
      if (historyRef.current.length > 200) historyRef.current.shift()
      const next = { ...prev }
      delete next[color]
      return next
    })
  }

  // ── Hint ───────────────────────────────────────────────────────────
  function useHint() {
    if (!puzzle || solved) return
    const incomplete = puzzle.paths
      .filter(({ color, cells }) => {
        const sides = drawnPaths[color]
        return !sides || merged(sides).length < PATH_CELLS
      })
      .sort((a, b) => {
        const la = merged(drawnPaths[a.color]).length
        const lb = merged(drawnPaths[b.color]).length
        return la - lb
      })

    if (!incomplete.length) return
    const { color, cells } = incomplete[0]
    const sides   = drawnPaths[color] || { a: [], b: [] }
    const drawn = merged(sides)
    // Select a random unrevealed cell (not already drawn and not already hinted)
    // Build set of occupied cells (drawn + existing hints)
    const occupied = new Set()
    Object.values(drawnPaths).forEach(sides => merged(sides).forEach(c => occupied.add(cellKey(c[0], c[1]))))
    Object.entries(hintCells).forEach(([k, list]) => {
      (list || []).forEach(c => occupied.add(cellKey(c[0], c[1])))
    })

    // Build set of all endpoint cells to exclude from hints
    const endpoints = new Set()
    puzzle.paths.forEach(p => p.endpoints.forEach(e => endpoints.add(cellKey(e[0], e[1]))))

    // Collect candidate cells that are not occupied and not endpoints
    const candidates = puzzle.paths.flatMap(p => p.cells).filter(c => {
      const k = cellKey(c[0], c[1])
      return !occupied.has(k) && !endpoints.has(k)
    })
    if (!candidates.length) return
    const nextCell = candidates[Math.floor(Math.random() * candidates.length)]

    // Persist hint under a global bucket so it's independent of color
    setHintCells(prev => {
      const list = prev['_global'] ? [...prev['_global']] : []
      const key = cellKey(...nextCell)
      if (!list.some(c => cellKey(c[0], c[1]) === key)) list.push(nextCell)
      return { ...prev, _global: list }
    })
    setHintCount(h => h+1)
  }

  // ── isEndpoint helper for Grid ─────────────────────────────────────
  function isEndpoint(r, c, color) {
    return puzzle?.paths.find(p => p.color===color)
      ?.endpoints.some(([er,ec]) => er===r && ec===c) ?? false
  }

  // ── Flat drawnPaths for Grid (color -> merged cell array) ──────────
  const flatDrawnPaths = Object.fromEntries(
    Object.entries(drawnPaths).map(([color, sides]) => [color, merged(sides)])
  )

  // ── Undo support ──────────────────────────────────────────────────
  function undo() {
    const last = historyRef.current.pop()
    if (!last) return
    // restore previous raw drawnPaths snapshot
    setDrawnPaths(last)
    // clear any active drag state
    setActiveColor(null)
    setActiveSide(null)
    activePathRef.current = []
    activeMetaRef.current = { color: null, side: null }
    // if we had solved state, undoing should un-solve
    setSolved(false)
  }

  return {
    drawnPaths: flatDrawnPaths,
    // raw drawnPaths mutations are stored internally; UI consumes merged form
    activeColor,
    solved,
    backtracks,
    hintCount,
    hintCells,
    elapsedMs,
    occupiedByColor,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    resetPath,
    useHint,
    undo,
    isEndpoint,
  }
}