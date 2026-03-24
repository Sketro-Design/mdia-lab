import React, { useState, useEffect } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { supabase } from './lib/supabase'
import PortalSelect   from './pages/PortalSelect'
import StudentLogin   from './pages/StudentLogin'
import StudentPortal  from './pages/StudentPortal'
import AdminLogin     from './pages/AdminLogin'
import AdminPortal    from './pages/AdminPortal'

export default function App() {
  const [adminSession, setAdminSession] = useState(null)
  const [studentUser, setStudentUser]   = useState(null) // { id, name, adm_no, ... }
  const [loading, setLoading]           = useState(true)

  useEffect(() => {
    // Check existing Supabase auth session (admin)
    supabase.auth.getSession().then(({ data: { session } }) => {
      setAdminSession(session)
      setLoading(false)
    })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_e, session) => {
      setAdminSession(session)
    })
    // Restore student session from sessionStorage
    const saved = sessionStorage.getItem('mdia_student')
    if (saved) setStudentUser(JSON.parse(saved))
    return () => subscription.unsubscribe()
  }, [])

  const handleStudentLogin = (student) => {
    setStudentUser(student)
    sessionStorage.setItem('mdia_student', JSON.stringify(student))
  }
  const handleStudentLogout = () => {
    setStudentUser(null)
    sessionStorage.removeItem('mdia_student')
  }
  const handleAdminLogout = () => {
    supabase.auth.signOut()
  }

  if (loading) return (
    <div style={{ display:'flex',alignItems:'center',justifyContent:'center',height:'100vh',background:'var(--bg)' }}>
      <div style={{ fontFamily:'var(--mono)',color:'var(--accent)',fontSize:13 }}>Loading MDIA Lab…</div>
    </div>
  )

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<PortalSelect />} />
        <Route path="/student/login" element={
          studentUser
            ? <Navigate to="/student" replace />
            : <StudentLogin onLogin={handleStudentLogin} />
        } />
        <Route path="/student/*" element={
          studentUser
            ? <StudentPortal student={studentUser} setStudent={setStudentUser} onLogout={handleStudentLogout} />
            : <Navigate to="/student/login" replace />
        } />
        <Route path="/admin/login" element={
          adminSession
            ? <Navigate to="/admin" replace />
            : <AdminLogin />
        } />
        <Route path="/admin/*" element={
          adminSession
            ? <AdminPortal session={adminSession} onLogout={handleAdminLogout} />
            : <Navigate to="/admin/login" replace />
        } />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
