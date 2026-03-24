import React, { useState, useEffect, useCallback } from 'react'
import { supabase, addLog, fmtSlot, scoreColor, pendingFineTotal, APPROVERS, PURPOSES, REVOKE_THRESHOLD } from '../lib/supabase'
import { TopBar, Sidebar, Panel, PanelHead, KPI, Tag, Btn, FormGroup, Input, Select, Textarea, Modal, ModalFoot, LogEntry, PCMini, Spinner, Empty, showToast, ToastProvider } from '../components/UI'

export default function StudentPortal({ student: initialStudent, setStudent, onLogout }) {
  const [page,     setPage]     = useState('dashboard')
  const [student,  setLocalStu] = useState(initialStudent)
  const [fines,    setFines]    = useState([])
  const [sessions, setSessions] = useState([])
  const [apps,     setApps]     = useState([])
  const [pcs,      setPcs]      = useState([])
  const [rules,    setRules]    = useState([])
  const [logs,     setLogs]     = useState([])
  const [loading,  setLoading]  = useState(true)
  const [applyStep, setApplyStep] = useState(1)
  const [applyData, setApplyData] = useState({ date:'', startTime:'', endTime:'', pcPref:'', approvedBy:'', purpose: PURPOSES[0], teacher:'', notes:'' })
  const [applyError, setApplyError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const refresh = useCallback(async () => {
    const [{ data: fData }, { data: sData }, { data: aData }, { data: pcData }, { data: rData }, { data: lData }, { data: stuData }] = await Promise.all([
      supabase.from('fines').select('*').eq('student_id', student.id).order('created_at', { ascending:false }),
      supabase.from('sessions').select('*').eq('student_id', student.id).order('started_at', { ascending:false }),
      supabase.from('applications').select('*').eq('student_id', student.id).order('created_at', { ascending:false }),
      supabase.from('computers').select('*').order('pc_num'),
      supabase.from('fine_rules').select('*').order('amount'),
      supabase.from('activity_logs').select('*').eq('message', student.name).order('created_at', { ascending:false }).limit(20),
      supabase.from('students').select('*').eq('id', student.id).single(),
    ])
    setFines(fData || [])
    setSessions(sData || [])
    setApps(aData || [])
    setPcs(pcData || [])
    setRules(rData || [])
    if (stuData) { setLocalStu(stuData); setStudent(stuData); sessionStorage.setItem('mdia_student', JSON.stringify(stuData)) }
    setLoading(false)
  }, [student.id, student.name, setStudent])

  useEffect(() => {
    refresh()
    // Real-time: computers availability
    const ch = supabase.channel('student-rt')
      .on('postgres_changes', { event:'*', schema:'public', table:'computers' }, refresh)
      .on('postgres_changes', { event:'*', schema:'public', table:'students',   filter:`id=eq.${student.id}` }, refresh)
      .on('postgres_changes', { event:'*', schema:'public', table:'fines',      filter:`student_id=eq.${student.id}` }, refresh)
      .on('postgres_changes', { event:'*', schema:'public', table:'applications',filter:`student_id=eq.${student.id}` }, refresh)
      .subscribe()
    return () => supabase.removeChannel(ch)
  }, [refresh, student.id])

  // Sign out of PC
  const signOutPC = async () => {
    if (!student.pc) return
    if (!window.confirm(`Sign out of ${student.pc}? Your pass will be cleared.`)) return
    const activeSess = sessions.find(s => s.status === 'Active')
    if (activeSess) {
      const dur = Math.round((Date.now() - new Date(activeSess.started_at).getTime()) / 60000)
      await supabase.from('sessions').update({ status:'Completed', duration:`${dur} min`, ended_at: new Date().toISOString() }).eq('id', activeSess.id)
    }
    await supabase.from('computers').update({ status:'available', student_id:null }).eq('pc_num', student.pc)
    await supabase.from('students').update({ pc:null, active:false }).eq('id', student.id)
    await addLog('info', `${student.name} signed out of ${student.pc} — pass cleared`)
    showToast('Signed out — pass cleared', 'success')
    refresh()
  }

  // Submit application
  const submitApp = async () => {
    setApplyError('')
    const { date, startTime, endTime, approvedBy, purpose } = applyData
    if (!date) return setApplyError('Please select a date.')
    if (!startTime || !endTime) return setApplyError('Please select start and end time.')
    if (startTime >= endTime) return setApplyError('End time must be after start time.')
    if (!approvedBy) return setApplyError('Please select an approver.')
    const pending = pendingFineTotal(fines)
    if (pending > 0) return setApplyError(`You have ₹${pending} in unpaid fines. Clear them first.`)
    if (student.score < REVOKE_THRESHOLD) return setApplyError('Your pass has been revoked. Contact admin.')
    // Check no pending application already
    const alreadyPending = apps.find(a => a.status === 'pending')
    if (alreadyPending) return setApplyError('You already have a pending application.')
    setSubmitting(true)
    const slot = fmtSlot(startTime, endTime)
    const { error } = await supabase.from('applications').insert({
      student_id: student.id, date, start_time: startTime, end_time: endTime, slot,
      pc_pref: applyData.pcPref || 'Any Available', purpose, approved_by: approvedBy,
      teacher_ref: applyData.teacher, notes: applyData.notes, status:'pending'
    })
    setSubmitting(false)
    if (error) { setApplyError(error.message); return }
    await addLog('info', `${student.name} submitted a lab pass application (${purpose})`)
    showToast('Application submitted! Awaiting admin approval.', 'success')
    setApplyStep(1)
    setApplyData({ date:'', startTime:'', endTime:'', pcPref:'', approvedBy:'', purpose:PURPOSES[0], teacher:'', notes:'' })
    setPage('dashboard')
    refresh()
  }

  const score = student.score
  const sc = scoreColor(score)
  const pendFines = pendingFineTotal(fines)
  const available = pcs.filter(p => p.status === 'available').length

  const navItems = [
    { label:'My Lab',   links:[{ id:'dashboard',icon:'📊',label:'Dashboard' },{ id:'mypass',icon:'🎫',label:'My Pass' },{ id:'apply',icon:'📝',label:'Apply Pass' }] },
    { label:'Records',  links:[{ id:'fines',icon:'💸',label:'My Fines', badge: fines.filter(f=>!f.paid).length },{ id:'history',icon:'🕓',label:'History' }] },
    { label:'Lab Info', links:[{ id:'pcstatus',icon:'🖥',label:'PC Status' },{ id:'rules',icon:'📋',label:'Rules & Fines' }] },
  ]

  if (loading) return <div style={{height:'100vh',background:'var(--bg)',display:'flex',alignItems:'center',justifyContent:'center'}}><Spinner /></div>

  return (
    <div style={{ display:'flex',flexDirection:'column',height:'100vh' }}>
      <ToastProvider />
      <TopBar portal="student" userName={student.name.split(' ')[0]} onLogout={onLogout}>
        {student.pc && <Btn variant="danger" size="sm" onClick={signOutPC}>⏹ Sign Out PC</Btn>}
      </TopBar>
      <div style={{ display:'flex',flex:1,overflow:'hidden' }}>
        <Sidebar items={navItems} active={page} onNav={setPage} portal="student" />
        <div style={{ flex:1,overflowY:'auto',background:'var(--bg)' }}>

          {/* ── DASHBOARD ── */}
          {page === 'dashboard' && (
            <div style={{ padding:24 }}>
              <div style={{ display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:22 }}>
                <h2 style={{ fontSize:20,fontWeight:700 }}>Dashboard <span style={{ color:'#22c55e',fontFamily:'var(--mono)',fontSize:14 }}>// My Lab</span></h2>
              </div>
              {score < REVOKE_THRESHOLD && <div style={{ background:'rgba(239,68,68,0.04)',border:'1px solid rgba(239,68,68,0.25)',borderRadius:10,padding:'12px 16px',marginBottom:16,fontSize:13 }}>🚫 <strong>Pass Revoked:</strong> Score ({score}) below minimum ({REVOKE_THRESHOLD}). Pay all fines and contact admin.</div>}
              {score >= REVOKE_THRESHOLD && score < 50 && <div style={{ background:'rgba(245,158,11,0.04)',border:'1px solid rgba(245,158,11,0.2)',borderRadius:10,padding:'12px 16px',marginBottom:16,fontSize:13 }}>⚠️ <strong>At Risk:</strong> Your pass score is {score}/100. Further violations may result in revocation.</div>}
              <div style={{ display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:12,marginBottom:20 }}>
                <KPI label="Pass Score" value={score} sub="out of 100" color={score>=80?'green':score>=50?'yellow':'red'} />
                <KPI label="Sessions Done" value={sessions.length} sub="all time" color="blue" />
                <KPI label="Pending Fines" value={`₹${pendFines}`} sub={`${fines.filter(f=>!f.paid).length} unpaid`} color={pendFines>0?'red':'green'} />
                <KPI label="PCs Free Now" value={available} sub="of 30 total" color="green" />
              </div>
              <div style={{ display:'grid',gridTemplateColumns:'1fr 320px',gap:16 }}>
                <div>
                  {/* Pass Card */}
                  <div style={{ background:'linear-gradient(135deg,#0f1f3d,#1a1040)',border:'1px solid rgba(59,130,246,0.25)',borderRadius:16,padding:24,marginBottom:16 }}>
                    <div style={{ display:'flex',alignItems:'flex-start',justifyContent:'space-between',marginBottom:4 }}>
                      <div style={{ fontFamily:'var(--mono)',fontSize:9,letterSpacing:3,color:'#3b82f6',textTransform:'uppercase' }}>Malik Deenar Islamic Academy — Lab Pass</div>
                      <img src="/logo.png" alt="MDIA" style={{ height:36,filter:'invert(1) brightness(2)',opacity:0.85 }} />
                    </div>
                    <div style={{ fontSize:22,fontWeight:800,letterSpacing:-0.5,marginBottom:2 }}>{student.name}</div>
                    <div style={{ fontSize:12,color:'var(--text2)',marginBottom:16 }}>Adm: {student.adm_no} · {student.class} · {student.pc||'Not in lab'}</div>
                    <div style={{ display:'grid',gridTemplateColumns:'1fr 1fr 1fr',gap:12,marginBottom:16 }}>
                      {[['Status', score<REVOKE_THRESHOLD?'REVOKED':student.pc?'ACTIVE':'INACTIVE', score<REVOKE_THRESHOLD?'#ef4444':student.pc?'#22c55e':'#94a3b8'],['Score',`${score}/100`,sc],['Infractions',fines.length,'#e2eaf8']].map(([l,v,c])=>(
                        <div key={l} style={{ background:'rgba(255,255,255,0.04)',borderRadius:8,padding:10 }}>
                          <div style={{ fontFamily:'var(--mono)',fontSize:8,letterSpacing:1.5,color:'var(--text2)',textTransform:'uppercase',marginBottom:4 }}>{l}</div>
                          <div style={{ fontSize:14,fontWeight:700,color:c }}>{v}</div>
                        </div>
                      ))}
                    </div>
                    {/* Active session info */}
                    {sessions.find(s=>s.status==='Active'||s.status==='Scheduled') && (() => {
                      const s = sessions.find(s=>s.status==='Active'||s.status==='Scheduled')
                      return <div style={{ background:'rgba(59,130,246,0.07)',border:'1px solid rgba(59,130,246,0.18)',borderRadius:10,padding:'10px 14px',display:'grid',gridTemplateColumns:'1fr 1fr',gap:8 }}>
                        <div><div style={{ fontSize:9,color:'var(--text2)',fontFamily:'var(--mono)',textTransform:'uppercase',letterSpacing:1,marginBottom:3 }}>Time Slot</div><div style={{ fontSize:12,fontWeight:600 }}>{s.slot||'—'}</div></div>
                        <div><div style={{ fontSize:9,color:'var(--text2)',fontFamily:'var(--mono)',textTransform:'uppercase',letterSpacing:1,marginBottom:3 }}>Approved By</div><div style={{ fontSize:12,fontWeight:600,color:'#3b82f6' }}>{s.approved_by||'—'}</div></div>
                      </div>
                    })()}
                    <div style={{ marginTop:16 }}>
                      <div style={{ display:'flex',justifyContent:'space-between',fontSize:11,color:'rgba(255,255,255,0.4)',marginBottom:4 }}><span>0</span><span>Revoke ({REVOKE_THRESHOLD})</span><span>100</span></div>
                      <div style={{ height:8,background:'rgba(255,255,255,0.08)',borderRadius:4,overflow:'hidden' }}>
                        <div style={{ height:'100%',width:`${score}%`,background:sc,borderRadius:4,transition:'width 0.8s cubic-bezier(0.4,0,0.2,1)' }} />
                      </div>
                    </div>
                  </div>
                  {/* Activity */}
                  <Panel>
                    <PanelHead>🕓 Recent Activity</PanelHead>
                    <div style={{ maxHeight:200,overflowY:'auto' }}>
                      {logs.length ? logs.map(l=><LogEntry key={l.id} {...l} time={l.created_at} />) : <Empty text="No recent activity" />}
                    </div>
                  </Panel>
                </div>
                <div>
                  {/* Pending fines */}
                  <Panel>
                    <PanelHead right={pendFines>0?<Tag color="red">₹{pendFines} due</Tag>:<Tag color="green">Cleared</Tag>}>💸 Pending Fines</PanelHead>
                    <div style={{ padding:14 }}>
                      {fines.filter(f=>!f.paid).length ? fines.filter(f=>!f.paid).slice(0,3).map(f=>(
                        <div key={f.id} style={{ background:'var(--card)',border:'1px solid rgba(239,68,68,0.2)',borderRadius:10,padding:'12px 14px',marginBottom:8,display:'flex',alignItems:'center',justifyContent:'space-between',gap:10 }}>
                          <div><div style={{ fontSize:13,fontWeight:600,marginBottom:2 }}>{f.reason}</div><div style={{ fontSize:11,color:'var(--text2)' }}>{new Date(f.created_at).toLocaleDateString('en-IN')} · {f.pc}</div></div>
                          <div style={{ fontFamily:'var(--mono)',fontWeight:700,color:'#ef4444' }}>₹{f.amount}</div>
                        </div>
                      )) : <div style={{ textAlign:'center',padding:12,color:'#22c55e',fontSize:13 }}>✅ No pending fines</div>}
                    </div>
                  </Panel>
                  {/* PC mini map */}
                  <Panel>
                    <PanelHead>🖥 Lab Availability</PanelHead>
                    <PCMini pcs={pcs} cols={6} />
                    <div style={{ padding:'0 14px 12px',display:'flex',gap:12,fontSize:11,color:'var(--text2)' }}>
                      <span style={{ color:'#22c55e' }}>● Free</span><span style={{ color:'#3b82f6' }}>● In Use</span><span style={{ color:'#ef4444' }}>● Flagged</span>
                    </div>
                  </Panel>
                </div>
              </div>
            </div>
          )}

          {/* ── APPLY PASS ── */}
          {page === 'apply' && (
            <div style={{ padding:24 }}>
              <h2 style={{ fontSize:20,fontWeight:700,marginBottom:22 }}>Apply for Lab Pass</h2>
              {/* Steps */}
              <div style={{ display:'flex',gap:0,alignItems:'center',marginBottom:24 }}>
                {['Details','Purpose','Confirm'].map((s,i)=>(<React.Fragment key={s}>
                  {i>0&&<div style={{ flex:1,height:1,background:'var(--border)',margin:'0 8px' }} />}
                  <div style={{ display:'flex',alignItems:'center',gap:8 }}>
                    <div style={{ width:28,height:28,borderRadius:'50%',display:'flex',alignItems:'center',justifyContent:'center',fontFamily:'var(--mono)',fontSize:11,fontWeight:600,background:applyStep>i+1?'#22c55e':applyStep===i+1?'#3b82f6':'var(--card)',color:applyStep>i+1?'#000':applyStep===i+1?'#fff':'var(--muted)',border:applyStep<=i+1?'1px solid var(--border)':'none' }}>{applyStep>i+1?'✓':i+1}</div>
                    <span style={{ fontSize:12,color:'var(--text2)' }}>{s}</span>
                  </div>
                </React.Fragment>))}
              </div>
              <Panel>
                <div style={{ padding:22 }}>
                  {applyStep === 1 && (<>
                    <div style={{ display:'grid',gridTemplateColumns:'1fr 1fr',gap:12 }}>
                      <FormGroup label="Full Name"><Input value={student.name} readOnly /></FormGroup>
                      <FormGroup label="Admission No."><Input value={student.adm_no} readOnly /></FormGroup>
                      <FormGroup label="Class"><Input value={student.class} readOnly /></FormGroup>
                      <FormGroup label="Preferred Date"><Input type="date" value={applyData.date} onChange={e=>setApplyData(p=>({...p,date:e.target.value}))} /></FormGroup>
                      <FormGroup label="Start Time"><Input type="time" value={applyData.startTime} onChange={e=>setApplyData(p=>({...p,startTime:e.target.value}))} /></FormGroup>
                      <FormGroup label="End Time"><Input type="time" value={applyData.endTime} onChange={e=>setApplyData(p=>({...p,endTime:e.target.value}))} /></FormGroup>
                      <FormGroup label="Preferred PC">
                        <Select value={applyData.pcPref} onChange={e=>setApplyData(p=>({...p,pcPref:e.target.value}))}>
                          <option value="">Any Available</option>
                          {pcs.filter(p=>p.status==='available').map(p=><option key={p.id}>{p.pc_num}</option>)}
                        </Select>
                      </FormGroup>
                      <FormGroup label="Approved By *">
                        <Select value={applyData.approvedBy} onChange={e=>setApplyData(p=>({...p,approvedBy:e.target.value}))}>
                          <option value="">— Select Approver —</option>
                          {APPROVERS.map(a=><option key={a}>{a}</option>)}
                        </Select>
                      </FormGroup>
                    </div>
                    {applyError && <div style={{ color:'#ef4444',fontSize:12,margin:'0 0 12px' }}>{applyError}</div>}
                    <Btn variant="primary" onClick={()=>{ setApplyError(''); if(!applyData.date||!applyData.startTime||!applyData.endTime||!applyData.approvedBy){setApplyError('Please fill all required fields.');return} if(applyData.startTime>=applyData.endTime){setApplyError('End time must be after start time.');return} setApplyStep(2) }}>Next →</Btn>
                  </>)}
                  {applyStep === 2 && (<>
                    <FormGroup label="Purpose of Visit">
                      <Select value={applyData.purpose} onChange={e=>setApplyData(p=>({...p,purpose:e.target.value}))}>
                        {PURPOSES.map(p=><option key={p}>{p}</option>)}
                      </Select>
                    </FormGroup>
                    <FormGroup label="Teacher Reference (Optional)"><Input placeholder="Name of referring teacher" value={applyData.teacher} onChange={e=>setApplyData(p=>({...p,teacher:e.target.value}))} /></FormGroup>
                    <FormGroup label="Additional Notes"><Textarea placeholder="Any special requirements..." value={applyData.notes} onChange={e=>setApplyData(p=>({...p,notes:e.target.value}))} /></FormGroup>
                    <div style={{ display:'flex',gap:10 }}>
                      <Btn variant="ghost" onClick={()=>setApplyStep(1)}>← Back</Btn>
                      <Btn variant="primary" onClick={()=>setApplyStep(3)}>Next →</Btn>
                    </div>
                  </>)}
                  {applyStep === 3 && (<>
                    <div style={{ background:'rgba(34,197,94,0.04)',border:'1px solid rgba(34,197,94,0.2)',borderRadius:10,padding:'12px 16px',marginBottom:16,fontSize:13 }}>✅ <strong>Review your application before submitting.</strong></div>
                    <div style={{ display:'grid',gridTemplateColumns:'1fr 1fr',gap:10,marginBottom:20 }}>
                      {[['Name',student.name],['Class',student.class],['Date',applyData.date],['Time',fmtSlot(applyData.startTime,applyData.endTime)],['Purpose',applyData.purpose],['Approved By',applyData.approvedBy],['Teacher',applyData.teacher||'Not specified']].map(([k,v])=>(
                        <div key={k} style={{ background:'var(--card)',border:'1px solid var(--border)',borderRadius:8,padding:'10px 12px' }}>
                          <div style={{ fontSize:10,color:'var(--text2)',fontFamily:'var(--mono)',textTransform:'uppercase',letterSpacing:1,marginBottom:3 }}>{k}</div>
                          <div style={{ fontSize:13,fontWeight:500 }}>{v||'—'}</div>
                        </div>
                      ))}
                    </div>
                    <div style={{ fontSize:12,color:'var(--text2)',marginBottom:16 }}>By submitting, you agree to follow all lab rules. Violations result in fines and point deductions.</div>
                    {applyError && <div style={{ color:'#ef4444',fontSize:12,marginBottom:12 }}>{applyError}</div>}
                    <div style={{ display:'flex',gap:10 }}>
                      <Btn variant="ghost" onClick={()=>setApplyStep(2)}>← Back</Btn>
                      <Btn variant="green" onClick={submitApp} disabled={submitting}>{submitting?'Submitting…':'Submit Application'}</Btn>
                    </div>
                  </>)}
                </div>
              </Panel>
            </div>
          )}

          {/* ── MY PASS ── */}
          {page === 'mypass' && (
            <div style={{ padding:24 }}>
              <h2 style={{ fontSize:20,fontWeight:700,marginBottom:22 }}>My Lab Pass</h2>
              <Panel>
                <PanelHead>📊 Applications History</PanelHead>
                <div style={{ overflowX:'auto' }}>
                  <table style={{ width:'100%',borderCollapse:'collapse' }}>
                    <thead><tr style={{ borderBottom:'1px solid var(--border)' }}>
                      {['Date','Time Slot','Purpose','Approved By','Status','Reason'].map(h=><th key={h} style={{ padding:'10px 16px',fontFamily:'var(--mono)',fontSize:9,letterSpacing:1.5,color:'var(--text2)',textTransform:'uppercase',textAlign:'left',fontWeight:400 }}>{h}</th>)}
                    </tr></thead>
                    <tbody>
                      {apps.map(a=><tr key={a.id} style={{ borderBottom:'1px solid rgba(255,255,255,0.03)' }}>
                        <td style={{ padding:'11px 16px',fontSize:13 }}>{a.date}</td>
                        <td style={{ padding:'11px 16px',fontSize:12,color:'var(--text2)' }}>{a.slot}</td>
                        <td style={{ padding:'11px 16px',fontSize:12,color:'var(--text2)' }}>{a.purpose}</td>
                        <td style={{ padding:'11px 16px' }}><Tag color="blue">{a.approved_by}</Tag></td>
                        <td style={{ padding:'11px 16px' }}><Tag color={a.status==='approved'?'green':a.status==='rejected'?'red':'yellow'}>{a.status.toUpperCase()}</Tag></td>
                        <td style={{ padding:'11px 16px',fontSize:12,color:'#ef4444' }}>{a.reject_reason||'—'}</td>
                      </tr>)}
                    </tbody>
                  </table>
                  {!apps.length && <Empty text="No applications yet" />}
                </div>
              </Panel>
            </div>
          )}

          {/* ── FINES ── */}
          {page === 'fines' && (
            <div style={{ padding:24 }}>
              <h2 style={{ fontSize:20,fontWeight:700,marginBottom:16 }}>My Fines</h2>
              {pendFines > 0
                ? <div style={{ background:'rgba(239,68,68,0.04)',border:'1px solid rgba(239,68,68,0.25)',borderRadius:10,padding:'12px 16px',marginBottom:16,fontSize:13 }}>⚠️ You have <strong>₹{pendFines}</strong> in unpaid fines. Pay at the lab admin desk to restore full access.</div>
                : <div style={{ background:'rgba(34,197,94,0.04)',border:'1px solid rgba(34,197,94,0.25)',borderRadius:10,padding:'12px 16px',marginBottom:16,fontSize:13 }}>✅ All fines paid — No outstanding dues.</div>}
              <Panel>
                <PanelHead>💸 All Fines & Penalties</PanelHead>
                <div style={{ padding:14 }}>
                  {fines.length ? fines.map(f=>(
                    <div key={f.id} style={{ background:'var(--card)',border:`1px solid ${f.paid?'rgba(34,197,94,0.15)':'rgba(239,68,68,0.2)'}`,borderRadius:10,padding:'14px 16px',marginBottom:8,display:'flex',alignItems:'center',justifyContent:'space-between',gap:12,opacity:f.paid?0.75:1 }}>
                      <div style={{ flex:1 }}>
                        <div style={{ fontSize:13,fontWeight:600,marginBottom:3 }}>{f.reason}</div>
                        <div style={{ fontSize:11,color:'var(--text2)' }}>{new Date(f.created_at).toLocaleDateString('en-IN')} · {f.pc} · -{f.points} pts</div>
                      </div>
                      <div style={{ textAlign:'right' }}>
                        <div style={{ fontFamily:'var(--mono)',fontWeight:700,color:f.paid?'#22c55e':'#ef4444',fontSize:16 }}>₹{f.amount}</div>
                        <Tag color={f.paid?'green':'red'}>{f.paid?'PAID':'UNPAID'}</Tag>
                      </div>
                    </div>
                  )) : <Empty icon="✅" text="No fines on record. Keep it up!" />}
                </div>
              </Panel>
            </div>
          )}

          {/* ── HISTORY ── */}
          {page === 'history' && (
            <div style={{ padding:24 }}>
              <h2 style={{ fontSize:20,fontWeight:700,marginBottom:22 }}>Session History</h2>
              <Panel>
                <div style={{ overflowX:'auto' }}>
                  <table style={{ width:'100%',borderCollapse:'collapse' }}>
                    <thead><tr style={{ borderBottom:'1px solid var(--border)' }}>
                      {['Date','PC','Time Slot','Purpose','Approved By','Duration','Status'].map(h=><th key={h} style={{ padding:'10px 16px',fontFamily:'var(--mono)',fontSize:9,letterSpacing:1.5,color:'var(--text2)',textTransform:'uppercase',textAlign:'left',fontWeight:400 }}>{h}</th>)}
                    </tr></thead>
                    <tbody>
                      {sessions.map(s=><tr key={s.id} style={{ borderBottom:'1px solid rgba(255,255,255,0.03)' }}>
                        <td style={{ padding:'11px 16px',fontSize:13 }}>{new Date(s.started_at).toLocaleDateString('en-IN')}</td>
                        <td style={{ padding:'11px 16px',fontFamily:'var(--mono)',fontSize:12,color:'var(--text2)' }}>{s.pc}</td>
                        <td style={{ padding:'11px 16px',fontSize:12 }}>{s.slot||'—'}</td>
                        <td style={{ padding:'11px 16px',fontSize:12,color:'var(--text2)' }}>{s.purpose}</td>
                        <td style={{ padding:'11px 16px' }}>{s.approved_by?<Tag color="blue">{s.approved_by}</Tag>:'—'}</td>
                        <td style={{ padding:'11px 16px',fontFamily:'var(--mono)',fontSize:12 }}>{s.duration||'—'}</td>
                        <td style={{ padding:'11px 16px' }}><Tag color={s.status==='Completed'?'green':s.status==='Flagged'?'red':'yellow'}>{s.status?.toUpperCase()}</Tag></td>
                      </tr>)}
                    </tbody>
                  </table>
                  {!sessions.length && <Empty text="No sessions yet" />}
                </div>
              </Panel>
            </div>
          )}

          {/* ── PC STATUS ── */}
          {page === 'pcstatus' && (
            <div style={{ padding:24 }}>
              <h2 style={{ fontSize:20,fontWeight:700,marginBottom:22 }}>PC Availability <span style={{ color:'#22c55e',fontFamily:'var(--mono)',fontSize:14 }}>// Live</span></h2>
              <div style={{ display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:12,marginBottom:16 }}>
                <KPI label="Available" value={pcs.filter(p=>p.status==='available').length} sub="Free to use" color="green" />
                <KPI label="In Use" value={pcs.filter(p=>p.status==='in-use').length} sub="Occupied" color="blue" />
                <KPI label="Unavailable" value={pcs.filter(p=>['flagged','offline','locked'].includes(p.status)).length} sub="Flagged/Offline" color="red" />
              </div>
              <Panel>
                <PanelHead right={<div style={{ display:'flex',gap:12,fontSize:11,color:'var(--text2)' }}><span style={{ color:'#22c55e' }}>● Available</span><span style={{ color:'#3b82f6' }}>● In Use</span><span style={{ color:'#ef4444' }}>● Flagged</span><span style={{ color:'#f59e0b' }}>● Locked</span></div>}>🖥 All 30 Computers</PanelHead>
                <PCMini pcs={pcs} cols={6} />
              </Panel>
            </div>
          )}

          {/* ── RULES ── */}
          {page === 'rules' && (
            <div style={{ padding:24 }}>
              <h2 style={{ fontSize:20,fontWeight:700,marginBottom:16 }}>Lab Rules & Fine Schedule</h2>
              <div style={{ background:'rgba(59,130,246,0.06)',border:'1px solid rgba(59,130,246,0.15)',borderRadius:10,padding:'12px 16px',marginBottom:16,fontSize:13 }}>📢 All fines are in Indian Rupees (₹). Unpaid fines block future pass applications.</div>
              <Panel style={{ marginBottom:16 }}>
                <PanelHead>📋 General Rules</PanelHead>
                <div style={{ padding:18,display:'flex',flexDirection:'column',gap:10 }}>
                  {['No food or drinks allowed inside the computer lab.','Students must sign in before using any computer.','Only academic and educational websites are permitted.','Do not install any software without permission.','Handle all equipment with care. Report damage immediately.','Log out properly before leaving your workstation.','Maintain silence inside the lab at all times.','Mobile phones must be on silent mode.','No gaming, social media or entertainment during session.','Your pass score starts at 100. Violations reduce it and may result in fines.'].map((r,i)=>(
                    <div key={i} style={{ display:'flex',gap:10,fontSize:13 }}>
                      <span style={{ fontFamily:'var(--mono)',fontSize:10,color:'#3b82f6',marginTop:2,flexShrink:0 }}>{String(i+1).padStart(2,'0')}.</span>
                      <span>{r}</span>
                    </div>
                  ))}
                </div>
              </Panel>
              <Panel>
                <PanelHead>💸 Fine Schedule (₹)</PanelHead>
                <div style={{ padding:14 }}>
                  {rules.map(r=>(
                    <div key={r.id} style={{ background:'var(--card)',border:'1px solid var(--border)',borderRadius:10,padding:'14px 16px',display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:8 }}>
                      <div><div style={{ fontSize:13,fontWeight:600,marginBottom:2 }}>{r.name}</div><div style={{ fontSize:11,color:'var(--text2)' }}>{r.description} · <Tag color={r.severity==='minor'?'yellow':r.severity==='major'?'orange':'red'}>{r.severity.toUpperCase()}</Tag></div></div>
                      <div style={{ textAlign:'right' }}><div style={{ fontFamily:'var(--mono)',fontSize:20,fontWeight:700,color:'#ef4444' }}>₹{r.amount}</div><div style={{ fontSize:11,color:'var(--text2)' }}>-{r.points} pts</div></div>
                    </div>
                  ))}
                </div>
              </Panel>
            </div>
          )}

        </div>
      </div>
    </div>
  )
}
