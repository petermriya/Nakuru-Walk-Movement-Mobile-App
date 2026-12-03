import "server-only";
import { randomUUID } from "node:crypto";
import { del, get, put } from "@vercel/blob";
import { gte, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { blobTrash, blobUsage } from "@/db/schema";

/* Where photos live. New photos go to a private Vercel Blob store, so they don't fill
   the free 1 GB database and don't take a database connection to show. Members still
   only see them through /api/photo, which checks they're in the club.

   The free Blob plan allows 2,000 uploads-type operations a month, and past that the
   store is blocked for 30 days. So the app counts its own uploads per day and, once the
   last 31 days reach BUDGET, keeps new photos in the database instead, as before.
   Nobody notices: the photo route reads from either place. */

/** Uploads allowed in any 31 days, well under the free 2,000 (browsing the store in
    Vercel's dashboard and creating stores count too). */
export const BLOB_BUDGET = 1500;

export const blobReady = Boolean(process.env.BLOB_READ_WRITE_TOKEN);

/** Live photos and ones from your Mac or previews share the store, in separate folders. */
const folder = process.env.VERCEL_ENV === "production" ? "live" : (process.env.VERCEL_ENV ?? "local");

const ext: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

export type PhotoIn = { mime: string; bytes: Buffer };
export type PhotoRow = { mime: string; bytes: Buffer | null; blobPath: string | null };

const today = () => new Date().toISOString().slice(0, 10);

/** Reserve n uploads for today if the last 31 days have room. True if reserved. */
export async function reserveUploads(n: number): Promise<boolean> {
  if (!n) return true;
  const since = new Date(Date.now() - 30 * 86400_000).toISOString().slice(0, 10);
  // Count and reserve in one statement, so two uploads at once can't both take the last places.
  const { rows } = await db.execute<{ ok: boolean }>(sql`
    with used as (select coalesce(sum(${blobUsage.uploads}), 0)::int as n from ${blobUsage} where ${blobUsage.day} >= ${since}),
    took as (
      insert into ${blobUsage} (day, uploads)
      select ${today()}, ${n} from used where used.n + ${n} <= ${BLOB_BUDGET}
      on conflict (day) do update set uploads = ${blobUsage.uploads} + excluded.uploads
      returning 1
    )
    select exists (select 1 from took) as ok`);
  return rows[0]?.ok === true;
}

/** Uploads used in the last 31 days, for the admins' view and for checks. */
export async function uploadsUsed() {
  const since = new Date(Date.now() - 30 * 86400_000).toISOString().slice(0, 10);
  const [r] = await db.select({ n: sql<number>`coalesce(sum(${blobUsage.uploads}), 0)::int` }).from(blobUsage).where(gte(blobUsage.day, since));
  return r?.n ?? 0;
}

/** Send photos to Blob before they're saved, when there's room; otherwise keep the bytes. */
export async function storePhotos(pics: PhotoIn[]): Promise<PhotoRow[]> {
  if (!pics.length) return [];
  if (!blobReady || !(await reserveUploads(pics.length))) return pics.map((p) => ({ ...p, blobPath: null }));
  const out: PhotoRow[] = [];
  for (const p of pics) {
    try {
      const b = await put(`${folder}/photos/${randomUUID()}.${ext[p.mime] ?? "bin"}`, p.bytes, {
        access: "private",
        contentType: p.mime,
        // Photos never change, so the store's own cache can keep them a year.
        cacheControlMaxAge: 31536000,
      });
      out.push({ mime: p.mime, bytes: null, blobPath: b.pathname });
    } catch (e) {
      // Blob unavailable: keep this one in the database rather than lose it.
      console.error("[photo-store] upload failed, kept in database", e);
      out.push({ ...p, blobPath: null });
    }
  }
  return out;
}

/** If saving the post or item failed after the upload, put its files in the bin. */
export async function binPaths(paths: (string | null)[]) {
  const list = paths.filter((p): p is string => Boolean(p));
  if (list.length) await db.insert(blobTrash).values(list.map((path) => ({ path }))).onConflictDoNothing();
}

/** A photo's contents, from Blob or the database. */
export async function readPhoto(row: PhotoRow): Promise<BodyInit | null> {
  if (row.blobPath) {
    const r = await get(row.blobPath, { access: "private" });
    return r && r.statusCode === 200 ? r.stream : null;
  }
  return row.bytes ? new Uint8Array(row.bytes) : null;
}

/** Delete files whose photos are gone. Deleting is free on Blob. Run by the hourly job. */
export async function emptyBin(limit = 200) {
  if (!blobReady) return 0;
  const rows = await db.select({ path: blobTrash.path }).from(blobTrash).limit(limit);
  if (!rows.length) return 0;
  const paths = rows.map((r) => r.path);
  await del(paths);
  await db.delete(blobTrash).where(inArray(blobTrash.path, paths));
  return paths.length;
}

