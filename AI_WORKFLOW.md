1.Why did you use AI? Which parts of this project did you ask AI to help with (like setup, tests, or brainstorming), and which parts did you decide to design yourself? Why?

Answer :I used Gemini to help generate initial code, brainstorm ideas, and understand concepts deeply. However, I made the main decisions myself—like choosing and connecting Neon PostgreSQL for the database because its serverless setup made schema migrations and deployment much smoother without heavy local psql configuration. I also handled the backend profile update logic and fixed duplicate-update issues myself, making sure unique skills and experiences are kept instead of overwriting old data. Most importantly, I added a fallback system so the API can still update profiles even if Gemini doesn't respond. Using AI helped me move faster, while I stayed in control of the architecture, edge cases, and final testing.


2.How did you use AI to think through the problem? Share 2–3 real examples (including actual prompts you used) showing how you used AI to plan your database tables or handle tricky cases (like when a student changes their mind about a goal). Also share at least one mistake, bad idea, or over-complicated code from AI that you caught and fixed.

Answer:I used AI as a partner to brainstorm solutions, debug errors, and handle edge cases while building the API. For example, when planning the database without over-complicating it, I asked AI:"Can I use Neon PostgreSQL directly with `@neondatabase/serverless` instead of Prisma?" This helped me skip Prisma and keep things simple with two clean tables (`students` and `profile_change_logs`) using raw SQL. Another example was improving speed and fallback reliability: during Postman testing, Gemini returned a `503` error and sometimes took over a minute (`~1m 15s`) to respond, so I asked AI:"How can I fix my fallback parser so goals, experiences, skills, and interests separate cleanly, and how do I reduce Gemini response time?" That led me to improve the rule-based fallback so the API stays fast and never breaks when Gemini is slow or down.
For tricky part like When testing updates, I noticed whole notes getting saved in the wrong field. I asked AI: "Should unique updates keep both old and new skills like JavaScript and TypeScript, and how should I handle replacing old goals vs. supporting multiple goals?" This helped me plan clean update logic that keeps history instead of wiping everything.

One bad idea from AI that I caught and fixed was when it suggested installing `psql` locally.I installed it then realized I was already using Neon, I didn't need `psql` at all. so I unintalled it and installed `@neondatabase/serverless`, and connected to the database directly.



3.How will you go forward from here? Imagine you join EduLens next week and 50,000 students start sending notes to your API using real AI calls. What 2–3 problems would show up first (slow responses, AI mistakes, cost, two updates at the same time), and how would you improve the system next?

Answer:If 50,000 students started hitting POST /students/:id/updates next week with live Gemini calls, three issues would surface immediately:

3.1.Slow responses, 429/503 spikes, and cost: Synchronous Gemini calls block the HTTP request and quickly exhaust quota. I would put per-user/IP rate limits at the edge, deduplicate identical notes with an idempotency key, route simple or short notes to the rule-based parser first, and move Gemini extraction into a Redis/BullMQ worker returning 202 Accepted (with GET /students/:id/profile reading the last committed snapshot).

3.2.Concurrent updates (race conditions): Two rapid notes for the same student can clobber students rows. I would wrap profile mutations in a PostgreSQL transaction using SELECT ... FOR UPDATE (or a version column for optimistic locking) and append an immutable entry to profile_change_logs inside the same transaction.

3.3.Profile accuracy and malformed AI output: LLMs can return bad JSON or invent unrequested skills, interests, or goals on brief notes. I would enforce strict Zod schemas, reject or strip low-confidence/ungrounded diffs against the existing profile, fall back to the deterministic parser on timeouts/retries, and use profile_change_logs snapshots to audit or roll back bad merges.
