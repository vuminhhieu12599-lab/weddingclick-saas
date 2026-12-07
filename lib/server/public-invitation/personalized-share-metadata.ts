import type { Metadata } from "next";

import { SHOWROOM_SITE_URL } from "../../showroom/showroom-site-url";
import { buildPersonalizedInvitationMetadata, hasCustomShareMetadata, PERSONALIZED_INVITATION_METADATA } from "./public-invitation-metadata";
import { createPublicInvitationPageDependencies } from "./public-invitation-supabase";
import { createPublicSocialShareCoverGateway } from "./public-social-share-supabase";
import type { SignedSocialShareCover } from "./public-social-share-types";
import { loadPublicInvitationByRoute } from "./resolve-public-invitation-route";

/**
 * Link-preview metadata for a personalized URL, resolved from the SLUG ONLY
 * (the same public publication /i/[slug] already shows). The token is never
 * read, resolved or logged here, so the preview is identical for every guest
 * and reveals nothing about any of them. Any failure → the fixed metadata.
 */
export async function loadPersonalizedShareMetadata(segment: string): Promise<Metadata> {
  try {
    const loaded = await loadPublicInvitationByRoute(segment, createPublicInvitationPageDependencies());
    if (loaded === null || !hasCustomShareMetadata(loaded.view.viewModel)) return { ...PERSONALIZED_INVITATION_METADATA };
    let cover: SignedSocialShareCover | null = null;
    try {
      const signed = await createPublicSocialShareCoverGateway().getSignedSocialShareCover(loaded.publicSlug);
      cover = signed === null ? null : { ...signed, url: new URL(`/i/${encodeURIComponent(loaded.publicSlug)}/og-image`, SHOWROOM_SITE_URL).toString() };
    } catch {
      cover = null;
    }
    return buildPersonalizedInvitationMetadata(loaded.view.viewModel, cover);
  } catch {
    return { ...PERSONALIZED_INVITATION_METADATA };
  }
}
