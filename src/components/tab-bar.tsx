"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon } from "@/components/ui";
import { badgeText } from "@/lib/market";

export type Tab = "walks" | "community" | "market" | "me" | "club";
type Counts = { community: number; market: number; activity: number; chats: number };

/** The member's unread counts, kept fresh: on each screen, when the app comes back to the front, and every 2 minutes.
    Moving between screens asks again at most every 20 seconds, and never while offline or in the background,
    so the free database's few connections go further. The total also goes on the home-screen icon. */
let lastAsked = 0;
let lastCounts: Counts | null = null;
export function useCounts() {
  const [counts, setCounts] = useState<Counts | null>(lastCounts);
  const path = usePathname();
  // Opening a place clears its count on the server; clear the remembered one too, so a
  // reused answer never shows a count you've just looked at.
  const seen = path === "/community" ? "community" : path === "/market" ? "market" : path === "/community/activity" ? "activity" : path.startsWith("/chats/") ? "chats" : null;
  useEffect(() => {
    if (seen && lastCounts?.[seen]) lastCounts = { ...lastCounts, [seen]: 0 };
    let alive = true;
    const load = async (force?: boolean | Event) => {
      if (document.visibilityState !== "visible" || !navigator.onLine) return;
      // A screen change soon after the last answer reuses it; coming back to the app (an Event) asks again.
      if (force !== true && !(force instanceof Event) && Date.now() - lastAsked < 20_000) return;
      lastAsked = Date.now();
      try {
        const r = await fetch("/api/counts", { cache: "no-store" });
        if (!r.ok || !alive) return;
        const c: Counts = await r.json();
        lastCounts = c;
        setCounts(c);
        const total = c.community + c.market + c.activity + (c.chats ?? 0);
        const nav = navigator as Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
        if (total > 0) await nav.setAppBadge?.(total).catch(() => {});
        else await nav.clearAppBadge?.().catch(() => {});
      } catch {}
    };
    load();
    document.addEventListener("visibilitychange", load);
    const pulled = () => load(true); // pulled down to reload
    addEventListener("nw:refresh", pulled);
    const every = setInterval(() => load(true), 120_000);
    return () => {
      alive = false;
      document.removeEventListener("visibilitychange", load);
      removeEventListener("nw:refresh", pulled);
      clearInterval(every);
    };
  }, [path, seen]);
  return counts && seen && counts[seen] ? { ...counts, [seen]: 0 } : counts;
}

/** A small count on a tab or button. */
export function Badge({ n, className = "", ring = "ring-surface" }: { n: number; className?: string; ring?: string }) {
  const t = badgeText(n);
  if (!t) return null;
  return (
    <span className={`pop pointer-events-none flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-negative px-1 text-[11px] leading-none font-bold text-white ring-2 ${ring} ${className}`} aria-hidden>
      {t}
    </span>
  );
}

/** A floating dock in forest night, so the screen's ground shows around it. The tab you're on lights up in morning sun. */
export function TabBar({ active, admin }: { active: Tab; admin: boolean }) {
  const counts = useCounts();
  const tabs = [
    { key: "walks", href: "/home", label: "Walks", icon: Icon.home, n: 0 },
    // On Community, replies and likes on your posts count too (behind its bell), and unread messages (behind its chat button).
    { key: "community", href: "/community", label: "Community", icon: Icon.chat, n: (counts?.community ?? 0) + (counts?.activity ?? 0) + (counts?.chats ?? 0) },
    { key: "market", href: "/market", label: "Market", icon: Icon.bag, n: counts?.market ?? 0 },
    { key: "me", href: "/me", label: "Profile", icon: Icon.user, n: 0 },
    ...(admin ? [{ key: "club", href: "/club", label: "Club", icon: Icon.people, n: 0 }] : []),
  ] as const;
  return (
    <nav aria-label="Main" className="pointer-events-none fixed inset-x-0 bottom-0 z-20 px-3 pb-[max(env(safe-area-inset-bottom),12px)]">
      <div className="pointer-events-auto mx-auto flex max-w-[536px] rounded-[28px] bg-night/94 p-1.5 shadow-lift ring-1 ring-white/[0.06] backdrop-blur-xl">
        {tabs.map((t) => {
          const on = t.key === active;
          const I = t.icon;
          // The tab you're on doesn't need a count: you're looking at it.
          const n = on ? 0 : t.n;
          return (
            <Link
              key={t.key}
              href={t.href}
              aria-current={on ? "page" : undefined}
              aria-label={n ? `${t.label}, ${n} new` : undefined}
              className={`press flex h-[56px] min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-[22px] text-[10.5px] font-semibold tracking-[-0.01em] transition-colors ${on ? "bg-white/[0.09] text-sun" : "text-white/60 hover:text-white/85"}`}
            >
              <span className="relative">
                <I className="size-[22px]" />
                <Badge n={n} ring="ring-night" className="absolute -top-1.5 left-[14px]" />
              </span>
              <span className="max-w-full truncate">{t.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
