import { useState, useEffect } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { supabase } from '../lib/supabase'
import { calculateXP, calcWeeklyStreak, BADGE_CHECKS, WORKOUT_TYPES, getMondayISO, MAX_REST_DAYS_PER_WEEK } from '../lib/game'

function Stepper({ value, onChange, min=0, max=20 }) {
  return (
    <div className="stepper">
      <button type="button" className="stepper-btn" onClick={() => onChange(Math.max(min, value-1))}>−</button>
      <span className="stepper-val">{value}</span>
      <button type="button" className="stepper-btn" onClick={() => onChange(Math.min(max, value+1))}>+</button>
    </div>
  )
}

function SleepStepper({ value, onChange }) {
  return (
    <div className="stepper">
      <button type="button" className="stepper-btn" onClick={() => onChange(Math.max(0, +(value-.5).toFixed(1)))}>−</button>
      <span className="stepper-val">{value}h</span>
      <button type="button" className="stepper-btn" onClick={() => onChange(Math.min(24, +(value+.5).toFixed(1)))}>+</button>
    </div>
  )
}

function XPPopup({ result, onClose }) {
  return (
    <div
      style={{ position:'fixed', inset:0, background:'rgba(0,0,0,.85)', zIndex:200, display:'flex', alignItems:'center', justifyContent:'center', padding:24 }}
      onClick={onClose}
    >
      <div className="card accent-border fade-up" style={{ width:'100%', maxWidth:360 }} onClick={e => e.stopPropagation()}>
        <div style={{ textAlign:'center', marginBottom:16 }}>
          {result.isPerfect && <div style={{ fontSize:'3rem', marginBottom:8 }}>⭐</div>}
          {result.weekComplete && <div style={{ fontSize:'2rem', marginBottom:4 }}>🔥 Week Complete!</div>}
          <h2 style={{ fontFamily:'var(--font-d)', fontSize:'2.4rem', fontWeight:900, color:'var(--accent)' }}>
            +{result.xp.total} XP
          </h2>
          <p style={{ color:'var(--text-dim)', fontSize:'.9rem' }}>
            {result.isPerfect ? 'PERFECT DAY! Crushing it! 🔥' : 'Logged!'}
          </p>
        </div>
        <div className="divider" />
        {result.xp.breakdown.map((b, i) => (
          <div key={i} style={{ display:'flex', justifyContent:'space-between', padding:'6px 0', fontSize:'.9rem' }}>
            <span style={{ color:'var(--text-dim)' }}>{b.label}</span>
            <span style={{ color:'var(--accent)', fontWeight:700 }}>+{b.xp}</span>
          </div>
        ))}
        {result.newBadges?.length > 0 && (
          <>
            <div className="divider" />
            <p style={{ fontFamily:'var(--font-d)', fontWeight:700, marginBottom:8 }}>🏅 BADGES UNLOCKED</p>
            {result.newBadges.map(b => (
              <div key={b.slug} style={{ display:'flex', alignItems:'center', gap:10, padding:'6px 0' }}>
                <span style={{ fontSize:'1.5rem' }}>{b.icon}</span>
                <div>
                  <div style={{ fontWeight:700, fontSize:'.95rem' }}>{b.name}</div>
                  <div style={{ color:'var(--text-dim)', fontSize:'.75rem' }}>{b.description}</div>
                </div>
              </div>
            ))}
          </>
        )}
        <div className="divider" />
        <button className="btn btn-primary" onClick={onClose}>🚀 Hell yeah!</button>
      </div>
    </div>
  )
}

export default function CheckIn() {
  const { user, refreshUser } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const prefill  = location.state?.prefill

  const today = new Date().toISOString().slice(0, 10)

  const [existing, setExisting]         = useState(null)
  const [submitting, setSubmitting]     = useState(false)
  const [loading, setLoading]           = useState(true)
  const [result, setResult]             = useState(null)
  const [showEntries, setShowEntries]   = useState(false)
  const [weekRestCount, setWeekRestCount] = useState(0)

  const [form, setForm] = useState({
    is_rest_day:     false,
    workout:         false,
    workout_type:    '',
    workout_notes:   '',
    workout_entries: [],
    meals:           3,
    water_glasses:   6,
    sleep_hours:     7,
    no_junk:         false,
  })

  const [newEntry, setNewEntry] = useState({ exercise:'', sets:'', reps:'', weight:'' })

  useEffect(() => {
    async function load() {
      const monday = getMondayISO()
      const sunday = new Date(new Date(monday).getTime() + 6 * 86400000).toISOString().slice(0, 10)

      const [{ data: existingCI }, { data: weekCIs }] = await Promise.all([
        supabase.from('check_ins').select('*').eq('user_id', user.id).eq('date', today).single(),
        supabase.from('check_ins')
          .select('date, is_rest_day')
          .eq('user_id', user.id)
          .gte('date', monday)
          .lte('date', sunday),
      ])

      if (existingCI) {
        setExisting(existingCI)
        setForm({
          is_rest_day:     existingCI.is_rest_day,
          workout:         existingCI.workout,
          workout_type:    existingCI.workout_type ?? '',
          workout_notes:   existingCI.workout_notes ?? '',
          workout_entries: existingCI.workout_entries ?? [],
          meals:           existingCI.meals,
          water_glasses:   existingCI.water_glasses,
          sleep_hours:     existingCI.sleep_hours,
          no_junk:         existingCI.no_junk ?? false,
        })
      } else if (prefill) {
        setForm({
          is_rest_day:     false,
          workout:         prefill.workout,
          workout_type:    prefill.workout_type ?? '',
          workout_notes:   '',
          workout_entries: [],
          meals:           prefill.meals,
          water_glasses:   prefill.water_glasses,
          sleep_hours:     prefill.sleep_hours,
          no_junk:         false,
        })
      }

      // Count rest days used this week, excluding today so editing doesn't self-block
      const restThisWeek = (weekCIs ?? []).filter(c => c.is_rest_day && c.date !== today).length
      setWeekRestCount(restThisWeek)

      setLoading(false)
    }
    load()
  }, [user.id])

  function set(key, val) { setForm(f => ({ ...f, [key]: val })) }

  function addEntry() {
    if (!newEntry.exercise) return
    set('workout_entries', [...form.workout_entries, { ...newEntry }])
    setNewEntry({ exercise:'', sets:'', reps:'', weight:'' })
  }

  function removeEntry(i) {
    set('workout_entries', form.workout_entries.filter((_, idx) => idx !== i))
  }

  const restDayLimitHit = !form.is_rest_day && weekRestCount >= MAX_REST_DAYS_PER_WEEK

  async function handleSubmit(e) {
    e.preventDefault()
    setSubmitting(true)

    const xpResult  = calculateXP(form)
    const streakRow = (await supabase.from('streaks').select('*').eq('user_id', user.id).single()).data
    const { newStreak, newLongest, newWeekCheckins, newWeekId, weekJustCompleted } = calcWeeklyStreak(streakRow)

    await supabase.from('check_ins').upsert({
      user_id:         user.id,
      date:            today,
      is_rest_day:     form.is_rest_day,
      workout:         form.workout,
      workout_type:    form.workout_type,
      workout_notes:   form.workout_notes,
      workout_entries: form.workout_entries,
      meals:           form.meals,
      water_glasses:   form.water_glasses,
      sleep_hours:     form.sleep_hours,
      no_junk:         form.no_junk,
      xp_earned:       xpResult.total,
    }, { onConflict:'user_id,date' })

    await supabase.from('streaks').upsert({
      user_id:               user.id,
      current_streak:        newStreak,
      longest_streak:        newLongest,
      current_week_id:       newWeekId,
      current_week_checkins: newWeekCheckins,
    }, { onConflict:'user_id' })

    const oldXP = existing?.xp_earned ?? 0
    const { data: cu } = await supabase.from('users').select('xp').eq('id', user.id).single()
    const newXP = (cu?.xp ?? 0) + xpResult.total - oldXP
    await supabase.from('users').update({ xp: newXP }).eq('id', user.id)

    // Badge checks
    const [ciCount, wkCount, rxnCount, ttCount, restCount, ubRows] = await Promise.all([
      supabase.from('check_ins').select('id', { count:'exact' }).eq('user_id', user.id),
      supabase.from('check_ins').select('id', { count:'exact' }).eq('user_id', user.id).eq('workout', true),
      supabase.from('reactions').select('id', { count:'exact' }).eq('user_id', user.id),
      supabase.from('trash_talk').select('id', { count:'exact' }).eq('user_id', user.id),
      supabase.from('check_ins').select('id', { count:'exact' }).eq('user_id', user.id).eq('is_rest_day', true),
      supabase.from('user_badges').select('badge_id, badges(slug)').eq('user_id', user.id),
    ])

    const existingSlugs = (ubRows.data ?? []).map(b => b.badges?.slug)
    const totalCheckIns = ciCount.count ?? 0
    const consistency   = Math.round((totalCheckIns / 30) * 100)

    const stats = {
      totalCheckIns,
      currentStreak:    newStreak,
      totalWorkouts:    wkCount.count ?? 0,
      latestWater:      form.water_glasses,
      latestSleep:      form.sleep_hours,
      latestPerfectDay: xpResult.isPerfect,
      consistency,
      weekJustCompleted,
      totalReactions:   rxnCount.count ?? 0,
      totalTrashTalk:   ttCount.count ?? 0,
      totalRestDays:    restCount.count ?? 0,
    }

    const allBadges = (await supabase.from('badges').select('*')).data ?? []
    const newBadges = []

    for (const badge of allBadges) {
      if (existingSlugs.includes(badge.slug)) continue
      const check = BADGE_CHECKS[badge.slug]
      if (check && check(stats)) {
        await supabase.from('user_badges').insert({ user_id: user.id, badge_id: badge.id })
        newBadges.push(badge)
      }
    }

    const extraChecks = [
      { slug:'social_butterfly', cond: stats.totalReactions >= 20 },
      { slug:'trash_talker',     cond: stats.totalTrashTalk >= 10 },
      { slug:'rest_master',      cond: stats.totalRestDays >= 3   },
    ]
    for (const { slug, cond } of extraChecks) {
      if (!existingSlugs.includes(slug) && cond) {
        const badge = allBadges.find(b => b.slug === slug)
        if (badge) {
          await supabase.from('user_badges').insert({ user_id: user.id, badge_id: badge.id })
          newBadges.push(badge)
        }
      }
    }

    // Challenge progress
    const { data: chs } = await supabase
      .from('challenges').select('*')
      .eq('active', true).eq('approved', true)
      .lte('start_date', today).gte('end_date', today)

    for (const ch of chs ?? []) {
      let prog = 0
      if (ch.metric === 'workouts' && form.workout) prog = 1
      if (ch.metric === 'water')                    prog = form.water_glasses
      if (ch.metric === 'meals')                    prog = form.meals
      if (ch.metric === 'sleep' && form.sleep_hours >= 7) prog = 1
      if (prog > 0) {
        const { data: cp } = await supabase.from('challenge_progress').select('*').eq('challenge_id', ch.id).eq('user_id', user.id).single()
        await supabase.from('challenge_progress').upsert(
          { challenge_id: ch.id, user_id: user.id, progress: (cp?.progress ?? 0) + prog },
          { onConflict:'challenge_id,user_id' }
        )
      }
    }

    await refreshUser()
    setExisting({ ...form, xp_earned: xpResult.total })
    setResult({ xp: xpResult, isPerfect: xpResult.isPerfect, weekComplete: weekJustCompleted, newBadges })
    setSubmitting(false)
  }

  if (loading) return <div className="page"><div className="spinner" /></div>

  return (
    <div className="page">
      <h1 className="page-title fade-up">{existing ? 'Update' : "Today's"} Log 📋</h1>
      <p style={{ color:'var(--text-dim)', fontSize:'.88rem', marginBottom:20 }} className="fade-up">
        {new Date().toLocaleDateString('en-IN', { weekday:'long', day:'numeric', month:'long' })}
        {prefill && !existing && (
          <span style={{ color:'var(--accent)', marginLeft:8 }}>⚡ Pre-filled from yesterday</span>
        )}
      </p>

      <form onSubmit={handleSubmit} style={{ display:'flex', flexDirection:'column', gap:12 }}>

        {/* ── Rest Day ── */}
        <div className={`card fade-up ${form.is_rest_day ? 'purple-border' : ''}`} style={{ animationDelay:'.04s', opacity:0 }}>
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center' }}>
            <div>
              <div style={{ fontFamily:'var(--font-d)', fontSize:'1.2rem', fontWeight:800 }}>🧘 Rest Day</div>
              <div style={{ color:'var(--text-dim)', fontSize:'.78rem' }}>
                Intentional recovery · +20 XP
                {' · '}
                <span style={{ color: weekRestCount >= MAX_REST_DAYS_PER_WEEK ? 'var(--fire)' : 'var(--text-muted)' }}>
                  {weekRestCount}/{MAX_REST_DAYS_PER_WEEK} used this week
                </span>
              </div>
              {restDayLimitHit && (
                <div style={{ marginTop:6, fontSize:'.75rem', color:'var(--fire)', fontWeight:600 }}>
                  ⛔ Rest day limit reached for this week
                </div>
              )}
            </div>
            <button
              type="button"
              className={`toggle ${form.is_rest_day ? 'on' : 'off'}`}
              onClick={() => {
                if (restDayLimitHit) return
                setForm(f => ({ ...f, is_rest_day: !f.is_rest_day, workout: false }))
              }}
              style={{
                opacity: restDayLimitHit ? 0.4 : 1,
                cursor:  restDayLimitHit ? 'not-allowed' : 'pointer',
                '--accent': '#8B5CF6',
              }}
            >
              <div className="toggle-knob" />
            </button>
          </div>
        </div>

        {/* ── Active day fields ── */}
        {!form.is_rest_day && (
          <>
            {/* Workout */}
            <div className={`card fade-up ${form.workout ? 'accent-border' : ''}`} style={{ animationDelay:'.08s', opacity:0 }}>
              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom: form.workout ? 14 : 0 }}>
                <div>
                  <div style={{ fontFamily:'var(--font-d)', fontSize:'1.2rem', fontWeight:800 }}>💪 Workout</div>
                  <div style={{ color:'var(--text-dim)', fontSize:'.78rem' }}>+50 XP</div>
                </div>
                <button type="button" className={`toggle ${form.workout ? 'on' : 'off'}`} onClick={() => set('workout', !form.workout)}>
                  <div className="toggle-knob" />
                </button>
              </div>

              {form.workout && (
                <div style={{ display:'flex', flexDirection:'column', gap:10 }}>
                  {/* Workout type chips */}
                  <div style={{ display:'flex', flexWrap:'wrap', gap:6 }}>
                    {WORKOUT_TYPES.map(wt => (
                      <button
                        key={wt.value} type="button"
                        onClick={() => set('workout_type', wt.value)}
                        style={{
                          padding:'6px 12px', borderRadius:99, fontSize:'.8rem', fontWeight:600,
                          background: form.workout_type === wt.value ? 'var(--accent)' : 'var(--bg-elevated)',
                          color:      form.workout_type === wt.value ? '#08080e' : 'var(--text-dim)',
                          border:    `1px solid ${form.workout_type === wt.value ? 'transparent' : 'var(--border)'}`,
                          transition:'all .15s',
                        }}
                      >{wt.label}</button>
                    ))}
                  </div>

                  <input
                    className="input"
                    placeholder="Notes (optional)"
                    value={form.workout_notes}
                    onChange={e => set('workout_notes', e.target.value)}
                  />

                  {/* Sets / reps logger */}
                  <button
                    type="button"
                    onClick={() => setShowEntries(v => !v)}
                    style={{ textAlign:'left', color:'var(--accent)', fontSize:'.82rem', fontWeight:600, padding:0 }}
                  >
                    {showEntries ? '▼' : '▶'} Log sets & reps (+10 XP)
                  </button>

                  {showEntries && (
                    <div style={{ background:'var(--bg-elevated)', borderRadius:12, padding:14 }}>
                      {form.workout_entries.map((e, i) => (
                        <div key={i} style={{ display:'flex', alignItems:'center', gap:8, padding:'6px 0', borderBottom:'1px solid var(--border)', fontSize:'.82rem' }}>
                          <span style={{ flex:1 }}>{e.exercise}</span>
                          <span style={{ color:'var(--text-dim)' }}>{e.sets}×{e.reps} {e.weight ? `@ ${e.weight}kg` : ''}</span>
                          <button type="button" onClick={() => removeEntry(i)} style={{ color:'var(--fire)', fontSize:'1rem' }}>×</button>
                        </div>
                      ))}
                      <div style={{ display:'grid', gridTemplateColumns:'2fr 1fr 1fr 1fr', gap:6, marginTop:10 }}>
                        <input className="input" style={{ padding:'8px 10px', fontSize:'.8rem' }} placeholder="Exercise"  value={newEntry.exercise} onChange={e => setNewEntry(n => ({...n, exercise: e.target.value}))} />
                        <input className="input" style={{ padding:'8px 10px', fontSize:'.8rem' }} placeholder="Sets"      type="number" value={newEntry.sets}     onChange={e => setNewEntry(n => ({...n, sets:     e.target.value}))} />
                        <input className="input" style={{ padding:'8px 10px', fontSize:'.8rem' }} placeholder="Reps"      type="number" value={newEntry.reps}     onChange={e => setNewEntry(n => ({...n, reps:     e.target.value}))} />
                        <input className="input" style={{ padding:'8px 10px', fontSize:'.8rem' }} placeholder="kg"        type="number" value={newEntry.weight}   onChange={e => setNewEntry(n => ({...n, weight:   e.target.value}))} />
                      </div>
                      <button type="button" className="btn btn-ghost btn-sm" style={{ marginTop:8 }} onClick={addEntry}>+ Add Exercise</button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Meals */}
            <div className="card fade-up" style={{ animationDelay:'.13s', opacity:0 }}>
              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center' }}>
                <div>
                  <div style={{ fontFamily:'var(--font-d)', fontSize:'1.2rem', fontWeight:800 }}>🍽 Meals</div>
                  <div style={{ color:'var(--text-dim)', fontSize:'.78rem' }}>up to +50 XP</div>
                </div>
                <Stepper value={form.meals} onChange={v => set('meals', v)} max={5} />
              </div>
            </div>

            {/* Water */}
            <div className="card fade-up" style={{ animationDelay:'.17s', opacity:0 }}>
              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center' }}>
                <div>
                  <div style={{ fontFamily:'var(--font-d)', fontSize:'1.2rem', fontWeight:800 }}>💧 Water</div>
                  <div style={{ color:'var(--text-dim)', fontSize:'.78rem' }}>glasses · up to +40 XP</div>
                </div>
                <Stepper value={form.water_glasses} onChange={v => set('water_glasses', v)} max={20} />
              </div>
              <div style={{ display:'flex', gap:3, marginTop:10, flexWrap:'wrap' }}>
                {Array.from({ length: Math.min(form.water_glasses, 12) }).map((_, i) => (
                  <div key={i} style={{ width:9, height:9, borderRadius:'50%', background:'var(--accent)', opacity:.5+i*.04 }} />
                ))}
              </div>
            </div>

            {/* Sleep */}
            <div className="card fade-up" style={{ animationDelay:'.21s', opacity:0 }}>
              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center' }}>
                <div>
                  <div style={{ fontFamily:'var(--font-d)', fontSize:'1.2rem', fontWeight:800 }}>😴 Sleep</div>
                  <div style={{ color:'var(--text-dim)', fontSize:'.78rem' }}>last night · +20 XP</div>
                </div>
                <SleepStepper value={form.sleep_hours} onChange={v => set('sleep_hours', v)} />
              </div>
            </div>
          </>
        )}

        {/* ── No Junk Food (shows on both normal & rest days) ── */}
        <div
          className={`card fade-up ${form.no_junk ? 'accent-border' : ''}`}
          style={{ animationDelay:'.23s', opacity:0, cursor:'pointer' }}
          onClick={() => set('no_junk', !form.no_junk)}
        >
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center' }}>
            <div>
              <div style={{ fontFamily:'var(--font-d)', fontSize:'1.2rem', fontWeight:800 }}>🥗 No Junk Food</div>
              <div style={{ color:'var(--text-dim)', fontSize:'.78rem' }}>Ate clean all day · +10 XP</div>
            </div>
            <div style={{
              width:28, height:28, borderRadius:8, flexShrink:0,
              background: form.no_junk ? 'var(--accent)' : 'var(--bg-elevated)',
              border:    `2px solid ${form.no_junk ? 'var(--accent)' : 'var(--border)'}`,
              display:'flex', alignItems:'center', justifyContent:'center',
              fontSize:'1rem', transition:'all .15s',
              color: '#08080e', fontWeight: 900,
            }}>
              {form.no_junk ? '✓' : ''}
            </div>
          </div>
        </div>

        {/* ── XP Preview ── */}
        <div className="card fade-up" style={{ animationDelay:'.27s', opacity:0, background:'var(--accent-glow)', borderColor:'rgba(0,255,135,.2)' }}>
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center' }}>
            <span style={{ color:'var(--text-dim)', fontSize:'.9rem' }}>XP Preview</span>
            <span style={{ fontFamily:'var(--font-d)', fontSize:'1.6rem', fontWeight:900, color:'var(--accent)' }}>
              +{calculateXP(form).total} XP
            </span>
          </div>
        </div>

        <button
          type="submit"
          className="btn btn-primary fade-up"
          style={{ marginTop:6, animationDelay:'.3s', opacity:0 }}
          disabled={submitting}
        >
          {submitting ? '⏳ Saving...' : existing ? '🔄 Update Log' : '✅ Submit Check-In'}
        </button>
      </form>

      {result && (
        <XPPopup result={result} onClose={() => { setResult(null); navigate('/') }} />
      )}
    </div>
  )
}