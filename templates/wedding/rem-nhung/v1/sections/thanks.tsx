import type { InvitationViewModel, ResolvedMedia } from "../../../../../lib/invitation-rendering/invitation-view-model-types";
import { REM_NHUNG_V1_COPY } from "../copy";
import styles from "../rem-nhung-v1.module.css";
import { MediaImage } from "./media-image";
import { nameOf } from "./names";

const COPY = REM_NHUNG_V1_COPY.thanks;

/** The curtain call: the last photo between two drapes, the thanks and both names. */
export function Thanks({ people, photo }: { people: InvitationViewModel["people"]; photo: ResolvedMedia | undefined }) {
  return (
    <section className={styles.thanks} data-has-photo={photo === undefined ? "false" : "true"} aria-labelledby="rn-thanks-heading">
      {photo === undefined ? null : <MediaImage media={photo} alt={COPY.photoAlt} className={styles.thanksPhoto} />}
      <span className={`${styles.drape} ${styles.drapeLeft} ${styles.drapeOpen}`} aria-hidden="true" />
      <span className={`${styles.drape} ${styles.drapeRight} ${styles.drapeOpen}`} aria-hidden="true" />
      <div className={`${styles.thanksText} ${styles.reveal}`}>
        <h2 id="rn-thanks-heading" className={styles.thanksTitle}>
          {COPY.heading}
        </h2>
        <p className={styles.thanksLine}>{COPY.line}</p>
        <p className={styles.thanksNames}>
          <span className={styles.name}>{nameOf(people.primary)}</span>
          <span className={styles.amp} aria-hidden="true">
            &amp;
          </span>
          <span className={styles.srOnly}> {REM_NHUNG_V1_COPY.a11y.and} </span>
          <span className={styles.name}>{nameOf(people.secondary)}</span>
        </p>
      </div>
    </section>
  );
}
