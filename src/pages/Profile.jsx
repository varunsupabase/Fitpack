import { useState, useEffect } from 'react'
import { useAuth } from '../hooks/useAuth'
import { supabase } from '../lib/supabase'
import { getLevelInfo, getXPProgress, getXPToNext, LEVELS, calcConsistency, weakestMetric, displayStreak, weekProgress } from '../lib/game'
import CalendarHeatmap from '../components/CalendarHeatmap'
import { LineChart, BarChart } from '../components/MiniChart'
import { requestPermission, scheduleLocalReminder, getReminderTime } from '../lib/push'

const TABS = ['Stats', 'Analytics', 'Badges', 'PRs', 'Settings']
const PR_UNITS = ['kg','reps','min','km','m','sec']

// ── Stats Tab ──────────────────────────────────────
function StatsTab({ user, fullUser, streak, stats, checkIns }) {
  const xp = fullUser?.xp ?? 0
  const lvl = getLevelInfo(xp)

  return (
    <>
      {/* Hero card */}
      <div className="card accent-border" style={{ textAlign:'center', padding:'28px 20px', marginBottom:14 }}>
        <div className="avatar" style={{ width:72, height:72, fontSize:'2rem', background:fullUser?.avatar_color??'#00FF87', margin:'0 auto 12px' }}>
          {user.username?.charAt(0).toUpperCase()}
        </div>
        <h2 style={{ fontFamily:'var(--font-d)', fontSize:'2rem', fontWeight:900 }}>{user.username}</h2>
        {fullUser?.team_id && <div className="pill pill-blue" style={{ marginTop:6 }}>👥 Team member</div>}
        <div style={{ margin:'10px 0 4px' }}>
          <span className="pill pill-accent">{lvl.emoji} LVL {lvl.level} · {lvl.name}</span>
        </div>
        <div style={{ fontFamily:'var(--font-d)', fontSize:'1.6rem', fontWeight:900, color:'var(--accent)', marginBottom:12 }}>
          {xp.toLocaleString()} XP
        </div>
        <div className="xp-track" style={{ height:8 }}>
          <div className="xp-fill" style={{ width:`${getXPProgress(xp)}%` }} />
        </div>
        {getXPToNext(xp) > 0 && <p style={{ color:'var(--text-dim)', fontSize:'.73rem', marginTop:6 }}>{getXPToNext(xp).toLocaleString()} XP to next level</p>}
      </div>

      {/* Streak cards */}
      <div style={{ display:'flex', gap:10, marginBottom:12 }}>
        {[
          { val: displayStreak(streak), label:'🔥 Week Streak', color:'var(--fire)' },
          { val: streak?.longest_streak??0, label:'🏅 Best', color:'var(--gold)' },
          { val: `${weekProgress(streak)}/3`, label:'This Week', color:'var(--accent)' },
        ].map(s => (
          <div key={s.label} className="card" style={{ flex:1, textAlign:'center', padding:'14px 8px' }}>
            <div style={{ fontFamily:'var(--font-d)', fontSize:'2rem', fontWeight:900, color:s.color }}>{s.val}</div>
            <div style={{ color:'var(--text-dim)', fontSize:'.65rem', textTransform:'uppercase', marginTop:2 }}>{s.label}</div>
          </div>
        ))}
      </div>

      {/* 30-day averages */}
      {stats && (
        <div className="card" style={{ marginBottom:12 }}>
          <h3 style={{ fontFamily:'var(--font-d)', fontWeight:800, textTransform:'uppercase', fontSize:'1rem', marginBottom:14 }}>30-Day Averages</h3>
          {[
            { label:'💪 Workouts', val:`${stats.totalWorkouts} total` },
            { label:'💧 Water / day', val:`${stats.avgWater} glasses` },
            { label:'🍽 Meals / day', val:`${stats.avgMeals} meals` },
            { label:'😴 Sleep / night', val:`${stats.avgSleep}h` },
            { label:'🧘 Rest days', val:`${stats.restDays} days` },
          ].map(s => (
            <div key={s.label} style={{ display:'flex', justifyContent:'space-between', padding:'8px 0', borderBottom:'1px solid var(--border)' }}>
              <span style={{ color:'var(--text-dim)', fontSize:'.88rem' }}>{s.label}</span>
              <span style={{ fontWeight:700, fontSize:'.88rem' }}>{s.val}</span>
            </div>
          ))}
        </div>
      )}

      {/* Heatmap */}
      <div className="card" style={{ marginBottom:12 }}>
        <h3 style={{ fontFamily:'var(--font-d)', fontWeight:800, textTransform:'uppercase', fontSize:'1rem', marginBottom:14 }}>Activity Map</h3>
        <CalendarHeatmap checkIns={checkIns} />
      </div>

      {/* Level roadmap */}
      <div className="card" style={{ marginBottom:12 }}>
        <h3 style={{ fontFamily:'var(--font-d)', fontWeight:800, textTransform:'uppercase', fontSize:'1rem', marginBottom:14 }}>Level Roadmap</h3>
        {LEVELS.map(l => {
          const reached = xp >= l.min
          const current = l.level === lvl.level
          return (
            <div key={l.level} style={{ display:'flex', alignItems:'center', gap:10, padding:'8px 0', borderBottom:'1px solid var(--border)', opacity:reached?1:0.4 }}>
              <span style={{ fontSize:'1.2rem' }}>{l.emoji}</span>
              <div style={{ flex:1 }}>
                <div style={{ fontWeight:700, color:current?'var(--accent)':'var(--text)', fontSize:'.9rem' }}>Lv.{l.level} {l.name} {current&&'← you'}</div>
                <div style={{ color:'var(--text-dim)', fontSize:'.72rem' }}>{l.min.toLocaleString()} XP{l.max!==Infinity?` – ${l.max.toLocaleString()}`:'+'}</div>
              </div>
              {reached && <span style={{ color:'var(--accent)' }}>✓</span>}
            </div>
          )
        })}
      </div>
    </>
  )
}

// ── Analytics Tab ──────────────────────────────────
function AnalyticsTab({ checkIns }) {
  if (!checkIns.length) return <div className="empty"><p>Log some check-ins to see analytics!</p></div>

  const consistency = calcConsistency(checkIns, 30)
  const weak = weakestMetric(checkIns.slice(0,30))

  // Weekly XP for last 8 weeks
  const weeklyXP = []
  for (let i = 7; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i*7)
    const day = d.getDay()||7; d.setDate(d.getDate()-day+1)
    const mon = d.toISOString().slice(0,10)
    const sun = new Date(d.getTime()+6*86400000).toISOString().slice(0,10)
    const xp = checkIns.filter(c => c.date >= mon && c.date <= sun).reduce((s,c)=>s+(c.xp_earned??0),0)
    weeklyXP.push({ value: xp, label: `W${8-i}` })
  }

  // Check-ins by day of week
  const dowCounts = [0,0,0,0,0,0,0]
  checkIns.forEach(c => { dowCounts[new Date(c.date).getDay()]++ })
  const dowData = ['S','M','T','W','T','F','S'].map((l,i) => ({ value:dowCounts[i], label:l }))

  // Sleep trend (last 14 days)
  const sleepTrend = []
  for (let i = 13; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate()-i)
    const iso = d.toISOString().slice(0,10)
    const ci = checkIns.find(c => c.date===iso)
    sleepTrend.push({ value: ci?.sleep_hours??0, label: i===0?'Today':i===7?'7d':'' })
  }

  return (
    <div style={{ display:'flex', flexDirection:'column', gap:14 }}>

      {/* Consistency score */}
      <div className="card accent-border">
        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:12 }}>
          <div>
            <h3 style={{ fontFamily:'var(--font-d)', fontSize:'1.2rem', fontWeight:800 }}>📊 Consistency Score</h3>
            <p style={{ color:'var(--text-dim)', fontSize:'.78rem', marginTop:2 }}>check-ins / days (last 30)</p>
          </div>
          <div style={{ fontFamily:'var(--font-d)', fontSize:'2.5rem', fontWeight:900, color: consistency >= 80 ? 'var(--accent)' : consistency >= 50 ? 'var(--gold)' : 'var(--fire)' }}>
            {consistency}%
          </div>
        </div>
        <div className="progress-track" style={{ height:8 }}>
          <div className="progress-fill" style={{ width:`${consistency}%`, background: consistency>=80?'var(--accent)':consistency>=50?'var(--gold)':'var(--fire)' }} />
        </div>
      </div>

      {/* Weakest metric */}
      {weak && (
        <div className="card fire-border">
          <h3 style={{ fontFamily:'var(--font-d)', fontSize:'1rem', fontWeight:800, marginBottom:6 }}>⚠️ Weakest Area: {weak.key}</h3>
          <p style={{ color:'var(--text-dim)', fontSize:'.82rem' }}>{weak.label}</p>
          <p style={{ color:'var(--fire)', fontSize:'.8rem', marginTop:6, fontWeight:600 }}>Focus here to level up faster!</p>
        </div>
      )}

      {/* Weekly XP chart */}
      <div className="card">
        <h3 style={{ fontFamily:'var(--font-d)', fontSize:'1rem', fontWeight:800, marginBottom:14 }}>⚡ Weekly XP (last 8 weeks)</h3>
        <BarChart data={weeklyXP} color="var(--accent)" height={100} />
      </div>

      {/* Day of week */}
      <div className="card">
        <h3 style={{ fontFamily:'var(--font-d)', fontSize:'1rem', fontWeight:800, marginBottom:14 }}>📅 Active Days of Week</h3>
        <BarChart data={dowData} color="var(--purple)" height={80} />
      </div>

      {/* Sleep trend */}
      <div className="card">
        <h3 style={{ fontFamily:'var(--font-d)', fontSize:'1rem', fontWeight:800, marginBottom:14 }}>😴 Sleep Trend (14 days)</h3>
        <LineChart data={sleepTrend} color="var(--blue)" height={80} />
      </div>
    </div>
  )
}

// ── Badges Tab ─────────────────────────────────────
function BadgesTab({ userId }) {
  const [earned, setEarned]   = useState([])
  const [all, setAll]         = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function load() {
      const [{ data: ab }, { data: ub }] = await Promise.all([
        supabase.from('badges').select('*'),
        supabase.from('user_badges').select('badge_id, earned_at, badges(slug)').eq('user_id', userId),
      ])
      setAll(ab??[]); setEarned((ub??[]).map(b=>({slug:b.badges?.slug, earned_at:b.earned_at}))); setLoading(false)
    }
    load()
  }, [userId])

  if (loading) return <div className="spinner" />
  const earnedSlugs = earned.map(e=>e.slug)

  return (
    <>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:14 }}>
        <span style={{ color:'var(--text-dim)', fontSize:'.85rem' }}>{earnedSlugs.length} / {all.length} earned</span>
        <div className="xp-track" style={{ width:120 }}><div className="xp-fill" style={{ width:`${(earnedSlugs.length/Math.max(all.length,1))*100}%` }} /></div>
      </div>
      <div style={{ display:'grid', gridTemplateColumns:'repeat(2,1fr)', gap:10 }}>
        {all.map(b => {
          const e = earned.find(x => x.slug===b.slug)
          return (
            <div key={b.id} className="card" style={{ opacity:e?1:0.3, padding:'16px 14px' }}>
              <div style={{ fontSize:'2rem', marginBottom:6 }}>{b.icon}</div>
              <div style={{ fontWeight:700, fontSize:'.9rem', marginBottom:2 }}>{b.name}</div>
              <div style={{ color:'var(--text-dim)', fontSize:'.72rem', marginBottom:6 }}>{b.description}</div>
              {e ? (
                <span className="pill pill-accent">+{b.xp_reward} XP ✓</span>
              ) : (
                <span className="pill" style={{ background:'var(--bg-elevated)', color:'var(--text-muted)' }}>Locked 🔒</span>
              )}
            </div>
          )
        })}
      </div>
    </>
  )
}

// ── PRs Tab ────────────────────────────────────────
function PRsTab({ userId }) {
  const [prs, setPRs]         = useState([])
  const [loading, setLoading] = useState(true)
  const [form, setForm]       = useState({ exercise:'', value:'', unit:'kg' })
  const [adding, setAdding]   = useState(false)

  useEffect(() => { load() }, [userId])

  async function load() {
    const { data } = await supabase.from('personal_records').select('*').eq('user_id', userId).order('date',{ascending:false})
    setPRs(data??[]); setLoading(false)
  }

  async function addPR() {
    if (!form.exercise || !form.value) return
    setAdding(true)
    await supabase.from('personal_records').insert({ user_id:userId, ...form, value:+form.value })
    await load()
    setForm(f => ({ ...f, exercise:'', value:'' }))
    setAdding(false)
  }

  // Group by exercise, show only latest PR per exercise
  const latest = {}
  prs.forEach(p => { if (!latest[p.exercise]) latest[p.exercise] = p })

  return (
    <>
      <div className="card" style={{ marginBottom:14 }}>
        <h3 style={{ fontFamily:'var(--font-d)', fontWeight:800, fontSize:'1rem', marginBottom:12 }}>Log New PR 📈</h3>
        <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
          <input className="input" placeholder="Exercise (e.g. Bench Press)" value={form.exercise} onChange={e => setForm(f=>({...f,exercise:e.target.value}))} />
          <div style={{ display:'flex', gap:8 }}>
            <input className="input" style={{ flex:2 }} type="number" placeholder="Value" value={form.value} onChange={e => setForm(f=>({...f,value:e.target.value}))} />
            <select className="input" style={{ flex:1 }} value={form.unit} onChange={e => setForm(f=>({...f,unit:e.target.value}))}>
              {PR_UNITS.map(u => <option key={u} value={u}>{u}</option>)}
            </select>
          </div>
          <button className="btn btn-primary btn-sm" onClick={addPR} disabled={adding || !form.exercise || !form.value}>{adding?'Saving...':'+ Add PR'}</button>
        </div>
      </div>

      {loading ? <div className="spinner" /> : Object.values(latest).length===0 ? (
        <div className="empty"><p>No PRs yet. Log your first one! 💪</p></div>
      ) : Object.values(latest).map(pr => (
        <div key={pr.id} className="card" style={{ marginBottom:8 }}>
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center' }}>
            <div>
              <div style={{ fontWeight:700, fontSize:'.95rem' }}>{pr.exercise}</div>
              <div style={{ color:'var(--text-dim)', fontSize:'.72rem', marginTop:2 }}>{new Date(pr.date).toLocaleDateString('en-IN')}</div>
            </div>
            <div style={{ fontFamily:'var(--font-d)', fontSize:'1.6rem', fontWeight:900, color:'var(--gold)' }}>
              {pr.value} <span style={{ fontSize:'1rem', color:'var(--text-dim)' }}>{pr.unit}</span>
            </div>
          </div>
        </div>
      ))}
    </>
  )
}

// ── Settings Tab ───────────────────────────────────
function SettingsTab({ user, changePin, logout }) {
  const [curPin, setCurPin]   = useState('')
  const [newPin, setNewPin]   = useState('')
  const [pinMsg, setPinMsg]   = useState(null)
  const [notifTime, setNotifTime] = useState(getReminderTime())
  const [notifPerm, setNotifPerm] = useState(Notification?.permission ?? 'default')
  const [penaltyAmt, setPenaltyAmt] = useState('')
  const [penaltyMsg, setPenaltyMsg] = useState(null)
  const month = new Date().toISOString().slice(0,7)

  async function handlePinChange(e) {
    e.preventDefault()
    if (newPin.length !== 6) { setPinMsg({ ok:false, msg:'New PIN must be 6 digits.' }); return }
    const res = await changePin(curPin, newPin)
    setPinMsg(res.ok ? { ok:true, msg:'PIN changed! ✅' } : { ok:false, msg:res.error })
    if (res.ok) { setCurPin(''); setNewPin('') }
  }

  async function enableNotifications() {
    const perm = await requestPermission()
    setNotifPerm(perm)
    if (perm === 'granted') scheduleLocalReminder(notifTime)
  }

  function saveReminderTime() {
    scheduleLocalReminder(notifTime)
    setPinMsg({ ok:true, msg:'Reminder time saved!' })
    setTimeout(() => setPinMsg(null), 2000)
  }

  async function logPenalty(e) {
    e.preventDefault()
    if (!penaltyAmt) return
    await supabase.from('penalty_pot').upsert({ user_id:user.id, month, amount:+penaltyAmt, paid:false }, { onConflict:'user_id,month' })
    setPenaltyMsg('Logged! ✅')
    setTimeout(() => setPenaltyMsg(null), 2000)
  }

  return (
    <div style={{ display:'flex', flexDirection:'column', gap:14 }}>

      {/* Change PIN */}
      <div className="card">
        <h3 style={{ fontFamily:'var(--font-d)', fontWeight:800, fontSize:'1rem', marginBottom:12 }}>🔐 Change PIN</h3>
        <form onSubmit={handlePinChange} style={{ display:'flex', flexDirection:'column', gap:8 }}>
          <input className="input" type="password" inputMode="numeric" maxLength={6} placeholder="Current PIN" value={curPin} onChange={e => setCurPin(e.target.value.replace(/\D/g,'').slice(0,6))} />
          <input className="input" type="password" inputMode="numeric" maxLength={6} placeholder="New 6-digit PIN" value={newPin} onChange={e => setNewPin(e.target.value.replace(/\D/g,'').slice(0,6))} />
          {pinMsg && <div style={{ fontSize:'.82rem', color:pinMsg.ok?'var(--accent)':'var(--fire)' }}>{pinMsg.msg}</div>}
          <button type="submit" className="btn btn-ghost btn-sm">Update PIN</button>
        </form>
      </div>

      {/* Notifications */}
      <div className="card">
        <h3 style={{ fontFamily:'var(--font-d)', fontWeight:800, fontSize:'1rem', marginBottom:12 }}>🔔 Reminders</h3>
        {notifPerm !== 'granted' ? (
          <button className="btn btn-primary btn-sm" onClick={enableNotifications}>Enable Push Notifications</button>
        ) : (
          <div style={{ display:'flex', flexDirection:'column', gap:8 }}>
            <label className="input-label">Daily reminder time</label>
            <div style={{ display:'flex', gap:8 }}>
              <input className="input" type="time" value={notifTime} onChange={e => setNotifTime(e.target.value)} style={{ flex:1 }} />
              <button className="btn btn-ghost btn-sm" style={{ width:'auto' }} onClick={saveReminderTime}>Save</button>
            </div>
            <p style={{ color:'var(--accent)', fontSize:'.78rem' }}>✅ Notifications enabled</p>
          </div>
        )}
      </div>

      {/* Penalty Pot */}
      <div className="card">
        <h3 style={{ fontFamily:'var(--font-d)', fontWeight:800, fontSize:'1rem', marginBottom:4 }}>💰 Penalty Pot</h3>
        <p style={{ color:'var(--text-dim)', fontSize:'.78rem', marginBottom:12 }}>Track your stake for {month}. Bottom scorer pays up!</p>
        <form onSubmit={logPenalty} style={{ display:'flex', gap:8 }}>
          <input className="input" type="number" placeholder="Amount (₹)" value={penaltyAmt} onChange={e => setPenaltyAmt(e.target.value)} style={{ flex:1 }} />
          <button type="submit" className="btn btn-ghost btn-sm" style={{ width:'auto' }}>Log</button>
        </form>
        {penaltyMsg && <p style={{ color:'var(--accent)', fontSize:'.82rem', marginTop:8 }}>{penaltyMsg}</p>}
        <PenaltyBoard />
      </div>

      {/* Logout */}
      <button className="btn btn-ghost" onClick={logout}>🚪 Log Out</button>
    </div>
  )
}

function PenaltyBoard() {
  const [entries, setEntries] = useState([])
  const month = new Date().toISOString().slice(0,7)

  useEffect(() => {
    supabase.from('penalty_pot').select('*, users(username)').eq('month', month).then(({ data }) => setEntries(data??[]))
  }, [])

  if (!entries.length) return null

  return (
    <div style={{ marginTop:14 }}>
      <div className="divider" />
      <p style={{ fontSize:'.78rem', color:'var(--text-dim)', marginBottom:8 }}>Squad pot this month:</p>
      {entries.map(e => (
        <div key={e.id} style={{ display:'flex', justifyContent:'space-between', padding:'6px 0', fontSize:'.85rem', borderBottom:'1px solid var(--border)' }}>
          <span>{e.users?.username}</span>
          <span style={{ color: e.paid ? 'var(--accent)' : 'var(--gold)', fontWeight:700 }}>₹{e.amount} {e.paid ? '✓' : '(pending)'}</span>
        </div>
      ))}
      <div style={{ display:'flex', justifyContent:'space-between', marginTop:8, fontFamily:'var(--font-d)', fontWeight:800 }}>
        <span>Total pot</span>
        <span style={{ color:'var(--gold)' }}>₹{entries.reduce((s,e)=>s+e.amount,0)}</span>
      </div>
    </div>
  )
}

// ── Main ───────────────────────────────────────────
export default function Profile() {
  const { user, logout, changePin } = useAuth()
  const [tab, setTab]     = useState(0)
  const [fullUser, setFullUser] = useState(null)
  const [streak, setStreak]     = useState(null)
  const [checkIns, setCheckIns] = useState([])
  const [stats, setStats]       = useState(null)
  const [loading, setLoading]   = useState(true)

  useEffect(() => {
    async function load() {
      const [{ data:u }, { data:s }, { data:cis }] = await Promise.all([
        supabase.from('users').select('*').eq('id', user.id).single(),
        supabase.from('streaks').select('*').eq('user_id', user.id).single(),
        supabase.from('check_ins').select('*').eq('user_id', user.id).order('date',{ascending:false}).limit(90),
      ])
      setFullUser(u); setStreak(s); setCheckIns(cis??[])

      if (cis?.length) {
        const n = cis.length
        const nonRest = cis.filter(c => !c.is_rest_day)
        const nr = nonRest.length || 1
        setStats({
          totalWorkouts: nonRest.filter(c=>c.workout).length,
          avgWater:      (nonRest.reduce((s,c)=>s+c.water_glasses,0)/nr).toFixed(1),
          avgMeals:      (nonRest.reduce((s,c)=>s+c.meals,0)/nr).toFixed(1),
          avgSleep:      (nonRest.reduce((s,c)=>s+c.sleep_hours,0)/nr).toFixed(1),
          restDays:      cis.filter(c=>c.is_rest_day).length,
        })
      }
      setLoading(false)
    }
    load()
  }, [user.id])

  return (
    <div className="page">
      <h1 className="page-title fade-up">Profile 👤</h1>
      <div className="tabs fade-up" style={{ marginBottom:20, animationDelay:'.05s', opacity:0 }}>
        {TABS.map((t,i) => <button key={t} className={`tab-btn ${tab===i?'active':''}`} onClick={() => setTab(i)}>{t}</button>)}
      </div>

      {loading ? <div className="spinner" /> : (
        <div className="fade-in">
          {tab===0 && <StatsTab user={user} fullUser={fullUser} streak={streak} stats={stats} checkIns={checkIns} />}
          {tab===1 && <AnalyticsTab checkIns={checkIns} />}
          {tab===2 && <BadgesTab userId={user.id} />}
          {tab===3 && <PRsTab userId={user.id} />}
          {tab===4 && <SettingsTab user={user} changePin={changePin} logout={logout} />}
        </div>
      )}
    </div>
  )
}
