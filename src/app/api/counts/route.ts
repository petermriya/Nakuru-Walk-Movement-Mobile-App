import { getSession } from "@/lib/auth";
import { unreadCounts } from "@/lib/queries";

/* The unread counts for the tab bar and the app icon. One database trip: the session
   comes from its signed cookie, and the counts query finds the member's club itself
   (no club means all zeros). Asked for when a screen opens (at most every 20 seconds),
   when the app comes back to the front, and every 2 minutes while it's open. */
export async function GET() {
  const session = await getSession();
  if (!session) return Response.json({ community: 0, market: 0, activity: 0, chats: 0 }, { status: 401 });
  return Response.json(await unreadCounts(session.user.id), { headers: { "Cache-Control": "private, no-store" } });
}
