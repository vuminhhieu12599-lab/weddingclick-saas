import { createPublicInvitationPageDependencies } from "../../../../lib/server/public-invitation/public-invitation-supabase";
import { createPublicSocialShareCoverGateway } from "../../../../lib/server/public-invitation/public-social-share-supabase";
import { loadPublicInvitationByRoute } from "../../../../lib/server/public-invitation/resolve-public-invitation-route";

export const dynamic = "force-dynamic";

/** Crawlers re-fetch at most daily; a new cover shows up within the hour at the CDN. */
const CACHE_CONTROL = "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400";
const MAX_SOURCE_BYTES = 8 * 1024 * 1024;
const CRAWLER_SAFE_TYPES = new Set(["image/jpeg", "image/png"]);

/**
 * Stable social-share image for /i/[slug].
 *
 * The page used to put a 1-hour signed Storage URL in `og:image`. Zalo fetches
 * the image at once, but Facebook / Messenger fetch it later and cache the
 * URL for weeks, so they got an expired link and showed no picture. This
 * route has a permanent URL on our own domain: it re-signs the PUBLISHED
 * project's current SOCIAL_SHARE_COVER on every miss, streams the bytes, and
 * converts formats crawlers handle badly (WebP, AVIF, HEIC) to JPEG.
 *
 * Exposes only what `og:image` already exposed. Unknown slug, unpublished
 * project or no cover → 404, without saying which.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  try {
    const loaded = await loadPublicInvitationByRoute(slug, createPublicInvitationPageDependencies());
    if (loaded === null) return notFound();
    const cover = await createPublicSocialShareCoverGateway().getSignedSocialShareCover(loaded.publicSlug);
    if (cover === null) return notFound();

    const upstream = await fetch(cover.url, { cache: "no-store" });
    if (!upstream.ok) return notFound();
    const source = Buffer.from(await upstream.arrayBuffer());
    if (source.byteLength === 0 || source.byteLength > MAX_SOURCE_BYTES) return notFound();

    const sourceType = (upstream.headers.get("content-type") ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
    const image = CRAWLER_SAFE_TYPES.has(sourceType) ? { body: source, type: sourceType } : await toJpeg(source);
    if (image === null) return notFound();

    return new Response(new Uint8Array(image.body), {
      status: 200,
      headers: {
        "Content-Type": image.type,
        "Cache-Control": CACHE_CONTROL,
        "X-Robots-Tag": "noindex",
      },
    });
  } catch {
    console.error("[PublicInvitationOgImage] Failed to serve social share image");
    return notFound();
  }
}

/** WebP/AVIF/HEIC → JPEG at the same size (og:image:width/height stay true). `sharp` ships with Next on Vercel. */
async function toJpeg(source: Buffer): Promise<{ body: Buffer; type: string } | null> {
  try {
    const { default: sharp } = await import("sharp");
    const body = await sharp(source).jpeg({ quality: 85 }).toBuffer();
    return { body, type: "image/jpeg" };
  } catch {
    return null;
  }
}

function notFound(): Response {
  return new Response(null, { status: 404, headers: { "Cache-Control": "public, max-age=300, s-maxage=300" } });
}
