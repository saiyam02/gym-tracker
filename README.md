# 🏋️ Gym Tracker

A mobile-first, offline-first PWA to log workouts, track PRs and keep your streak alive.

**Stack:** React + Vite + TypeScript · Tailwind CSS · Dexie (IndexedDB) · Supabase (Postgres + Google Auth) · Vercel

## Features
- Flexible workouts: start empty and add any exercise; reorder or remove mid-session
- Saved routines (create, edit, duplicate, or "Save as routine" after a workout)
- Fast logging: last-time pre-fill, +/− steppers, warm-up sets, auto rest timer with vibration
- 876 exercises: 51 hand-written guides (cues, mistakes, safety) + 825 from the public-domain Free Exercise DB, with start/end demo photos (`npm run exercises` regenerates)
- PRs (heaviest, est. 1RM, reps, time) with confetti 🎉
- Weekly-goal streak, consistency heatmap, weekly comparison, badges, volume stats
- "Welcome back" mode after 10+ days off (pre-fills ~85% of last weights)
- Offline-first: saves locally, syncs to Supabase in the background
- JSON export / import backup
- **History** tab: month calendar, every exercise & set, filter by exercise, search, edit or repeat any past workout
- **Body** dashboard: calories burned per workout (MET-based), estimated muscle gained (research-based model),
  fat lost (weight trend + tape/photo measurements), body-fat % (US Navy tape method, AI photo, or BMI+ethnicity formula),
  weight trend chart, maintenance calories, private progress photos

## Run locally
```bash
npm install
npm run dev
```
Without a `.env` the app runs in **local-only mode** (no login, data only on this device).

## Set up Supabase (cloud sync + Google login)
1. Create a project at https://supabase.com
2. **SQL Editor → New query** → paste `supabase/migrations/001_init.sql` → **Run**, then do the same for `002_body.sql`
3. **Authentication → Sign In / Providers → Google** → enable it.
   - Create OAuth credentials in Google Cloud Console (APIs & Services → Credentials → OAuth client ID → Web application).
   - Authorized redirect URI: `https://<your-project-ref>.supabase.co/auth/v1/callback`
   - Paste the Client ID / Secret into Supabase.
4. **Authentication → URL Configuration**
   - Site URL: your Vercel URL (e.g. `https://gym-tracker.vercel.app`)
   - Redirect URLs: add `http://localhost:5173` and your Vercel URL
5. Copy `.env.example` → `.env` and fill in values from **Project Settings → API**.

### Optional: AI photo body-fat estimate
Uses Gemini vision through a Supabase Edge Function, so your API key never reaches the browser.
```bash
npm i -g supabase            # or: brew install supabase/tap/supabase
supabase login
supabase link --project-ref <your-project-ref>
supabase secrets set GEMINI_API_KEY=<key from https://aistudio.google.com/apikey>
supabase functions deploy estimate-bodyfat
```

## Deploy to Vercel
1. Push this folder to a GitHub repo.
2. In Vercel: **Add New → Project → Import** the repo (framework: Vite, auto-detected).
3. Add env vars `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
4. Deploy. Every push to `main` redeploys automatically.

## Install on your phone
Open the Vercel URL → **iPhone:** Safari → Share → *Add to Home Screen*. **Android:** Chrome → ⋮ → *Install app*.

## Project structure
```
src/
  data/        exercise library (instructions, cues, etc.)
  lib/         db (Dexie), sync, supabase, stats, badges, workout logic
  components/  UI building blocks, picker, stepper, rest timer, heatmap
  pages/       Home, Workout, WorkoutDetail, Routines, Library, ExerciseDetail, Progress, Settings, Login
supabase/migrations/001_init.sql   tables + row level security
```
