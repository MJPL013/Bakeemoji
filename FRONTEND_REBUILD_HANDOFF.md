# Bakeemoji Frontend Rebuild — Handoff Document

## What Was The Goal

Replace the single-file `public/index.html` frontend with a multi-page app featuring:
- Supabase authentication (signup/signin)
- Child persona onboarding (5-step wizard)
- Multi-child profile support
- Home dashboard with story history & word garden
- Story creation kitchen (emoji picker → bake → reader)
- Profile page with stats and vocabulary tracking
- Consistent design system (warm purple/coral/gold palette, Nunito font)

**Hard constraint:** Backend (`src/` folder) must remain 100% untouched. The `POST /api/stories/generate` API call stays identical.

---

## What Was Built

### File Structure (15 new files)

```
public/
├── index.html              Landing page (hero, emoji animation, value props)
├── signup.html             Parent account creation
├── login.html              Sign in + forgot password
├── onboarding.html         5-step child profile wizard
├── select-profile.html     Multi-child profile picker
├── home.html               Dashboard (greeting, create story CTA, recent stories, word garden widget)
├── create-story.html       Emoji kitchen + baking animation
├── story.html              Story reader (audio, word highlighting, vocab panel)
├── profile.html            Stats, full word garden, story history with pagination
├── css/main.css            Design system (colors, typography, spacing, buttons, forms)
├── css/components.css      Nav header, onboarding, dashboard, kitchen, reader styles
├── js/supabase-client.js   Supabase client init
├── js/auth.js              Auth guards, session management, nav header rendering
├── js/profile.js           Child profile CRUD, story queries
├── js/story.js             API call (unchanged), Supabase save/load, audio player
├── js/word-garden.js       Growth stages, vocabulary tracking
└── sql/setup.sql           Supabase tables + RLS policies
```

### Supabase Configuration

- **Project URL:** `https://mkqlkroarijipojbvuoo.supabase.co`
- **4 database tables:** `parent_profiles`, `child_profiles`, `stories`, `word_garden`
- **RLS enabled** on all tables (users can only access their own data)
- **SQL script** at `public/sql/setup.sql` — user ran this in Supabase SQL Editor

### Design System

| Token | Value |
|-------|-------|
| Primary | `#6B46C1` (deep warm purple) |
| Secondary | `#F6836B` (soft coral) |
| Accent | `#F5C842` (golden yellow) |
| Background | `#FAF5FF` (light lavender) |
| Font | Nunito (Google Fonts) |
| Card radius | 20px |
| Transitions | 300ms ease |

---

## Issues Encountered & Fixes

### 1. Secret API Key in Browser
**Problem:** User initially provided the Supabase **service role key** (`sb_secret_...`) instead of the **anon key** (`eyJ...`). Browser threw: `Forbidden use of secret API key in browser`.
**Fix:** Replaced with the correct anon public key in `supabase-client.js`.

### 2. Onboarding Step 5 Failing ("Something went wrong")
**Problem:** After signup, the `parent_profiles` row wasn't being created because Supabase has email confirmation enabled by default. The `signUp()` function tried to insert a parent profile, but `auth.uid()` was null (session not active until email confirmed), so the RLS policy blocked the insert. When onboarding later tried to create a `child_profiles` row, the foreign key constraint to `parent_profiles` failed.
**Fix:** Added `ensureParentProfile()` in `profile.js` that checks if the parent row exists and upserts it before creating any child profile. This runs as a safety net at the start of `createChildProfile()`.

### 3. Email Rate Limit on Signup
**Problem:** Supabase free tier limits confirmation emails to ~3/hour. User hit this after first signup attempt.
**Fix:** Not a code issue. Recommended disabling "Confirm email" in Supabase dashboard (Authentication → Providers → Email) for development.

### 4. Port Already In Use (EADDRINUSE)
**Problem:** Previous dev server still running on port 3000.
**Fix:** User killed the process manually via `netstat -ano | findstr :3000` + `taskkill /PID <pid> /F`.

---

## Current Status

- ✅ All pages rendering correctly (verified in browser)
- ✅ Auth flow working (signup → onboarding → home)
- ✅ Auth guards redirecting unauthenticated users to login
- ✅ Backend completely untouched
- ✅ Supabase tables created and connected
- ⬜ Story generation flow not yet tested end-to-end (requires API keys for LLM/image/TTS)
- ⬜ Responsive mobile design not yet tested
- ⬜ Word garden population not yet tested (depends on story generation)

---

## How To Run

```bash
cd e:\Self_Project\Bakeemoji
npm run dev
# Server starts at http://localhost:3000
```

## Key Architecture Notes

- All JS uses **ES modules** (`import/export`, `type="module"` in script tags)
- Supabase client loaded via **CDN ESM import** (no build step needed)
- Each HTML page is self-contained with its own inline `<script type="module">`
- Active child profile stored in `localStorage` (`activeChildProfileId`)
- Story generation calls the same `POST /api/stories/generate` endpoint — no backend changes
