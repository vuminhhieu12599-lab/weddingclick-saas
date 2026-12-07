/** Rèm Nhung v1 — inline vector decoration. Every drawing is original; none carries data. */

/** The thin gold rule with a small lozenge, under every heading. */
export function Ornament({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 150 14" aria-hidden="true" focusable="false">
      <path d="M4 7 H60 M90 7 H146" stroke="currentColor" strokeWidth=".8" />
      <path d="M75 1 C70 5 70 9 75 13 C80 9 80 5 75 1 Z" fill="none" stroke="currentColor" />
      <circle cx="64" cy="7" r="1.6" fill="currentColor" />
      <circle cx="86" cy="7" r="1.6" fill="currentColor" />
    </svg>
  );
}

const SCALLOP =
  "M0 0 Q5 14 10 0 Q15 14 20 0 Q25 14 30 0 Q35 14 40 0 Q45 14 50 0 Q55 14 60 0 Q65 14 70 0 Q75 14 80 0 Q85 14 90 0 Q95 14 100 0";

/** The scalloped hem of the valance, with its gold trim. */
export function ValanceHem({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 100 16" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <path d={`${SCALLOP} Z`} fill="#8a1520" />
      <path d={SCALLOP} fill="none" stroke="#e7c27a" strokeWidth="1.2" />
    </svg>
  );
}

/** The gift box: the lid lifts on hover, three small sparks twinkle around it. */
export function GiftBox({ className, lidClassName, sparkClassName }: { className?: string; lidClassName?: string; sparkClassName?: string }) {
  return (
    <svg className={className} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <path className={sparkClassName} d="M6 10 l1.2 3 3 1.2 -3 1.2 -1.2 3 -1.2 -3 -3 -1.2 3 -1.2z" />
      <path className={sparkClassName} d="M57 6 l1 2.4 2.4 1 -2.4 1 -1 2.4 -1 -2.4 -2.4 -1 2.4 -1z" />
      <path className={sparkClassName} d="M58 34 l.9 2.1 2.1 .9 -2.1 .9 -.9 2.1 -.9 -2.1 -2.1 -.9 2.1 -.9z" />
      <rect x="10" y="28" width="44" height="28" rx="3" fill="#7a1019" />
      <rect x="29" y="28" width="6" height="28" fill="#e7c98a" />
      <g className={lidClassName}>
        <rect x="7" y="20" width="50" height="10" rx="2" fill="#9b1a26" />
        <rect x="29" y="20" width="6" height="10" fill="#e7c98a" />
        <path d="M32 20 C22 8 14 14 20 19 C24 22 32 20 32 20 C32 20 40 22 44 19 C50 14 42 8 32 20 Z" fill="none" stroke="#e7c98a" strokeWidth="3" />
      </g>
    </svg>
  );
}

export function DownloadIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path d="M8 2v8m0 0L5 7m3 3 3-3M3 13h10" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export function CopyIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <rect x="5" y="5" width="8" height="9" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <path d="M3 11V3.5A1.5 1.5 0 0 1 4.5 2H10" fill="none" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}
