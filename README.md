# EduLens Students API

Backend Engineer Intern Assessment REST API built with Node.js, TypeScript, Express, Zod, `@neondatabase/serverless` (Neon PostgreSQL), and `@google/genai` (with a rule-based fallback extractor). It turns short student notes into structured living profiles while preserving change history.

## Live Deployment

- Base URL: `https://edu-lens-students-api-9i2m.vercel.app`
- Local URL: `http://localhost:3000`

## Project Structure

```text
src/
  controllers/
    students.controller.ts
  db/
    db.ts
    schema.sql
    test-db.ts
  routes/
    students.routes.ts
  schemas/
    student.schema.ts
  services/
    extractor.service.ts
    profile.service.ts
  tests/
    students.test.ts
  types/
    student.types.ts
  app.ts
  server.ts

```

## Setup

1. Install dependencies:
```bash
npm install

```


2. Create a `.env` file from `.env.example`:
```env
DATABASE_URL=postgresql://<user>:<password>@<host>/<db>?sslmode=require
GEMINI_API_KEY=your_gemini_api_key_optional
PORT=3000

```


If `GEMINI_API_KEY` is omitted or times out, the API automatically falls back to `ruleBasedFallback` (`extractorSource: "fallback"`).
3. Create the database tables in Neon PostgreSQL using `src/db/schema.sql`:
* **Neon SQL Editor:** Paste and run the contents of `src/db/schema.sql`.
* **Node one-liner (no local `psql` required):**
```bash
node --input-type=module -e "import 'dotenv/config'; import fs from 'fs'; import { neon } from '@neondatabase/serverless'; const sql = neon(process.env.DATABASE_URL); const raw = fs.readFileSync('src/db/schema.sql','utf8').replace(/--.*$/gm,''); const stmts = raw.split(';').map(s=>s.trim()).filter(Boolean); (async()=>{ for (const s of stmts) await sql.query(s); console.log('Tables created'); })();"

```





## Start the Server

```bash
npm run dev

```

Verify the health endpoint:

```bash
curl -s http://localhost:3000/

```

## API Endpoints

### 1. Update Student Profile from a Note

* Local: `POST http://localhost:3000/students/:id/updates`
* Live: `POST https://edu-lens-students-api-9i2m.vercel.app/students/:id/updates`

Request body:

```json
{
  "note": "I dropped biology club, built a Discord bot in TypeScript, and now want a remote backend internship."
}

```

Example `curl` (local):

```bash
curl -i -X POST http://localhost:3000/students/stu-1/updates \
  -H "Content-Type: application/json" \
  -d '{"note":"I dropped biology club, built a Discord bot in TypeScript, and now want a remote backend internship."}'

```

Example `curl` (live):

```bash
curl -i -X POST [https://edu-lens-students-api-9i2m.vercel.app/students/stu-1/updates](https://edu-lens-students-api-9i2m.vercel.app/students/stu-1/updates) \
  -H "Content-Type: application/json" \
  -d '{"note":"I dropped biology club, built a Discord bot in TypeScript, and now want a remote backend internship."}'

```

### 2. Get Student Profile & Recent Changes

* Local: `GET http://localhost:3000/students/:id/profile`
* Live: `GET https://edu-lens-students-api-9i2m.vercel.app/students/:id/profile`

Example `curl` (local):

```bash
curl -s http://localhost:3000/students/stu-1/profile

```

Example `curl` (live):

```bash
curl -s [https://edu-lens-students-api-9i2m.vercel.app/students/stu-1/profile](https://edu-lens-students-api-9i2m.vercel.app/students/stu-1/profile)

```

### Testing Fallback Mode Locally

Run with an empty `GEMINI_API_KEY` to confirm `extractorSource: "fallback"` without editing `.env`:

```bash
GEMINI_API_KEY="" npm run dev

```

## Tests

```bash
npm run dev

```

```

```