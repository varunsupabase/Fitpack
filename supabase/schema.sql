-- ============================================================
-- FitPack v2 — Full Schema
-- Run the DROP script first if migrating from v1
-- ============================================================

-- USERS
create table if not exists users (
  id                uuid default gen_random_uuid() primary key,
  username          text unique not null,
  pin_hash          text not null,
  avatar_color      text default '#00FF87',
  xp                integer default 0,
  team_id           uuid,
  notification_time text default '20:00',   -- HH:MM local time for reminders
  created_at        timestamptz default now()
);

-- TEAMS
create table if not exists teams (
  id         uuid default gen_random_uuid() primary key,
  name       text unique not null,
  color      text default '#00FF87',
  created_at timestamptz default now()
);

alter table users add constraint fk_team foreign key (team_id) references teams(id) on delete set null;

-- WEEKLY STREAKS
-- current_streak = consecutive weeks with 3+ check-ins
-- current_week_id = Monday ISO date of current week
-- current_week_checkins = check-ins logged this calendar week
create table if not exists streaks (
  id                    uuid default gen_random_uuid() primary key,
  user_id               uuid references users(id) on delete cascade unique,
  current_streak        integer default 0,
  longest_streak        integer default 0,
  current_week_id       date,
  current_week_checkins integer default 0
);

-- DAILY CHECK-INS
create table if not exists check_ins (
  id              uuid default gen_random_uuid() primary key,
  user_id         uuid references users(id) on delete cascade,
  date            date not null default current_date,
  is_rest_day     boolean default false,
  workout         boolean default false,
  workout_type    text,   -- e.g. 'weights','cardio','yoga','sports','hiit','walk'
  workout_notes   text,
  workout_entries jsonb default '[]'::jsonb,  -- [{exercise, sets, reps, weight}]
  meals           integer default 0 check (meals between 0 and 5),
  water_glasses   integer default 0 check (water_glasses between 0 and 20),
  sleep_hours     numeric(3,1) default 0 check (sleep_hours between 0 and 24),
  xp_earned       integer default 0,
  created_at      timestamptz default now(),
  unique(user_id, date)
);

-- REACTIONS on check-ins
create table if not exists reactions (
  id          uuid default gen_random_uuid() primary key,
  check_in_id uuid references check_ins(id) on delete cascade,
  user_id     uuid references users(id) on delete cascade,
  emoji       text not null check (emoji in ('🔥','💪','👏','❤️','😤')),
  created_at  timestamptz default now(),
  unique(check_in_id, user_id)  -- one reaction per user per check-in
);

-- FOLLOWS
create table if not exists follows (
  follower_id  uuid references users(id) on delete cascade,
  following_id uuid references users(id) on delete cascade,
  created_at   timestamptz default now(),
  primary key (follower_id, following_id)
);

-- TRASH TALK
create table if not exists trash_talk (
  id         uuid default gen_random_uuid() primary key,
  user_id    uuid references users(id) on delete cascade,
  content    text not null check (char_length(content) <= 280),
  created_at timestamptz default now()
);

-- BADGES
create table if not exists badges (
  id          uuid default gen_random_uuid() primary key,
  slug        text unique not null,
  name        text not null,
  description text,
  icon        text,
  xp_reward   integer default 0
);

-- USER BADGES
create table if not exists user_badges (
  id         uuid default gen_random_uuid() primary key,
  user_id    uuid references users(id) on delete cascade,
  badge_id   uuid references badges(id) on delete cascade,
  earned_at  timestamptz default now(),
  unique(user_id, badge_id)
);

-- CHALLENGES
create table if not exists challenges (
  id           uuid default gen_random_uuid() primary key,
  title        text not null,
  description  text,
  type         text check (type in ('individual','boss','team')),
  metric       text check (metric in ('workouts','water','sleep','meals','xp')),
  target       integer not null,
  xp_reward    integer default 100,
  start_date   date not null,
  end_date     date not null,
  active       boolean default true,
  proposed_by  uuid references users(id) on delete set null,
  approved     boolean default true,  -- false = pending vote
  created_at   timestamptz default now()
);

-- CHALLENGE VOTES (for proposed challenges)
create table if not exists challenge_votes (
  id           uuid default gen_random_uuid() primary key,
  challenge_id uuid references challenges(id) on delete cascade,
  user_id      uuid references users(id) on delete cascade,
  vote         boolean not null,  -- true=up, false=down
  created_at   timestamptz default now(),
  unique(challenge_id, user_id)
);

-- CHALLENGE PROGRESS
create table if not exists challenge_progress (
  id           uuid default gen_random_uuid() primary key,
  challenge_id uuid references challenges(id) on delete cascade,
  user_id      uuid references users(id) on delete cascade,
  progress     integer default 0,
  completed    boolean default false,
  completed_at timestamptz,
  unique(challenge_id, user_id)
);

-- PERSONAL RECORDS
create table if not exists personal_records (
  id         uuid default gen_random_uuid() primary key,
  user_id    uuid references users(id) on delete cascade,
  exercise   text not null,
  value      numeric not null,
  unit       text not null,   -- 'kg','reps','min','km'
  date       date not null default current_date,
  created_at timestamptz default now()
);

-- PUSH SUBSCRIPTIONS (Web Push)
create table if not exists push_subscriptions (
  id           uuid default gen_random_uuid() primary key,
  user_id      uuid references users(id) on delete cascade unique,
  subscription jsonb not null,
  created_at   timestamptz default now()
);

-- HALL OF FAME (monthly top performers)
create table if not exists hall_of_fame (
  id         uuid default gen_random_uuid() primary key,
  user_id    uuid references users(id) on delete cascade,
  month      text not null,   -- 'YYYY-MM'
  category   text not null,   -- 'most_xp','best_streak','most_workouts','most_consistent'
  value      numeric not null,
  rank       integer not null,
  created_at timestamptz default now(),
  unique(month, category, rank)
);

-- PENALTY POT
create table if not exists penalty_pot (
  id         uuid default gen_random_uuid() primary key,
  user_id    uuid references users(id) on delete cascade,
  month      text not null,   -- 'YYYY-MM'
  amount     numeric default 0,
  paid       boolean default false,
  notes      text,
  created_at timestamptz default now(),
  unique(user_id, month)
);

-- ============================================================
-- RLS — Open policies (PIN-based auth)
-- ============================================================
do $$ declare t text; begin
  for t in select unnest(array[
    'users','teams','streaks','check_ins','reactions','follows',
    'trash_talk','badges','user_badges','challenges','challenge_votes',
    'challenge_progress','personal_records','push_subscriptions',
    'hall_of_fame','penalty_pot'
  ]) loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists "open" on %I', t);
    execute format('create policy "open" on %I for all using (true) with check (true)', t);
  end loop;
end $$;

-- ============================================================
-- SEED: BADGES (11 original + 7 new)
-- ============================================================
insert into badges (slug, name, description, icon, xp_reward) values
  ('first_checkin',    'First Step',         'Complete your very first check-in',              '🚀', 50),
  ('streak_3',         'Three Week Grind',   '3-week check-in streak',                         '🔥', 75),
  ('streak_8',         'Two Month Machine',  '8-week check-in streak',                         '⚡', 200),
  ('streak_20',        'Season Warrior',     '20-week check-in streak',                        '🏅', 600),
  ('hydration_hero',   'Hydration Hero',     'Log 8+ glasses of water in a single day',        '💧', 75),
  ('perfect_day',      'Perfect Day',        'Log workout + 3+ meals + 6+ water + 6+ sleep',   '⭐', 200),
  ('workout_10',       'Ten Strong',         'Log 10 total workouts',                          '💪', 150),
  ('workout_50',       'Half Century',       'Log 50 total workouts',                          '🏆', 500),
  ('night_owl',        'Sleep King',         'Log 8+ hours of sleep',                          '😴', 50),
  ('boss_slayer',      'Boss Slayer',        'Help the squad defeat a Boss Battle',            '👑', 300),
  ('top_of_week',      'King of the Week',   'Finish #1 on the weekly leaderboard',            '🥇', 250),
  ('social_butterfly', 'Squad Energy',       'React to 20 teammates'' check-ins',              '❤️', 100),
  ('pr_setter',        'Personal Best',      'Log your first Personal Record',                 '📈', 100),
  ('rest_master',      'Recovery Pro',       'Log 3 intentional rest days',                    '🧘', 75),
  ('full_team',        'Team Player',        'Join a team',                                    '👥', 50),
  ('trash_talker',     'Trash Talk King',    'Post 10 times in the Trash Talk board',          '🗣️', 75),
  ('consistent_90',    'Consistency Beast',  'Hit 90%+ consistency score over 30 days',        '📊', 300),
  ('week_complete',    'Week Done',          'Log 3+ check-ins in a single week',              '✅', 50)
on conflict (slug) do nothing;

-- ============================================================
-- SEED: STARTER BOSS BATTLE
-- ============================================================
insert into challenges (title, description, type, metric, target, xp_reward, start_date, end_date, approved)
values (
  '💀 Boss: Iron Week',
  'Squad must collectively log 50 workouts this week. Win together or lose together.',
  'boss', 'workouts', 50, 200, current_date, current_date + 6, true
) on conflict do nothing;

-- SEED: STARTER TEAMS
insert into teams (name, color) values
  ('Alpha Squad', '#00FF87'),
  ('Beast Mode', '#FF6B35'),
  ('Zen Warriors', '#8B5CF6')
on conflict (name) do nothing;
