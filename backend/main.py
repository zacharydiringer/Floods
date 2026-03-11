from fastapi import FastAPI, Depends, HTTPException, status, Body
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from datetime import date, timedelta
from typing import Optional
import os
from dotenv import load_dotenv

load_dotenv()

# ------------------------------------------------------------------ #
# App + CORS
# ------------------------------------------------------------------ #
app = FastAPI(title="Floods API")

# ------------------------------------------------------------------ #
# In-memory data store (no Supabase)
# ------------------------------------------------------------------ #
USERS = {}
DAILY_RESULTS = []
ACHIEVEMENTS_DB = []
FRIENDSHIPS = []

def ensure_user(user_id: str):
    if user_id not in USERS:
        USERS[user_id] = {
            "id": user_id,
            "first_name": "Guest",
            "last_name": "Player",
            "email": "",
            "share_daily_time": True,
            "streak": 0,
            "freezes_available": 3,
            "last_played_date": None,
            "streak_last_updated": None,
        }
    return USERS[user_id]

def get_user_id(authorization: str = None):
    if authorization and authorization.startswith("Bearer "):
        token = authorization.split(" ", 1)[1].strip()
        return token or "guest"
    return "guest"

# ------------------------------------------------------------------ #
# Auth shim
# ------------------------------------------------------------------ #
def get_current_user(authorization: str = None):
    user_id = get_user_id(authorization)
    user = ensure_user(user_id)
    return user

app.add_middleware(
    CORSMiddleware,
    allow_origins=[os.getenv("FRONTEND_URL", "*")],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ------------------------------------------------------------------ #
# Achievement definitions
# Extend this dict to add new achievements without schema changes
# ------------------------------------------------------------------ #
ACHIEVEMENTS = {
    "first_solve": lambda r: r["completed"],
    "no_hints":    lambda r: r["completed"] and r["hint_count"] == 0,
    "no_backtracks": lambda r: r["completed"] and r["backtracks"] == 0,
    "speed_demon": lambda r: r["completed"] and r.get("completion_time_ms", 9e9) < 60_000,
    "bonus_complete": lambda r: r["completed"] and r["is_bonus"],
}

def check_achievements(user_id: str, result: dict):
    """Check all achievement conditions and store newly unlocked ones."""
    unlocked = {a["achievement_key"] for a in ACHIEVEMENTS_DB if a["user_id"] == user_id}

    new_achievements = []
    for key, condition in ACHIEVEMENTS.items():
        if key not in unlocked and condition(result):
            ACHIEVEMENTS_DB.append({"user_id": user_id, "achievement_key": key})
            new_achievements.append(key)

    return new_achievements

# ------------------------------------------------------------------ #
# Streak logic
# ------------------------------------------------------------------ #
def update_streak(user_id: str, played_date: date):
    """
    Increment streak if played on consecutive day.
    Reset to 1 if gap > 1 day and no freeze available.
    Apply freeze if gap == 1 missed day and freeze available.
    """
    user_row = ensure_user(user_id)

    last = date.fromisoformat(user_row["last_played_date"]) if user_row["last_played_date"] else None
    streak = user_row["streak"]
    freezes = user_row["freezes_available"]

    if last is None:
        # First ever play
        new_streak = 1
        new_freezes = freezes
    elif played_date == last:
        # Already played today — no change
        return streak
    elif played_date == last + timedelta(days=1):
        # Perfect streak continuation
        new_streak = streak + 1
        new_freezes = freezes
    elif played_date == last + timedelta(days=2) and freezes > 0:
        # Missed one day but freeze covers it
        new_streak = streak + 1
        new_freezes = freezes - 1
    else:
        # Streak broken
        new_streak = 1
        new_freezes = freezes

    user_row["streak"] = new_streak
    user_row["freezes_available"] = new_freezes
    user_row["last_played_date"] = played_date.isoformat()
    user_row["streak_last_updated"] = played_date.isoformat()

    return new_streak

# ------------------------------------------------------------------ #
# Models
# ------------------------------------------------------------------ #
class CompleteRequest(BaseModel):
    puzzle_id: str
    date: date
    is_bonus: bool = False
    completion_time_ms: Optional[int] = None
    backtracks: int = 0
    hint_count: int = 0
    completed: bool = True

class FreezeRequest(BaseModel):
    date: date  # The date to retroactively protect

# ------------------------------------------------------------------ #
# Routes
# ------------------------------------------------------------------ #

@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/me")
def read_me(authorization: str = None):
    return get_current_user(authorization)


@app.get("/me/achievements")
def read_my_achievements(authorization: str = None):
    uid = get_user_id(authorization)
    return [a for a in ACHIEVEMENTS_DB if a["user_id"] == uid]


@app.patch("/me/share_time")
def update_share_time(body: dict = Body(...), authorization: str = None):
    user = get_current_user(authorization)
    if "share_daily_time" not in body:
        raise HTTPException(status_code=400, detail="Missing share_daily_time")
    user["share_daily_time"] = bool(body["share_daily_time"])
    return user


@app.post("/complete")
def complete_puzzle(body: CompleteRequest, authorization: str = None):
    user = get_current_user(authorization)
    uid = user["id"]

    result_data = {
        "user_id": uid,
        "puzzle_id": body.puzzle_id,
        "date": body.date.isoformat(),
        "is_bonus": body.is_bonus,
        "completion_time_ms": body.completion_time_ms,
        "backtracks": body.backtracks,
        "hint_count": body.hint_count,
        "completed": body.completed,
    }

    existing = next(
        (r for r in DAILY_RESULTS
         if r["user_id"] == uid
         and r["puzzle_id"] == body.puzzle_id
         and r["date"] == body.date.isoformat()
         and r["is_bonus"] == body.is_bonus),
        None,
    )
    if existing:
        existing.update(result_data)
    else:
        DAILY_RESULTS.append(result_data)

    new_streak = None
    if body.completed:
        new_streak = update_streak(uid, body.date)

    new_achievements = check_achievements(uid, result_data)

    return {
        "success": True,
        "streak": new_streak,
        "new_achievements": new_achievements,
    }


@app.get("/leaderboard/{date}")
def leaderboard(date: date, authorization: str = None):
    user = get_current_user(authorization)
    uid = user["id"]

    friend_ids = {uid}
    for rel in FRIENDSHIPS:
        if rel.get("status") != "accepted":
            continue
        if rel.get("user_id") == uid:
            friend_ids.add(rel.get("friend_id"))
        elif rel.get("friend_id") == uid:
            friend_ids.add(rel.get("user_id"))

    entries = []
    for row in DAILY_RESULTS:
        if row["date"] != date.isoformat() or not row["completed"] or row["is_bonus"]:
            continue
        if row["user_id"] not in friend_ids:
            continue
        u = ensure_user(row["user_id"])
        if row["user_id"] != uid and not u.get("share_daily_time"):
            continue

        entries.append({
            "user_id": row["user_id"],
            "name": f"{u.get('first_name', '')} {u.get('last_name', '')}".strip() or "Guest",
            "completion_time_ms": row.get("completion_time_ms"),
            "is_self": row["user_id"] == uid,
        })

    entries.sort(key=lambda x: x["completion_time_ms"] or 9_999_999)

    return {"date": date.isoformat(), "leaderboard": entries}


@app.post("/freeze")
def apply_freeze(body: FreezeRequest, authorization: str = None):
    """
    Manually apply a streak freeze for a missed date.
    Only valid if the missed date was yesterday and user has freezes.
    """
    user = get_current_user(authorization)
    uid = user["id"]

    yesterday = date.today() - timedelta(days=1)
    if body.date != yesterday:
        raise HTTPException(status_code=400, detail="Freeze can only be applied to yesterday's date")

    user_row = ensure_user(uid)
    if user_row["freezes_available"] <= 0:
        raise HTTPException(status_code=400, detail="No freezes available")

    last = date.fromisoformat(user_row["last_played_date"]) if user_row["last_played_date"] else None
    if last != yesterday - timedelta(days=1):
        raise HTTPException(status_code=400, detail="Freeze cannot protect this streak")

    user_row["freezes_available"] -= 1
    user_row["last_played_date"] = yesterday.isoformat()
    user_row["streak_last_updated"] = yesterday.isoformat()

    return {"success": True, "freezes_remaining": user_row["freezes_available"]}