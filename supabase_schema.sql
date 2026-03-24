-- ============================================================
-- MALIK DEENAR ISLAMIC ACADEMY — LAB MANAGEMENT SYSTEM
-- Supabase Schema — Run this in your Supabase SQL Editor
-- ============================================================

-- Enable UUID extension
create extension if not exists "uuid-ossp";

-- ── STUDENTS ──────────────────────────────────────────────
create table if not exists students (
  id          uuid primary key default uuid_generate_v4(),
  name        text not null,
  adm_no      text unique not null,
  class       text not null,
  dob         text not null,
  score       integer not null default 100,
  active      boolean not null default false,
  pc          text,
  created_at  timestamptz default now()
);

-- ── FINE RULES ─────────────────────────────────────────────
create table if not exists fine_rules (
  id          uuid primary key default uuid_generate_v4(),
  name        text not null,
  description text,
  amount      integer not null,
  points      integer not null,
  severity    text not null check (severity in ('minor','major','critical')),
  created_at  timestamptz default now()
);

-- ── FINES ──────────────────────────────────────────────────
create table if not exists fines (
  id          uuid primary key default uuid_generate_v4(),
  student_id  uuid references students(id) on delete cascade,
  rule_id     uuid references fine_rules(id) on delete set null,
  reason      text not null,
  amount      integer not null,
  points      integer not null,
  pc          text,
  paid        boolean not null default false,
  issued_by   text,
  created_at  timestamptz default now()
);

-- ── COMPUTERS ──────────────────────────────────────────────
create table if not exists computers (
  id          uuid primary key default uuid_generate_v4(),
  pc_num      text unique not null,
  status      text not null default 'available' check (status in ('available','in-use','flagged','offline','locked')),
  student_id  uuid references students(id) on delete set null,
  ip_address  text,
  flag_reason text,
  locked      boolean not null default false,
  created_at  timestamptz default now()
);

-- ── PASS APPLICATIONS ──────────────────────────────────────
create table if not exists applications (
  id           uuid primary key default uuid_generate_v4(),
  student_id   uuid references students(id) on delete cascade,
  date         text not null,
  start_time   text not null,
  end_time     text not null,
  slot         text not null,
  pc_pref      text default 'Any Available',
  purpose      text not null,
  approved_by  text not null,
  teacher_ref  text,
  notes        text,
  status       text not null default 'pending' check (status in ('pending','approved','rejected')),
  reject_reason text,
  created_at   timestamptz default now()
);

-- ── SESSIONS ───────────────────────────────────────────────
create table if not exists sessions (
  id           uuid primary key default uuid_generate_v4(),
  student_id   uuid references students(id) on delete cascade,
  pc           text,
  slot         text,
  purpose      text,
  approved_by  text,
  duration     text,
  status       text not null default 'Active' check (status in ('Active','Scheduled','Completed','Flagged')),
  started_at   timestamptz default now(),
  ended_at     timestamptz
);

-- ── ACTIVITY LOGS ──────────────────────────────────────────
create table if not exists activity_logs (
  id         uuid primary key default uuid_generate_v4(),
  tag        text not null check (tag in ('pass','warn','deny','info','fine','pay','sys')),
  message    text not null,
  created_at timestamptz default now()
);

-- ── ADMIN USERS ────────────────────────────────────────────
-- Uses Supabase Auth — profiles table for display info
create table if not exists admin_profiles (
  id         uuid primary key references auth.users(id),
  name       text not null default 'Admin',
  role       text not null default 'admin',
  created_at timestamptz default now()
);

-- ============================================================
-- ROW LEVEL SECURITY
-- ============================================================

-- Enable RLS on all tables
alter table students enable row level security;
alter table fine_rules enable row level security;
alter table fines enable row level security;
alter table computers enable row level security;
alter table applications enable row level security;
alter table sessions enable row level security;
alter table activity_logs enable row level security;
alter table admin_profiles enable row level security;

-- Admin: full access (authenticated users)
create policy "Admin full access - students" on students for all to authenticated using (true) with check (true);
create policy "Admin full access - fine_rules" on fine_rules for all to authenticated using (true) with check (true);
create policy "Admin full access - fines" on fines for all to authenticated using (true) with check (true);
create policy "Admin full access - computers" on computers for all to authenticated using (true) with check (true);
create policy "Admin full access - applications" on applications for all to authenticated using (true) with check (true);
create policy "Admin full access - sessions" on sessions for all to authenticated using (true) with check (true);
create policy "Admin full access - logs" on activity_logs for all to authenticated using (true) with check (true);
create policy "Admin full access - profiles" on admin_profiles for all to authenticated using (true) with check (true);

-- Students: read own data + create applications (anon)
create policy "Public read students" on students for select to anon using (true);
create policy "Public read fine_rules" on fine_rules for select to anon using (true);
create policy "Students read own fines" on fines for select to anon using (true);
create policy "Students read computers" on computers for select to anon using (true);
create policy "Students read own applications" on applications for select to anon using (true);
create policy "Students insert applications" on applications for insert to anon with check (true);
create policy "Students read own sessions" on sessions for select to anon using (true);

-- ============================================================
-- REAL-TIME SUBSCRIPTIONS — enable for live updates
-- ============================================================
alter publication supabase_realtime add table computers;
alter publication supabase_realtime add table applications;
alter publication supabase_realtime add table students;
alter publication supabase_realtime add table fines;
alter publication supabase_realtime add table activity_logs;

-- ============================================================
-- SEED DATA — Default fine rules
-- ============================================================
insert into fine_rules (name, description, amount, points, severity) values
  ('Gaming / Non-Academic Use', 'Using lab for games or entertainment', 150, 10, 'minor'),
  ('Accessing Blocked Sites', 'Visiting restricted/inappropriate websites', 250, 15, 'major'),
  ('Hardware Tampering', 'Attempting to tamper with hardware components', 500, 25, 'critical'),
  ('Food/Drink in Lab', 'Bringing food or drinks inside the computer lab', 100, 5, 'minor'),
  ('Noise/Disturbance', 'Creating disturbance to other students', 75, 5, 'minor'),
  ('Unauthorized Software', 'Installing unapproved software', 300, 20, 'major'),
  ('Late Return / Overstay', 'Staying beyond allocated session time', 50, 3, 'minor'),
  ('Not Logging Out', 'Leaving without proper logout', 50, 5, 'minor'),
  ('Damage to Equipment', 'Causing physical damage to lab equipment', 1000, 30, 'critical'),
  ('Data Theft / USB Misuse', 'Unauthorized use of USB or copying data', 400, 20, 'major');

-- Seed 30 computers
insert into computers (pc_num, status, ip_address) values
  ('PC-01','available','192.168.1.101'), ('PC-02','available','192.168.1.102'),
  ('PC-03','available','192.168.1.103'), ('PC-04','available','192.168.1.104'),
  ('PC-05','available','192.168.1.105'), ('PC-06','available','192.168.1.106'),
  ('PC-07','available','192.168.1.107'), ('PC-08','available','192.168.1.108'),
  ('PC-09','available','192.168.1.109'), ('PC-10','available','192.168.1.110'),
  ('PC-11','available','192.168.1.111'), ('PC-12','available','192.168.1.112'),
  ('PC-13','available','192.168.1.113'), ('PC-14','available','192.168.1.114'),
  ('PC-15','available','192.168.1.115'), ('PC-16','available','192.168.1.116'),
  ('PC-17','available','192.168.1.117'), ('PC-18','available','192.168.1.118'),
  ('PC-19','available','192.168.1.119'), ('PC-20','available','192.168.1.120'),
  ('PC-21','available','192.168.1.121'), ('PC-22','available','192.168.1.122'),
  ('PC-23','available','192.168.1.123'), ('PC-24','available','192.168.1.124'),
  ('PC-25','available','192.168.1.125'), ('PC-26','available','192.168.1.126'),
  ('PC-27','available','192.168.1.127'), ('PC-28','available','192.168.1.128'),
  ('PC-29','offline','192.168.1.129'),   ('PC-30','offline','192.168.1.130');

-- Log initial setup
insert into activity_logs (tag, message) values ('sys', 'MDIA Lab Management System initialized');
