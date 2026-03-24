# MDIA Lab Management System
## Deployment Guide — Supabase + Netlify

---

## STEP 1 — Create Supabase Project

1. Go to **https://supabase.com** → Sign up (free)
2. Click **"New Project"**
3. Fill in:
   - **Name:** `mdia-lab`
   - **Database Password:** (save this somewhere safe)
   - **Region:** Choose closest to Kerala (Singapore or Mumbai)
4. Wait ~2 minutes for project to be ready

---

## STEP 2 — Run the Database Schema

1. In your Supabase dashboard → click **"SQL Editor"** (left sidebar)
2. Click **"New Query"**
3. Open the file `supabase_schema.sql` from this project
4. Copy ALL the contents and paste into the SQL editor
5. Click **"Run"** (or press Ctrl+Enter)
6. You should see: *"Success. No rows returned"*

This creates all tables, sets up security rules, enables real-time, and seeds the fine rules + 30 computers.

---

## STEP 3 — Create Admin Account

1. In Supabase dashboard → **"Authentication"** → **"Users"**
2. Click **"Add User"** → **"Create New User"**
3. Enter:
   - **Email:** `admin@mdia.edu` (or any email you prefer)
   - **Password:** (choose a strong password)
4. Click **"Create User"**

This is the login you'll use at `/admin/login`

---

## STEP 4 — Get Your API Keys

1. In Supabase dashboard → **"Project Settings"** → **"API"**
2. Copy these two values:
   - **Project URL** → looks like `https://xxxxxxxxxxxx.supabase.co`
   - **anon public key** → long string starting with `eyJ...`

---

## STEP 5 — Configure the App

1. In the project folder, find the file `.env.example`
2. Create a new file called `.env` (same folder)
3. Fill it in:

```
REACT_APP_SUPABASE_URL=https://xxxxxxxxxxxx.supabase.co
REACT_APP_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

Replace with your actual values from Step 4.

---

## STEP 6 — Deploy to Netlify

### Option A — Drag & Drop (Easiest, 2 minutes)

1. Install Node.js from **https://nodejs.org** (if not installed)
2. Open terminal in the project folder
3. Run:
```bash
npm install
npm run build
```
4. Go to **https://netlify.com** → Sign up (free)
5. From the Netlify dashboard → drag the `build` folder onto the page
6. Your site is live instantly!
7. Go to **Site Settings → Environment Variables** and add:
   - `REACT_APP_SUPABASE_URL` = your value
   - `REACT_APP_SUPABASE_ANON_KEY` = your value
8. Trigger a redeploy from Netlify dashboard

### Option B — GitHub (Recommended for auto-updates)

1. Create a GitHub account at **https://github.com**
2. Create a new repository called `mdia-lab`
3. Push this project to GitHub:
```bash
git init
git add .
git commit -m "Initial commit"
git remote add origin https://github.com/YOUR_USERNAME/mdia-lab.git
git push -u origin main
```
4. Go to **https://netlify.com** → **"Add new site"** → **"Import from Git"**
5. Connect GitHub → select your `mdia-lab` repo
6. Build settings (auto-detected):
   - **Build command:** `npm run build`
   - **Publish directory:** `build`
7. Add Environment Variables:
   - `REACT_APP_SUPABASE_URL` = your value
   - `REACT_APP_SUPABASE_ANON_KEY` = your value
8. Click **"Deploy site"**

### Option C — Vercel

1. Go to **https://vercel.com** → Sign up
2. **"Add New Project"** → Import your GitHub repo
3. Add the same environment variables
4. Click **"Deploy"**

---

## STEP 7 — Add Sample Students

### Option A — Add manually
1. Sign in as admin at `yoursite.netlify.app/admin/login`
2. Go to **Students** → **+ Add Student**
3. Fill in: Name, Admission No, Class, DOB

### Option B — CSV Import
1. Go to **Students** → **📄 Template** to download a blank CSV
2. Fill in student data in Excel/Google Sheets
3. Save as CSV
4. Go to **Students** → **⬆ Import CSV**
5. Preview and confirm

### CSV Format:
```
Name, Admission No, Class, DOB
Abdul Rahman, 2025001, 10-A, 01/01/2008
Fathima Zahra, 2025002, 9-B, 15/03/2009
```

---

## STEP 8 — Student Login Setup

Students log in using:
- **Admission Number** (e.g. `2025001`)
- **Date of Birth** as password (e.g. `01/01/2008`)

Make sure DOB is entered in `DD/MM/YYYY` format when adding students.

---

## Your App URLs

Once deployed, share these links:

| Portal | URL |
|--------|-----|
| Portal Home | `https://yoursite.netlify.app/` |
| Student Login | `https://yoursite.netlify.app/student/login` |
| Admin Login | `https://yoursite.netlify.app/admin/login` |

---

## Project File Structure

```
mdia-lab/
├── public/
│   ├── index.html
│   └── logo.png
├── src/
│   ├── components/
│   │   └── UI.jsx          ← All shared components
│   ├── lib/
│   │   └── supabase.js     ← Database client + helpers
│   ├── pages/
│   │   ├── PortalSelect.jsx
│   │   ├── StudentLogin.jsx
│   │   ├── StudentPortal.jsx
│   │   └── AdminPortal.jsx
│   ├── App.jsx             ← Router + auth
│   ├── index.js
│   └── index.css
├── supabase_schema.sql     ← Run this in Supabase SQL editor
├── netlify.toml
├── .env.example            ← Copy to .env and fill in your keys
└── package.json
```

---

## Features Summary

### Student Portal (`/student`)
- Login with Admission No + DOB
- View digital lab pass with score bar
- Apply for lab pass (date, custom time, approver selection)
- Approvers: Abdul Bari Hudawi, Ibrahim Hudawi, Shameem Hudawi
- View all fines in ₹ (paid/unpaid)
- Session history with approver name
- Live PC availability map
- Lab rules + fine schedule

### Admin Portal (`/admin`)
- Supabase Auth login (email + password)
- Real-time dashboard (live PC grid, pending apps, activity log)
- Approve / Reject applications with reason
- Manual pass grant with custom time + approver
- Issue fines in ₹ (auto deducts score)
- Mark fines as paid
- Lock/unlock/flag individual PCs or all PCs
- End sessions (auto-expires pass)
- Add/import/export students (CSV)
- Configurable fine rules (₹ amount + points)
- Full activity log (real-time)

### Real-Time Features
- PC status updates live across all browser tabs
- Application status updates instantly for students
- Fine notifications update student dashboard immediately
- Activity log streams live

---

## Troubleshooting

**"Invalid login credentials"** → Check admin email/password in Supabase Auth

**"Student not found"** → Make sure DOB format is exactly `DD/MM/YYYY`

**Data not loading** → Check `.env` file has correct Supabase URL and key

**Real-time not working** → Make sure you ran the `alter publication supabase_realtime...` lines in the SQL schema

**Build fails** → Run `npm install` first, then `npm run build`

---

## Support

For any issues, check:
- Supabase docs: https://supabase.com/docs
- Netlify docs: https://docs.netlify.com
