import { sql } from "./db/db";

async function test() {
  const rows = await sql`SELECT NOW() AS now`;
  console.log("Database connected:", rows[0]);
}

test().catch((err) => {
  console.error("Connection failed:", err);
  process.exit(1);
});
