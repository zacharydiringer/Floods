-- ============================================================
-- Floods — Initial Schema Migration
-- Run this in the Supabase SQL editor
-- ============================================================

-- Enable UUID generation
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================
-- TABLES
-- ============================================================

CREATE TABLE IF NOT EXISTS public.users (
    id                  UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    first_name          TEXT NOT NULL,
    last_name           TEXT NOT NULL,
    email               TEXT UNIQUE NOT NULL,
    streak              INTEGER NOT NULL DEFAULT 0,
    freezes_available   INTEGER NOT NULL DEFAULT 0,
    share_daily_time    BOOLEAN NOT NULL DEFAULT FALSE,
    last_played_date    DATE,
    streak_last_updated DATE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.friendships (
    user_id     UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    friend_id   UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    status      TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted')),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, friend_id),
    CONSTRAINT no_self_friend CHECK (user_id <> friend_id),
    -- Prevent duplicate inverse pairs
    CONSTRAINT ordered_friendship CHECK (user_id < friend_id)
);

CREATE TABLE IF NOT EXISTS public.daily_results (
    id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id             UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    puzzle_id           TEXT NOT NULL,
    date                DATE NOT NULL,
    is_bonus            BOOLEAN NOT NULL DEFAULT FALSE,
    completion_time_ms  INTEGER,          -- NULL if not completed
    backtracks          INTEGER NOT NULL DEFAULT 0,
    hint_count          INTEGER NOT NULL DEFAULT 0,
    completed           BOOLEAN NOT NULL DEFAULT FALSE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    -- One result per user per puzzle per day
    UNIQUE (user_id, puzzle_id, date, is_bonus)
);

CREATE TABLE IF NOT EXISTS public.achievements (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id         UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    achievement_key TEXT NOT NULL,
    unlocked_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, achievement_key)
);

-- ============================================================
-- INDEXES
-- ============================================================

-- Daily results lookups
CREATE INDEX idx_daily_results_user_date     ON public.daily_results(user_id, date);
CREATE INDEX idx_daily_results_puzzle_date   ON public.daily_results(date, puzzle_id);

-- Streak lookups
CREATE INDEX idx_users_last_played           ON public.users(last_played_date);

-- Friendship lookups (both directions)
CREATE INDEX idx_friendships_user            ON public.friendships(user_id, status);
CREATE INDEX idx_friendships_friend          ON public.friendships(friend_id, status);

-- Achievement lookups
CREATE INDEX idx_achievements_user           ON public.achievements(user_id);

-- ============================================================
-- ROW LEVEL SECURITY
-- ============================================================

ALTER TABLE public.users          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.friendships    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_results  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.achievements   ENABLE ROW LEVEL SECURITY;

-- ---- users ----
-- Users can read their own profile
CREATE POLICY "users_select_own" ON public.users
    FOR SELECT USING (auth.uid() = id);

-- Users can read friends' public profiles (for leaderboard display)
CREATE POLICY "users_select_friends" ON public.users
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM public.friendships f
            WHERE f.status = 'accepted'
              AND (
                (f.user_id = auth.uid() AND f.friend_id = id) OR
                (f.friend_id = auth.uid() AND f.user_id = id)
              )
        )
    );

-- Users can insert their own profile (on signup)
CREATE POLICY "users_insert_own" ON public.users
    FOR INSERT WITH CHECK (auth.uid() = id);

-- Users can update their own profile
CREATE POLICY "users_update_own" ON public.users
    FOR UPDATE USING (auth.uid() = id);

-- ---- friendships ----
-- Users can see their own friendships
CREATE POLICY "friendships_select_own" ON public.friendships
    FOR SELECT USING (auth.uid() = user_id OR auth.uid() = friend_id);

-- Users can send friend requests (insert)
-- Enforce ordered_friendship: smaller UUID goes in user_id
CREATE POLICY "friendships_insert" ON public.friendships
    FOR INSERT WITH CHECK (
        auth.uid() = user_id OR auth.uid() = friend_id
    );

-- Users can accept/reject (update status)
CREATE POLICY "friendships_update" ON public.friendships
    FOR UPDATE USING (auth.uid() = user_id OR auth.uid() = friend_id);

-- Users can remove friendships
CREATE POLICY "friendships_delete" ON public.friendships
    FOR DELETE USING (auth.uid() = user_id OR auth.uid() = friend_id);

-- ---- daily_results ----
-- Users can read their own results
CREATE POLICY "results_select_own" ON public.daily_results
    FOR SELECT USING (auth.uid() = user_id);

-- Users can read accepted friends' results only if friend permits sharing
CREATE POLICY "results_select_friends" ON public.daily_results
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM public.friendships f
            JOIN public.users u ON u.id = daily_results.user_id
            WHERE f.status = 'accepted'
              AND u.share_daily_time = TRUE
              AND (
                (f.user_id = auth.uid() AND f.friend_id = daily_results.user_id) OR
                (f.friend_id = auth.uid() AND f.user_id = daily_results.user_id)
              )
        )
    );

-- Users can insert their own results
CREATE POLICY "results_insert_own" ON public.daily_results
    FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Users cannot update results (immutable after submission)
-- No UPDATE policy = updates blocked by RLS

-- ---- achievements ----
CREATE POLICY "achievements_select_own" ON public.achievements
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "achievements_insert_own" ON public.achievements
    FOR INSERT WITH CHECK (auth.uid() = user_id);

-- ============================================================
-- AUTO-CREATE USER PROFILE ON SIGNUP
-- Supabase calls this trigger when a new auth user is created
-- ============================================================

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.users (id, first_name, last_name, email)
    VALUES (
        NEW.id,
        COALESCE(NEW.raw_user_meta_data->>'given_name', ''),
        COALESCE(NEW.raw_user_meta_data->>'family_name', ''),
        NEW.email
    );
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();