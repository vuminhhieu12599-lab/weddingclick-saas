import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { isNamedGuestSlug, namedGuestCredential } from "../../../../lib/server/guest-links/named-guest-link";
import { loadPersonalizedPublicInvitation } from "../../../../lib/server/public-guest/load-personalized-public-invitation";
import { createPersonalizedPublicInvitationPageDependencies } from "../../../../lib/server/public-guest/public-guest-supabase";
import { loadPersonalizedShareMetadata } from "../../../../lib/server/public-invitation/personalized-share-metadata";
import { createPublicInvitationPageDependencies } from "../../../../lib/server/public-invitation/public-invitation-supabase";
import type { PublicInvitationView } from "../../../../lib/server/public-invitation/public-invitation-types";
import { resolvePublicInvitationRouteSlug } from "../../../../lib/server/public-invitation/resolve-public-invitation-route";
import { PublicInvitationRenderer } from "../public-invitation-renderer";

/** Per request: the slug's CURRENT publication and the named guest are re-resolved every time. */
export const dynamic = "force-dynamic";

/** Same preview card rules as the token route: slug-level only, never the guest. */
export async function generateMetadata({ params }: { params: Promise<{ slug: string; guest: string }> }): Promise<Metadata> {
  const { slug } = await params;
  return loadPersonalizedShareMetadata(slug);
}

function NamedInvitationUnavailable() {
  return (
    <main className="flex min-h-svh items-center justify-center bg-stone-50 px-4">
      <div className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-6 text-center shadow-sm">
        <h1 className="text-base font-semibold text-stone-900">Chưa thể hiển thị thiệp</h1>
        <p className="mt-2 text-sm text-stone-600">Vui lòng thử lại sau ít phút.</p>
      </div>
    </main>
  );
}

/**
 * Named guest link `/i/[alias or slug]/[guest name]` (owner ruling
 * 2026-12-07). The segment resolves to the canonical slug; the credential
 * `"<canonical slug>/<guest name>"` goes through exactly the same personalized
 * pipeline as `/g/[token]` (hash → 0042 resolution → guest overlay, RSVP
 * bound to that guest). Unknown names are a plain not-found, never the
 * generic invitation.
 */
export default async function NamedGuestInvitationPage({ params }: { params: Promise<{ slug: string; guest: string }> }) {
  const { slug: segment, guest } = await params;
  if (!isNamedGuestSlug(guest)) {
    notFound();
  }

  let publicSlug: string | null;
  let view: PublicInvitationView | null;
  try {
    publicSlug = await resolvePublicInvitationRouteSlug(segment, createPublicInvitationPageDependencies().aliases);
    view = publicSlug === null ? null : await loadPersonalizedPublicInvitation(publicSlug, namedGuestCredential(publicSlug, guest), createPersonalizedPublicInvitationPageDependencies());
  } catch {
    console.error("[NamedGuestInvitationPage] Failed to render named invitation");
    return <NamedInvitationUnavailable />;
  }
  if (view === null || publicSlug === null) {
    notFound();
  }

  return (
    <PublicInvitationRenderer
      publicSlug={publicSlug}
      guestToken={namedGuestCredential(publicSlug, guest)}
      rendererKey={view.rendererKey}
      viewModel={view.viewModel}
      sections={view.sections}
    />
  );
}
