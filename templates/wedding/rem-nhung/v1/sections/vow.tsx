import type { InvitationViewModel, ResolvedMedia } from "../../../../../lib/invitation-rendering/invitation-view-model-types";
import { REM_NHUNG_V1_COPY } from "../copy";
import { VowStage } from "../interactive/vow-stage";
import styles from "../rem-nhung-v1.module.css";
import { Ornament } from "./decor";
import { MediaImage } from "./media-image";
import { nameOf } from "./names";

const COPY = REM_NHUNG_V1_COPY;

/** The vow line is one short sentence: the love story's first paragraph, at most ~120 characters. */
export function vowLineOf(loveStory: string | null): string {
  const firstParagraph = (loveStory ?? "").trim().split(/\n\s*\n|\n/)[0]?.trim() ?? "";
  if (firstParagraph.length === 0) return COPY.vow.defaultLine;
  if (firstParagraph.length <= 120) return firstParagraph;
  const cut = firstParagraph.slice(0, 120);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), 70)).trim()}…`;
}

interface VowProps {
  photo: ResolvedMedia;
  /** Staff's own line; `null` (section off or empty) keeps the template's default. */
  loveStory: string | null;
  people: InvitationViewModel["people"];
}

/** A full-width photo behind closed curtains that part as the guest reaches it, then the vow line rises. */
export function Vow({ photo, loveStory, people }: VowProps) {
  return (
    <VowStage label={COPY.vow.heading} photo={<MediaImage media={photo} alt={COPY.vow.photoAlt} className={styles.vowPhoto} />}>
      <span className={styles.vowQuote} aria-hidden="true">
        &ldquo;
      </span>
      <p className={styles.vowLine}>{vowLineOf(loveStory)}</p>
      <Ornament className={styles.ornament} />
      <p className={styles.vowNames}>
        <span className={styles.name}>{nameOf(people.primary)}</span>
        <span className={styles.amp} aria-hidden="true">
          &amp;
        </span>
        <span className={styles.srOnly}> {COPY.a11y.and} </span>
        <span className={styles.name}>{nameOf(people.secondary)}</span>
      </p>
    </VowStage>
  );
}
