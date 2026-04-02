import { NavLink } from 'react-router-dom'

const LINKS = [
  { to: '/',        icon: '🏠', label: 'Home'    },
  { to: '/checkin', icon: '✅', label: 'Log'     },
  { to: '/squad',   icon: '👥', label: 'Squad'   },
  { to: '/battles', icon: '⚔️',  label: 'Battles' },
  { to: '/me',      icon: '👤', label: 'Me'      },
]

export default function Nav() {
  return (
    <nav style={{
      position:'fixed', bottom:0, left:'50%', transform:'translateX(-50%)',
      width:'100%', maxWidth:430,
      background:'rgba(8,8,14,0.94)',
      borderTop:'1px solid rgba(255,255,255,0.06)',
      backdropFilter:'blur(20px)',
      display:'flex', height:'var(--nav-h)',
      paddingBottom:'env(safe-area-inset-bottom)',
      zIndex:100,
    }}>
      {LINKS.map(({ to, icon, label }) => (
        <NavLink key={to} to={to} end={to === '/'} style={{ flex:1 }}>
          {({ isActive }) => (
            <div style={{ display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', height:'100%', gap:2, position:'relative' }}>
              {isActive && <div style={{ position:'absolute', top:0, left:'50%', transform:'translateX(-50%)', width:28, height:2, background:'var(--accent)', borderRadius:99 }} />}
              <span style={{ fontSize:'1.35rem', lineHeight:1 }}>{icon}</span>
              <span style={{ fontSize:'.65rem', fontWeight:600, letterSpacing:'.06em', textTransform:'uppercase', color: isActive ? 'var(--accent)' : 'var(--text-muted)', transition:'color .2s' }}>{label}</span>
            </div>
          )}
        </NavLink>
      ))}
    </nav>
  )
}
