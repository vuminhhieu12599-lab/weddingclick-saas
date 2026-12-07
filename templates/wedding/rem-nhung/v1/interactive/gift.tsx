import { useEffect, useRef, useState, type MouseEvent } from "react";

import { copyWithFeedback, type CopyFeedback } from "../../../../../lib/invitation-rendering/clipboard-copy-feedback";
import type {
  InvitationViewModel,
  MediaResolution,
  ResolvedMedia,
  ViewModelGiftSide,
} from "../../../../../lib/invitation-rendering/invitation-view-model-types";
import { downloadQrWithFeedback, type DownloadFeedback } from "../../../../../lib/invitation-rendering/media-download-feedback";
import type { ClipboardCapabilityV1, MediaDownloadCapabilityV1 } from "../../../../../lib/invitation-rendering/renderer-capabilities";
import type { CoupleSide } from "../../../../../lib/invitation-rendering/wedding-domain-types";
import { REM_NHUNG_V1_COPY } from "../copy";
import styles from "../rem-nhung-v1.module.css";
import { CopyIcon, DownloadIcon, GiftBox } from "../sections/decor";
import { MediaImage } from "../sections/media-image";

const COPY = REM_NHUNG_V1_COPY.gift;
const SIDE_LABEL = REM_NHUNG_V1_COPY.families.labelBySide;

function present(value: string | null): value is string {
  return value !== null && value.trim().length > 0;
}

interface GiftPanel {
  readonly side: CoupleSide;
  readonly gift: ViewModelGiftSide | undefined;
  readonly qr: ResolvedMedia | undefined;
}

function resolved(media: MediaResolution | undefined): ResolvedMedia | undefined {
  return media?.status === "RESOLVED" ? media : undefined;
}

function hasContent(panel: GiftPanel): boolean {
  const gift = panel.gift;
  return panel.qr !== undefined || (gift !== undefined && (present(gift.bankName) || present(gift.bankAccountName) || present(gift.bankAccountNumber)));
}

const COPY_NOTE: Readonly<Record<CopyFeedback, string | null>> = Object.freeze({
  IDLE: null,
  PENDING: null,
  SUCCESS: COPY.copied,
  FAILED: COPY.copyFailed,
  UNAVAILABLE: COPY.copyUnavailable,
});

const DOWNLOAD_NOTE: Readonly<Record<DownloadFeedback, string | null>> = Object.freeze({
  IDLE: null,
  PENDING: null,
  SUCCESS: COPY.qrDownloaded,
  FAILED: COPY.qrDownloadFailed,
  UNAVAILABLE: COPY.qrDownloadUnavailable,
});

function AccountCopy({ clipboard, value, sideLabel }: { clipboard: ClipboardCapabilityV1 | undefined; value: string; sideLabel: string }) {
  const [feedback, setFeedback] = useState<CopyFeedback>("IDLE");
  const note = COPY_NOTE[feedback];
  const failed = feedback === "FAILED" || feedback === "UNAVAILABLE";
  return (
    <>
      <p className={styles.giftNumberRow}>
        <span className={styles.giftNumber}>{value}</span>
        {clipboard === undefined ? null : (
          <button
            type="button"
            className={styles.miniButton}
            aria-disabled={feedback === "PENDING" ? true : undefined}
            aria-label={`${COPY.copyLabel} ${sideLabel}: ${value}`}
            data-copy-feedback={feedback.toLowerCase()}
            onClick={() => {
              if (feedback === "PENDING") return;
              setFeedback("PENDING");
              void copyWithFeedback(clipboard, value.replace(/\s+/g, "")).then(setFeedback);
            }}
          >
            <CopyIcon />
            <span>{feedback === "SUCCESS" ? COPY.copied : COPY.copy}</span>
          </button>
        )}
      </p>
      <span className={failed ? styles.giftNote : styles.srOnly} role="status">
        {note}
      </span>
    </>
  );
}

function QrDownload({ download, qr, side, sideLabel }: { download: MediaDownloadCapabilityV1; qr: ResolvedMedia; side: CoupleSide; sideLabel: string }) {
  const [feedback, setFeedback] = useState<DownloadFeedback>("IDLE");
  const note = DOWNLOAD_NOTE[feedback];
  return (
    <>
      <button
        type="button"
        className={styles.miniButton}
        aria-disabled={feedback === "PENDING" ? true : undefined}
        aria-label={`${COPY.qrDownload} ${sideLabel}`}
        onClick={() => {
          if (feedback === "PENDING") return;
          setFeedback("PENDING");
          void downloadQrWithFeedback(download, qr, side).then(setFeedback);
        }}
      >
        <DownloadIcon />
        <span>{COPY.qrDownload}</span>
      </button>
      <span className={note === null ? styles.srOnly : styles.giftNote} role="status">
        {note}
      </span>
    </>
  );
}

function PanelBody({ panel, clipboard, download }: { panel: GiftPanel; clipboard: ClipboardCapabilityV1 | undefined; download: MediaDownloadCapabilityV1 | undefined }) {
  const sideLabel = SIDE_LABEL[panel.side];
  const gift = panel.gift;
  return (
    <div className={styles.giftBody}>
      {panel.qr === undefined ? null : (
        <>
          <div className={styles.giftQr}>
            <MediaImage media={panel.qr} alt={`${COPY.qrAlt} ${sideLabel}`} />
          </div>
          {download === undefined ? null : <QrDownload download={download} qr={panel.qr} side={panel.side} sideLabel={sideLabel} />}
        </>
      )}
      {gift !== undefined && present(gift.bankAccountName) ? <p className={styles.giftAccountName}>{gift.bankAccountName}</p> : null}
      {gift !== undefined && present(gift.bankName) ? <p className={styles.giftBankName}>{gift.bankName}</p> : null}
      {gift !== undefined && present(gift.bankAccountNumber) ? <AccountCopy clipboard={clipboard} value={gift.bankAccountNumber} sideLabel={sideLabel} /> : null}
    </div>
  );
}

interface GiftProps {
  operationalSides: InvitationViewModel["operationalSides"];
  gift: InvitationViewModel["gift"];
  qr: InvitationViewModel["media"]["qr"];
  clipboard: ClipboardCapabilityV1 | undefined;
  download: MediaDownloadCapabilityV1 | undefined;
}

/** The gift box: one tap opens the popup with each operational side's QR (downloadable) and account number (copyable). */
export function Gift({ operationalSides, gift, qr, clipboard, download }: GiftProps) {
  const panels = operationalSides
    .map((side): GiftPanel => (side === "GROOM" ? { side, gift: gift.groom, qr: resolved(qr.groom) } : { side, gift: gift.bride, qr: resolved(qr.bride) }))
    .filter(hasContent);
  const [open, setOpen] = useState(false);
  const [activeSide, setActiveSide] = useState<CoupleSide | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const openerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog === null) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  if (panels.length === 0) return null;
  const selected = panels.find((panel) => panel.side === activeSide) ?? panels[0];
  const tabbed = panels.length > 1;

  function finishClose() {
    setOpen(false);
    setActiveSide(null);
    openerRef.current?.focus({ preventScroll: true });
  }

  function requestClose() {
    const dialog = dialogRef.current;
    if (dialog !== null && dialog.open) dialog.close();
    finishClose();
  }

  function handleNativeClose() {
    if (dialogRef.current?.open === true) return;
    if (open) finishClose();
  }

  function handleBackdropClick(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === event.currentTarget) requestClose();
  }

  return (
    <div className={`${styles.giftCta} ${styles.reveal}`} data-island="gift">
      <p className={styles.giftIntro}>{COPY.intro}</p>
      <button ref={openerRef} type="button" className={styles.giftBoxButton} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <span className={styles.giftHalo} aria-hidden="true" />
        <GiftBox className={styles.giftBox} lidClassName={styles.giftLid} sparkClassName={styles.giftSpark} />
        <span>{COPY.openDialog}</span>
      </button>
      <dialog ref={dialogRef} className={styles.giftDialog} aria-labelledby="rn-gift-title" onClose={handleNativeClose} onClick={handleBackdropClick}>
        <div className={styles.giftPanel}>
          <button type="button" className={styles.giftClose} aria-label={COPY.closeDialog} onClick={requestClose}>
            <span aria-hidden="true">×</span>
          </button>
          <p className={styles.giftEyebrow} aria-hidden="true">
            {COPY.heading}
          </p>
          <h2 id="rn-gift-title" className={styles.giftTitle}>
            {COPY.dialogTitle}
          </h2>
          {tabbed ? (
            <div className={styles.giftTabs} role="group" aria-label={COPY.tabsLabel}>
              {panels.map((panel) => (
                <button
                  key={panel.side}
                  type="button"
                  aria-pressed={panel === selected}
                  aria-controls={`rn-gift-panel-${panel.side}`}
                  onClick={() => setActiveSide(panel.side)}
                >
                  {SIDE_LABEL[panel.side]}
                </button>
              ))}
            </div>
          ) : (
            <p className={styles.giftSideLabel}>{selected === undefined ? null : SIDE_LABEL[selected.side]}</p>
          )}
          {panels.map((panel) => (
            <div key={panel.side} id={`rn-gift-panel-${panel.side}`} data-side={panel.side} hidden={panel !== selected}>
              <PanelBody panel={panel} clipboard={clipboard} download={download} />
            </div>
          ))}
        </div>
      </dialog>
    </div>
  );
}
