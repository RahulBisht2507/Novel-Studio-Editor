# Novel Studio Editor

A full-stack cloud novel writing workspace built with **Next.js 15 (App Router, TypeScript)**, **PostgreSQL (Supabase + Prisma ORM)**, **JWT authentication**, and **Jenkins + Vercel CI/CD**.

Live Production URL: `https://novel-studio-editor.vercel.app`

---

## Tech Stack

- **Framework:** Next.js 15 (App Router, React 19, TypeScript)
- **Database & ORM:** PostgreSQL (Supabase) + Prisma (`prisma/schema.prisma`)
- **Authentication:** HS256 JWT (`jose`) in HTTP-only cookies + `bcryptjs` password hashing
- **Export:** Markdown (`.md`), Standalone Web Book (`.html`), and eBook (`.epub` via `jszip`)
- **Testing & Quality:** Vitest, ESLint, TypeScript (`tsc --noEmit`)
- **Deployment & CI/CD:** Vercel + Jenkins (running in Docker via `Dockerfile.jenkins`)

---

## Features

- **3-Column Novel Studio:**
  - **Left Sidebar:** Novel switcher/creator, Chapters CRUD with live word counts, automatic heading Outline, and Session Goal progress bar.
  - **Center Stage:** Write / Split / Preview modes, Markdown formatting toolbar (`B`, `I`, `H1`, `H2`, `―`), Find & Replace, font-size slider, Focus mode, and **Obsidian / Parchment / Paper** themes.
  - **Right Sidebar:** **Story Bible** and **Character Sheets** tabs with autosave.
- **Debounced Autosave & Version History:** Automatically saves chapter edits to PostgreSQL and lets you create named snapshots and restore any previous revision.
- **Multi-Format Export:** Export an entire novel as `.md`, `.html`, or `.epub`, or a single chapter as `.md` or `.html`.

---

## Database Schema (`prisma/schema.prisma`)

- `users`: `id` (CUID), `email`, `name`, `password_hash`, `created_at`, `updated_at`
- `novels`: `id`, `user_id`, `title`, `subtitle`, `synopsis`, `daily_goal`, `created_at`, `updated_at`
- `chapters`: `id`, `novel_id`, `title`, `content`, `order_index`, `word_count`, `created_at`, `updated_at`
- `chapter_revisions`: `id`, `chapter_id`, `title`, `content`, `word_count`, `note`, `created_at`
- `lore_entries`: `id`, `novel_id`, `type` (`STORY_BIBLE` | `CHARACTER`), `title`, `content`, `metadata`, `order_index`, `created_at`, `updated_at`

---

## API Endpoints

| Area | Endpoints |
| :--- | :--- |
| **Health** | `GET /api/health` |
| **Auth** | `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me` |
| **Novels** | `GET/POST /api/novels`, `GET/PATCH/DELETE /api/novels/[id]` |
| **Chapters** | `GET/POST /api/novels/[id]/chapters`, `GET/PATCH/DELETE /api/chapters/[chapterId]` |
| **Revisions** | `GET/POST /api/chapters/[chapterId]/revisions`, `POST /api/chapters/[chapterId]/revisions/[revId]/restore` |
| **Lore** | `GET/POST /api/novels/[id]/lore`, `GET/PATCH/DELETE /api/lore/[loreId]` |
| **Export** | `GET /api/novels/[id]/export?format=md\|html\|epub`, `GET /api/chapters/[chapterId]/export?format=md\|html` |

---

## Local Development

1. Install dependencies:
   ```powershell
   npm install
   ```
2. Copy `.env.example` to `.env` and set your PostgreSQL `DATABASE_URL` and `JWT_SECRET`.
3. Sync the Prisma schema and start the dev server:
   ```powershell
   npx prisma db push
   npm run dev
   ```
4. Open `http://localhost:3456`.

### Useful Scripts

- `npm run dev` — Start Next.js dev server on port `3456`
- `npm run build` — Run `prisma generate && next build`
- `npm run typecheck` — Run `tsc --noEmit`
- `npm run lint` — Run Next.js ESLint
- `npm test` — Run Vitest unit tests (`src/lib/markdown.test.ts`)

---

## Jenkins (Docker) + Vercel CI/CD

### 1. Run Jenkins in Docker
`Dockerfile.jenkins` extends `jenkins/jenkins:lts` with **Node.js 22**:
```powershell
docker build -f Dockerfile.jenkins -t novel-jenkins .
docker run -d -p 8080:8080 -p 50000:50000 -v jenkins_home:/var/jenkins_home --name jenkins novel-jenkins
```
Open `http://localhost:8080` and install the **Git Parameter** plugin (restart Jenkins after installing).

### 2. Jenkins Credentials (Secret Text)
Add these in **Manage Jenkins → Credentials → Global**:
- `DATABASE_URL` — Supabase PostgreSQL connection string
- `JWT_SECRET` — Production JWT signing secret
- `VERCEL_TOKEN` — Vercel Account Token
- `VERCEL_ORG_ID` — Vercel Team/Org ID
- `VERCEL_PROJECT_ID` — Vercel Project ID
- `APP_PROD_URL` — Production URL (`https://novel-studio-editor.vercel.app`)
- `GITHUB_TOKEN` *(optional)* — Only needed if using the `RELEASE_TAG` parameter to push Git tags from Jenkins

### 3. Pipeline Stages & Parameters (`Jenkinsfile`)
- **Parameters:**
  - `GIT_REF` (`gitParameter`): Searchable branch/tag dropdown
  - `DEPLOY_TO_VERCEL` (`booleanParam`, default `false`): Controls whether DB push + Vercel deploy run
  - `RELEASE_TAG` (`string`, optional): Creates and pushes a release tag (e.g. `v1.0.0`) after tests pass
- **Stages:** `Checkout Selected Branch/Tag` → `Install` → `Lint & Typecheck` → `Test` → `Tag Release` *(if `RELEASE_TAG` set)* → `Prisma Generate & DB Push` *(if `DEPLOY_TO_VERCEL`)* → `Deploy to Vercel` *(if `DEPLOY_TO_VERCEL`)* → `Smoke Check` (`/api/health`).
