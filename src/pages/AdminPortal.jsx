import React, { useState, useEffect, useCallback, useRef } from 'react'
import { supabase, addLog, fmtSlot, scoreColor, pendingFineTotal, APPROVERS, REVOKE_THRESHOLD, todayStr } from '../lib/supabase'
import { TopBar, Sidebar, Panel, PanelHead, KPI, Tag, Btn, FormGroup, Input, Select, Textarea, Modal, ModalFoot, LogEntry, PCMini, ScoreBar, Spinner, Empty, showToast, ToastProvider, LiveDot } from '../components/UI'

export default function AdminPortal({ session, onLogout }) {
  const [page, setPage]       = useState('dashboard')
  const [students, setStudents] = useState([])
  const [pcs,      setPcs]      = useState([])
  const [apps,     setApps]     = useState([])
  const [fines,    setFines]    = useState([])
  const [rules,    setRules]    = useState([])
  const [logs,     setLogs]     = useState([])
  const [loading,  setLoading]  = useState(true)

  // Modal states
  const [selPC,      setSelPC]      = useState(null)
  const [selStudent, setSelStudent] = useState(null)
  const [showGrant,  setShowGrant]  = useState(false)
  const [showFine,   setShowFine]   = useState(false)
  const [showAddStu, setShowAddStu] = useState(false)
  const [showRule,   setShowRule]   = useState(false)
  const [rejectApp,  setRejectApp]  = useState(null)

  // Filters
  const [appTab,     setAppTab]     = useState('pending')
  const [passTab,    setPassTab]    = useState('all')
  const [fineTab,    setFineTab]    = useState('unpaid')
  const [stuSearch,  setStuSearch]  = useState('')
  const [pcFilter,   setPcFilter]   = useState('all')

  // Form states
  const [grantForm, setGrant] = useState({ studentId:'', pcNum:'', startTime:'', endTime:'', purpose:'', approvedBy: APPROVERS[0] })
  const [fineForm,  setFineF] = useState({ studentId:'', ruleId:'', pc:'', notes:'' })
  const [stuForm,   setStuF]  = useState({ name:'', admNo:'', cls:'8-A', dob:'' })
  const [ruleForm,  setRuleF] = useState({ name:'', description:'', amount:'', points:'', severity:'minor' })
  const [rejectReason, setRejectReason] = useState('')
  const [csvFile,   setCsvFile] = useState(null)
  const [csvPreview, setCsvPreview] = useState(null)
  const fileRef = useRef()

  const CLASSES = ['8-A','8-B','9-A','9-B','10-A','10-B','11-A','11-B','12-A','12-B']

  const refresh = useCallback(async () => {
    const [{ data: sData }, { data: pcData }, { data: aData }, { data: fData }, { data: rData }, { data: lData }] = await Promise.all([
      supabase.from('students').select('*').order('name'),
      supabase.from('computers').select('*').order('pc_num'),
      supabase.from('applications').select('*').order('created_at', { ascending:false }),
      supabase.from('fines').select('*').order('created_at', { ascending:false }),
      supabase.from('fine_rules').select('*').order('amount'),
      supabase.from('activity_logs').select('*').order('created_at', { ascending:false }).limit(100),
    ])
    setStudents(sData || [])
    setPcs(pcData || [])
    setApps(aData || [])
    setFines(fData || [])
    setRules(rData || [])
    setLogs(lData || [])
    setLoading(false)
  }, [])

  useEffect(() => {
    refresh()
    const ch = supabase.channel('admin-rt')
      .on('postgres_changes', { event:'*', schema:'public', table:'computers' },    refresh)
      .on('postgres_changes', { event:'*', schema:'public', table:'students' },     refresh)
      .on('postgres_changes', { event:'*', schema:'public', table:'applications' }, refresh)
      .on('postgres_changes', { event:'*', schema:'public', table:'fines' },        refresh)
      .on('postgres_changes', { event:'*', schema:'public', table:'activity_logs' },refresh)
      .subscribe()
    return () => supabase.removeChannel(ch)
  }, [refresh])

  // ── APPROVE APPLICATION ──
  const approveApp = async (app) => {
    const stu = students.find(s => s.id === app.student_id)
    if (stu && stu.score < REVOKE_THRESHOLD) { showToast(`Cannot approve — ${stu.name}'s pass is revoked`, 'error'); return }
    // Find available PC
    let pcNum = app.pc_pref === 'Any Available' ? pcs.find(p=>p.status==='available')?.pc_num : app.pc_pref
    if (!pcNum) { showToast('No available PC found', 'error'); return }
    await supabase.from('applications').update({ status:'approved' }).eq('id', app.id)
    await supabase.from('students').update({ active:true, pc:pcNum }).eq('id', app.student_id)
    await supabase.from('computers').update({ status:'in-use', student_id:app.student_id }).eq('pc_num', pcNum)
    await supabase.from('sessions').insert({ student_id:app.student_id, pc:pcNum, slot:app.slot, purpose:app.purpose, approved_by:app.approved_by, status:'Active' })
    await addLog('pass', `Application APPROVED — ${stu?.name} → ${pcNum} (${app.slot}) | ${app.approved_by}`)
    showToast(`Approved — ${stu?.name}`, 'success')
    refresh()
  }

  const rejectAppSubmit = async () => {
    if (!rejectApp) return
    const stu = students.find(s => s.id === rejectApp.student_id)
    await supabase.from('applications').update({ status:'rejected', reject_reason:rejectReason }).eq('id', rejectApp.id)
    await addLog('deny', `Application REJECTED — ${stu?.name}: ${rejectReason}`)
    setRejectApp(null); setRejectReason('')
    showToast(`Rejected — ${stu?.name}`, 'error')
    refresh()
  }

  // ── ISSUE FINE ──
  const issueFine = async () => {
    const rule = rules.find(r => r.id === fineForm.ruleId)
    const stu  = students.find(s => s.id === fineForm.studentId)
    if (!rule || !stu) { showToast('Select student and rule', 'error'); return }
    await supabase.from('fines').insert({ student_id:stu.id, rule_id:rule.id, reason:fineForm.notes||rule.name, amount:rule.amount, points:rule.points, pc:fineForm.pc||'Lab', paid:false, issued_by: session?.user?.email })
    const newScore = Math.max(0, stu.score - rule.points)
    await supabase.from('students').update({ score:newScore }).eq('id', stu.id)
    if (newScore < REVOKE_THRESHOLD) {
      await supabase.from('students').update({ active:false, pc:null }).eq('id', stu.id)
      if (stu.pc) await supabase.from('computers').update({ status:'available', student_id:null }).eq('pc_num', stu.pc)
      await addLog('deny', `Pass REVOKED — ${stu.name} (score: ${newScore})`)
    }
    await addLog('fine', `Fine issued — ${stu.name} ₹${rule.amount} (${rule.name})`)
    setShowFine(false); setFineF({ studentId:'', ruleId:'', pc:'', notes:'' })
    showToast(`₹${rule.amount} fine issued to ${stu.name}`, 'error')
    refresh()
  }

  // ── MARK FINE PAID ──
  const markPaid = async (fine) => {
    await supabase.from('fines').update({ paid:true }).eq('id', fine.id)
    const stu = students.find(s => s.id === fine.student_id)
    await addLog('pay', `Fine paid — ${stu?.name} ₹${fine.amount}`)
    showToast('Fine marked as paid', 'success')
    refresh()
  }

  // ── MANUAL GRANT PASS ──
  const grantPass = async () => {
    const stu = students.find(s => s.id === grantForm.studentId)
    if (!stu) { showToast('Select a student', 'error'); return }
    if (stu.score < REVOKE_THRESHOLD) { showToast(`${stu.name}'s pass is revoked`, 'error'); return }
    const slot = fmtSlot(grantForm.startTime, grantForm.endTime)
    await supabase.from('students').update({ active:true, pc:grantForm.pcNum }).eq('id', stu.id)
    await supabase.from('computers').update({ status:'in-use', student_id:stu.id }).eq('pc_num', grantForm.pcNum)
    await supabase.from('sessions').insert({ student_id:stu.id, pc:grantForm.pcNum, slot, purpose:grantForm.purpose||'General use', approved_by:grantForm.approvedBy, status:'Active' })
    await addLog('pass', `Pass manually granted — ${stu.name} → ${grantForm.pcNum} | ${grantForm.approvedBy}`)
    setShowGrant(false); setGrant({ studentId:'', pcNum:'', startTime:'', endTime:'', purpose:'', approvedBy: APPROVERS[0] })
    showToast(`Pass granted to ${stu.name}`, 'success')
    refresh()
  }

  // ── END PC SESSION ──
  const endSession = async (pc) => {
    const stu = students.find(s => s.id === pc.student_id)
    const { data: sess } = await supabase.from('sessions').select('*').eq('student_id', pc.student_id).eq('status','Active').single()
    if (sess) {
      const dur = Math.round((Date.now() - new Date(sess.started_at).getTime()) / 60000)
      await supabase.from('sessions').update({ status:'Completed', duration:`${dur} min`, ended_at: new Date().toISOString() }).eq('id', sess.id)
    }
    await supabase.from('computers').update({ status:'available', student_id:null }).eq('id', pc.id)
    if (stu) await supabase.from('students').update({ pc:null, active:false }).eq('id', stu.id)
    await addLog('info', `Session ended by admin — ${stu?.name||'unknown'} on ${pc.pc_num}`)
    setSelPC(null); showToast('Session ended', 'info'); refresh()
  }

  // ── FLAG/LOCK PC ──
  const toggleFlag = async (pc) => {
    if (pc.status === 'flagged') {
      await supabase.from('computers').update({ status:pc.student_id?'in-use':'available', flag_reason:null }).eq('id', pc.id)
      await addLog('info', `${pc.pc_num} unflagged`); showToast(`${pc.pc_num} unflagged`, 'success')
    } else {
      const reason = window.prompt('Flag reason:') || 'Flagged by admin'
      await supabase.from('computers').update({ status:'flagged', flag_reason:reason }).eq('id', pc.id)
      await addLog('warn', `${pc.pc_num} flagged: ${reason}`); showToast(`${pc.pc_num} flagged`, 'error')
    }
    setSelPC(null); refresh()
  }
  const toggleLock = async (pc) => {
    const locked = !pc.locked
    await supabase.from('computers').update({ locked, status: locked ? 'locked' : (pc.student_id?'in-use':'available') }).eq('id', pc.id)
    await addLog(locked?'warn':'info', `${pc.pc_num} ${locked?'locked':'unlocked'} by admin`)
    setSelPC(null); showToast(`${pc.pc_num} ${locked?'locked':'unlocked'}`, 'info'); refresh()
  }
  const lockAll = async () => {
    await supabase.from('computers').update({ locked:true, status:'locked' }).eq('status','in-use')
    await addLog('sys','Admin locked all active PCs'); showToast('All active PCs locked', 'error'); refresh()
  }
  const unlockAll = async () => {
    await supabase.from('computers').update({ locked:false }).eq('status','locked')
    await supabase.rpc || await supabase.from('computers').update({ status:'available' }).eq('status','locked')
    await addLog('sys','All PCs unlocked'); showToast('All PCs unlocked', 'success'); refresh()
  }

  // ── ADD STUDENT ──
  const addStudent = async () => {
    if (!stuForm.name || !stuForm.admNo || !stuForm.dob) { showToast('Fill all fields', 'error'); return }
    if (students.find(s=>s.adm_no===stuForm.admNo)) { showToast('Admission number already exists', 'error'); return }
    await supabase.from('students').insert({ name:stuForm.name, adm_no:stuForm.admNo, class:stuForm.cls, dob:stuForm.dob, score:100, active:false })
    await addLog('sys', `Student added — ${stuForm.name} (${stuForm.admNo}, ${stuForm.cls})`)
    setShowAddStu(false); setStuF({ name:'', admNo:'', cls:'8-A', dob:'' })
    showToast(`Student "${stuForm.name}" added`, 'success'); refresh()
  }

  // ── ADD FINE RULE ──
  const addRule = async () => {
    if (!ruleForm.name || !ruleForm.amount || !ruleForm.points) { showToast('Fill all fields', 'error'); return }
    await supabase.from('fine_rules').insert({ name:ruleForm.name, description:ruleForm.description, amount:parseInt(ruleForm.amount), points:parseInt(ruleForm.points), severity:ruleForm.severity })
    await addLog('sys', `Fine rule added — "${ruleForm.name}" ₹${ruleForm.amount}`)
    setShowRule(false); setRuleF({ name:'', description:'', amount:'', points:'', severity:'minor' })
    showToast('Fine rule added', 'success'); refresh()
  }
  const deleteRule = async (id) => {
    await supabase.from('fine_rules').delete().eq('id', id)
    showToast('Rule deleted', 'info'); refresh()
  }

  // ── CSV EXPORT ──
  const exportCSV = () => {
    const studentFines = (sid) => fines.filter(f=>f.student_id===sid)
    const headers = ['Name','Admission No','Class','DOB','Pass Score','Total Fines (Rs)','Pending Fines (Rs)','Infractions','Status']
    const rows = students.map(s => {
      const sf = studentFines(s.id)
      return [s.name, s.adm_no, s.class, s.dob, s.score, sf.reduce((a,f)=>a+f.amount,0), pendingFineTotal(sf), sf.length, s.score<REVOKE_THRESHOLD?'Revoked':s.active?'Active':'Inactive']
    })
    const csv = [headers,...rows].map(r=>r.map(v=>`"${String(v).replace(/"/g,'""')}"`).join(',')).join('\n')
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv],{type:'text/csv'})); a.download=`MDIA_Students_${todayStr()}.csv`; a.click()
    addLog('sys',`Student data exported (${students.length} records)`); showToast(`Exported ${students.length} students`,'success')
  }
  const downloadTemplate = () => {
    const csv = `"Name","Admission No","Class","DOB"\n"Abdul Rahman","2025001","10-A","01/01/2008"\n"Fathima Zahra","2025002","9-B","15/03/2009"`
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv],{type:'text/csv'})); a.download='MDIA_Student_Template.csv'; a.click()
  }
  const parseCSVLine = (line) => { const r=[];let c='',q=false; for(const ch of line){if(ch==='"')q=!q;else if(ch===','&&!q){r.push(c);c='';}else c+=ch} r.push(c); return r }
  const handleCSVFile = (e) => {
    const file = e.target.files[0]; if(!file)return
    const reader = new FileReader()
    reader.onload = (ev) => {
      const lines = ev.target.result.trim().split(/\r?\n/)
      const hasHeader = lines[0].toLowerCase().includes('name')
      const data = (hasHeader?lines.slice(1):lines).filter(l=>l.trim()).map(l=>{
        const cols = parseCSVLine(l)
        const [name,adm,cls,dob] = cols.map(c=>c.trim().replace(/^"|"$/g,''))
        const isDup = !!students.find(s=>s.adm_no===adm)
        const valid = !!(name&&adm&&cls) && !isDup
        return { name,adm,cls:cls||'10-A',dob:dob||'01/01/2008',valid,isDup }
      })
      setCsvPreview(data)
    }
    reader.readAsText(file)
    e.target.value=''
  }
  const confirmImport = async () => {
    const valid = csvPreview.filter(r=>r.valid)
    for (const r of valid) {
      await supabase.from('students').insert({ name:r.name, adm_no:r.adm, class:r.cls, dob:r.dob, score:100, active:false })
    }
    await addLog('sys',`Bulk import: ${valid.length} students added via CSV`)
    setCsvPreview(null); showToast(`Imported ${valid.length} students`, 'success'); refresh()
  }

  // ── ADJUST SCORE ──
  const adjustScore = async (stu, delta, reason) => {
    const newScore = Math.max(0, Math.min(100, stu.score + delta))
    await supabase.from('students').update({ score:newScore }).eq('id', stu.id)
    await addLog(delta<0?'warn':'info', `Admin ${delta<0?'deducted':'added'} ${Math.abs(delta)}pts ${delta<0?'from':'to'} ${stu.name} → ${newScore} (${reason})`)
    showToast(`${delta<0?'Deducted':'Added'} ${Math.abs(delta)}pts`, delta<0?'error':'success')
    refresh()
  }

  const pendingApps = apps.filter(a=>a.status==='pending')
  const totalUnpaid = fines.filter(f=>!f.paid).reduce((a,f)=>a+f.amount,0)

  const navItems = [
    { label:'Overview',  links:[{ id:'dashboard',icon:'📊',label:'Dashboard' },{ id:'lab',icon:'🖥',label:'Live Lab' }] },
    { label:'Students',  links:[{ id:'applications',icon:'📝',label:'Applications', badge:pendingApps.length },{ id:'passes',icon:'🎫',label:'Pass Manager' },{ id:'students',icon:'👤',label:'Students' }] },
    { label:'Finance',   links:[{ id:'fines',icon:'💸',label:'Fines (₹)' },{ id:'finerules',icon:'⚙️',label:'Fine Rules' }] },
    { label:'System',    links:[{ id:'logs',icon:'📋',label:'Activity Log' },{ id:'settings',icon:'⚙️',label:'Settings' }] },
  ]

  if (loading) return <div style={{height:'100vh',background:'var(--bg)',display:'flex',alignItems:'center',justifyContent:'center'}}><Spinner /></div>

  return (
    <div style={{ display:'flex',flexDirection:'column',height:'100vh' }}>
      <ToastProvider />
      <TopBar portal="admin" userName={session?.user?.email?.split('@')[0]||'Admin'} onLogout={onLogout}>
        <Btn variant="danger" size="sm" onClick={lockAll}>🔒 Lock All</Btn>
      </TopBar>
      <div style={{ display:'flex',flex:1,overflow:'hidden' }}>
        <Sidebar items={navItems} active={page} onNav={setPage} portal="admin" />
        <div style={{ flex:1,overflowY:'auto',background:'var(--bg)' }}>

          {/* ── DASHBOARD ── */}
          {page === 'dashboard' && (
            <div style={{ padding:24 }}>
              <div style={{ display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:22 }}>
                <h2 style={{ fontSize:20,fontWeight:700 }}>Dashboard <span style={{ color:'#3b82f6',fontFamily:'var(--mono)',fontSize:14 }}>// Real-Time</span></h2>
                <div style={{ display:'flex',gap:8 }}>
                  <Btn variant="ghost" size="sm" onClick={()=>setPage('applications')}>View Applications</Btn>
                  <Btn variant="primary" size="sm" onClick={()=>setShowGrant(true)}>+ Grant Pass</Btn>
                </div>
              </div>
              <div style={{ display:'grid',gridTemplateColumns:'repeat(5,1fr)',gap:12,marginBottom:20 }}>
                <KPI label="Active PCs" value={pcs.filter(p=>p.status==='in-use').length} sub="of 30 total" color="blue" />
                <KPI label="Flagged" value={pcs.filter(p=>p.status==='flagged').length} sub="Needs review" color="red" />
                <KPI label="Pending Apps" value={pendingApps.length} sub="Awaiting review" color="yellow" />
                <KPI label="Avg Score" value={students.length?Math.round(students.reduce((a,s)=>a+s.score,0)/students.length):0} sub="All students" color="green" />
                <KPI label="Unpaid Fines" value={`₹${totalUnpaid}`} sub="Outstanding" color="orange" />
              </div>
              <div style={{ display:'grid',gridTemplateColumns:'1fr 320px',gap:16 }}>
                <div>
                  <Panel>
                    <PanelHead right={<Btn variant="ghost" size="sm" onClick={()=>setPage('lab')}>Full View →</Btn>}><LiveDot color="#3b82f6" /> Live Lab</PanelHead>
                    <PCMini pcs={pcs} cols={10} onClick={pc=>{setSelPC(pc);}} />
                  </Panel>
                  <Panel>
                    <PanelHead><LiveDot color="#3b82f6" /> Activity Feed</PanelHead>
                    <div style={{ maxHeight:200,overflowY:'auto' }}>
                      {logs.slice(0,12).map(l=><LogEntry key={l.id} tag={l.tag} message={l.message} time={l.created_at} />)}
                    </div>
                  </Panel>
                </div>
                <div>
                  <Panel>
                    <PanelHead right={<Tag color="orange">{pendingApps.length} pending</Tag>}>📝 Pending Applications</PanelHead>
                    {pendingApps.slice(0,3).map(app=>{
                      const stu=students.find(s=>s.id===app.student_id)
                      return <div key={app.id} style={{ padding:'12px 16px',borderBottom:'1px solid rgba(255,255,255,0.03)' }}>
                        <div style={{ display:'flex',justifyContent:'space-between',alignItems:'flex-start',gap:8 }}>
                          <div>
                            <div style={{ fontSize:13,fontWeight:600 }}>{app.student_id && stu?.name}</div>
                            <div style={{ fontSize:11,color:'var(--text2)' }}>{app.date} · {app.slot}</div>
                            <div style={{ fontSize:11,color:'var(--text2)',marginTop:2 }}>{app.purpose}</div>
                            {app.approved_by && <Tag color="blue">{app.approved_by}</Tag>}
                          </div>
                          <div style={{ display:'flex',gap:5,flexShrink:0 }}>
                            <Btn variant="green" size="sm" onClick={()=>approveApp(app)}>✓</Btn>
                            <Btn variant="danger" size="sm" onClick={()=>setRejectApp(app)}>✗</Btn>
                          </div>
                        </div>
                      </div>
                    })}
                    {!pendingApps.length && <Empty text="No pending applications" />}
                  </Panel>
                  <Panel>
                    <PanelHead>💸 Recent Fines</PanelHead>
                    {fines.slice(0,4).map(f=>{
                      const stu=students.find(s=>s.id===f.student_id)
                      return <div key={f.id} style={{ padding:'10px 16px',borderBottom:'1px solid rgba(255,255,255,0.03)',display:'flex',alignItems:'center',justifyContent:'space-between',fontSize:12 }}>
                        <div><div style={{ fontWeight:500 }}>{stu?.name}</div><div style={{ color:'var(--text2)',fontSize:11 }}>{f.reason}</div></div>
                        <div style={{ fontFamily:'var(--mono)',fontWeight:700,color:f.paid?'#22c55e':'#ef4444' }}>₹{f.amount}</div>
                      </div>
                    })}
                    {!fines.length && <Empty text="No fines issued" />}
                  </Panel>
                </div>
              </div>
            </div>
          )}

          {/* ── LIVE LAB ── */}
          {page === 'lab' && (
            <div style={{ padding:24 }}>
              <div style={{ display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:22 }}>
                <h2 style={{ fontSize:20,fontWeight:700 }}>Live Lab <span style={{ color:'#3b82f6',fontFamily:'var(--mono)',fontSize:14 }}>// All 30 PCs</span></h2>
                <div style={{ display:'flex',gap:8,alignItems:'center' }}>
                  <Select value={pcFilter} onChange={e=>setPcFilter(e.target.value)} style={{ width:130,padding:'6px 10px',fontSize:12 }}>
                    {['all','available','in-use','flagged','locked','offline'].map(v=><option key={v} value={v}>{v==='all'?'All Status':v.charAt(0).toUpperCase()+v.slice(1)}</option>)}
                  </Select>
                  <Btn variant="warn" size="sm" onClick={lockAll}>🔒 Lock All</Btn>
                  <Btn variant="ghost" size="sm" onClick={unlockAll}>🔓 Unlock All</Btn>
                </div>
              </div>
              <Panel>
                <PanelHead right={<div style={{ display:'flex',gap:12,fontSize:11,color:'var(--text2)' }}><span style={{ color:'#22c55e' }}>● Available</span><span style={{ color:'#3b82f6' }}>● In Use</span><span style={{ color:'#ef4444' }}>● Flagged</span><span style={{ color:'#f59e0b' }}>● Locked</span></div>}><LiveDot color="#3b82f6" /> Computer Lab</PanelHead>
                <div style={{ display:'grid',gridTemplateColumns:'repeat(6,1fr)',gap:10,padding:18 }}>
                  {(pcFilter==='all'?pcs:pcs.filter(p=>p.status===pcFilter)).map(pc=>{
                    const stu=students.find(s=>s.id===pc.student_id)
                    const colors={'available':['rgba(34,197,94,0.2)','#22c55e'],'in-use':['rgba(59,130,246,0.3)','#3b82f6'],'flagged':['rgba(239,68,68,0.4)','#ef4444'],'offline':['var(--border)','var(--muted)'],'locked':['rgba(245,158,11,0.3)','#f59e0b']}
                    const [bc,dc]=colors[pc.status]||colors.available
                    return <div key={pc.id} onClick={()=>setSelPC(pc)} style={{ background:'var(--card)',border:`1px solid ${bc}`,borderRadius:10,padding:'12px 10px',cursor:'pointer',transition:'all 0.2s',textAlign:'center',position:'relative' }} onMouseOver={e=>e.currentTarget.style.transform='translateY(-2px)'} onMouseOut={e=>e.currentTarget.style.transform=''}>
                      <div style={{ position:'absolute',top:8,right:8,width:6,height:6,borderRadius:'50%',background:dc,animation:pc.status==='in-use'?'pulse 1.5s infinite':'' }} />
                      <div style={{ fontSize:20,marginBottom:5 }}>{pc.status==='offline'?'⬛':pc.status==='flagged'?'🔴':pc.status==='locked'?'🔒':'🖥'}</div>
                      <div style={{ fontFamily:'var(--mono)',fontSize:11,fontWeight:600,marginBottom:3 }}>{pc.pc_num}</div>
                      <div style={{ fontSize:10,color:'var(--text2)' }}>{stu?.name?.split(' ')[0]||pc.status.replace('-',' ')}</div>
                    </div>
                  })}
                </div>
              </Panel>
            </div>
          )}

          {/* ── APPLICATIONS ── */}
          {page === 'applications' && (
            <div style={{ padding:24 }}>
              <h2 style={{ fontSize:20,fontWeight:700,marginBottom:16 }}>Pass Applications</h2>
              <div style={{ display:'flex',gap:0,borderBottom:'1px solid var(--border)',marginBottom:0 }}>
                {['pending','approved','rejected','all'].map(t=><div key={t} onClick={()=>setAppTab(t)} style={{ padding:'10px 16px',fontSize:12,fontWeight:500,cursor:'pointer',color:appTab===t?'#3b82f6':'var(--text2)',borderBottom:`2px solid ${appTab===t?'#3b82f6':'transparent'}`,marginBottom:-1,transition:'all 0.15s',textTransform:'capitalize' }}>{t}</div>)}
              </div>
              <div style={{ background:'var(--surface)',border:'1px solid var(--border)',borderRadius:'0 0 12px 12px',overflow:'hidden' }}>
                <div style={{ overflowX:'auto' }}>
                  <table style={{ width:'100%',borderCollapse:'collapse' }}>
                    <thead><tr style={{ borderBottom:'1px solid var(--border)' }}>
                      {['Student','Class','Date','Time Slot','Purpose','Approved By','Score','Status','Actions'].map(h=><th key={h} style={{ padding:'10px 16px',fontFamily:'var(--mono)',fontSize:9,letterSpacing:1.5,color:'var(--text2)',textTransform:'uppercase',textAlign:'left',fontWeight:400 }}>{h}</th>)}
                    </tr></thead>
                    <tbody>
                      {apps.filter(a=>appTab==='all'||a.status===appTab).map(app=>{
                        const stu=students.find(s=>s.id===app.student_id)
                        return <tr key={app.id} style={{ borderBottom:'1px solid rgba(255,255,255,0.03)' }}>
                          <td style={{ padding:'11px 16px',fontWeight:500 }}>{stu?.name||'—'}</td>
                          <td style={{ padding:'11px 16px' }}><Tag color="muted">{stu?.class}</Tag></td>
                          <td style={{ padding:'11px 16px',fontSize:12 }}>{app.date}</td>
                          <td style={{ padding:'11px 16px',fontSize:12,color:'var(--text2)' }}>{app.slot||'—'}</td>
                          <td style={{ padding:'11px 16px',fontSize:12,color:'var(--text2)' }}>{app.purpose}</td>
                          <td style={{ padding:'11px 16px' }}>{app.approved_by?<Tag color="blue">{app.approved_by}</Tag>:'—'}</td>
                          <td style={{ padding:'11px 16px',fontFamily:'var(--mono)',fontSize:13,color:stu?scoreColor(stu.score):'var(--text)' }}>{stu?.score??'—'}</td>
                          <td style={{ padding:'11px 16px' }}><Tag color={app.status==='approved'?'green':app.status==='rejected'?'red':'yellow'}>{app.status.toUpperCase()}</Tag></td>
                          <td style={{ padding:'11px 16px' }}>
                            {app.status==='pending'&&<div style={{ display:'flex',gap:5 }}>
                              <Btn variant="green" size="sm" onClick={()=>approveApp(app)}>✓ Approve</Btn>
                              <Btn variant="danger" size="sm" onClick={()=>setRejectApp(app)}>✗ Reject</Btn>
                            </div>}
                            {app.status!=='pending'&&<span style={{ color:'var(--muted)',fontSize:12 }}>{app.reject_reason||'—'}</span>}
                          </td>
                        </tr>
                      })}
                    </tbody>
                  </table>
                  {!apps.filter(a=>appTab==='all'||a.status===appTab).length && <Empty text={`No ${appTab} applications`} />}
                </div>
              </div>
            </div>
          )}

          {/* ── PASS MANAGER ── */}
          {page === 'passes' && (
            <div style={{ padding:24 }}>
              <div style={{ display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:16 }}>
                <h2 style={{ fontSize:20,fontWeight:700 }}>Pass Manager</h2>
                <Btn variant="primary" size="sm" onClick={()=>setShowGrant(true)}>+ Manual Grant</Btn>
              </div>
              <Panel>
                <div style={{ display:'flex',borderBottom:'1px solid var(--border)' }}>
                  {['all','active','high','risk','revoked'].map(t=><div key={t} onClick={()=>setPassTab(t)} style={{ padding:'10px 16px',fontSize:12,fontWeight:500,cursor:'pointer',color:passTab===t?'#3b82f6':'var(--text2)',borderBottom:`2px solid ${passTab===t?'#3b82f6':'transparent'}`,marginBottom:-1,transition:'all 0.15s',textTransform:'capitalize' }}>{t==='high'?'High Score':t==='risk'?'At Risk':t}</div>)}
                </div>
                <div style={{ overflowX:'auto' }}>
                  <table style={{ width:'100%',borderCollapse:'collapse' }}>
                    <thead><tr style={{ borderBottom:'1px solid var(--border)' }}>
                      {['Student','Class','PC','Pass Score','Fines','Status','Actions'].map(h=><th key={h} style={{ padding:'10px 16px',fontFamily:'var(--mono)',fontSize:9,letterSpacing:1.5,color:'var(--text2)',textTransform:'uppercase',textAlign:'left',fontWeight:400 }}>{h}</th>)}
                    </tr></thead>
                    <tbody>
                      {students.filter(s=>{
                        const sf=fines.filter(f=>f.student_id===s.id)
                        if(passTab==='active')return s.active
                        if(passTab==='high')return s.score>=80
                        if(passTab==='risk')return s.score<50
                        if(passTab==='revoked')return s.score<REVOKE_THRESHOLD
                        return true
                      }).sort((a,b)=>b.score-a.score).map(s=>{
                        const sf=fines.filter(f=>f.student_id===s.id)
                        return <tr key={s.id} style={{ borderBottom:'1px solid rgba(255,255,255,0.03)' }}>
                          <td style={{ padding:'11px 16px',fontWeight:500 }}>{s.name}</td>
                          <td style={{ padding:'11px 16px' }}><Tag color="muted">{s.class}</Tag></td>
                          <td style={{ padding:'11px 16px',fontFamily:'var(--mono)',fontSize:12,color:'var(--text2)' }}>{s.pc||'—'}</td>
                          <td style={{ padding:'11px 16px' }}><ScoreBar score={s.score} /></td>
                          <td style={{ padding:'11px 16px',fontFamily:'var(--mono)',fontSize:12 }}>₹{sf.reduce((a,f)=>a+f.amount,0)}</td>
                          <td style={{ padding:'11px 16px' }}><Tag color={s.score<REVOKE_THRESHOLD?'red':s.active?'green':'muted'}>{s.score<REVOKE_THRESHOLD?'REVOKED':s.active?'ACTIVE':'INACTIVE'}</Tag></td>
                          <td style={{ padding:'11px 16px' }}><div style={{ display:'flex',gap:5 }}>
                            <Btn variant="ghost" size="sm" onClick={()=>setSelStudent(s)}>View</Btn>
                            <Btn variant="danger" size="sm" onClick={()=>{ setFineF(p=>({...p,studentId:s.id})); setShowFine(true) }}>Fine</Btn>
                          </div></td>
                        </tr>
                      })}
                    </tbody>
                  </table>
                </div>
              </Panel>
            </div>
          )}

          {/* ── STUDENTS ── */}
          {page === 'students' && (
            <div style={{ padding:24 }}>
              <div style={{ display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:16 }}>
                <h2 style={{ fontSize:20,fontWeight:700 }}>Students</h2>
                <div style={{ display:'flex',gap:8 }}>
                  <Input placeholder="Search…" value={stuSearch} onChange={e=>setStuSearch(e.target.value)} style={{ width:200 }} />
                  <Btn variant="ghost" size="sm" onClick={exportCSV}>⬇ Export</Btn>
                  <Btn variant="ghost" size="sm" onClick={downloadTemplate}>📄 Template</Btn>
                  <Btn variant="ghost" size="sm" onClick={()=>fileRef.current.click()}>⬆ Import CSV</Btn>
                  <input ref={fileRef} type="file" accept=".csv" style={{ display:'none' }} onChange={handleCSVFile} />
                  <Btn variant="primary" size="sm" onClick={()=>setShowAddStu(true)}>+ Add Student</Btn>
                </div>
              </div>
              <div style={{ overflowX:'auto' }}>
                <table style={{ width:'100%',borderCollapse:'collapse',background:'var(--surface)',border:'1px solid var(--border)',borderRadius:12,overflow:'hidden' }}>
                  <thead><tr style={{ borderBottom:'1px solid var(--border)' }}>
                    {['Student','Adm No','Class','Pass Score','Total Fines','Pending (₹)','Actions'].map(h=><th key={h} style={{ padding:'10px 16px',fontFamily:'var(--mono)',fontSize:9,letterSpacing:1.5,color:'var(--text2)',textTransform:'uppercase',textAlign:'left',fontWeight:400 }}>{h}</th>)}
                  </tr></thead>
                  <tbody>
                    {students.filter(s=>!stuSearch||(s.name.toLowerCase().includes(stuSearch.toLowerCase())||s.adm_no.includes(stuSearch)||s.class.toLowerCase().includes(stuSearch.toLowerCase()))).map(s=>{
                      const sf=fines.filter(f=>f.student_id===s.id)
                      return <tr key={s.id} style={{ borderBottom:'1px solid rgba(255,255,255,0.03)' }}>
                        <td style={{ padding:'11px 16px',fontWeight:500 }}>{s.name}</td>
                        <td style={{ padding:'11px 16px',fontFamily:'var(--mono)',fontSize:12 }}>{s.adm_no}</td>
                        <td style={{ padding:'11px 16px' }}><Tag color="muted">{s.class}</Tag></td>
                        <td style={{ padding:'11px 16px',fontFamily:'var(--mono)',fontSize:13,color:scoreColor(s.score) }}>{s.score}</td>
                        <td style={{ padding:'11px 16px',fontFamily:'var(--mono)',fontSize:12 }}>₹{sf.reduce((a,f)=>a+f.amount,0)}</td>
                        <td style={{ padding:'11px 16px',fontFamily:'var(--mono)',fontSize:13,color:pendingFineTotal(sf)>0?'#ef4444':'#22c55e' }}>₹{pendingFineTotal(sf)}</td>
                        <td style={{ padding:'11px 16px' }}><Btn variant="ghost" size="sm" onClick={()=>setSelStudent(s)}>View</Btn></td>
                      </tr>
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ── FINES ── */}
          {page === 'fines' && (
            <div style={{ padding:24 }}>
              <div style={{ display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:16 }}>
                <h2 style={{ fontSize:20,fontWeight:700 }}>Fine Management <span style={{ color:'#3b82f6',fontFamily:'var(--mono)',fontSize:14 }}>// ₹</span></h2>
                <Btn variant="danger" size="sm" onClick={()=>{ setFineF({ studentId:'', ruleId:'', pc:'', notes:'' }); setShowFine(true) }}>+ Issue Fine</Btn>
              </div>
              <div style={{ display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:12,marginBottom:16 }}>
                <KPI label="Total Issued" value={`₹${fines.reduce((a,f)=>a+f.amount,0)}`} sub={`${fines.length} records`} color="red" />
                <KPI label="Unpaid" value={`₹${totalUnpaid}`} sub={`${fines.filter(f=>!f.paid).length} outstanding`} color="orange" />
                <KPI label="Collected" value={`₹${fines.filter(f=>f.paid).reduce((a,f)=>a+f.amount,0)}`} sub={`${fines.filter(f=>f.paid).length} paid`} color="green" />
              </div>
              <div style={{ display:'flex',gap:0,borderBottom:'1px solid var(--border)',background:'var(--surface)',borderRadius:'12px 12px 0 0',borderTop:'1px solid var(--border)',borderLeft:'1px solid var(--border)',borderRight:'1px solid var(--border)' }}>
                {['unpaid','paid','all'].map(t=><div key={t} onClick={()=>setFineTab(t)} style={{ padding:'10px 16px',fontSize:12,fontWeight:500,cursor:'pointer',color:fineTab===t?'#3b82f6':'var(--text2)',borderBottom:`2px solid ${fineTab===t?'#3b82f6':'transparent'}`,marginBottom:-1,transition:'all 0.15s',textTransform:'capitalize' }}>{t}</div>)}
              </div>
              <div style={{ background:'var(--surface)',border:'1px solid var(--border)',borderTop:'none',borderRadius:'0 0 12px 12px',overflow:'hidden' }}>
                <table style={{ width:'100%',borderCollapse:'collapse' }}>
                  <thead><tr style={{ borderBottom:'1px solid var(--border)' }}>
                    {['Student','Rule','Reason','Amount','Date','Status','Actions'].map(h=><th key={h} style={{ padding:'10px 16px',fontFamily:'var(--mono)',fontSize:9,letterSpacing:1.5,color:'var(--text2)',textTransform:'uppercase',textAlign:'left',fontWeight:400 }}>{h}</th>)}
                  </tr></thead>
                  <tbody>
                    {fines.filter(f=>fineTab==='all'||(fineTab==='unpaid'?!f.paid:f.paid)).map(f=>{
                      const stu=students.find(s=>s.id===f.student_id)
                      const rule=rules.find(r=>r.id===f.rule_id)
                      return <tr key={f.id} style={{ borderBottom:'1px solid rgba(255,255,255,0.03)' }}>
                        <td style={{ padding:'11px 16px' }}><div style={{ fontWeight:500 }}>{stu?.name}</div><div style={{ fontSize:11,color:'var(--text2)' }}>{stu?.class}</div></td>
                        <td style={{ padding:'11px 16px' }}>{rule?<Tag color={rule.severity==='minor'?'yellow':rule.severity==='major'?'orange':'red'}>{rule.severity.toUpperCase()}</Tag>:'—'}</td>
                        <td style={{ padding:'11px 16px',fontSize:12,color:'var(--text2)' }}>{f.reason}</td>
                        <td style={{ padding:'11px 16px',fontFamily:'var(--mono)',fontWeight:700,color:f.paid?'#22c55e':'#ef4444' }}>₹{f.amount}</td>
                        <td style={{ padding:'11px 16px',fontSize:12,color:'var(--text2)' }}>{new Date(f.created_at).toLocaleDateString('en-IN')}</td>
                        <td style={{ padding:'11px 16px' }}><Tag color={f.paid?'green':'red'}>{f.paid?'PAID':'UNPAID'}</Tag></td>
                        <td style={{ padding:'11px 16px' }}>{!f.paid&&<Btn variant="green" size="sm" onClick={()=>markPaid(f)}>Mark Paid</Btn>}{f.paid&&<span style={{ color:'#22c55e',fontSize:12 }}>✓ Cleared</span>}</td>
                      </tr>
                    })}
                  </tbody>
                </table>
                {!fines.filter(f=>fineTab==='all'||(fineTab==='unpaid'?!f.paid:f.paid)).length && <Empty text="No fines found" />}
              </div>
            </div>
          )}

          {/* ── FINE RULES ── */}
          {page === 'finerules' && (
            <div style={{ padding:24 }}>
              <div style={{ display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:16 }}>
                <h2 style={{ fontSize:20,fontWeight:700 }}>Fine Rules <span style={{ color:'#3b82f6',fontFamily:'var(--mono)',fontSize:14 }}>// ₹ Penalties</span></h2>
                <Btn variant="primary" size="sm" onClick={()=>setShowRule(true)}>+ Add Rule</Btn>
              </div>
              <div style={{ background:'rgba(59,130,246,0.06)',border:'1px solid rgba(59,130,246,0.15)',borderRadius:10,padding:'12px 16px',marginBottom:16,fontSize:13 }}>⚙️ These rules define fine amounts (₹) and point deductions for each violation type.</div>
              {rules.map(r=>(
                <div key={r.id} style={{ background:'var(--surface)',border:'1px solid var(--border)',borderRadius:10,padding:'14px 16px',display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:8 }}>
                  <div><div style={{ fontSize:13,fontWeight:600,marginBottom:2 }}>{r.name}</div><div style={{ fontSize:11,color:'var(--text2)' }}>{r.description} · <Tag color={r.severity==='minor'?'yellow':r.severity==='major'?'orange':'red'}>{r.severity.toUpperCase()}</Tag></div></div>
                  <div style={{ display:'flex',alignItems:'center',gap:16 }}>
                    <div style={{ textAlign:'right' }}><div style={{ fontFamily:'var(--mono)',fontSize:20,fontWeight:700,color:'#ef4444' }}>₹{r.amount}</div><div style={{ fontSize:11,color:'var(--text2)' }}>-{r.points} pts</div></div>
                    <Btn variant="danger" size="sm" onClick={()=>deleteRule(r.id)}>Delete</Btn>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* ── LOGS ── */}
          {page === 'logs' && (
            <div style={{ padding:24 }}>
              <div style={{ display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:16 }}>
                <h2 style={{ fontSize:20,fontWeight:700 }}>Activity Log</h2>
                <span style={{ fontFamily:'var(--mono)',fontSize:11,color:'var(--text2)' }}>{logs.length} events</span>
              </div>
              <Panel>
                <PanelHead><LiveDot color="#3b82f6" /> System Events</PanelHead>
                <div style={{ maxHeight:600,overflowY:'auto' }}>
                  {logs.map(l=><LogEntry key={l.id} tag={l.tag} message={l.message} time={l.created_at} />)}
                </div>
              </Panel>
            </div>
          )}

          {/* ── SETTINGS ── */}
          {page === 'settings' && (
            <div style={{ padding:24 }}>
              <h2 style={{ fontSize:20,fontWeight:700,marginBottom:22 }}>Settings</h2>
              <div style={{ display:'grid',gridTemplateColumns:'1fr 1fr',gap:16,maxWidth:800 }}>
                <Panel>
                  <PanelHead>🎫 Pass Score Rules</PanelHead>
                  <div style={{ padding:18 }}>
                    <div style={{ fontSize:13,color:'var(--text2)',marginBottom:12 }}>These settings are defined in your fine rules. Adjust them in the Fine Rules section. The revoke threshold is currently <strong style={{ color:'var(--text)' }}>{REVOKE_THRESHOLD} points</strong>.</div>
                    <Btn variant="ghost" onClick={()=>setPage('finerules')}>→ Go to Fine Rules</Btn>
                  </div>
                </Panel>
                <Panel>
                  <PanelHead>🏫 Academy Info</PanelHead>
                  <div style={{ padding:18,fontSize:13 }}>
                    <div style={{ marginBottom:10 }}><span style={{ color:'var(--text2)' }}>Name: </span>Malik Deenar Islamic Academy</div>
                    <div style={{ marginBottom:10 }}><span style={{ color:'var(--text2)' }}>Approvers: </span>{APPROVERS.join(', ')}</div>
                    <div style={{ marginBottom:10 }}><span style={{ color:'var(--text2)' }}>Admin: </span>{session?.user?.email}</div>
                    <div style={{ fontSize:11,color:'var(--muted)',marginTop:16,fontFamily:'var(--mono)' }}>To change approvers or admin settings, update the code constants in src/lib/supabase.js</div>
                  </div>
                </Panel>
              </div>
            </div>
          )}

        </div>
      </div>

      {/* ── PC DETAIL MODAL ── */}
      <Modal open={!!selPC} onClose={()=>setSelPC(null)} title={`🖥 ${selPC?.pc_num}`}>
        {selPC && (<>
          <div style={{ display:'grid',gridTemplateColumns:'1fr 1fr',gap:10,marginBottom:16 }}>
            {[['Status',selPC.status?.replace('-',' ').toUpperCase(),selPC.status==='available'?'#22c55e':selPC.status==='in-use'?'#3b82f6':selPC.status==='flagged'?'#ef4444':'#f59e0b'],['IP Address',selPC.ip_address,null],['Current User',students.find(s=>s.id===selPC.student_id)?.name||'None',null],['OS','Windows 11',null]].map(([l,v,c])=>(
              <div key={l} style={{ background:'var(--card)',border:'1px solid var(--border)',borderRadius:8,padding:'12px 14px' }}>
                <div style={{ fontSize:10,color:'var(--text2)',fontFamily:'var(--mono)',textTransform:'uppercase',marginBottom:4 }}>{l}</div>
                <div style={{ fontWeight:600,color:c||'var(--text)' }}>{v}</div>
              </div>
            ))}
            {selPC.flag_reason && <div style={{ gridColumn:'1/-1',background:'var(--card)',border:'1px solid rgba(239,68,68,0.3)',borderRadius:8,padding:'12px 14px' }}>
              <div style={{ fontSize:10,color:'#ef4444',fontFamily:'var(--mono)',textTransform:'uppercase',marginBottom:4 }}>Flag Reason</div>
              <div>{selPC.flag_reason}</div>
            </div>}
          </div>
          <div style={{ display:'flex',gap:8,flexWrap:'wrap' }}>
            <Btn variant={selPC.status==='flagged'?'ghost':'danger'} size="sm" onClick={()=>toggleFlag(selPC)}>{selPC.status==='flagged'?'✓ Unflag':'🚩 Flag'}</Btn>
            <Btn variant={selPC.locked?'ghost':'warn'} size="sm" onClick={()=>toggleLock(selPC)}>{selPC.locked?'🔓 Unlock':'🔒 Lock'}</Btn>
            {selPC.status==='in-use'&&<Btn variant="ghost" size="sm" onClick={()=>endSession(selPC)}>⏹ End Session</Btn>}
          </div>
        </>)}
        <ModalFoot><Btn variant="ghost" onClick={()=>setSelPC(null)}>Close</Btn></ModalFoot>
      </Modal>

      {/* ── STUDENT DETAIL MODAL ── */}
      <Modal open={!!selStudent} onClose={()=>setSelStudent(null)} title={`👤 ${selStudent?.name}`} size="lg">
        {selStudent && (() => {
          const sf = fines.filter(f=>f.student_id===selStudent.id)
          const sc = scoreColor(selStudent.score)
          return (<>
            <div style={{ display:'grid',gridTemplateColumns:'1fr 1fr',gap:16 }}>
              <div>
                <div style={{ background:'var(--card)',border:'1px solid var(--border)',borderRadius:12,padding:20,textAlign:'center',marginBottom:12 }}>
                  <div style={{ width:56,height:56,borderRadius:'50%',background:'linear-gradient(135deg,#1d4ed8,#7c3aed)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:20,fontWeight:700,margin:'0 auto 10px' }}>{selStudent.name.split(' ').map(w=>w[0]).join('')}</div>
                  <div style={{ fontSize:17,fontWeight:700 }}>{selStudent.name}</div>
                  <div style={{ fontSize:12,color:'var(--text2)',marginBottom:14 }}>{selStudent.adm_no} · {selStudent.class}</div>
                  <div style={{ fontFamily:'var(--mono)',fontSize:9,color:'var(--text2)',letterSpacing:1,textTransform:'uppercase',marginBottom:4 }}>Pass Score</div>
                  <div style={{ fontFamily:'var(--mono)',fontSize:40,fontWeight:700,color:sc }}>{selStudent.score}</div>
                  <div style={{ height:6,background:'var(--border)',borderRadius:3,margin:'10px 0',overflow:'hidden' }}><div style={{ height:'100%',width:`${selStudent.score}%`,background:sc,borderRadius:3 }} /></div>
                  <div style={{ fontFamily:'var(--mono)',fontSize:10,color:'var(--text2)' }}>{selStudent.score<REVOKE_THRESHOLD?'⛔ Revoked':selStudent.active?'✅ Active':'⚫ Inactive'}</div>
                </div>
                <div style={{ display:'grid',gridTemplateColumns:'1fr 1fr',gap:8,marginBottom:8 }}>
                  <Btn variant="danger" size="sm" onClick={async()=>{ const p=parseInt(window.prompt(`Deduct from ${selStudent.name}:`)||0); if(p>0){await adjustScore(selStudent,-p,'manual deduction');setSelStudent(s=>({...s,score:Math.max(0,s.score-p)}))}}}>− Deduct Pts</Btn>
                  <Btn variant="ghost" size="sm" onClick={async()=>{ const p=parseInt(window.prompt(`Add to ${selStudent.name}:`)||0); if(p>0){await adjustScore(selStudent,p,'manual addition');setSelStudent(s=>({...s,score:Math.min(100,s.score+p)}))}}}>+ Add Pts</Btn>
                </div>
                <Btn variant="warn" size="sm" style={{ width:'100%' }} onClick={()=>{ setFineF(p=>({...p,studentId:selStudent.id})); setSelStudent(null); setShowFine(true) }}>💸 Issue Fine</Btn>
              </div>
              <div>
                <div style={{ fontFamily:'var(--mono)',fontSize:10,color:'var(--text2)',letterSpacing:1,textTransform:'uppercase',marginBottom:8 }}>Fines & Infractions</div>
                <div style={{ maxHeight:300,overflowY:'auto' }}>
                  {sf.length ? sf.map(f=>(
                    <div key={f.id} style={{ background:'var(--card)',border:`1px solid ${f.paid?'rgba(34,197,94,0.15)':'rgba(239,68,68,0.2)'}`,borderRadius:10,padding:'12px 14px',marginBottom:6,display:'flex',alignItems:'center',justifyContent:'space-between',gap:8 }}>
                      <div><div style={{ fontSize:12,fontWeight:600 }}>{f.reason}</div><div style={{ fontSize:10,color:'var(--text2)' }}>{new Date(f.created_at).toLocaleDateString('en-IN')} · -{f.points}pts</div></div>
                      <div style={{ textAlign:'right' }}>
                        <div style={{ fontFamily:'var(--mono)',fontWeight:700,color:f.paid?'#22c55e':'#ef4444' }}>₹{f.amount}</div>
                        {!f.paid&&<Btn variant="green" size="sm" style={{ marginTop:4,fontSize:10,padding:'3px 8px' }} onClick={()=>markPaid(f)}>Mark Paid</Btn>}
                        {f.paid&&<Tag color="green">PAID</Tag>}
                      </div>
                    </div>
                  )) : <Empty icon="✅" text="No fines on record" />}
                </div>
              </div>
            </div>
          </>)
        })()}
        <ModalFoot><Btn variant="ghost" onClick={()=>setSelStudent(null)}>Close</Btn></ModalFoot>
      </Modal>

      {/* ── GRANT PASS MODAL ── */}
      <Modal open={showGrant} onClose={()=>setShowGrant(false)} title="🎫 Manual Grant Pass">
        <FormGroup label="Student"><Select value={grantForm.studentId} onChange={e=>setGrant(p=>({...p,studentId:e.target.value}))}><option value="">— Select Student —</option>{students.map(s=><option key={s.id} value={s.id}>{s.name} ({s.class}) — {s.score}pts</option>)}</Select></FormGroup>
        <div style={{ display:'grid',gridTemplateColumns:'1fr 1fr',gap:12 }}>
          <FormGroup label="PC"><Select value={grantForm.pcNum} onChange={e=>setGrant(p=>({...p,pcNum:e.target.value}))}><option value="">— Select PC —</option>{pcs.filter(p=>p.status==='available').map(p=><option key={p.id}>{p.pc_num}</option>)}</Select></FormGroup>
          <FormGroup label="Approved By"><Select value={grantForm.approvedBy} onChange={e=>setGrant(p=>({...p,approvedBy:e.target.value}))}>{APPROVERS.map(a=><option key={a}>{a}</option>)}</Select></FormGroup>
          <FormGroup label="Start Time"><Input type="time" value={grantForm.startTime} onChange={e=>setGrant(p=>({...p,startTime:e.target.value}))} /></FormGroup>
          <FormGroup label="End Time"><Input type="time" value={grantForm.endTime} onChange={e=>setGrant(p=>({...p,endTime:e.target.value}))} /></FormGroup>
        </div>
        <FormGroup label="Purpose"><Input placeholder="Reason for pass" value={grantForm.purpose} onChange={e=>setGrant(p=>({...p,purpose:e.target.value}))} /></FormGroup>
        <ModalFoot><Btn variant="ghost" onClick={()=>setShowGrant(false)}>Cancel</Btn><Btn variant="primary" onClick={grantPass}>Grant Pass</Btn></ModalFoot>
      </Modal>

      {/* ── ISSUE FINE MODAL ── */}
      <Modal open={showFine} onClose={()=>setShowFine(false)} title="💸 Issue Fine">
        <FormGroup label="Student"><Select value={fineForm.studentId} onChange={e=>setFineF(p=>({...p,studentId:e.target.value}))}><option value="">— Select Student —</option>{students.map(s=><option key={s.id} value={s.id}>{s.name} ({s.class}) — Score: {s.score}</option>)}</Select></FormGroup>
        <FormGroup label="Fine Rule"><Select value={fineForm.ruleId} onChange={e=>setFineF(p=>({...p,ruleId:e.target.value}))}><option value="">— Select Rule —</option>{rules.map(r=><option key={r.id} value={r.id}>{r.name} — ₹{r.amount} / -{r.points}pts</option>)}</Select></FormGroup>
        {fineForm.ruleId && (() => { const r=rules.find(x=>x.id===fineForm.ruleId); return r&&<div style={{ background:'var(--card)',border:'1px solid var(--border)',borderRadius:10,padding:'14px 16px',marginBottom:14,display:'flex',justifyContent:'space-between',alignItems:'center' }}><div><div style={{ fontSize:13,fontWeight:600 }}>{r.name}</div><div style={{ fontSize:11,color:'var(--text2)' }}>{r.description}</div></div><div style={{ textAlign:'right' }}><div style={{ fontFamily:'var(--mono)',fontSize:22,fontWeight:700,color:'#ef4444' }}>₹{r.amount}</div><div style={{ fontSize:11,color:'var(--text2)' }}>-{r.points} pts</div></div></div> })()}
        <div style={{ display:'grid',gridTemplateColumns:'1fr 1fr',gap:12 }}>
          <FormGroup label="PC / Location"><Input placeholder="e.g. PC-07" value={fineForm.pc} onChange={e=>setFineF(p=>({...p,pc:e.target.value}))} /></FormGroup>
          <FormGroup label="Notes (Optional)"><Input placeholder="Additional details" value={fineForm.notes} onChange={e=>setFineF(p=>({...p,notes:e.target.value}))} /></FormGroup>
        </div>
        <ModalFoot><Btn variant="ghost" onClick={()=>setShowFine(false)}>Cancel</Btn><Btn variant="danger" onClick={issueFine}>Issue Fine</Btn></ModalFoot>
      </Modal>

      {/* ── ADD STUDENT MODAL ── */}
      <Modal open={showAddStu} onClose={()=>setShowAddStu(false)} title="👤 Add Student">
        <div style={{ display:'grid',gridTemplateColumns:'1fr 1fr',gap:12 }}>
          <FormGroup label="Full Name"><Input placeholder="Full Name" value={stuForm.name} onChange={e=>setStuF(p=>({...p,name:e.target.value}))} /></FormGroup>
          <FormGroup label="Admission No."><Input placeholder="2025XXX" value={stuForm.admNo} onChange={e=>setStuF(p=>({...p,admNo:e.target.value}))} /></FormGroup>
          <FormGroup label="Class"><Select value={stuForm.cls} onChange={e=>setStuF(p=>({...p,cls:e.target.value}))}>{CLASSES.map(c=><option key={c}>{c}</option>)}</Select></FormGroup>
          <FormGroup label="Date of Birth"><Input placeholder="DD/MM/YYYY" value={stuForm.dob} onChange={e=>setStuF(p=>({...p,dob:e.target.value}))} /></FormGroup>
        </div>
        <ModalFoot><Btn variant="ghost" onClick={()=>setShowAddStu(false)}>Cancel</Btn><Btn variant="primary" onClick={addStudent}>Add Student</Btn></ModalFoot>
      </Modal>

      {/* ── ADD RULE MODAL ── */}
      <Modal open={showRule} onClose={()=>setShowRule(false)} title="⚙️ Add Fine Rule">
        <FormGroup label="Rule Name"><Input placeholder="e.g. Gaming During Session" value={ruleForm.name} onChange={e=>setRuleF(p=>({...p,name:e.target.value}))} /></FormGroup>
        <FormGroup label="Description"><Input placeholder="Brief description" value={ruleForm.description} onChange={e=>setRuleF(p=>({...p,description:e.target.value}))} /></FormGroup>
        <div style={{ display:'grid',gridTemplateColumns:'1fr 1fr 1fr',gap:12 }}>
          <FormGroup label="Fine Amount (₹)"><Input type="number" placeholder="100" value={ruleForm.amount} onChange={e=>setRuleF(p=>({...p,amount:e.target.value}))} /></FormGroup>
          <FormGroup label="Points Deducted"><Input type="number" placeholder="10" value={ruleForm.points} onChange={e=>setRuleF(p=>({...p,points:e.target.value}))} /></FormGroup>
          <FormGroup label="Severity"><Select value={ruleForm.severity} onChange={e=>setRuleF(p=>({...p,severity:e.target.value}))}><option value="minor">Minor</option><option value="major">Major</option><option value="critical">Critical</option></Select></FormGroup>
        </div>
        <ModalFoot><Btn variant="ghost" onClick={()=>setShowRule(false)}>Cancel</Btn><Btn variant="primary" onClick={addRule}>Add Rule</Btn></ModalFoot>
      </Modal>

      {/* ── REJECT APP MODAL ── */}
      <Modal open={!!rejectApp} onClose={()=>setRejectApp(null)} title="❌ Reject Application">
        <FormGroup label="Reason for Rejection"><Textarea placeholder="Explain why this application is being rejected..." value={rejectReason} onChange={e=>setRejectReason(e.target.value)} /></FormGroup>
        <ModalFoot><Btn variant="ghost" onClick={()=>setRejectApp(null)}>Cancel</Btn><Btn variant="danger" onClick={rejectAppSubmit}>Reject</Btn></ModalFoot>
      </Modal>

      {/* ── CSV PREVIEW MODAL ── */}
      <Modal open={!!csvPreview} onClose={()=>setCsvPreview(null)} title="⬆ Import Students — Preview" size="xl">
        {csvPreview && (<>
          <div style={{ display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:10,marginBottom:14 }}>
            {[['Total',csvPreview.length,'blue'],['Ready',csvPreview.filter(r=>r.valid).length,'green'],['Duplicates',csvPreview.filter(r=>r.isDup).length,'orange'],['Invalid',csvPreview.filter(r=>!r.valid&&!r.isDup).length,'yellow']].map(([l,v,c])=>(
              <div key={l} style={{ background:'var(--card)',border:'1px solid var(--border)',borderRadius:8,padding:'12px',textAlign:'center' }}>
                <div style={{ fontFamily:'var(--mono)',fontSize:20,fontWeight:700,color:{blue:'#3b82f6',green:'#22c55e',orange:'#f97316',yellow:'#f59e0b'}[c] }}>{v}</div>
                <div style={{ fontSize:11,color:'var(--text2)' }}>{l}</div>
              </div>
            ))}
          </div>
          <div style={{ maxHeight:300,overflowY:'auto',marginBottom:14 }}>
            <table style={{ width:'100%',borderCollapse:'collapse' }}>
              <thead><tr style={{ borderBottom:'1px solid var(--border)' }}>{['Name','Adm No','Class','DOB','Status'].map(h=><th key={h} style={{ padding:'8px 12px',fontFamily:'var(--mono)',fontSize:10,color:'var(--text2)',textAlign:'left' }}>{h}</th>)}</tr></thead>
              <tbody>{csvPreview.map((r,i)=><tr key={i} style={{ borderBottom:'1px solid rgba(255,255,255,0.03)' }}>
                <td style={{ padding:'8px 12px',fontSize:13 }}>{r.name||'—'}</td>
                <td style={{ padding:'8px 12px',fontFamily:'var(--mono)',fontSize:12 }}>{r.adm||'—'}</td>
                <td style={{ padding:'8px 12px' }}><Tag color="muted">{r.cls||'—'}</Tag></td>
                <td style={{ padding:'8px 12px',fontSize:12,color:'var(--text2)' }}>{r.dob}</td>
                <td style={{ padding:'8px 12px',fontSize:12,fontWeight:600,color:r.valid?'#22c55e':r.isDup?'#f97316':'#f59e0b' }}>{r.valid?'✓ Ready':r.isDup?'⚠ Duplicate':'⚠ Invalid'}</td>
              </tr>)}</tbody>
            </table>
          </div>
          <ModalFoot>
            <Btn variant="ghost" onClick={()=>setCsvPreview(null)}>Cancel</Btn>
            <Btn variant="primary" onClick={confirmImport} disabled={!csvPreview.filter(r=>r.valid).length}>Import {csvPreview.filter(r=>r.valid).length} Students</Btn>
          </ModalFoot>
        </>)}
      </Modal>

    </div>
  )
}
