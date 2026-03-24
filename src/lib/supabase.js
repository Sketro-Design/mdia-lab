import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.REACT_APP_SUPABASE_URL
const supabaseAnonKey = process.env.REACT_APP_SUPABASE_ANON_KEY

export const supabase = createClient(supabaseUrl, supabaseAnonKey)

// ── helpers ──────────────────────────────────────────────

export async function addLog(tag, message) {
  await supabase.from('activity_logs').insert({ tag, message })
}

export function fmtSlot(start, end) {
  if (!start || !end) return '—'
  const fmt = t => {
    const [h, m] = t.split(':')
    const hr = parseInt(h)
    return `${hr % 12 || 12}:${m} ${hr >= 12 ? 'PM' : 'AM'}`
  }
  return `${fmt(start)} – ${fmt(end)}`
}

export function fmtDuration(secs) {
  if (!secs) return '—'
  const h = Math.floor(secs / 3600), m = Math.floor((secs % 3600) / 60)
  return h > 0 ? `${h}h ${m}m` : `${m} min`
}

export function todayStr() {
  return new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

export function scoreColor(n) {
  return n >= 80 ? '#22c55e' : n >= 50 ? '#f59e0b' : '#ef4444'
}

export function pendingFineTotal(fines = []) {
  return fines.filter(f => !f.paid).reduce((a, f) => a + f.amount, 0)
}

export const APPROVERS = ['Abdul Bari Hudawi', 'Ibrahim Hudawi', 'Shameem Hudawi']
export const PURPOSES  = ['Project work / Assignment','Exam preparation','Internet research','Coding / Programming','Digital Art / Design','Presentation preparation','Other']
export const REVOKE_THRESHOLD = 30
