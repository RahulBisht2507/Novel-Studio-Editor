# Project Guidelines — Novel Studio

## Architecture & Directory Structure
- **Framework:** Next.js App Router (`src/app`), TypeScript, Prisma (`prisma/schema.prisma`), PostgreSQL.
- **Thin API Routes (`src/app/api/**`):** Keep route handlers focused on HTTP parsing, auth checks (`requireUser`), calling `src/lib/*` services, and returning `jsonOk` / `jsonError` from `src/lib/api-helpers.ts`. Put reusable business logic, validation, and external integrations in `src/lib/`.
- **UI Components (`src/components/**`):** Keep components modular and single-purpose. Extract sub-components rather than growing monolithic files.
- **Database (`prisma/schema.prisma`):** Use `snake_case` DB column/table mappings (`@map`, `@@map`), explicit `onDelete` behavior, and indexes on foreign keys / query fields.

## Security & Configuration
- **Secrets:** Never commit `.env` or `.env.local`. Never fall back to hardcoded secrets when `NODE_ENV === "production"`.
- **Environment Variables:** Whenever a new environment variable is added or required, document it with safe placeholder values in `.env.example`.
- **Input Validation & Auth:** Validate and normalize all API request inputs server-side. Hash sensitive tokens/OTPs before storing them in the database, enforce expiration, and use timing-safe comparisons where applicable.

## Verification & Quality
- **Tests:** Add Vitest unit tests under `tests/backend/` (for API/server logic) or `tests/frontend/` (for UI/client helpers).
- **Checks:** Run `npm run typecheck` and `npm test` after making code changes.
