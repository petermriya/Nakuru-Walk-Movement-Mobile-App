"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

const READY = 70; // how far (px) the circle comes down before letting go reloads
const MAX = 96;

/** Pull down from the top of a screen to reload it, in the installed app.
    Chrome's own pull-to-reload is missing once the app is installed (on Android and iPhone alike),
    so we draw our own there. In a browser tab we do nothing and the browser's own one works. */
export function PullRefresh() {
  const router = useRouter();
  const [pull, setPull] = useState(0);
  const [pending, start] = useTransition();
  const startY = useRef<number | null>(null);
  const pulled = useRef(0);

  useEffect(() => {
    // NEXT_PUBLIC_PRETEND_APP=1 at build time: act as installed in a browser tab, for testing on a Mac.
    const installed = process.env.NEXT_PUBLIC_PRETEND_APP === "1" || matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (!installed) return;

    const reset = () => {
      startY.current = null;
      pulled.current = 0;
      setPull(0);
    };
    const down = (e: TouchEvent) => {
      const t = e.target as HTMLElement | null;
      // Not from a text box, an open sheet, or anything inside a list that scrolls on its own.
      if (e.touches.length !== 1 || window.scrollY > 0 || t?.closest("input, textarea, select, dialog, [data-no-pull]")) return;
      startY.current = e.touches[0].clientY;
    };
    const move = (e: TouchEvent) => {
      if (startY.current === null) return;
      const dy = e.touches[0].clientY - startY.current;
      // Scrolling the page up, or moved off the top: not a pull. A finger's first small wobble is forgiven.
      if (dy < -12 || window.scrollY > 0) return reset();
      if (dy <= 0) {
        pulled.current = 0;
        return setPull(0);
      }
      // Resist the further it goes, like the phone's own.
      pulled.current = Math.min(MAX, dy * 0.5);
      setPull(pulled.current);
    };
    const up = () => {
      if (startY.current === null) return;
      const go = pulled.current >= READY;
      reset();
      if (!go) return;
      navigator.vibrate?.(10);
      start(() => router.refresh());
      dispatchEvent(new Event("nw:refresh")); // the tab counts ask again too
    };
    addEventListener("touchstart", down, { passive: true });
    addEventListener("touchmove", move, { passive: true });
    addEventListener("touchend", up);
    addEventListener("touchcancel", reset);
    return () => {
      removeEventListener("touchstart", down);
      removeEventListener("touchmove", move);
      removeEventListener("touchend", up);
      removeEventListener("touchcancel", reset);
    };
  }, [router]);

  const shown = pending ? READY : pull;
  if (!shown) return null;
  const ready = pending || pull >= READY;
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-0 z-50 flex justify-center" style={{ transform: `translateY(calc(env(safe-area-inset-top) + ${shown - 44}px))`, transition: pull ? "none" : "transform 200ms ease" }}>
      <span className="flex size-10 items-center justify-center rounded-full bg-night text-sun shadow-lift" style={{ opacity: Math.min(1, shown / 40) }}>
        <svg viewBox="0 0 24 24" className={`size-5 ${pending ? "animate-spin" : ""}`} style={pending ? undefined : { transform: `rotate(${(pull / READY) * 300}deg)` }} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
          <path d="M20 12a8 8 0 1 1-2.34-5.66" />
          {ready && !pending ? <path d="M20 4v4.5h-4.5" /> : <path d="M20 4v4.5h-4.5" opacity="0.5" />}
        </svg>
        <span className="sr-only">{pending ? "Reloading" : ready ? "Let go to reload" : "Pull to reload"}</span>
      </span>
    </div>
  );
}
