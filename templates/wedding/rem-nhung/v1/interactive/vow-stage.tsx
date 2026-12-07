import { useEffect, useRef, useState, type ReactNode } from "react";

import styles from "../rem-nhung-v1.module.css";

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

interface VowStageProps {
  label: string;
  photo: ReactNode;
  children: ReactNode;
}

/**
 * The vow scene. Its own small curtains start closed and part once the scene
 * is about half on screen; the photo then drifts a little slower than the
 * page (a gentle parallax, off under reduced motion). Without
 * IntersectionObserver the scene simply starts open.
 */
export function VowStage({ label, photo, children }: VowStageProps) {
  const sceneRef = useRef<HTMLElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const scene = sceneRef.current;
    if (scene === null) return;
    if (typeof IntersectionObserver === "undefined") {
      setOpen(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setOpen(true);
          observer.disconnect();
        }
      },
      { threshold: 0.45 },
    );
    observer.observe(scene);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const scene = sceneRef.current;
    if (scene === null || typeof window === "undefined") return;
    if (typeof window.matchMedia === "function" && window.matchMedia(REDUCED_MOTION_QUERY).matches) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const box = scene.getBoundingClientRect();
      const viewport = window.innerHeight || 1;
      const progress = (box.top + box.height) / (viewport + box.height);
      scene.style.setProperty("--rn-vow-shift", `${((progress - 0.5) * 14).toFixed(2)}%`);
    };
    const onScroll = () => {
      if (frame === 0) frame = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame !== 0) window.cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <section ref={sceneRef} className={styles.vow} data-open={open ? "true" : "false"} aria-label={label}>
      {photo}
      <span className={`${styles.drape} ${styles.drapeLeft}`} aria-hidden="true" />
      <span className={`${styles.drape} ${styles.drapeRight}`} aria-hidden="true" />
      <div className={styles.vowText}>{children}</div>
    </section>
  );
}
