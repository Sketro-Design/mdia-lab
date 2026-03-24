import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { Btn, FormGroup, Input, showToast, ToastProvider } from '../components/UI'

export default function StudentLogin({ onLogin }) {
  const nav = useNavigate()
  const [admNo, setAdmNo] = useState('')
  const [dob,   setDob]   = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleLogin = async () => {
    if (!admNo || !dob) { setError('Please enter admission number and date of birth.'); return }
    setLoading(true); setError('')
    const { data, error: err } = await supabase
      .from('students')
      .select('*')
      .eq('adm_no', admNo.trim())
      .eq('dob', dob.trim())
      .single()
    setLoading(false)
    if (err || !data) { setError('Invalid admission number or date of birth.'); return }
    onLogin(data)
  }

  return (
    <div style={{
      position:'fixed',inset:0,background:'var(--bg)',display:'flex',alignItems:'center',justifyContent:'center',
      backgroundImage:'radial-gradient(ellipse at 30% 50%,rgba(34,197,94,0.06) 0%,transparent 55%)'
    }}>
      <ToastProvider />
      <div style={{ width:380,background:'var(--surface)',border:'1px solid #253652',borderRadius:16,padding:40,boxShadow:'0 0 80px rgba(34,197,94,0.06)',animation:'fadeUp 0.3s ease' }}>
        <div style={{ textAlign:'center',marginBottom:32 }}>
          <img src="/logo.png" alt="MDIA" style={{ height:56,marginBottom:14,filter:'invert(1) brightness(2)' }} />
          <div style={{ fontFamily:'var(--mono)',fontSize:10,letterSpacing:3,color:'#22c55e',textTransform:'uppercase',marginBottom:6 }}>Student Portal</div>
          <div style={{ fontSize:20,fontWeight:700 }}>Sign In</div>
        </div>
        <FormGroup label="Admission Number">
          <Input placeholder="e.g. 2024001" value={admNo} onChange={e=>setAdmNo(e.target.value)} onKeyDown={e=>e.key==='Enter'&&handleLogin()} />
        </FormGroup>
        <FormGroup label="Date of Birth (Password)">
          <Input placeholder="DD/MM/YYYY" value={dob} onChange={e=>setDob(e.target.value)} onKeyDown={e=>e.key==='Enter'&&handleLogin()} />
        </FormGroup>
        {error && <div style={{ color:'#ef4444',fontSize:12,marginBottom:12,textAlign:'center' }}>{error}</div>}
        <Btn variant="green" onClick={handleLogin} disabled={loading} style={{ width:'100%',marginBottom:12 }}>
          {loading ? 'Signing in…' : 'Sign In →'}
        </Btn>
        <Btn variant="ghost" onClick={()=>nav('/')} style={{ width:'100%' }}>← Back to Portal</Btn>
        <div style={{ fontSize:11,color:'var(--muted)',textAlign:'center',marginTop:16,fontFamily:'var(--mono)' }}>
          Contact admin if you cannot sign in
        </div>
      </div>
    </div>
  )
}
