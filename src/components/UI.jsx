import React from 'react'
import { scoreColor } from '../lib/supabase'

// ── TAG ─────────────────────────────────────────────────────
export function Tag({ children, color = 'blue' }) {
  const map = {
    blue:   { bg:'rgba(59,130,246,0.1)',   c:'#3b82f6', border:'rgba(59,130,246,0.2)' },
    green:  { bg:'rgba(34,197,94,0.1)',    c:'#22c55e', border:'rgba(34,197,94,0.2)' },
    red:    { bg:'rgba(239,68,68,0.1)',    c:'#ef4444', border:'rgba(239,68,68,0.2)' },
    yellow: { bg:'rgba(245,158,11,0.1)',   c:'#f59e0b', border:'rgba(245,158,11,0.2)' },
    orange: { bg:'rgba(249,115,22,0.1)',   c:'#f97316', border:'rgba(249,115,22,0.2)' },
    purple: { bg:'rgba(139,92,246,0.1)',   c:'#8b5cf6', border:'rgba(139,92,246,0.2)' },
    muted:  { bg:'#131b2e',                c:'#94a3b8', border:'#1e2d45' },
  }
  const s = map[color] || map.blue
  return (
    <span style={{
      display:'inline-flex',alignItems:'center',padding:'2px 8px',borderRadius:5,
      fontSize:10,fontWeight:700,fontFamily:'var(--mono)',letterSpacing:'0.5px',
      background:s.bg,color:s.c,border:`1px solid ${s.border}`
    }}>{children}</span>
  )
}

// ── BUTTON ───────────────────────────────────────────────────
export function Btn({ children, onClick, variant='primary', size='md', disabled=false, style={} }) {
  const base = {
    padding: size==='sm' ? '5px 12px' : '9px 18px',
    fontSize: size==='sm' ? 12 : 13,
    fontWeight:600,cursor:disabled?'not-allowed':'pointer',border:'none',
    borderRadius:8,fontFamily:'var(--sans)',transition:'all 0.15s',
    letterSpacing:'0.2px',opacity:disabled?0.5:1,...style
  }
  const vars = {
    primary: { background:'#3b82f6',color:'#fff' },
    green:   { background:'#22c55e',color:'#000' },
    ghost:   { background:'#131b2e',color:'#e2eaf8',border:'1px solid #1e2d45' },
    danger:  { background:'rgba(239,68,68,0.1)',color:'#ef4444',border:'1px solid rgba(239,68,68,0.3)' },
    warn:    { background:'rgba(245,158,11,0.1)',color:'#f59e0b',border:'1px solid rgba(245,158,11,0.3)' },
  }
  return <button style={{...base,...vars[variant]}} onClick={disabled?undefined:onClick}>{children}</button>
}

// ── KPI CARD ─────────────────────────────────────────────────
export function KPI({ label, value, sub, color='blue' }) {
  const colors = { blue:'#3b82f6',green:'#22c55e',red:'#ef4444',yellow:'#f59e0b',orange:'#f97316',purple:'#8b5cf6' }
  const c = colors[color] || colors.blue
  return (
    <div style={{
      background:'var(--surface)',border:'1px solid var(--border)',borderRadius:12,
      padding:'18px',position:'relative',overflow:'hidden'
    }}>
      <div style={{position:'absolute',top:0,left:0,right:0,height:2,background:c}} />
      <div style={{fontFamily:'var(--mono)',fontSize:9,letterSpacing:2,color:'var(--text2)',textTransform:'uppercase',marginBottom:8}}>{label}</div>
      <div style={{fontFamily:'var(--mono)',fontSize:26,fontWeight:600,lineHeight:1,marginBottom:4,color:c}}>{value}</div>
      {sub && <div style={{fontSize:11,color:'var(--text2)'}}>{sub}</div>}
    </div>
  )
}

// ── PANEL ────────────────────────────────────────────────────
export function Panel({ children, style={} }) {
  return <div style={{ background:'var(--surface)',border:'1px solid var(--border)',borderRadius:12,overflow:'hidden',marginBottom:16,...style }}>{children}</div>
}
export function PanelHead({ children, right }) {
  return (
    <div style={{ padding:'14px 18px',borderBottom:'1px solid var(--border)',display:'flex',alignItems:'center',justifyContent:'space-between' }}>
      <div style={{ fontSize:13,fontWeight:600,display:'flex',alignItems:'center',gap:8 }}>{children}</div>
      {right && <div>{right}</div>}
    </div>
  )
}

// ── LIVE DOT ─────────────────────────────────────────────────
export function LiveDot({ color='#22c55e' }) {
  return <span style={{ width:6,height:6,borderRadius:'50%',background:color,animation:'pulse 1.5s infinite',display:'inline-block' }} />
}

// ── SCORE BAR ────────────────────────────────────────────────
export function ScoreBar({ score }) {
  const c = scoreColor(score)
  return (
    <div style={{ display:'flex',alignItems:'center',gap:10 }}>
      <span style={{ fontFamily:'var(--mono)',fontWeight:600,fontSize:13,color:c,width:32 }}>{score}</span>
      <div style={{ flex:1,height:5,background:'var(--border)',borderRadius:3,overflow:'hidden' }}>
        <div style={{ height:'100%',width:`${score}%`,background:c,borderRadius:3,transition:'width 0.5s' }} />
      </div>
    </div>
  )
}

// ── FORM HELPERS ─────────────────────────────────────────────
export function FormGroup({ label, children }) {
  return (
    <div style={{ marginBottom:14 }}>
      <label style={{ display:'block',fontFamily:'var(--mono)',fontSize:10,letterSpacing:'1.5px',color:'var(--text2)',textTransform:'uppercase',marginBottom:7 }}>{label}</label>
      {children}
    </div>
  )
}
export function Input({ ...props }) {
  return <input {...props} style={{
    width:'100%',background:'var(--card)',border:'1px solid var(--border)',color:'var(--text)',
    borderRadius:8,padding:'10px 14px',fontSize:13,fontFamily:'var(--sans)',outline:'none',
    transition:'border-color 0.15s',...(props.style||{})
  }} onFocus={e=>e.target.style.borderColor='#3b82f6'} onBlur={e=>e.target.style.borderColor='#1e2d45'} />
}
export function Select({ children, ...props }) {
  return <select {...props} style={{
    width:'100%',background:'var(--card)',border:'1px solid var(--border)',color:'var(--text)',
    borderRadius:8,padding:'10px 14px',fontSize:13,fontFamily:'var(--sans)',outline:'none',
    transition:'border-color 0.15s',...(props.style||{})
  }}>{children}</select>
}
export function Textarea({ ...props }) {
  return <textarea {...props} style={{
    width:'100%',background:'var(--card)',border:'1px solid var(--border)',color:'var(--text)',
    borderRadius:8,padding:'10px 14px',fontSize:13,fontFamily:'var(--sans)',outline:'none',
    resize:'vertical',minHeight:70,...(props.style||{})
  }} />
}

// ── MODAL ────────────────────────────────────────────────────
export function Modal({ open, onClose, title, children, size='md' }) {
  if (!open) return null
  const widths = { sm:420, md:520, lg:660, xl:760 }
  return (
    <div onClick={e=>{ if(e.target===e.currentTarget) onClose() }} style={{
      position:'fixed',inset:0,background:'rgba(0,0,0,0.75)',backdropFilter:'blur(8px)',
      zIndex:500,display:'flex',alignItems:'center',justifyContent:'center'
    }}>
      <div style={{
        background:'var(--surface)',border:'1px solid #253652',borderRadius:16,padding:28,
        width:widths[size],maxWidth:'96vw',maxHeight:'92vh',overflowY:'auto',
        animation:'fadeUp 0.2s ease'
      }}>
        <div style={{ fontSize:17,fontWeight:700,marginBottom:20,display:'flex',alignItems:'center',gap:10 }}>{title}</div>
        {children}
      </div>
    </div>
  )
}
export function ModalFoot({ children }) {
  return <div style={{ display:'flex',gap:8,justifyContent:'flex-end',paddingTop:18,borderTop:'1px solid var(--border)',marginTop:18 }}>{children}</div>
}

// ── LOG ENTRY ────────────────────────────────────────────────
export function LogEntry({ tag, message, time }) {
  const tagMap = {
    pass:{ bg:'rgba(34,197,94,0.1)',  c:'#22c55e' },
    warn:{ bg:'rgba(245,158,11,0.1)', c:'#f59e0b' },
    deny:{ bg:'rgba(239,68,68,0.1)',  c:'#ef4444' },
    info:{ bg:'rgba(59,130,246,0.1)', c:'#3b82f6' },
    fine:{ bg:'rgba(249,115,22,0.1)', c:'#f97316' },
    pay: { bg:'rgba(139,92,246,0.1)', c:'#8b5cf6' },
    sys: { bg:'rgba(59,130,246,0.08)',c:'#3b82f6' },
  }
  const t = tagMap[tag] || tagMap.info
  const d = time ? new Date(time) : null
  const ts = d ? `${d.getHours()}:${String(d.getMinutes()).padStart(2,'0')}` : ''
  return (
    <div style={{ display:'flex',alignItems:'flex-start',gap:10,padding:'8px 18px',borderBottom:'1px solid rgba(255,255,255,0.025)',fontSize:12,animation:'slideIn 0.25s' }}>
      <span style={{ fontFamily:'var(--mono)',fontSize:10,color:'var(--muted)',flexShrink:0,marginTop:1,width:40 }}>{ts}</span>
      <span style={{ padding:'2px 6px',borderRadius:4,fontSize:9,fontWeight:700,fontFamily:'var(--mono)',flexShrink:0,background:t.bg,color:t.c }}>{tag.toUpperCase()}</span>
      <span style={{ flex:1,color:'var(--text)',lineHeight:1.4 }}>{message}</span>
    </div>
  )
}

// ── TOAST HOOK (global) ──────────────────────────────────────
let _setToast = null
export function ToastProvider() {
  const [toast, setToast] = React.useState(null)
  _setToast = setToast
  React.useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 3000)
    return () => clearTimeout(t)
  }, [toast])
  if (!toast) return null
  const colors = { success:'rgba(34,197,94,0.4)', error:'rgba(239,68,68,0.4)', info:'rgba(59,130,246,0.4)' }
  return (
    <div style={{
      position:'fixed',bottom:20,right:20,background:'var(--surface)',
      border:`1px solid ${colors[toast.type]||colors.info}`,borderRadius:10,
      padding:'12px 20px',fontSize:13,zIndex:9999,display:'flex',alignItems:'center',gap:10,
      minWidth:260,boxShadow:'0 8px 40px rgba(0,0,0,0.5)',animation:'fadeUp 0.25s ease'
    }}>
      {toast.type==='success'?'✓ ':toast.type==='error'?'✗ ':'ℹ '}{toast.msg}
    </div>
  )
}
export function showToast(msg, type='info') { _setToast && _setToast({ msg, type }) }

// ── TOPBAR ────────────────────────────────────────────────────
export function TopBar({ portal, userName, onLogout, children }) {
  const logoSrc = '/logo.png'
  return (
    <div style={{
      height:56,background:'var(--surface)',borderBottom:'1px solid var(--border)',
      display:'flex',alignItems:'center',padding:'0 20px',gap:14,flexShrink:0,position:'relative',zIndex:100
    }}>
      <div style={{ display:'flex',alignItems:'center',gap:10,fontWeight:800,fontSize:16 }}>
        <img src={logoSrc} alt="MDIA" style={{ height:32,width:'auto',objectFit:'contain',filter:'invert(1) brightness(2)' }} />
        <span style={{ color:'#3b82f6' }}>Lab</span>
      </div>
      <span style={{
        fontFamily:'var(--mono)',fontSize:9,padding:'3px 8px',borderRadius:4,letterSpacing:1,textTransform:'uppercase',
        background: portal==='student'?'rgba(34,197,94,0.1)':'rgba(59,130,246,0.15)',
        color: portal==='student'?'#22c55e':'#3b82f6',
        border: `1px solid ${portal==='student'?'rgba(34,197,94,0.2)':'rgba(59,130,246,0.2)'}`
      }}>{portal==='student'?'STUDENT PORTAL':'ADMIN PANEL'}</span>
      <div style={{ display:'flex',alignItems:'center',gap:5,fontFamily:'var(--mono)',fontSize:10,color:'#22c55e',background:'rgba(34,197,94,0.1)',border:'1px solid rgba(34,197,94,0.2)',padding:'4px 10px',borderRadius:20 }}>
        <span style={{ width:6,height:6,borderRadius:'50%',background:'#22c55e',animation:'pulse 1.5s infinite',display:'inline-block' }} />
        LIVE
      </div>
      <div style={{ flex:1 }} />
      {children}
      <div style={{ fontSize:13,color:'var(--text2)',display:'flex',alignItems:'center',gap:8 }}>
        <div style={{ width:30,height:30,borderRadius:'50%',display:'flex',alignItems:'center',justifyContent:'center',fontWeight:700,fontSize:11,flexShrink:0,background:portal==='student'?'linear-gradient(135deg,#16a34a,#0d9488)':'linear-gradient(135deg,#2563eb,#7c3aed)',color:'#fff' }}>
          {userName?.substring(0,2).toUpperCase()}
        </div>
        <span>{userName}</span>
      </div>
      <button onClick={onLogout} style={{ padding:'7px 14px',borderRadius:7,fontSize:12,fontWeight:600,cursor:'pointer',border:'1px solid var(--border)',background:'var(--card)',color:'var(--text2)',fontFamily:'var(--sans)' }}>Sign Out</button>
    </div>
  )
}

// ── SIDEBAR NAV ───────────────────────────────────────────────
export function Sidebar({ items, active, onNav, portal='admin' }) {
  const activeColor = portal==='student' ? '#22c55e' : '#3b82f6'
  const activeBg    = portal==='student' ? 'rgba(34,197,94,0.08)' : 'rgba(59,130,246,0.08)'
  const activeBorder= portal==='student' ? 'rgba(34,197,94,0.15)' : 'rgba(59,130,246,0.15)'
  return (
    <aside style={{ width:210,background:'var(--surface)',borderRight:'1px solid var(--border)',display:'flex',flexDirection:'column',flexShrink:0,overflowY:'auto' }}>
      {items.map(group => (
        <div key={group.label} style={{ padding:'12px 10px 2px' }}>
          <div style={{ fontFamily:'var(--mono)',fontSize:9,letterSpacing:2,color:'var(--muted)',textTransform:'uppercase',padding:'0 6px 6px' }}>{group.label}</div>
          {group.links.map(link => (
            <div key={link.id} onClick={() => onNav(link.id)} style={{
              display:'flex',alignItems:'center',gap:9,padding:'8px 10px',borderRadius:8,cursor:'pointer',
              fontSize:13,fontWeight:500,marginBottom:2,transition:'all 0.15s',
              color: active===link.id ? activeColor : 'var(--text2)',
              background: active===link.id ? activeBg : 'transparent',
              border: `1px solid ${active===link.id ? activeBorder : 'transparent'}`
            }}>
              <span>{link.icon}</span>
              <span style={{ flex:1 }}>{link.label}</span>
              {link.badge > 0 && <span style={{ background:'#ef4444',color:'#fff',fontSize:9,fontFamily:'var(--mono)',padding:'1px 5px',borderRadius:10,minWidth:18,textAlign:'center' }}>{link.badge}</span>}
            </div>
          ))}
        </div>
      ))}
    </aside>
  )
}

// ── EMPTY STATE ──────────────────────────────────────────────
export function Empty({ icon='📭', text='No data found' }) {
  return <div style={{ textAlign:'center',padding:'32px 20px',color:'var(--text2)',fontSize:13 }}>{icon} {text}</div>
}

// ── SPINNER ───────────────────────────────────────────────────
export function Spinner() {
  return <div style={{ textAlign:'center',padding:32,fontFamily:'var(--mono)',fontSize:12,color:'var(--accent)' }}>Loading…</div>
}

// ── PC MINI ───────────────────────────────────────────────────
export function PCMini({ pcs=[], onClick, cols=10 }) {
  const colors = { available:['rgba(34,197,94,0.1)','#22c55e','rgba(34,197,94,0.2)'], 'in-use':['rgba(59,130,246,0.1)','#3b82f6','rgba(59,130,246,0.2)'], flagged:['rgba(239,68,68,0.1)','#ef4444','rgba(239,68,68,0.2)'], offline:['#131b2e','#3d5068','#1e2d45'], locked:['rgba(245,158,11,0.1)','#f59e0b','rgba(245,158,11,0.2)'] }
  return (
    <div style={{ display:'grid',gridTemplateColumns:`repeat(${cols},1fr)`,gap:5,padding:14 }}>
      {pcs.map(pc => {
        const [bg,c,border] = colors[pc.status] || colors.available
        return <div key={pc.id} onClick={()=>onClick&&onClick(pc)} style={{ aspectRatio:1,borderRadius:5,cursor:onClick?'pointer':'default',display:'flex',alignItems:'center',justifyContent:'center',fontSize:9,fontFamily:'var(--mono)',fontWeight:600,background:bg,color:c,border:`1px solid ${border}`,transition:'transform 0.1s' }} onMouseOver={e=>{if(onClick)e.currentTarget.style.transform='scale(1.15)'}} onMouseOut={e=>e.currentTarget.style.transform='scale(1)'} title={`${pc.pc_num} — ${pc.status}`}>{pc.pc_num?.replace('PC-','')}</div>
      })}
    </div>
  )
}
