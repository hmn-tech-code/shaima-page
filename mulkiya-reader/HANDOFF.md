# Prompt for the AI building the main app

Copy everything below the line and paste it to the AI that is building the app.

---

I'm adding a finished, tested feature to our app: a **mulkiya reader** (UAE vehicle registration card). It's in the `mulkiya-reader/` folder I'm attaching. Read `mulkiya-reader/README.md` first, then integrate it into our Next.js (App Router) + TypeScript + Prisma project.

**What the module does:** the user opens the phone camera inside the web app, photographs the front and back of the mulkiya (or uploads the PDF from the MOI app), an AI vision model reads it on the server, and an editable review form (Arabic RTL / English) returns clean data: make, model, year, chassis number (VIN), engine number, colour, plate, emirate, dates, owner, insurance. It supports Google Gemini (free tier, default) or Anthropic Claude, chosen by which API key is set.

**Integration steps:**

1. Copy these files into our project, keeping the folder structure. If our project has no `src/` folder or a different `@/` alias, adjust the import paths, but change nothing else:
   - `src/lib/mulkiya/` (all files, including `providers/`)
   - `src/components/mulkiya/` (all files)
   - `src/app/api/mulkiya/scan/route.ts`
2. Install: `npm install @google/genai zod server-only`. We are not using Claude now, so delete `src/lib/mulkiya/providers/anthropic.ts` and remove its import and the `anthropic` branch in `src/lib/mulkiya/extract.ts`. Or keep it and also install `@anthropic-ai/sdk`.
3. Add `GEMINI_API_KEY` to `.env.local` and `.env.example`. Server only: never expose it with `NEXT_PUBLIC_`, and never call Gemini from the browser.
4. Add the `VehicleRegistration` model from `mulkiya-reader/prisma/mulkiya.prisma` to our `schema.prisma`, link `userId` to our `User` model, and create a migration. The scanner returns dates as `"YYYY-MM-DD"` strings and numbers as strings, so convert them (`new Date(...)`, `Number(...)`) before saving.
5. Use `<MulkiyaScanner lang="ar" onComplete={(data) => ...} />` where the customer adds their car / posts a parts request. Pre-fill make, model, year and chassis number from `data`. Save through our existing API with the logged-in user.
6. Protect `POST /api/mulkiya/scan`: only logged-in users (use our existing auth), plus a simple rate limit of about 5 scans per user per minute.
7. Copy `src/lib/mulkiya/normalize.test.ts`, `src/lib/mulkiya/providers/gemini.test.ts`, `test/server-only.ts` and the alias part of `vitest.config.mts`, so the tests keep running in our project.

**Rules:**
- Do not rewrite `prompt.ts`, `normalize.ts` or `schema.ts`. They are written from the real MOI card layout and covered by tests. If something truly needs changing, change it and add a test.
- Keep `import "server-only"` in the server files.
- Keep the review step: the user must see and confirm the values before we save them.

**Check when done:**
- `npm test` passes and `npm run build` has no type errors.
- With `MULKIYA_MOCK=1`, the full flow works in the browser (camera → front → back → review → saved).
- With a real `GEMINI_API_KEY`, test on a phone over **HTTPS** (deploy a preview, e.g. on Vercel). Live camera access needs https or localhost.
- Tell me which files you changed and anything that didn't work.

**Before real customers use it:** on Gemini's free tier, Google may use the uploaded data to improve its products. The card contains personal data, so we must enable billing on the Google AI Studio project first. Remind me of this before launch.
