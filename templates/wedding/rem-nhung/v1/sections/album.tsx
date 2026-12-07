import type { MediaResolution } from "../../../../../lib/invitation-rendering/invitation-view-model-types";
import { REM_NHUNG_V1_COPY } from "../copy";
import { AlbumGrid } from "../interactive/album-viewer";
import styles from "../rem-nhung-v1.module.css";
import { Ornament } from "./decor";

const COPY = REM_NHUNG_V1_COPY.album;

export function Album({ gallery }: { gallery: readonly MediaResolution[] }) {
  return (
    <section className={`${styles.act} ${styles.velvet}`} aria-labelledby="rn-album-heading" data-island="gallery">
      <div className={styles.reveal}>
        <h2 id="rn-album-heading" className={styles.title}>
          {COPY.heading}
        </h2>
        <Ornament className={styles.ornament} />
      </div>
      <AlbumGrid gallery={gallery} />
    </section>
  );
}
