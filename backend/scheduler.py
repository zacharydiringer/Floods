import sqlite3
import json
import random
from datetime import date, timedelta

# --- Configuration ---
DB_PATH = "floods.db"
EXPORT_PATH = "puzzles.json"
LAUNCH_DATE = date(2025, 1, 6)   # Change to your actual launch date (must be a Monday)
NUM_WEEKS = 100_000 // 8        # ~12,500 weeks (~241 years), plenty for a lifetime

# Percentile thresholds
EASY_PERCENTILE   = 0.33
MEDIUM_PERCENTILE = 0.66
# Hard = above 66th percentile
# Bonus = top 5% of hard pool

# Day of week -> difficulty  (Monday=0 ... Sunday=6)
DAY_DIFFICULTY = {
    0: "easy",    # Monday
    1: "easy",    # Tuesday
    2: "easy",    # Wednesday
    3: "medium",  # Thursday
    4: "medium",  # Friday
    5: "hard",    # Saturday
    6: "hard",    # Sunday (also gets bonus)
}

# --- DB Helpers ---
def get_conn():
    return sqlite3.connect(DB_PATH)

def init_schedule_table(conn):
    # Drop and recreate to ensure correct composite primary key
    conn.execute("DROP TABLE IF EXISTS schedule")
    conn.execute("""
        CREATE TABLE schedule (
            date      TEXT    NOT NULL,
            puzzle_id TEXT    NOT NULL,
            is_bonus  INTEGER NOT NULL DEFAULT 0,
            PRIMARY KEY (date, is_bonus),
            FOREIGN KEY (puzzle_id) REFERENCES puzzles(id)
        )
    """)
    conn.execute("CREATE INDEX IF NOT EXISTS idx_schedule_puzzle ON schedule(puzzle_id)")
    conn.commit()

# --- Threshold Computation ---
def compute_thresholds(conn):
    """
    Derive easy/medium/hard/bonus turn count thresholds
    empirically from the actual distribution in the DB.
    """
    rows = conn.execute("SELECT turn_count FROM puzzles ORDER BY turn_count").fetchall()
    counts = [r[0] for r in rows]
    n = len(counts)
    if n == 0:
        raise ValueError("No puzzles in database. Run generator first.")

    easy_max  = counts[int(n * EASY_PERCENTILE) - 1]
    medium_max = counts[int(n * MEDIUM_PERCENTILE) - 1]
    # Hard pool: everything above medium_max
    hard_counts = [c for c in counts if c > medium_max]
    bonus_min = hard_counts[int(len(hard_counts) * 0.95)] if hard_counts else medium_max + 1

    print(f"Thresholds derived from {n:,} puzzles:")
    print(f"  Easy:   turn_count <= {easy_max}")
    print(f"  Medium: {easy_max} < turn_count <= {medium_max}")
    print(f"  Hard:   turn_count > {medium_max}")
    print(f"  Bonus:  turn_count >= {bonus_min} (top 5% of hard pool)")

    return easy_max, medium_max, bonus_min

# --- Pool Builder ---
def build_pools(conn, easy_max, medium_max, bonus_min):
    """
    Load puzzle IDs into difficulty pools.
    Bonus pool is a strict subset of hard pool.
    """
    def fetch_ids(query, params=()):
        return [r[0] for r in conn.execute(query, params).fetchall()]

    easy_ids   = fetch_ids("SELECT id FROM puzzles WHERE turn_count <= ?", (easy_max,))
    medium_ids = fetch_ids(
        "SELECT id FROM puzzles WHERE turn_count > ? AND turn_count <= ?",
        (easy_max, medium_max)
    )
    hard_ids   = fetch_ids(
        "SELECT id FROM puzzles WHERE turn_count > ? AND turn_count < ?",
        (medium_max, bonus_min)
    )
    bonus_ids  = fetch_ids("SELECT id FROM puzzles WHERE turn_count >= ?", (bonus_min,))

    # Shuffle all pools for random assignment
    random.shuffle(easy_ids)
    random.shuffle(medium_ids)
    random.shuffle(hard_ids)
    random.shuffle(bonus_ids)

    print(f"\nPool sizes:")
    print(f"  Easy:   {len(easy_ids):,}")
    print(f"  Medium: {len(medium_ids):,}")
    print(f"  Hard:   {len(hard_ids):,}")
    print(f"  Bonus:  {len(bonus_ids):,}")

    return {
        "easy":   easy_ids,
        "medium": medium_ids,
        "hard":   hard_ids,
        "bonus":  bonus_ids,
    }

# --- Pool Iterator ---
class PoolIterator:
    """Cycles through a pool indefinitely, reshuffling on each exhaustion."""
    def __init__(self, name, items):
        self.name = name
        self.items = list(items)
        self.idx = 0
        self.cycles = 0

    def next(self):
        if self.idx >= len(self.items):
            random.shuffle(self.items)
            self.idx = 0
            self.cycles += 1
            print(f"  Pool '{self.name}' reshuffled (cycle {self.cycles})")
        val = self.items[self.idx]
        self.idx += 1
        return val

# --- Schedule Builder ---
def build_schedule(conn, pools, launch_date, num_weeks):
    """
    Assign puzzles to dates and write to schedule table.
    Skips dates that are already scheduled.
    """
    iters = {k: PoolIterator(k, v) for k, v in pools.items()}
    inserted = 0
    skipped = 0

    for week in range(num_weeks):
        week_start = launch_date + timedelta(weeks=week)

        for day_offset in range(7):
            current_date = week_start + timedelta(days=day_offset)
            date_str = current_date.isoformat()
            dow = current_date.weekday()
            difficulty = DAY_DIFFICULTY[dow]

            # Regular puzzle
            existing = conn.execute(
                "SELECT 1 FROM schedule WHERE date = ? AND is_bonus = 0", (date_str,)
            ).fetchone()
            if not existing:
                pid = iters[difficulty].next()
                conn.execute(
                    "INSERT INTO schedule (date, puzzle_id, is_bonus) VALUES (?, ?, 0)",
                    (date_str, pid)
                )
                inserted += 1
            else:
                skipped += 1

            # Sunday bonus puzzle
            if dow == 6:
                existing_bonus = conn.execute(
                    "SELECT 1 FROM schedule WHERE date = ? AND is_bonus = 1", (date_str,)
                ).fetchone()
                if not existing_bonus:
                    bonus_pid = iters["bonus"].next()
                    conn.execute(
                        "INSERT INTO schedule (date, puzzle_id, is_bonus) VALUES (?, ?, 1)",
                        (date_str, bonus_pid)
                    )
                    inserted += 1
                else:
                    skipped += 1

    conn.commit()
    print(f"\nSchedule built: {inserted:,} entries inserted, {skipped:,} already existed.")

# --- Puzzle Fetcher ---
def fetch_puzzle_data(conn, puzzle_id):
    row = conn.execute(
        "SELECT turn_count, path_0, path_1, path_2, path_3 FROM puzzles WHERE id = ?",
        (puzzle_id,)
    ).fetchone()
    if not row:
        return None
    return {
        "id": puzzle_id,
        "turn_count": row[0],
        "paths": [
            json.loads(row[1]),
            json.loads(row[2]),
            json.loads(row[3]),
            json.loads(row[4]),
        ]
    }

# --- JSON Exporter ---
def export_json(conn, export_path):
    """
    Export schedule to a JSON file keyed by date.
    Each date entry contains puzzle data + is_bonus flag.
    Sunday entries are lists (regular + bonus), all others are single objects.
    """
    rows = conn.execute(
        "SELECT date, puzzle_id, is_bonus FROM schedule ORDER BY date ASC, is_bonus ASC"
    ).fetchall()

    output = {}
    for date_str, puzzle_id, is_bonus in rows:
        puzzle = fetch_puzzle_data(conn, puzzle_id)
        if not puzzle:
            continue
        puzzle["is_bonus"] = bool(is_bonus)

        if date_str not in output:
            output[date_str] = []
        output[date_str].append(puzzle)

    # For non-Sunday dates, unwrap single-item list to object for cleaner JSON
    final = {}
    for date_str, entries in output.items():
        final[date_str] = entries if len(entries) > 1 else entries[0]

    with open(export_path, "w") as f:
        json.dump(final, f, separators=(',', ':'))

    print(f"\nExported {len(final):,} date entries to '{export_path}'")

# --- Main ---
def main():
    # Validate launch date is a Monday
    if LAUNCH_DATE.weekday() != 0:
        raise ValueError(f"LAUNCH_DATE must be a Monday. {LAUNCH_DATE} is a {LAUNCH_DATE.strftime('%A')}.")

    conn = get_conn()
    init_schedule_table(conn)

    print("=== Floods Puzzle Scheduler ===\n")

    easy_max, medium_max, bonus_min = compute_thresholds(conn)
    pools = build_pools(conn, easy_max, medium_max, bonus_min)
    build_schedule(conn, pools, LAUNCH_DATE, NUM_WEEKS)
    export_json(conn, EXPORT_PATH)

    conn.close()
    print("\nDone.")

if __name__ == "__main__":
    main()