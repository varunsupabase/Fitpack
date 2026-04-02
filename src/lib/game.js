// ============================================================
// FitPack v2 — Gamification Engine
// ============================================================

export const LEVELS = [
  { level: 1, name: 'Rookie',   emoji: '🌱', min: 0,     max: 499    },
  { level: 2, name: 'Grinder',  emoji: '⚙️',  min: 500,   max: 1499   },
  { level: 3, name: 'Warrior',  emoji: '⚔️',  min: 1500,  max: 3499   },
  { level: 4, name: 'Beast',    emoji: '🔥',  min: 3500,  max: 6999   },
  { level: 5, name: 'Legend',   emoji: '👑',  min: 7000,  max: Infinity },
]

// Max rest days allowed per calendar week (Mon–Sun)
// Change to 3 if you want to allow one more
export const MAX_REST_DAYS_PER_WEEK = 2

export function getLevelInfo(xp) {
  for (let i = LEVELS.length - 1; i >= 0; i--) {
    if (xp >= LEVELS[i].min) return LEVELS[i]
  }
  return LEVELS[0]
}

export function getXPProgress(xp) {
  const lvl = getLevelInfo(xp)
  if (lvl.max === Infinity) return 100
  return Math.min(((xp - lvl.min) / (lvl.max - lvl.min + 1)) * 100, 100)
}

export function getXPToNext(xp) {
  const lvl = getLevelInfo(xp)
  if (lvl.max === Infinity) return 0
  return lvl.max - xp + 1
}

// ============================================================
// Weekly Streak Helpers
// WEEKLY STREAK: 3+ check-ins in a calendar week (Mon-Sun)
// ============================================================

export function getMondayISO(date = new Date()) {
  const d = new Date(date)
  const day = d.getDay() || 7
  d.setDate(d.getDate() - day + 1)
  d.setHours(0, 0, 0, 0)
  return d.toISOString().slice(0, 10)
}

export function getPrevMondayISO() {
  const d = new Date()
  d.setDate(d.getDate() - 7)
  return getMondayISO(d)
}

export function calcWeeklyStreak(streakRow) {
  const weekId     = getMondayISO()
  const prevWeekId = getPrevMondayISO()

  if (!streakRow || !streakRow.current_week_id) {
    return { newStreak: 0, newLongest: 0, newWeekCheckins: 1, newWeekId: weekId, weekJustCompleted: false }
  }

  const { current_streak, longest_streak, current_week_id, current_week_checkins } = streakRow

  if (current_week_id === weekId) {
    const newCount         = current_week_checkins + 1
    const weekJustCompleted = newCount === 3
    const newStreak        = weekJustCompleted ? current_streak + 1 : current_streak
    const newLongest       = Math.max(longest_streak, newStreak)
    return { newStreak, newLongest, newWeekCheckins: newCount, newWeekId: weekId, weekJustCompleted }
  } else {
    const lastWeekKept = current_week_id === prevWeekId && current_week_checkins >= 3
    const baseStreak   = lastWeekKept ? current_streak : 0
    return { newStreak: baseStreak, newLongest: longest_streak, newWeekCheckins: 1, newWeekId: weekId, weekJustCompleted: false }
  }
}

export function displayStreak(streakRow) {
  if (!streakRow) return 0
  return streakRow.current_streak
}

export function weekProgress(streakRow) {
  return Math.min(streakRow?.current_week_checkins ?? 0, 3)
}

// ============================================================
// XP Calculation
// ============================================================

export function calculateXP(form) {
  let xp = 0
  const breakdown = []

  if (form.is_rest_day) {
    xp += 20
    breakdown.push({ label: '🧘 Rest Day', xp: 20 })
    if (form.no_junk) {
      xp += 10
      breakdown.push({ label: '🥗 No Junk Food', xp: 10 })
    }
    return { total: xp, breakdown, isPerfect: false }
  }

  if (form.workout) {
    xp += 50
    breakdown.push({ label: '💪 Workout', xp: 50 })
    if (form.workout_entries?.length > 0) {
      xp += 10
      breakdown.push({ label: '📝 Detailed log', xp: 10 })
    }
  }

  const mealXP = Math.min(form.meals * 10, 50)
  if (mealXP > 0) { xp += mealXP; breakdown.push({ label: `🍽 ${form.meals} meals`, xp: mealXP }) }

  const waterXP = Math.min(form.water_glasses * 5, 40)
  if (waterXP > 0) { xp += waterXP; breakdown.push({ label: `💧 ${form.water_glasses} glasses`, xp: waterXP }) }

  if (form.sleep_hours >= 1) { xp += 20; breakdown.push({ label: `😴 ${form.sleep_hours}h sleep`, xp: 20 }) }

  if (form.no_junk) {
    xp += 10
    breakdown.push({ label: '🥗 No Junk Food', xp: 10 })
  }

  const isPerfect = form.workout && form.meals >= 3 && form.water_glasses >= 6 && form.sleep_hours >= 6
  if (isPerfect) { xp += 50; breakdown.push({ label: '⭐ Perfect Day!', xp: 50 }) }

  return { total: xp, breakdown, isPerfect }
}

// ============================================================
// Consistency Score (0–100)
// ============================================================
export function calcConsistency(checkIns, days = 30) {
  const cutoff = new Date()
  cutoff.setDate(cutoff.getDate() - days)
  const recent = checkIns.filter(c => new Date(c.date) >= cutoff)
  return Math.round((recent.length / days) * 100)
}

export function weakestMetric(checkIns) {
  if (!checkIns.length) return null
  const n = checkIns.filter(c => !c.is_rest_day)
  if (!n.length) return null
  const avgWater   = n.reduce((s, c) => s + c.water_glasses, 0) / n.length
  const avgMeals   = n.reduce((s, c) => s + c.meals, 0) / n.length
  const avgSleep   = n.reduce((s, c) => s + c.sleep_hours, 0) / n.length
  const pctWorkout = n.filter(c => c.workout).length / n.length

  const scores = [
    { key: 'Water',   score: avgWater / 8,   label: `avg ${avgWater.toFixed(1)} glasses/day (target: 8)` },
    { key: 'Meals',   score: avgMeals / 4,   label: `avg ${avgMeals.toFixed(1)} meals/day (target: 4)` },
    { key: 'Sleep',   score: avgSleep / 8,   label: `avg ${avgSleep.toFixed(1)}h/night (target: 8)` },
    { key: 'Workout', score: pctWorkout,      label: `${Math.round(pctWorkout * 100)}% of days` },
  ]
  return scores.sort((a, b) => a.score - b.score)[0]
}

// ============================================================
// Badge checks
// ============================================================
export const BADGE_CHECKS = {
  first_checkin:  (s) => s.totalCheckIns >= 1,
  streak_3:       (s) => s.currentStreak >= 3,
  streak_8:       (s) => s.currentStreak >= 8,
  streak_20:      (s) => s.currentStreak >= 20,
  hydration_hero: (s) => s.latestWater >= 8,
  perfect_day:    (s) => s.latestPerfectDay === true,
  workout_10:     (s) => s.totalWorkouts >= 10,
  workout_50:     (s) => s.totalWorkouts >= 50,
  night_owl:      (s) => s.latestSleep >= 8,
  consistent_90:  (s) => s.consistency >= 90,
  week_complete:  (s) => s.weekJustCompleted === true,
}

export const WORKOUT_TYPES = [
  { value: 'weights', label: '🏋️ Weights'  },
  { value: 'cardio',  label: '🏃 Cardio'    },
  { value: 'hiit',    label: '⚡ HIIT'       },
  { value: 'yoga',    label: '🧘 Yoga'       },
  { value: 'sports',  label: '⚽ Sports'     },
  { value: 'walk',    label: '🚶 Walk/Hike'  },
  { value: 'swim',    label: '🏊 Swim'       },
  { value: 'cycle',   label: '🚴 Cycle'      },
  { value: 'other',   label: '🤸 Other'      },
]

export const AVATAR_COLORS = [
  '#00FF87','#FF6B35','#8B5CF6','#F59E0B',
  '#EC4899','#06B6D4','#84CC16','#F97316',
]

export function randomAvatarColor() {
  return AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)]
}