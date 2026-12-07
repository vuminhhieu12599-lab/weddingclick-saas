import { isValidRawAccessTokenShape } from "../auth/access-token-crypto";

/**
 * Named guest links (Product Owner ruling 2026-12-07, overriding the earlier
 * opaque-token rule for guest links only): the guest's link reads like the
 * guest's name, e.g. `/i/viet-hoang&phuong-thao/anh-hung-va-gia-dinh`.
 *
 * The owner accepted that such a link can be guessed. It is still stored the
 * existing way: the credential `"<canonical slug>/<name slug>"` is hashed into
 * `guests.token_hash` (globally UNIQUE; the canonical slug keeps two weddings'
 * "anh-hung-va-gia-dinh" apart), so resolution, RSVP binding, revocation and
 * the 0042 RPCs are unchanged. Customer / portal / review links keep their
 * random tokens.
 */

export const NAMED_GUEST_SLUG_MAX_LENGTH = 60;
const NAME_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const CANONICAL_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** "Anh Hùng & gia đình" → "anh-hung-gia-dinh"; never empty ("khach" when nothing is left). */
export function guestNameSlug(displayName: string): string {
  const ascii = displayName
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const cut = ascii.slice(0, NAMED_GUEST_SLUG_MAX_LENGTH).replace(/-+$/g, "");
  return cut.length > 0 ? cut : "khach";
}

/** The n-th candidate for a name: the bare slug, then `-2`, `-3`, … for namesakes in the same wedding. */
export function guestNameSlugCandidate(nameSlug: string, attempt: number): string {
  return attempt <= 1 ? nameSlug : `${nameSlug}-${String(attempt)}`;
}

export function isNamedGuestSlug(value: string): boolean {
  return value.length <= NAMED_GUEST_SLUG_MAX_LENGTH + 4 && NAME_SLUG_PATTERN.test(value);
}

/** The hashed credential of a named link: bound to the invitation's canonical slug. */
export function namedGuestCredential(canonicalSlug: string, nameSlug: string): string {
  return `${canonicalSlug}/${nameSlug}`;
}

export function isNamedGuestCredential(value: string): boolean {
  const separator = value.indexOf("/");
  if (separator <= 0 || separator !== value.lastIndexOf("/") || value.length > 200) return false;
  return CANONICAL_SLUG_PATTERN.test(value.slice(0, separator)) && isNamedGuestSlug(value.slice(separator + 1));
}

/** A guest credential is either the legacy 43-character random token or a named credential. */
export function isValidGuestCredential(value: string): boolean {
  return isValidRawAccessTokenShape(value) || isNamedGuestCredential(value);
}

/** `/i/<alias or slug>/<name slug>` — the pretty guest path. */
export function buildNamedGuestInvitationPath(routeSegment: string, nameSlug: string): string {
  return `/i/${routeSegment}/${nameSlug}`;
}
