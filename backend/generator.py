import sqlite3
import json
import hashlib
import random
import time
from datetime import datetime

# --- Constants ---
GRID_SIZE = 6
PATH_LENGTH = 9  # cells per path
NUM_PATHS = 4
TARGET_PUZZLES = 100_000
DB_PATH = "floods.db"

DIRECTIONS = [(-1, 0), (1, 0), (0, -1), (0, 1)]  # up, down, left, right

# --- Database Setup ---
def init_db(conn):
    conn.execute("""
        CREATE TABLE IF NOT EXISTS puzzles (
            id TEXT PRIMARY KEY,
            turn_count INTEGER,
            path_0 TEXT,
            path_1 TEXT,
            path_2 TEXT,
            path_3 TEXT,
            created_at TEXT
        )
    """)
    conn.execute("CREATE INDEX IF NOT EXISTS idx_turn_count ON puzzles(turn_count)")
    conn.commit()

def puzzle_count(conn):
    return conn.execute("SELECT COUNT(*) FROM puzzles").fetchone()[0]

def insert_puzzle(conn, pid, turn_count, paths):
    try:
        conn.execute(
            "INSERT INTO puzzles (id, turn_count, path_0, path_1, path_2, path_3, created_at) VALUES (?,?,?,?,?,?,?)",
            (
                pid,
                turn_count,
                json.dumps(paths[0]),
                json.dumps(paths[1]),
                json.dumps(paths[2]),
                json.dumps(paths[3]),
                datetime.utcnow().isoformat()
            )
        )
        conn.commit()
        return True
    except sqlite3.IntegrityError:
        return False  # duplicate

# --- Canonical ID ---
def canonical_id(paths):
    """
    Normalize paths to guarantee uniqueness regardless of:
    - Which direction a path is traversed (flip so smaller endpoint comes first)
    - Which order the 4 paths are listed (sort them)
    """
    normalized = []
    for path in paths:
        # Represent path as list of [r,c] tuples
        fwd = [list(cell) for cell in path]
        rev = list(reversed(fwd))
        # Pick lexicographically smaller direction
        normalized.append(fwd if fwd < rev else rev)
    normalized.sort()
    raw = json.dumps(normalized, separators=(',', ':'))
    return hashlib.sha256(raw.encode()).hexdigest()[:16]

# --- Turn Count ---
def count_turns(path):
    turns = 0
    for i in range(1, len(path) - 1):
        dr1 = path[i][0] - path[i-1][0]
        dc1 = path[i][1] - path[i-1][1]
        dr2 = path[i+1][0] - path[i][0]
        dc2 = path[i+1][1] - path[i][1]
        if (dr1, dc1) != (dr2, dc2):
            turns += 1
    return turns

def total_turns(paths):
    return sum(count_turns(p) for p in paths)

# --- Connectivity Check (flood fill) ---
def is_connected(grid, empty_cells):
    """Check if all empty cells form a single connected region."""
    if not empty_cells:
        return True
    visited = set()
    stack = [next(iter(empty_cells))]
    while stack:
        cell = stack.pop()
        if cell in visited:
            continue
        visited.add(cell)
        r, c = cell
        for dr, dc in DIRECTIONS:
            nb = (r + dr, c + dc)
            if nb in empty_cells and nb not in visited:
                stack.append(nb)
    return len(visited) == len(empty_cells)

def connected_components(empty_cells):
    """Return list of connected component sizes."""
    remaining = set(empty_cells)
    components = []
    while remaining:
        start = next(iter(remaining))
        visited = set()
        stack = [start]
        while stack:
            cell = stack.pop()
            if cell in visited:
                continue
            visited.add(cell)
            r, c = cell
            for dr, dc in DIRECTIONS:
                nb = (r + dr, c + dc)
                if nb in remaining and nb not in visited:
                    stack.append(nb)
        components.append(len(visited))
        remaining -= visited
    return components

def can_complete(empty_cells, paths_remaining):
    """
    Prune if any connected component of empty cells
    is not divisible by PATH_LENGTH given remaining paths.
    """
    if not empty_cells:
        return paths_remaining == 0
    components = connected_components(empty_cells)
    total_empty = sum(components)
    # Total empty must equal paths_remaining * PATH_LENGTH
    if total_empty != paths_remaining * PATH_LENGTH:
        return False
    # Each component size must be divisible by PATH_LENGTH
    # (necessary but not sufficient condition)
    for size in components:
        if size % PATH_LENGTH != 0:
            return False
    return True

# --- Path Builder ---
def build_path(start, occupied, grid_size=GRID_SIZE, length=PATH_LENGTH):
    """
    Randomly build a single simple path of exactly `length` cells
    starting from `start`, avoiding `occupied` cells.
    Returns path as list of (r,c) or None if failed.
    """
    path = [start]
    visited = {start}

    while len(path) < length:
        r, c = path[-1]
        neighbors = []
        for dr, dc in DIRECTIONS:
            nr, nc = r + dr, c + dc
            if 0 <= nr < grid_size and 0 <= nc < grid_size:
                if (nr, nc) not in occupied and (nr, nc) not in visited:
                    neighbors.append((nr, nc))
        if not neighbors:
            return None  # dead end
        # Bias toward continuing straight to reduce unnecessary turns (optional tuning)
        next_cell = random.choice(neighbors)
        path.append(next_cell)
        visited.add(next_cell)

    return path

# --- Puzzle Generator ---
def generate_puzzle():
    """
    Attempt to generate one valid puzzle (4 paths covering all 36 cells).
    Returns (paths, turn_count) or None if attempt fails.
    """
    all_cells = {(r, c) for r in range(GRID_SIZE) for c in range(GRID_SIZE)}
    occupied = set()
    paths = []

    for path_idx in range(NUM_PATHS):
        remaining = all_cells - occupied
        paths_left = NUM_PATHS - path_idx

        # Connectivity check before placing path
        if not can_complete(remaining, paths_left):
            return None

        # Always start from the lowest-index unoccupied cell for determinism in pruning
        # but pick a random start among all unoccupied to diversify puzzles
        start = random.choice(list(remaining))

        # Try multiple times to build a valid path from this start
        path = None
        for _ in range(50):
            candidate = build_path(start, occupied)
            if candidate is None:
                continue
            # After placing this path, check if remaining cells are completable
            new_occupied = occupied | set(candidate)
            new_remaining = all_cells - new_occupied
            if can_complete(new_remaining, paths_left - 1):
                path = candidate
                break

        if path is None:
            return None  # give up on this attempt

        occupied |= set(path)
        paths.append(path)

    # Final check: all cells covered
    if occupied != all_cells:
        return None

    return paths, total_turns(paths)

# --- Main ---
def main():
    conn = sqlite3.connect(DB_PATH)
    init_db(conn)

    current = puzzle_count(conn)
    print(f"Starting generation. Already have {current:,} puzzles. Target: {TARGET_PUZZLES:,}")

    attempts = 0
    inserted = 0
    duplicates = 0
    start_time = time.time()
    last_report = start_time

    while current + inserted < TARGET_PUZZLES:
        attempts += 1
        result = generate_puzzle()
        if result is None:
            continue

        paths, turns = result
        pid = canonical_id(paths)

        success = insert_puzzle(conn, pid, turns, paths)
        if success:
            inserted += 1
        else:
            duplicates += 1

        # Progress report every 10 seconds
        now = time.time()
        if now - last_report >= 10:
            total_so_far = current + inserted
            elapsed = now - start_time
            rate = inserted / elapsed if elapsed > 0 else 0
            eta = (TARGET_PUZZLES - total_so_far) / rate if rate > 0 else float('inf')
            print(
                f"  Puzzles: {total_so_far:,}/{TARGET_PUZZLES:,} | "
                f"Attempts: {attempts:,} | "
                f"Duplicates: {duplicates:,} | "
                f"Rate: {rate:.1f}/s | "
                f"ETA: {eta/60:.1f} min"
            )
            last_report = now

    elapsed = time.time() - start_time
    print(f"\nDone! Inserted {inserted:,} puzzles in {elapsed:.1f}s ({inserted/elapsed:.1f}/s)")
    print(f"Total attempts: {attempts:,} | Duplicates skipped: {duplicates:,}")

    # Print turn count distribution
    print("\nTurn count distribution:")
    rows = conn.execute(
        "SELECT turn_count, COUNT(*) as cnt FROM puzzles GROUP BY turn_count ORDER BY turn_count"
    ).fetchall()
    for turn_count, cnt in rows:
        bar = "#" * (cnt // 500)
        print(f"  {turn_count:3d} turns: {cnt:6,}  {bar}")

    conn.close()

if __name__ == "__main__":
    main()