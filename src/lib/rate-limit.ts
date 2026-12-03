import "server-only";
import { lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { rateEvents } from "@/db/schema";

/* Limits on how fast one person can repeat something, so a stuck phone, a script or a
   bad actor can't flood the club, guess a check-in code, or use up the free plans'
   allowances (database space, Blob uploads, notifications). Kept in Postgres, since
   Vercel runs many server copies and a limit in memory would only count one of them.
   Generous on purpose: a real member should never meet one. */
export const LIMITS = {
  comment: { max: 30, perMinutes: 10, error: "That’s a lot of comments at once. Take a breather and try again in a few minutes." },
  post: { max: 5, perMinutes: 10, error: "That’s a lot of posts at once. Try again in a few minutes." },
  message: { max: 30, perMinutes: 1, error: "You’re sending messages very fast. Wait a moment and try again." },
  checkin: { max: 10, perMinutes: 10, error: "Too many tries. Wait a few minutes, then scan the code again." },
  photoChange: { max: 10, perMinutes: 24 * 60, error: "You’ve changed photos a lot today. Try again tomorrow." },
  newChat: { max: 20, perMinutes: 24 * 60, error: "You’ve started a lot of new chats today. Try again tomorrow." },
  testPush: { max: 5, perMinutes: 60, error: "That’s enough test notifications for now. Try again in an hour." },
} as const;

export type LimitKind = keyof typeof LIMITS;

/** Counts this try and says whether it's allowed, in one database trip. */
export async function allow(userId: string, kind: LimitKind): Promise<boolean> {
  const { max, perMinutes } = LIMITS[kind];
  const since = new Date(Date.now() - perMinutes * 60_000);
  const { rows } = await db.execute<{ ok: boolean }>(sql`
    with recent as (
      select count(*)::int as n from ${rateEvents}
      where ${rateEvents.userId} = ${userId} and ${rateEvents.kind} = ${kind} and ${rateEvents.at} > ${since}
    ),
    took as (
      insert into ${rateEvents} (user_id, kind) select ${userId}, ${kind} from recent where recent.n < ${max} returning 1
    )
    select exists (select 1 from took) as ok`);
  return rows[0]?.ok === true;
}

/** Error text when a limit is hit, or null when it's fine. */
export async function limited(userId: string, kind: LimitKind): Promise<{ error: string } | null> {
  return (await allow(userId, kind)) ? null : { error: LIMITS[kind].error };
}

/** The hourly job forgets tries older than two days (the longest window is one day). */
export async function forgetOldTries() {
  await db.delete(rateEvents).where(lt(rateEvents.at, new Date(Date.now() - 2 * 86400_000)));
}
