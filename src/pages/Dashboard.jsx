import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { supabase } from '../lib/supabase'
import { getLevelInfo, getXPProgress, getXPToNext, displayStreak, weekProgress } from '../lib/game'
import ReactionBar from '../components/ReactionBar'

function formatTime(ts) {
  const d = new Date(ts), now = new Date()
  const h = Math.floor((now - d) / 3600000)
  if (h < 1) return 'just now'
  if (h < 24) return `${h}h ago`
  return `${Math.floor(h/24)}d ago`
}

function buildSummary(ci) {
  if (ci.is_rest_day) return '🧘 Rest day'
  const p = []
  if (ci.workout) p.push(`💪 ${ci.workout_type || 'worked out'}`)
  if (ci.meals > 0) p.push(`🍽 ${ci.meals} meals`)
  if (ci.water_glasses > 0) p.push(`💧 ${ci.water_glasses}`)
  if (ci.sleep_hours > 0) p.push(`😴 ${ci.sleep_hours}h`)
  return p.join(' · ') || 'Checked in'
}

function WeekDots({ count }) {
  return (
    <div style={{ display:'flex', gap:6, alignItems:'center' }}>
      {[1,2,3].map(i => (
        <div key={i} style={{
          width:12, height:12, borderRadius:'50%',
          background: count >= i ? 'var(--accent)' : 'var(--bg-elevated)',
          border: count >= i ? 'none' : '1px solid var(--text-muted)',
          transition:'background .3s',
        }} />
      ))}
      <span style={{ fontSize:'.72rem', color:'var(--text-dim)', marginLeft:4 }}>
        {count >= 3 ? '✅ Week done!' : `${count}/3 this week`}
      </span>
    </div>
  )
}

export default function Dashboard() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [fullUser, setFullUser]     = useState(null)
  const [streak, setStreak]         = useState(null)
  const [todayCi, setTodayCi]       = useState(null)
  const [yesterdayCi, setYesterdayCi] = useState(null)
  const [feed, setFeed]             = useState([])
  const [reactions, setReactions]   = useState({})  // ciId → [reaction]
  const [nudge, setNudge]           = useState(null)
  const [loading, setLoading]       = useState(true)

  const today     = new Date().toISOString().slice(0,10)
  const yesterday = new Date(Date.now()-86400000).toISOString().slice(0,10)

  useEffect(() => {
    async function load() {
      const [{ data: u }, { data: s }, { data: todayCI }, { data: ystdCI }] = await Promise.all([
        supabase.from('users').select('*').eq('id', user.id).single(),
        supabase.from('streaks').select('*').eq('user_id', user.id).single(),
        supabase.from('check_ins').select('*').eq('user_id', user.id).eq('date', today).single(),
        supabase.from('check_ins').select('*').eq('user_id', user.id).eq('date', yesterday).single(),
      ])
      setFullUser(u); setStreak(s); setTodayCi(todayCI); setYesterdayCi(ystdCI)

      // Feed
      const { data: feedRaw } = await supabase
        .from('check_ins')
        .select('*, users(id, username, avatar_color)')
        .order('created_at', { ascending:false })
        .limit(20)

      if (feedRaw) {
        setFeed(feedRaw)
        // Load reactions for feed items
        const ids = feedRaw.map(c => c.id)
        if (ids.length) {
          const { data: rxns } = await supabase.from('reactions').select('*').in('check_in_id', ids)
          const map = {}
          ;(rxns ?? []).forEach(r => {
            if (!map[r.check_in_id]) map[r.check_in_id] = []
            map[r.check_in_id].push(r)
          })
          setReactions(map)
        }
      }

      // Competitive nudge: find who is just above user on this week's board
      const monday = getMondayISO()
      const { data: weekXP } = await supabase
        .from('check_ins').select('user_id, xp_earned, users(username)').gte('date', monday)

      if (weekXP) {
        const totals = {}
        weekXP.forEach(r => { totals[r.user_id] = (totals[r.user_id] || 0) + r.xp_earned; })
        const myXP = totals[user.id] || 0
        const above = Object.entries(totals)
          .filter(([uid, xp]) => uid !== user.id && xp > myXP)
          .sort((a,b) => a[1] - b[1])[0]
        if (above) {
          const aboveUser = weekXP.find(r => r.user_id === above[0])?.users
          if (aboveUser) setNudge({ username: aboveUser.username, gap: above[1] - myXP })
        }
      }

      setLoading(false)
    }
    load()
  }, [user.id])

  function getMondayISO() {
    const d = new Date(), day = d.getDay()||7
    d.setDate(d.getDate()-day+1)
    return d.toISOString().slice(0,10)
  }

  const xp = fullUser?.xp ?? 0
  const lvl = getLevelInfo(xp)
  const weekDots = weekProgress(streak)

  return (
    <div className="page" style={{ background:'radial-gradient(ellipse 100% 40% at 50% 0%, rgba(0,255,135,.04) 0%, transparent 60%)' }}>

      {/* Header */}
      <div className="fade-up" style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:20 }}>
        <div>
          <p style={{ color:'var(--text-dim)', fontSize:'.85rem' }}>Welcome back,</p>
          <h1 style={{ fontFamily:'var(--font-d)', fontSize:'2rem', fontWeight:900 }}>
            {fullUser?.username ?? user.username} {lvl.emoji}
          </h1>
        </div>
        <div className="avatar" style={{ width:48, height:48, fontSize:'1.3rem', background: fullUser?.avatar_color ?? '#00FF87' }}>
          {(fullUser?.username ?? user.username)?.charAt(0).toUpperCase()}
        </div>
      </div>

      {/* Level + weekly progress */}
      <div className="card accent-border fade-up" style={{ marginBottom:12, animationDelay:'.06s', opacity:0 }}>
        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'baseline', marginBottom:10 }}>
          <div style={{ display:'flex', gap:8, alignItems:'center' }}>
            <span className="pill pill-accent">LVL {lvl.level}</span>
            <span style={{ fontFamily:'var(--font-d)', fontWeight:800, fontSize:'1.1rem', textTransform:'uppercase' }}>{lvl.name}</span>
          </div>
          <span style={{ fontFamily:'var(--font-d)', fontWeight:800, color:'var(--accent)', fontSize:'1.2rem' }}>
            {xp.toLocaleString()} XP
          </span>
        </div>
        <div className="xp-track" style={{ marginBottom:12 }}>
          <div className="xp-fill" style={{ width:`${getXPProgress(xp)}%` }} />
        </div>
        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center' }}>
          <WeekDots count={weekDots} />
          <span style={{ fontFamily:'var(--font-d)', fontWeight:800, color:'var(--fire)', fontSize:'1rem' }}>
            🔥 {displayStreak(streak)}w streak
          </span>
        </div>
      </div>

      {/* Competitive nudge */}
      {nudge && !loading && (
        <div className="card fade-up" style={{ background:'rgba(255,107,53,.06)', borderColor:'rgba(255,107,53,.2)', marginBottom:12, animationDelay:'.09s', opacity:0 }}>
          <p style={{ fontSize:'.88rem', color:'var(--fire)' }}>
            😤 <strong>{nudge.username}</strong> is {nudge.gap} XP ahead of you this week. Get moving!
          </p>
        </div>
      )}

      {/* Quick re-log */}
      {!todayCi && yesterdayCi && !loading && (
        <div className="card fade-up" style={{ marginBottom:12, animationDelay:'.09s', opacity:0, borderColor:'rgba(0,255,135,.15)' }}>
          <p style={{ fontSize:'.82rem', color:'var(--text-dim)', marginBottom:10 }}>📋 Quick re-log from yesterday?</p>
          <div style={{ fontSize:'.8rem', color:'var(--text-muted)', marginBottom:10 }}>
            {buildSummary(yesterdayCi)}
          </div>
          <button
            className="btn btn-ghost btn-sm"
            style={{ width:'auto' }}
            onClick={() => navigate('/checkin', { state: { prefill: yesterdayCi } })}
          >
            ⚡ Pre-fill today's log
          </button>
        </div>
      )}

      {/* CTA */}
      {!loading && !todayCi && (
        <button className="btn btn-fire fade-up" style={{ marginBottom:12, animationDelay:'.12s', opacity:0 }} onClick={() => navigate('/checkin')}>
          🏋️ Log Today's Activity
        </button>
      )}
      {!loading && todayCi && (
        <div className="card fade-up" style={{ marginBottom:12, animationDelay:'.12s', opacity:0, background:'var(--accent-glow)', borderColor:'rgba(0,255,135,.2)', textAlign:'center' }}>
          <span style={{ fontFamily:'var(--font-d)', fontSize:'1.1rem', fontWeight:800 }}>✅ Today is logged!</span>
          <button className="btn btn-ghost btn-sm" style={{ width:'auto', marginTop:8 }} onClick={() => navigate('/checkin')}>Edit</button>
        </div>
      )}

      {/* Activity feed */}
      {loading ? <div className="spinner" /> : (
        <div className="card fade-up" style={{ animationDelay:'.15s', opacity:0 }}>
          <h3 style={{ fontFamily:'var(--font-d)', fontSize:'1.2rem', fontWeight:800, textTransform:'uppercase', marginBottom:4 }}>
            🔴 Squad Activity
          </h3>
          {feed.length === 0 ? (
            <div className="empty"><p>No activity yet. Be the first! 🚀</p></div>
          ) : feed.map(ci => (
            <div key={ci.id} style={{ padding:'14px 0', borderBottom:'1px solid var(--border)' }}>
              <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:8 }}>
                <div className="avatar" style={{ background: ci.users?.avatar_color ?? '#00FF87' }}>
                  {ci.users?.username?.charAt(0).toUpperCase()}
                </div>
                <div style={{ flex:1 }}>
                  <div style={{ fontWeight:600, fontSize:'.95rem' }}>{ci.users?.username}</div>
                  <div style={{ color:'var(--text-dim)', fontSize:'.8rem' }}>{buildSummary(ci)}</div>
                </div>
                <div style={{ display:'flex', flexDirection:'column', alignItems:'flex-end', gap:4 }}>
                  <span style={{ fontFamily:'var(--font-d)', color:'var(--accent)', fontWeight:800, fontSize:'.9rem' }}>+{ci.xp_earned} XP</span>
                  <span style={{ color:'var(--text-muted)', fontSize:'.7rem' }}>{formatTime(ci.created_at)}</span>
                </div>
              </div>
              <ReactionBar
                checkInId={ci.id}
                userId={user.id}
                initialReactions={reactions[ci.id] ?? []}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
