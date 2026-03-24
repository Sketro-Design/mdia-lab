import React from 'react'
import { useNavigate } from 'react-router-dom'

export default function PortalSelect() {
  const nav = useNavigate()
  return (
    <div style={{
      position:'fixed',inset:0,background:'var(--bg)',display:'flex',alignItems:'center',justifyContent:'center',
      backgroundImage:'radial-gradient(ellipse at 20% 50%,rgba(59,130,246,0.07) 0%,transparent 55%),radial-gradient(ellipse at 80% 50%,rgba(139,92,246,0.06) 0%,transparent 55%)'
    }}>
      <div style={{ textAlign:'center',maxWidth:700,padding:24,animation:'fadeUp 0.4s ease' }}>
        <img src="/logo.png" alt="MDIA" style={{ height:90,width:'auto',objectFit:'contain',marginBottom:20,filter:'invert(1) brightness(2)' }} />
        <div style={{ fontFamily:'var(--mono)',fontSize:11,letterSpacing:4,color:'#3b82f6',textTransform:'uppercase',marginBottom:10 }}>Malik Deenar Islamic Academy</div>
        <h1 style={{ fontSize:38,fontWeight:800,letterSpacing:-1.5,marginBottom:8,lineHeight:1.1 }}>
          Computer Lab<br/><span style={{ color:'#3b82f6' }}>Management System</span>
        </h1>
        <p style={{ fontSize:15,color:'var(--text2)',marginBottom:44 }}>Choose your portal to continue</p>
        <div style={{ display:'grid',gridTemplateColumns:'1fr 1fr',gap:20 }}>
          {[
            { icon:'🎒', title:'Student Portal', color:'#22c55e', bg:'rgba(34,197,94,0.08)', border:'rgba(34,197,94,0.3)', desc:'Apply for lab pass, view your pass status, check fines, and track your usage history.', cta:'Enter as Student', path:'/student/login' },
            { icon:'🔐', title:'Admin Panel',    color:'#3b82f6', bg:'rgba(59,130,246,0.08)', border:'rgba(59,130,246,0.3)', desc:'Manage lab computers, approve applications, issue fines in ₹, monitor all activity.', cta:'Admin Sign In', path:'/admin/login' },
          ].map(card => (
            <div key={card.title} onClick={() => nav(card.path)} style={{
              background:'var(--surface)',border:'1px solid var(--border)',borderRadius:20,padding:'36px 28px',
              cursor:'pointer',transition:'all 0.3s',textAlign:'left',position:'relative',overflow:'hidden'
            }}
            onMouseOver={e=>{e.currentTarget.style.borderColor=card.border;e.currentTarget.style.transform='translateY(-4px)';e.currentTarget.style.background=card.bg}}
            onMouseOut={e=>{e.currentTarget.style.borderColor='var(--border)';e.currentTarget.style.transform='';e.currentTarget.style.background='var(--surface)'}}>
              <span style={{ fontSize:40,marginBottom:20,display:'block' }}>{card.icon}</span>
              <div style={{ fontSize:22,fontWeight:700,marginBottom:8,color:card.color }}>{card.title}</div>
              <div style={{ fontSize:13,color:'var(--text2)',lineHeight:1.6,marginBottom:20 }}>{card.desc}</div>
              <div style={{ fontSize:12,fontWeight:600,textTransform:'uppercase',letterSpacing:1,color:card.color }}>{card.cta} →</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
