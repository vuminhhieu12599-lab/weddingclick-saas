import { deriveEventDateTimePresentationV1 } from "../../../../lib/invitation-rendering/event-date-time-presentation";
import { startMusicOnOpen } from "../../../../lib/invitation-rendering/music-control-model";
import type { InvitationRendererPropsV1 } from "../../../../lib/invitation-rendering/renderer-component";
import { REM_NHUNG_V1_COPY } from "./copy";
import { REM_NHUNG_V1_FONT_VARIABLES_CLASS_NAME } from "./fonts";
import { Countdown } from "./interactive/countdown";
import { Gift } from "./interactive/gift";
import { MusicControl } from "./interactive/music-control";
import { OpeningStage } from "./interactive/opening-stage";
import { Rsvp } from "./interactive/rsvp";
import { SectionReveal } from "./interactive/section-reveal";
import styles from "./rem-nhung-v1.module.css";
import { Album } from "./sections/album";
import { Ceremony } from "./sections/ceremony";
import { Cover, Plaque } from "./sections/cover";
import { Families } from "./sections/families";
import { singleResolved } from "./sections/media-image";
import { Thanks } from "./sections/thanks";
import { Vow } from "./sections/vow";

/**
 * Rèm Nhung v1 (`wedding.rem-nhung.v1`) — the velvet stage-curtain invitation.
 *
 * Reads only the RF-05 props: `viewModel` (canonical data with runtime media
 * URLs), `sections` (the only visibility authority for optional sections)
 * and `capabilities` (presence gates). Variant rules (who comes first, Lễ
 * Thành Hôn / Vu Quy, which reception cards and gift sides) all arrive
 * resolved in the view model; this template never decides them.
 *
 * Media come only from `viewModel.media.templateSlots` (`coverPhoto`,
 * `groomPortrait`, `bridePortrait`, `vowPhoto`, `gallery`, `thankYouPhoto`)
 * plus `media.qr`. A missing or unavailable slot simply leaves its place out.
 */
export function RemNhungV1({ viewModel, sections, capabilities }: InvitationRendererPropsV1) {
  const { people, families, ceremony, content, gift, media, operationalSides } = viewModel;
  const ceremonyDate = deriveEventDateTimePresentationV1(ceremony);
  const slots = media.templateSlots;
  const coverPhoto = singleResolved(slots?.coverPhoto);
  const portraits = { GROOM: singleResolved(slots?.groomPortrait), BRIDE: singleResolved(slots?.bridePortrait) } as const;
  const vowPhoto = singleResolved(slots?.vowPhoto);
  const gallery = slots?.gallery ?? [];
  const thankYouPhoto = singleResolved(slots?.thankYouPhoto);

  const music = sections.music ? capabilities.music : undefined;
  const loveStory = sections.loveStory ? content.loveStory : null;
  const guestDisplayName = viewModel.guest?.displayName;

  return (
    <div className={`${REM_NHUNG_V1_FONT_VARIABLES_CLASS_NAME} ${styles.root}`} data-renderer="rem-nhung-v1" data-variant={viewModel.variant}>
      <OpeningStage
        cover={<Cover people={people} ceremonyDate={ceremonyDate} photo={coverPhoto} />}
        plaque={<Plaque people={people} ceremony={ceremony} ceremonyDate={ceremonyDate} guestDisplayName={guestDisplayName} />}
        music={music === undefined ? null : <MusicControl music={music} />}
        {...(music === undefined ? {} : { onOpen: startMusicOnOpen(music) })}
      >
        <Families people={people} families={families} portraits={portraits} />
        <Ceremony
          ceremony={ceremony}
          ceremonyDate={ceremonyDate}
          cards={viewModel.ceremonyCards}
          countdown={capabilities.clock === undefined ? null : <Countdown ceremony={ceremony} clock={capabilities.clock} />}
        />
        {vowPhoto === undefined ? null : <Vow photo={vowPhoto} loveStory={loveStory} people={people} />}
        {capabilities.rsvp === undefined ? null : <Rsvp rsvp={capabilities.rsvp} />}
        {sections.gift ? (
          <section className={`${styles.act} ${styles.paper} ${styles.giftSection}`} aria-label={REM_NHUNG_V1_COPY.gift.heading}>
            <Gift operationalSides={operationalSides} gift={gift} qr={media.qr} clipboard={capabilities.clipboard} download={capabilities.download} />
          </section>
        ) : null}
        {sections.gallery && gallery.length > 0 ? <Album gallery={gallery} /> : null}
        <Thanks people={people} photo={thankYouPhoto} />
        <SectionReveal hasCountdown={capabilities.clock !== undefined} />
      </OpeningStage>
    </div>
  );
}
