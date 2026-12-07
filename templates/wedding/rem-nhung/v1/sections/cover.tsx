import type { CSSProperties } from "react";

import type { EventDateTimePresentationV1 } from "../../../../../lib/invitation-rendering/event-date-time-presentation";
import type { InvitationViewModel, ResolvedMedia } from "../../../../../lib/invitation-rendering/invitation-view-model-types";
import { REM_NHUNG_V1_COPY } from "../copy";
import styles from "../rem-nhung-v1.module.css";
import { MediaImage } from "./media-image";
import { coverNameSize, dottedDate, initialOf, nameOf, spacedDate } from "./names";

const COPY = REM_NHUNG_V1_COPY;

interface CoverProps {
  people: InvitationViewModel["people"];
  ceremonyDate: EventDateTimePresentationV1;
  photo: ResolvedMedia | undefined;
}

/** The opening scene behind the curtains: the couple's photo, their names and the day. */
export function Cover({ people, ceremonyDate, photo }: CoverProps) {
  const sizeStyle = { "--rn-name-size": coverNameSize(people.primary, people.secondary) } as CSSProperties;
  return (
    <div className={styles.cover} data-has-photo={photo === undefined ? "false" : "true"}>
      {photo === undefined ? null : <MediaImage media={photo} alt={COPY.cover.photoAlt} className={styles.coverPhoto} eager />}
      <span className={styles.spot} aria-hidden="true" />
      <div className={styles.coverText}>
        <p className={styles.coverKicker}>{COPY.cover.kicker}</p>
        <h1 className={styles.coverNames} style={sizeStyle}>
          <span>{nameOf(people.primary)}</span>
          <span className={styles.coverAmp} aria-hidden="true">
            &amp;
          </span>
          <span className={styles.srOnly}>{COPY.a11y.and}</span>
          <span>{nameOf(people.secondary)}</span>
        </h1>
        <p className={styles.coverDate}>{spacedDate(ceremonyDate)}</p>
        <p className={styles.coverWhen}>
          {ceremonyDate.weekday} · {ceremonyDate.time}
        </p>
      </div>
      <span className={styles.coverCue} aria-hidden="true" />
    </div>
  );
}

interface PlaqueProps {
  people: InvitationViewModel["people"];
  ceremony: InvitationViewModel["ceremony"];
  ceremonyDate: EventDateTimePresentationV1;
  guestDisplayName: string | undefined;
}

/** The invitation card hanging on the closed curtain. */
export function Plaque({ people, ceremony, ceremonyDate, guestDisplayName }: PlaqueProps) {
  const guest = guestDisplayName !== undefined && guestDisplayName.trim().length > 0 ? guestDisplayName : COPY.opening.defaultGuest;
  return (
    <>
      <p className={styles.monogram} aria-hidden="true">
        {initialOf(people.primary)}&amp;{initialOf(people.secondary)}
      </p>
      <p className={styles.plaqueSalutation}>{COPY.opening.salutation}</p>
      <p className={styles.plaqueGuest}>{guest}</p>
      <p className={styles.plaqueAttend}>
        {COPY.opening.attendPrefix} {ceremony.title.toLocaleLowerCase("vi")} {COPY.opening.attendSuffix}
      </p>
      <p className={styles.plaqueNames}>
        <span className={styles.name}>{nameOf(people.primary)}</span>
        <span className={styles.amp} aria-hidden="true">
          &amp;
        </span>
        <span className={styles.srOnly}> {COPY.a11y.and} </span>
        <span className={styles.name}>{nameOf(people.secondary)}</span>
      </p>
      <span className={styles.plaqueRule} aria-hidden="true" />
      <p className={styles.plaqueDate}>
        {ceremonyDate.weekday} · {dottedDate(ceremonyDate)}
      </p>
    </>
  );
}
