import { useEffect } from "react";

/** Starts a moment after the curtains begin to part (ms after the tap). */
const START_DELAY_MS = 1800;
/** Slow, readable drift down the page (px per second). */
const SPEED_PX_PER_S = 42;
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";
/** Any of these means the guest has taken over: auto-scroll stops for good. */
const TAKEOVER_EVENTS = ["wheel", "touchstart", "pointerdown", "keydown"] as const;

/**
 * Gentle auto-scroll after the curtain opens. It drifts the page down slowly
 * and stops for good the first time the guest touches, clicks, scrolls a
 * wheel or presses a key, when anything else moves the page, or at the end
 * of the page. Off under reduced motion. Renders nothing.
 */
export function AutoScroll({ active }: { readonly active: boolean }) {
  useEffect(() => {
    if (!active || typeof window === "undefined") return;
    if (typeof window.matchMedia === "function" && window.matchMedia(REDUCED_MOTION_QUERY).matches) return;

    let frame = 0;
    let startedAt: number | null = null;
    let lastAt: number | null = null;
    let position = window.scrollY;
    let stopped = false;

    const stop = () => {
      if (stopped) return;
      stopped = true;
      if (frame !== 0) window.cancelAnimationFrame(frame);
      for (const type of TAKEOVER_EVENTS) window.removeEventListener(type, stop);
    };

    const step = (now: number) => {
      frame = 0;
      if (stopped) return;
      startedAt ??= now;
      if (now - startedAt < START_DELAY_MS) {
        position = window.scrollY;
        frame = window.requestAnimationFrame(step);
        return;
      }
      // Someone else moved the page (scrollbar drag, an anchor, a dialog): hand over.
      if (lastAt !== null && Math.abs(window.scrollY - Math.round(position)) > 2) {
        stop();
        return;
      }
      const elapsed = lastAt === null ? 0 : Math.min(now - lastAt, 100);
      lastAt = now;
      const end = document.documentElement.scrollHeight - window.innerHeight;
      position = Math.min(end, position + (SPEED_PX_PER_S * elapsed) / 1000);
      window.scrollTo(0, Math.round(position));
      if (position >= end - 1) {
        stop();
        return;
      }
      frame = window.requestAnimationFrame(step);
    };

    for (const type of TAKEOVER_EVENTS) window.addEventListener(type, stop, { passive: true });
    frame = window.requestAnimationFrame(step);
    return stop;
  }, [active]);

  return null;
}
