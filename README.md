# 🏋️ FitPack v2 — Squad Fitness PWA

A fully gamified fitness accountability app for your friend group (25-30 people).  
Built with **React + Vite**, **Supabase**, deployed on **Vercel**.

---

## ✨ What's New in v2

| Feature | Details |
|---|---|
| 📅 **Weekly Streak** | 3+ check-ins/week = streak maintained. Miss a week = streak resets. |
| 🧘 **Rest Days** | Log intentional rest days (+20 XP). Don't break your streak! |
| 🔥 **Reactions** | Drop 🔥💪👏❤️😤 on squad check-ins in the activity feed |
| 💬 **Trash Talk** | Real-time squad chat board. Resets every Monday. |
| 👥 **Teams** | Join one of 3 teams. Weekly XP leaderboard for teams. |
| ⚔️ **Challenge Builder** | Propose challenges. Squad votes (5 upvotes = auto-activate). |
| 📊 **Analytics** | Consistency score, weakest metric, weekly XP chart, sleep trend, active days |
| 🗓 **Heatmap** | GitHub-style 90-day activity heatmap on your profile |
| 🏅 **Hall of Fame** | Monthly top performers permanently recorded |
| 📈 **Personal Records** | Log & track PRs (bench, 5K, etc.) |
| 💰 **Penalty Pot** | Track monthly stakes in-app |
| 🔐 **Change PIN** | Update your 6-digit PIN from settings |
| 🔔 **Push Reminders** | Enable daily notification at your chosen time |
| 📦 **Workout Depth** | Log workout type + sets/reps/weight per exercise |
| 🏆 **Move arrows** | Leaderboard shows ↑↓ vs last week |
| 💬 **Competitive Nudge** | Dashboard shows who's ahead and by how much |
| ⚡ **Quick Re-log** | Pre-fill today's form from yesterday's log |
| 🗳 **Monthly Tab** | Leaderboard now has Weekly / Monthly / All Time / Streaks |

---

## 🗑 Migration from v1

Run this in Supabase SQL Editor first, then paste `schema.sql`:

```sql
-- Nuclear drop
do $$ declare r record; begin
  for r in (select tablename from pg_tables where schemaname = 'public') loop
    execute 'drop table if exists public.' || quote_ident(r.tablename) || ' cascade';
  end loop;
end $$;
```

Then run `supabase/schema.sql`.

---

## 🚀 Setup

### 1. Supabase
1. Go to [supabase.com](https://supabase.com) → your project
2. SQL Editor → paste and run `supabase/schema.sql`
3. Settings → API → copy URL + anon key

### 2. Local dev
```bash
npm install
cp .env.example .env   # fill in your Supabase keys
npm run dev
```

### 3. Deploy to Vercel
```bash
npx vercel
```
Add env vars in Vercel dashboard:
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

---

## 🗂 Project Structure

```
fitpack/
├── src/
│   ├── lib/
│   │   ├── supabase.js         Supabase client
│   │   ├── game.js             XP engine, weekly streak, levels, badges
│   │   └── push.js             Push notification helpers
│   ├── hooks/
│   │   └── useAuth.jsx         PIN auth context + changePin
│   ├── components/
│   │   ├── Nav.jsx             Bottom tab nav (5 tabs)
│   │   ├── ReactionBar.jsx     Emoji reactions on check-ins
│   │   ├── CalendarHeatmap.jsx 90-day check-in heatmap
│   │   └── MiniChart.jsx       SVG line + bar charts
│   ├── pages/
│   │   ├── Login.jsx           Username + PIN (auto-register)
│   │   ├── Dashboard.jsx       Feed + reactions + nudge + quick relog
│   │   ├── CheckIn.jsx         Full log: rest day, workout type, sets/reps
│   │   ├── Squad.jsx           Leaderboard (4 tabs) + Teams + Trash Talk
│   │   ├── Battles.jsx         Active + Propose + Pending vote + Hall of Fame
│   │   └── Profile.jsx         Stats + Analytics + Badges + PRs + Settings
│   ├── App.jsx
│   ├── main.jsx
│   └── index.css
├── supabase/
│   └── schema.sql              All 16 tables + RLS + 18 badges + seed data
├── vercel.json
├── vite.config.js
└── package.json
```

---

## 🎮 XP System

| Activity | XP |
|---|---|
| Workout | +50 |
| Detailed workout log (sets/reps) | +10 bonus |
| Each meal (max 5) | +10 |
| Each glass of water (max 8) | +5 |
| Sleep logged | +20 |
| Rest Day | +20 |
| Perfect Day bonus | +50 |

### Levels
| Lv | Name | XP |
|---|---|---|
| 1 | 🌱 Rookie | 0 |
| 2 | ⚙️ Grinder | 500 |
| 3 | ⚔️ Warrior | 1,500 |
| 4 | 🔥 Beast | 3,500 |
| 5 | 👑 Legend | 7,000 |

---

## 📅 Weekly Streak Rules

- A **week** = Monday to Sunday
- Maintain streak by logging **3+ check-ins in the week**
- Rest days count toward the 3 check-ins
- Missing a full week resets streak to 0
- No recovery — miss a week, lose your streak

---

## 🏅 Badges (18 total)

| Badge | Condition |
|---|---|
| 🚀 First Step | First check-in |
| 🔥 Three Week Grind | 3-week streak |
| ⚡ Two Month Machine | 8-week streak |
| 🏅 Season Warrior | 20-week streak |
| 💧 Hydration Hero | 8+ glasses in one day |
| ⭐ Perfect Day | Workout + 3+ meals + 6+ water + 6+ sleep |
| 💪 Ten Strong | 10 total workouts |
| 🏆 Half Century | 50 total workouts |
| 😴 Sleep King | 8+ hours sleep |
| 👑 Boss Slayer | Help defeat a Boss Battle |
| 🥇 King of the Week | #1 weekly leaderboard |
| ❤️ Squad Energy | React to 20 teammates' check-ins |
| 📈 Personal Best | Log first PR |
| 🧘 Recovery Pro | Log 3 intentional rest days |
| 👥 Team Player | Join a team |
| 🗣️ Trash Talk King | 10 trash talk posts |
| 📊 Consistency Beast | 90%+ consistency over 30 days |
| ✅ Week Done | 3+ check-ins in a single week |

---

## 🗳 Challenge Voting

Any user can propose a challenge from the Battles → Propose tab.  
It lands in Pending with `approved = false`.  
Once **5 squad members upvote it**, it automatically goes live.

---

## ➕ Adding Boss Battles (SQL)

```sql
INSERT INTO challenges (title, description, type, metric, target, xp_reward, start_date, end_date, approved)
VALUES (
  '💀 Boss: Hydration Nation',
  'Squad must log 1000 glasses of water this week.',
  'boss', 'water', 1000, 200,
  current_date, current_date + 6, true
);
```

---

## 📱 PWA Install

- **iOS**: Safari → Share → Add to Home Screen  
- **Android**: Chrome → Menu → Install App

---

## 🔒 Security Note

PIN-based auth with SHA-256 hashing. Designed for a trusted friend group.  
All Supabase tables use open RLS policies — fine for 25-30 friends.  
For public use, switch to Supabase Auth.
