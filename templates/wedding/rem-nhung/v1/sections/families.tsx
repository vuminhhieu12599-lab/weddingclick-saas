import type { InvitationViewModel, ResolvedMedia, ViewModelFamily, ViewModelPerson } from "../../../../../lib/invitation-rendering/invitation-view-model-types";
import type { CoupleSide } from "../../../../../lib/invitation-rendering/wedding-domain-types";
import { REM_NHUNG_V1_COPY } from "../copy";
import styles from "../rem-nhung-v1.module.css";
import { Ornament } from "./decor";
import { MediaImage } from "./media-image";
import { nameOf, parentLine } from "./names";

const COPY = REM_NHUNG_V1_COPY.families;

function present(value: string | null): value is string {
  return value !== null && value.trim().length > 0;
}

function Side({ person, family, photo }: { person: ViewModelPerson; family: ViewModelFamily; photo: ResolvedMedia | undefined }) {
  return (
    <div className={`${styles.side} ${styles.reveal}`} data-side={person.side} data-has-photo={photo === undefined ? "false" : "true"}>
      {photo === undefined ? null : (
        <div className={`${styles.arch} ${styles.wipe}`}>
          <MediaImage media={photo} alt={`${COPY.roleBySide[person.side]} ${nameOf(person)}`} />
        </div>
      )}
      <h3 className={styles.sideLabel}>{COPY.labelBySide[family.side]}</h3>
      <p className={styles.sideName}>{nameOf(person)}</p>
      {present(family.father) || present(family.mother) ? (
        <p className={styles.parents}>
          {present(family.father) ? <span>{parentLine(COPY.father, family.father)}</span> : null}
          {present(family.mother) ? <span>{parentLine(COPY.mother, family.mother)}</span> : null}
        </p>
      ) : null}
      {present(family.address) ? <p className={styles.sidePlace}>{family.address}</p> : null}
    </div>
  );
}

interface FamiliesProps {
  people: InvitationViewModel["people"];
  families: InvitationViewModel["families"];
  portraits: Readonly<Record<CoupleSide, ResolvedMedia | undefined>>;
}

/** Both families side by side (primary side first, per the variant), each under its arch portrait. */
export function Families({ people, families, portraits }: FamiliesProps) {
  return (
    <section className={`${styles.act} ${styles.velvet}`} aria-labelledby="rn-families-heading">
      <div className={styles.reveal}>
        <h2 id="rn-families-heading" className={styles.title}>
          {COPY.heading}
        </h2>
        <Ornament className={styles.ornament} />
      </div>
      <div className={styles.familyGrid}>
        <Side person={people.primary} family={families.primary} photo={portraits[people.primary.side]} />
        <Side person={people.secondary} family={families.secondary} photo={portraits[people.secondary.side]} />
      </div>
    </section>
  );
}
