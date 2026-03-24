import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { Btn, FormGroup, Input, ToastProvider } from '../components/UI'

export default function AdminLogin() {
  const nav = useNavigate()
  const [email,    setEmail]    = useState('')
  const [password, setPassword] = useState('')
  const [error,    setError]    = useState('')
  const [loading,  setLoading]  = useState(false)

  const handleLogin = async () => {
    if (!email || !password) { setError('Please enter email and password.'); return }
    setLoading(true); setError('')
    const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    setLoading(false)
    if (err) { setError(err.message); return }
    // App.jsx will detect session and redirect
  }

  return (
    <div style={{
      position:'fixed',inset:0,background:'var(--bg)',display:'flex',alignItems:'center',justifyContent:'center',
      backgroundImage:'radial-gradient(ellipse at 70% 50%,rgba(59,130,246,0.07) 0%,transparent 55%)'
    }}>
      <ToastProvider />
      <div style={{ width:380,background:'var(--surface)',border:'1px solid #253652',borderRadius:16,padding:40,boxShadow:'0 0 80px rgba(59,130,246,0.08)',animation:'fadeUp 0.3s ease' }}>
        <div style={{ textAlign:'center',marginBottom:32 }}>
          <img src="/logo.png" alt="MDIA" style={{ height:56,marginBottom:14,filter:'invert(1) brightness(2)' }} />
          <div style={{ fontFamily:'var(--mono)',fontSize:10,letterSpacing:3,color:'#3b82f6',textTransform:'uppercase',marginBottom:6 }}>Admin Panel</div>
          <div style={{ fontSize:20,fontWeight:700 }}>Admin Sign In</div>
        </div>
        <FormGroup label="Email">
          <Input type="email" placeholder="admin@mdia.edu" value={email} onChange={e=>setEmail(e.target.value)} onKeyDown={e=>e.key==='Enter'&&handleLogin()} />
        </FormGroup>
        <FormGroup label="Password">
          <Input type="password" placeholder="••••••••" value={password} onChange={e=>setPassword(e.target.value)} onKeyDown={e=>e.key==='Enter'&&handleLogin()} />
        </FormGroup>
        <div style={{ fontSize:11,color:'var(--text2)',marginBottom:14,padding:'10px',background:'var(--card)',borderRadius:6,fontFamily:'var(--mono)' }}>
          Create admin account in Supabase Auth dashboard first.<br/>Then sign in here.
        </div>
        {error && <div style={{ color:'#ef4444',fontSize:12,marginBottom:12,textAlign:'center' }}>{error}</div>}
        <Btn variant="primary" onClick={handleLogin} disabled={loading} style={{ width:'100%',marginBottom:12 }}>
          {loading ? 'Signing in…' : 'Sign In →'}
        </Btn>
        <Btn variant="ghost" onClick={()=>nav('/')} style={{ width:'100%' }}>← Back to Portal</Btn>
      </div>
    </div>
  )
}
