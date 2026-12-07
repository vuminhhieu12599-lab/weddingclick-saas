import type { Metadata } from "next";

import { deriveEventDateTimePresentationV1 } from "../../invitation-rendering/event-date-time-presentation";
import type { InvitationViewModel } from "../../invitation-rendering/invitation-view-model-types";
import type { SignedSocialShareCover } from "./public-social-share-types";

/**
 * Task 032B — Open Graph metadata for the public /i/[slug] page (docs/
 * DECISIONS.md "Task 032B — Open Graph + Social Share Cover";
 * docs/API_CONTRACT.md §21). Pure: builds Next.js `Metadata` from
 *
 *   - the PUBLISHED invitation's ViewModel (couple names in the canonical
 *     variant order `people.primary` → `people.secondary`; never the mutable
 *     draft), and
 *   - the current effective SOCIAL_SHARE_COVER, already signed for this
 *     request, or `null`.
 *
 * No cover → no `og:image` (never a COVER fallback). Unknown / unpublished /
 * failed invitation → the generic title only, no project data. Robots stay
 * `noindex, nofollow` in every case. No `og:url`: the repository has no
 * trusted public site-URL configuration, and request headers are not trusted.
 */

export const PUBLIC_INVITATION_ROBOTS = { index: false, follow: false } as const;

/** The pre-032B fixed title, kept for not-found / failure responses. */
export const PUBLIC_INVITATION_GENERIC_TITLE = "Thiệp cưới — WeddingClick";

/** Short stable generic description (no canonical description field exists in the Snapshot). */
export const PUBLIC_INVITATION_DESCRIPTION = "Trân trọng kính mời bạn đến chung vui cùng chúng tôi.";

/**
 * Rèm Nhung v1 writes its own share line (Product Owner, 2026-12-07): rite,
 * couple and day, all from the PUBLISHED canonical ceremony. Every other
 * template keeps the generic description, unchanged.
 */
const CUSTOM_SHARE_RENDERER_KEY = "wedding.rem-nhung.v1";

export function hasCustomShareMetadata(viewModel: InvitationViewModel): boolean {
  return viewModel.template.rendererKey === CUSTOM_SHARE_RENDERER_KEY;
}

export function publicInvitationDescription(viewModel: InvitationViewModel): string {
  if (!hasCustomShareMetadata(viewModel)) return PUBLIC_INVITATION_DESCRIPTION;
  const when = deriveEventDateTimePresentationV1(viewModel.ceremony);
  const couple = `${viewModel.people.primary.name} & ${viewModel.people.secondary.name}`;
  return `Trân trọng kính mời bạn tới dự ${viewModel.ceremony.title} của ${couple} · ${when.time} ${when.weekday}, ${when.day}/${when.month}/${when.year}`;
}

/** Task 033B1 fixed metadata for personalized URLs (every template but the custom-share one). */
export const PERSONALIZED_INVITATION_METADATA: Metadata = Object.freeze({
  title: PUBLIC_INVITATION_GENERIC_TITLE,
  robots: { ...PUBLIC_INVITATION_ROBOTS },
  referrer: "no-referrer",
});

/**
 * Personalized URLs (Product Owner, 2026-12-07): only for the custom-share
 * template, the link preview shows the same slug-level card as /i/[slug]
 * (couple, rite, day, social cover). It is built from the slug's public
 * publication only — never the token, never the guest — and keeps
 * `noindex` and `no-referrer`. Everything else stays the fixed metadata.
 */
export function buildPersonalizedInvitationMetadata(viewModel: InvitationViewModel | null, cover: SignedSocialShareCover | null): Metadata {
  if (viewModel === null || !hasCustomShareMetadata(viewModel)) return { ...PERSONALIZED_INVITATION_METADATA };
  return { ...buildPublicInvitationMetadata(viewModel, cover), referrer: "no-referrer" };
}

export function buildPublicInvitationMetadata(
  viewModel: InvitationViewModel | null,
  cover: SignedSocialShareCover | null,
): Metadata {
  if (viewModel === null) {
    return { title: PUBLIC_INVITATION_GENERIC_TITLE, robots: { ...PUBLIC_INVITATION_ROBOTS } };
  }

  const title = `${viewModel.people.primary.name} & ${viewModel.people.secondary.name} — Thiệp cưới`;
  const image =
    cover === null
      ? null
      : {
          url: cover.url,
          ...(cover.width !== null ? { width: cover.width } : {}),
          ...(cover.height !== null ? { height: cover.height } : {}),
          alt: cover.altText ?? title,
        };

  const description = publicInvitationDescription(viewModel);
  return {
    title,
    description,
    robots: { ...PUBLIC_INVITATION_ROBOTS },
    openGraph: {
      type: "website",
      locale: "vi_VN",
      title,
      description,
      ...(image !== null ? { images: [image] } : {}),
    },
  };
}
