import { describe, expect, it } from "vitest";

import { generateAccessToken, hashAccessToken } from "../../auth/access-token-crypto";
import { issueGuestLink } from "../issue-guest-link";
import type { GuestLinkGateway, ReplaceGuestTokenParams } from "../guest-link-types";
import {
  guestNameSlug,
  isNamedGuestCredential,
  isNamedGuestSlug,
  isValidGuestCredential,
  namedGuestCredential,
} from "../named-guest-link";

const PROJECT = "7227b5a1-0927-4773-9632-16d94c3c39ba";
const GUEST = "0b5c2a1e-1111-4222-8333-444455556666";
const SLUG = "wc-2026-000008-groom";

describe("named guest links (owner 2026-12-07)", () => {
  it("turns a Vietnamese display name into a readable slug", () => {
    expect(guestNameSlug("Anh Hùng và gia đình")).toBe("anh-hung-va-gia-dinh");
    expect(guestNameSlug("  Chị Lan & chồng  ")).toBe("chi-lan-chong");
    expect(guestNameSlug("ĐẶNG THỊ ÁNH")).toBe("dang-thi-anh");
    expect(guestNameSlug("!!!")).toBe("khach");
    expect(guestNameSlug("a".repeat(90)).length).toBe(60);
  });

  it("accepts named credentials and keeps the legacy random token valid", () => {
    expect(isNamedGuestSlug("anh-hung-va-gia-dinh-2")).toBe(true);
    expect(isNamedGuestSlug("Anh-Hung")).toBe(false);
    expect(isNamedGuestCredential(namedGuestCredential(SLUG, "anh-hung"))).toBe(true);
    expect(isNamedGuestCredential("anh-hung")).toBe(false);
    expect(isNamedGuestCredential(`${SLUG}/a/b`)).toBe(false);
    expect(isValidGuestCredential(generateAccessToken().rawToken)).toBe(true);
    expect(isValidGuestCredential("x")).toBe(false);
  });

  function gateway(taken: Set<string>, alias: string | null) {
    const writes: ReplaceGuestTokenParams[] = [];
    const fake: GuestLinkGateway<null> = {
      hasPersonalizedGuestEntitlement: async () => true,
      getGuestLinkTarget: async () => ({ invitationVariant: "GROOM", hasIssuedLink: false, revoked: false, packageCode: "PREMIUM", displayName: "Anh Hùng và gia đình" }),
      getInvitationSlug: async () => SLUG,
      getInvitationAlias: async () => alias,
      replaceGuestToken: async (_client, params) => {
        writes.push(params);
        const key = Buffer.from(params.tokenHash).toString("hex");
        return taken.has(key) ? "DUPLICATE_TOKEN" : true;
      },
    };
    return { fake, writes };
  }

  it("issues /i/<alias>/<name>, bound to the canonical slug", async () => {
    const { fake, writes } = gateway(new Set(), "viet-hoang&phuong-thao");
    const issued = await issueGuestLink(PROJECT, GUEST, { action: "ISSUE" }, null, fake);
    expect(issued.invitationPath).toBe("/i/viet-hoang&phuong-thao/anh-hung-va-gia-dinh");
    expect(writes[0]?.tokenHash).toEqual(hashAccessToken(`${SLUG}/anh-hung-va-gia-dinh`));
  });

  it("a namesake in the same wedding gets -2, and the canonical slug is used without an alias", async () => {
    const taken = new Set([Buffer.from(hashAccessToken(`${SLUG}/anh-hung-va-gia-dinh`)).toString("hex")]);
    const { fake } = gateway(taken, null);
    const issued = await issueGuestLink(PROJECT, GUEST, { action: "ISSUE" }, null, fake);
    expect(issued.invitationPath).toBe(`/i/${SLUG}/anh-hung-va-gia-dinh-2`);
  });
});
