// Moves photos kept in the database into the Vercel Blob store, a batch at a time,
// within the same 31-day upload budget the app uses (BLOB_BUDGET in src/lib/photo-store.ts).
// Each photo is copied to Blob first, then its bytes are cleared in the database, so a
// stop halfway loses nothing. Safe to run again: it picks up where it left off.
//
//   node scripts/photos-to-blob.mjs              your Mac's database, files under local/
//   node scripts/photos-to-blob.mjs --limit 300  at most 300 photos this run
//
// For the live database, on purpose and after asking Peter, with the live settings:
//   DATABASE_URL=<live> BLOB_READ_WRITE_TOKEN=<token> BLOB_FOLDER=live node scripts/photos-to-blob.mjs
import { config } from "dotenv";
import pg from "pg";
import { put } from "@vercel/blob";
import { randomUUID } from "node:crypto";

config({ path: ".env.local", quiet: true });
const BUDGET = 1500;
const arg = process.argv.indexOf("--limit");
const limit = arg > 0 ? Number(process.argv[arg + 1]) : 500;
const folder = process.env.BLOB_FOLDER ?? "local";
if (!process.env.BLOB_READ_WRITE_TOKEN) {
  console.error("BLOB_READ_WRITE_TOKEN is not set.");
  process.exit(1);
}

const url = new URL(process.env.DATABASE_URL);
const ssl = url.searchParams.get("sslmode") === "require" ? { rejectUnauthorized: false } : undefined;
url.searchParams.delete("sslmode");
const db = new pg.Client({ connectionString: url.toString(), ssl });
await db.connect();

const ext = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const { rows: [{ used }] } = await db.query(`select coalesce(sum(uploads), 0)::int as used from blob_usage where day >= current_date - 30`);
const room = Math.max(0, Math.min(limit, BUDGET - used));
const { rows: [{ left }] } = await db.query(`select count(*)::int as left from photos where blob_path is null and bytes is not null`);
console.log(`${left} photos in the database. Upload budget: ${used} of ${BUDGET} used in the last 31 days, moving up to ${room} now.`);

let moved = 0;
while (moved < room) {
  const { rows } = await db.query(`select id, mime from photos where blob_path is null and bytes is not null order by created_at desc limit 1`);
  if (!rows.length) break;
  const { id, mime } = rows[0];
  // Reserve the upload first, the same way the app does.
  await db.query(`insert into blob_usage (day, uploads) values (current_date, 1) on conflict (day) do update set uploads = blob_usage.uploads + 1`);
  const { rows: [{ bytes }] } = await db.query(`select bytes from photos where id = $1`, [id]);
  const b = await put(`${folder}/photos/${randomUUID()}.${ext[mime] ?? "bin"}`, bytes, { access: "private", contentType: mime, cacheControlMaxAge: 31536000 });
  const done = await db.query(`update photos set blob_path = $2, bytes = null where id = $1 and blob_path is null`, [id, b.pathname]);
  if (!done.rowCount) await db.query(`insert into blob_trash (path) values ($1) on conflict do nothing`, [b.pathname]);
  moved++;
}
console.log(`Moved ${moved}. ${left - moved} still in the database${left - moved ? " (run again later; the budget frees up day by day)" : ""}.`);
await db.end();
