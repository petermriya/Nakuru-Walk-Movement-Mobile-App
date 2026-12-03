"use client";

import { useOptimistic, useTransition } from "react";
import { setComing } from "@/app/actions";
import { Icon } from "@/components/ui";
import { comingText } from "@/lib/record";

/** One tap: "I'm coming". Tap again to take it back. */
export function ComingButton({ walkId, mine, count, showCount = true, tone = "light" }: { walkId: string; mine: boolean; count: number; showCount?: boolean; tone?: "light" | "dark" }) {
  const dark = tone === "dark";
  const [state, setState] = useOptimistic({ mine, count });
  const [, start] = useTransition();
  const flip = () =>
    start(async () => {
      const next = !state.mine;
      setState({ mine: next, count: state.count + (next ? 1 : -1) });
      try {
        navigator.vibrate?.(10);
      } catch {}
      await setComing(walkId, next);
    });
  return (
    <div>
      <button type="button" onClick={flip} aria-pressed={state.mine} className={`btn h-14 w-full text-[17px] ${dark ? (state.mine ? "btn-glass" : "btn-sun") : state.mine ? "btn-done" : ""}`}>
        {state.mine ? (
          <>
            <Icon.check className="size-5" /> You’re coming
          </>
        ) : (
          "I’m coming"
        )}
      </button>
      {showCount && <p className={`mt-2.5 text-center text-[14px] ${dark ? "text-white/75" : "text-muted"}`}>{comingText(state.count, state.mine)}{state.mine ? " Tap again if plans change." : ""}</p>}
    </div>
  );
}
