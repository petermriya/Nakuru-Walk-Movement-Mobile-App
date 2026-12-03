import Link from "next/link";
import { ComingButton } from "@/components/coming";
import { InstallApp } from "@/components/install";
import { NotifyNudge } from "@/components/notify-nudge";
import { OpenInBrowser } from "@/components/open-in-browser";
import { Logo } from "@/components/logo";
import { PushSync } from "@/components/push-sync";
import { RouteLine } from "@/components/route-line";
import { Empty, firstName, Icon, Page, Section, TabBar } from "@/components/ui";
import { WalkChips, WalkRow } from "@/components/walk-bits";
import { requireMember } from "@/lib/club";
import { homeData } from "@/lib/queries";
import { kmText } from "@/lib/record";
import { countdown, formatDay, formatTime } from "@/lib/time";

export const metadata = { title: "Walks" };

/** "Good morning", "Good afternoon" or "Good evening", in Nakuru time. */
function greeting(now: Date) {
  const h = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Nairobi", hour: "numeric", hourCycle: "h23" }).format(now));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export default async function Home({ searchParams }: PageProps<"/home">) {
  const { me, club, admin } = await requireMember();
  const { joined } = await searchParams;
  const now = new Date();
  const { upcoming, past } = await homeData(club.id, me.id, now);
  const next = upcoming.find((u) => !u.walk.cancelled);
  const later = upcoming.filter((u) => u !== next);

  return (
    <Page>
      <PushSync />
      <header className="flex items-center gap-3 pt-2">
        <Logo size={40} />
        <div className="min-w-0 flex-1">
          <p className="eyebrow truncate text-faint">{club.name}</p>
          <p className="display mt-1 truncate text-[25px]">{greeting(now)}{me.name.trim() ? `, ${firstName(me.name)}` : ""}</p>
        </div>
        {admin && (
          <Link href="/walks/new" className="icon-btn icon-btn-raised" aria-label="Plan a walk">
            <Icon.plus className="size-5" />
          </Link>
        )}
      </header>

      <OpenInBrowser className="mt-3" />

      {joined && (
        <p className="panel rise mt-3 p-5 text-[16px]" role="status">
          <span className="font-semibold">Welcome{me.name.trim() ? `, ${firstName(me.name)}` : ""}!</span> You’re in Nakuru Walk Movement. Here’s what’s coming up.
        </p>
      )}

      {!me.name.trim() && (
        <Link href="/me/edit" className="panel press mt-3 flex items-center gap-3 p-5 text-[15px]">
          <span className="flex-1">Add your name, so the admins know who’s coming.</span>
          <Icon.chevron className="size-5 text-faint" />
        </Link>
      )}

      {next ? (
        <article className="hero rise mt-5 rounded-[32px] shadow-lift">
          <Link href={`/w/${next.walk.id}`} className="block px-6 pt-6 pb-2">
            <div className="flex items-center justify-between gap-3">
              <span className="eyebrow inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-sun">
                <span className="size-1.5 rounded-full bg-sun" aria-hidden /> Next walk · {countdown(next.walk.startsAt, now)}
              </span>
              <Icon.chevron className="size-5 text-white/60" />
            </div>
            <h1 className="display mt-5 text-[44px]">{next.walk.title}</h1>
            <dl className="mt-5 grid grid-cols-3 gap-2 border-y border-white/12 py-4">
              <div>
                <dt className="eyebrow text-white/55">Day</dt>
                <dd className="mt-1 text-[15px] font-semibold">{formatDay(next.walk.startsAt)}</dd>
              </div>
              <div>
                <dt className="eyebrow text-white/55">Start</dt>
                <dd className="mt-1 text-[15px] font-semibold">{formatTime(next.walk.startsAt)}</dd>
              </div>
              <div>
                <dt className="eyebrow text-white/55">Distance</dt>
                <dd className="display mt-0.5 text-[24px] text-sun">{kmText(next.walk.distanceKm)}</dd>
              </div>
            </dl>
            <div className="mt-5">
              <RouteLine stops={next.walk.places.length >= 2 ? next.walk.places : [next.walk.meetingPoint, ...next.walk.places]} />
            </div>
            <p className="mt-5 flex items-center gap-1.5 text-[15px] text-white/85">
              <Icon.pin className="size-4.5 shrink-0 text-sun" /> <span className="truncate">Meet at {next.walk.meetingPoint}</span>
            </p>
          </Link>
          <div className="space-y-4 px-6 pt-4 pb-6">
            <WalkChips dressCode={next.walk.dressCode} campaign={next.campaign} tone="dark" />
            <ComingButton walkId={next.walk.id} mine={next.mine} count={next.coming} tone="dark" />
          </div>
        </article>
      ) : (
        <div className="mt-5">
          <Empty title="No walk planned yet">
            {admin ? <Link href="/walks/new" className="font-semibold text-accent">Plan the next walk</Link> : "The admins will post the next walk here. It usually goes up during the week."}
          </Empty>
        </div>
      )}

      <InstallApp where="home" />

      {/* One prompt at a time: install first (on iPhone notifications need it), then notifications. */}
      <div className="mt-4">
        <NotifyNudge onlyWhenInstalled />
      </div>

      {later.length > 0 && (
        <Section title="Coming up">
          <div className="panel divide-y divide-line">
            {later.map((u) => (
              <WalkRow key={u.walk.id} id={u.walk.id} title={u.walk.title} startsAt={u.walk.startsAt} km={u.walk.distanceKm} cancelled={u.walk.cancelled} now={now}
                right={u.mine ? <span className="chip bg-sun-soft text-sun-deep"><Icon.check className="size-3.5" /> Coming</span> : null} />
            ))}
          </div>
        </Section>
      )}

      {past.length > 0 && (
        <Section title="Recent walks">
          <div className="panel divide-y divide-line">
            {past.map((u) => (
              <WalkRow key={u.walk.id} id={u.walk.id} title={u.walk.title} startsAt={u.walk.startsAt} km={u.walk.distanceKm} now={now}
                right={u.myKm != null ? <span className="chip shrink-0 gap-1 bg-accent-soft px-2.5 text-accent-deep"><Icon.check className="size-3.5" /> Walked</span> : <span className="shrink-0 text-[13px] text-muted">{u.there} walked</span>} />
            ))}
          </div>
        </Section>
      )}

      <TabBar active="walks" admin={admin} />
    </Page>
  );
}
