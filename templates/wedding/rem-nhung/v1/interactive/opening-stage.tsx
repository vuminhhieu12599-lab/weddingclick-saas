import { useReducer, useRef, type ReactNode, type TransitionEvent } from "react";

import { REM_NHUNG_V1_COPY } from "../copy";
import styles from "../rem-nhung-v1.module.css";
import { ValanceHem } from "../sections/decor";
import { AutoScroll } from "./auto-scroll";
import { activateOpening, INITIAL_OPENING_PHASE, openingReducer, type OpeningPhase } from "./opening-state";

const COPY = REM_NHUNG_V1_COPY.opening;

const PHASE_ATTRIBUTE: Readonly<Record<OpeningPhase, string>> = Object.freeze({
  CLOSED: "closed",
  OPENING: "opening",
  DONE: "done",
});

const SPARKS = Array.from({ length: 18 }, (_, index) => index);

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

interface OpeningStageProps {
  /** The opening scene (photo, names, date) revealed when the curtains part. */
  cover: ReactNode;
  /** The invitation card hanging on the closed curtain. */
  plaque: ReactNode;
  music: ReactNode;
  onOpen?: () => void;
  children: ReactNode;
}

/**
 * The velvet-curtain opening. Two curtains, a valance and a hanging card cover
 * the first screen; one tap lifts the card and gathers the curtains to the
 * sides (pure CSS transitions, finished by the left curtain's own
 * `transitionend`). The gathered curtains stay as the stage frame and scroll
 * away with the first screen; the page then drifts down by itself until the
 * guest scrolls (AutoScroll). Until the guest opens it, the rest of the
 * invitation is not mounted, so the page cannot scroll past the curtain.
 */
export function OpeningStage({ cover, plaque, music, onOpen, children }: OpeningStageProps) {
  const [phase, dispatch] = useReducer(openingReducer, INITIAL_OPENING_PHASE);
  const activated = useRef(false);
  const heroRef = useRef<HTMLElement>(null);

  function finish() {
    dispatch("FINISHED");
    const heading = heroRef.current?.querySelector<HTMLElement>("h1");
    if (heading !== null && heading !== undefined) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
  }

  function handleOpen() {
    if (activated.current) return;
    activated.current = true;
    activateOpening(phase, onOpen, dispatch);
    // Without motion there is no transition to wait for.
    if (prefersReducedMotion()) finish();
  }

  function handleCurtainTransitionEnd(event: TransitionEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget || event.propertyName !== "transform" || phase !== "OPENING") return;
    finish();
  }

  return (
    <main className={styles.column} data-opening={PHASE_ATTRIBUTE[phase]}>
      {music}
      <AutoScroll active={phase !== "CLOSED"} />
      <section ref={heroRef} className={styles.hero} aria-label={REM_NHUNG_V1_COPY.cover.heading}>
        {cover}
        <div className={styles.stage} data-island="opening">
          {phase === "OPENING" ? (
            <div className={styles.sparks} aria-hidden="true">
              {SPARKS.map((spark) => (
                <i key={spark} />
              ))}
            </div>
          ) : null}
          <div className={`${styles.curtain} ${styles.curtainLeft}`} aria-hidden="true" onTransitionEnd={handleCurtainTransitionEnd} />
          <div className={`${styles.curtain} ${styles.curtainRight}`} aria-hidden="true" />
          <span className={`${styles.tie} ${styles.tieLeft}`} aria-hidden="true" />
          <span className={`${styles.tie} ${styles.tieRight}`} aria-hidden="true" />
          {phase === "DONE" ? null : (
            <div className={styles.plaque} aria-hidden={phase === "CLOSED" ? undefined : true}>
              <span className={styles.cords} aria-hidden="true" />
              <div className={styles.card}>{plaque}</div>
            </div>
          )}
          <div className={styles.valance} aria-hidden="true">
            <ValanceHem className={styles.valanceHem} />
          </div>
          {phase === "DONE" ? null : (
            <button type="button" className={styles.openButton} aria-disabled={phase === "CLOSED" ? undefined : true} onClick={handleOpen}>
              <span className={styles.srOnly}>{COPY.open}</span>
              <span className={styles.hint} aria-hidden="true">
                <i />
                {COPY.hint}
              </span>
            </button>
          )}
        </div>
      </section>
      {/* The body mounts when the curtain opens, so the scroll reveals start from real layout. */}
      <div className={styles.content}>{phase === "CLOSED" ? null : children}</div>
    </main>
  );
}
