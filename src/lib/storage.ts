import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";

/* The free Postgres plan holds 1 GB for the whole service, and Peter's service is shared:
   nakuru_walk, hundred_days and defaultdb (Airflow and the ETL pipelines) all count
   against the same 1 GB. So the guard measures every database on the service, not just
   this one. Photos are most of what this app adds. Before it's
   full, new photos are turned away with a plain message (posts and items still go up
   without them), so the database never runs out of space and stops the whole app.
   Admins see the space used on the Club screen. */
export const DB_LIMIT_MB = 1024;
export const PHOTO_STOP_MB = 800;

let cached: { mb: number; at: number } | null = null;

/** Space the whole database service uses (every database on it), in MB. Asked for at most every 10 minutes per server copy. */
export async function databaseMb(): Promise<number> {
  if (cached && Date.now() - cached.at < 10 * 60_000) return cached.mb;
  const { rows } = await db.execute<{ mb: number }>(sql`select round(sum(pg_database_size(datname)) / 1048576.0)::int as mb from pg_database`);
  cached = { mb: rows[0]?.mb ?? 0, at: Date.now() };
  return cached.mb;
}

/** Whether new photos still fit. */
export async function roomForPhotos(): Promise<boolean> {
  return (await databaseMb()) < PHOTO_STOP_MB;
}
