import { describe, expect, it } from "vitest";

import { TemplateEditorManifestInvariantError, type TemplateEditorManifestV1 } from "../editor-manifest";
import {
  PRODUCTION_EDITOR_MANIFEST_ERROR_MESSAGES as M,
  PRODUCTION_EDITOR_MANIFESTS,
  createProductionEditorRegistry,
  lookupTemplateEditorManifest,
  validateProductionEditorManifests,
} from "../production-editor-manifests";
import { PRODUCTION_RENDERER_KEYS, PRODUCTION_RENDERER_MANIFESTS } from "../production-renderer-manifests";
import type { RendererProductionManifestV1 } from "../renderer-manifest";
import { ELEGANT_EDITORIAL_V1_EDITOR_MANIFEST } from "../../editor/wedding/elegant-editorial-v1";
import { OUR_WEDDING_STORY_V1_EDITOR_MANIFEST } from "../../editor/wedding/our-wedding-story-v1";
import { OUR_WEDDING_STORY_V2_EDITOR_MANIFEST } from "../../editor/wedding/our-wedding-story-v2";
import { ROMANTIC_MINIMAL_V1_EDITOR_MANIFEST } from "../../editor/wedding/romantic-minimal-v1";
import { SE_DUYEN_V1_EDITOR_MANIFEST } from "../../editor/wedding/se-duyen-v1";
import { SE_DUYEN_V2_EDITOR_MANIFEST } from "../../editor/wedding/se-duyen-v2";
import { HONG_AN_V1_EDITOR_MANIFEST } from "../../editor/wedding/hong-an-v1";
import { HONG_AN_V2_EDITOR_MANIFEST } from "../../editor/wedding/hong-an-v2";
import { KHAN_VOAN_V1_EDITOR_MANIFEST } from "../../editor/wedding/khan-voan-v1";
import { REM_NHUNG_V1_EDITOR_MANIFEST } from "../../editor/wedding/rem-nhung-v1";
import { VIETNAMESE_HERITAGE_V1_EDITOR_MANIFEST } from "../../editor/wedding/vietnamese-heritage-v1";
import { VIETNAMESE_HERITAGE_V2_EDITOR_MANIFEST } from "../../editor/wedding/vietnamese-heritage-v2";

/** TE-02 — production editor registry and the production editor manifests (docs/DECISIONS.md "TE-02"; RM-02 adds the third). */

const EE_KEY = "wedding.elegant-editorial.v1";
const VH_KEY = "wedding.vietnamese-heritage.v1";
const RM_KEY = "wedding.romantic-minimal.v1";
const OWS_KEY = "wedding.our-wedding-story.v1";
const VH2_KEY = "wedding.vietnamese-heritage.v2";
const OWS2_KEY = "wedding.our-wedding-story.v2";
const SD_KEY = "wedding.se-duyen.v1";
const SD2_KEY = "wedding.se-duyen.v2";
const HA_KEY = "wedding.hong-an.v1";
const HA2_KEY = "wedding.hong-an.v2";
const KV_KEY = "wedding.khan-voan.v1";
const RN_KEY = "wedding.rem-nhung.v1";

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function expectFail(run: () => unknown, message: string): void {
  let caught: unknown;
  try {
    run();
  } catch (error) {
    caught = error;
  }
  expect(caught).toBeInstanceOf(TemplateEditorManifestInvariantError);
  expect((caught as Error).message).toBe(message);
}

/** A renderer manifest list with one capability switched off for one key. */
function withCapability(rendererKey: string, section: string, value: boolean): RendererProductionManifestV1[] {
  return PRODUCTION_RENDERER_MANIFESTS.map((manifest) => {
    if (manifest.compatibility.rendererKey !== rendererKey) return manifest;
    const copy = clone(manifest) as unknown as {
      compatibility: { sectionCapabilities: Record<string, boolean> };
    };
    copy.compatibility.sectionCapabilities[section] = value;
    return copy as unknown as RendererProductionManifestV1;
  });
}

const EDITORS = [
  ELEGANT_EDITORIAL_V1_EDITOR_MANIFEST,
  VIETNAMESE_HERITAGE_V1_EDITOR_MANIFEST,
  ROMANTIC_MINIMAL_V1_EDITOR_MANIFEST,
  OUR_WEDDING_STORY_V1_EDITOR_MANIFEST,
  VIETNAMESE_HERITAGE_V2_EDITOR_MANIFEST,
  OUR_WEDDING_STORY_V2_EDITOR_MANIFEST,
  SE_DUYEN_V1_EDITOR_MANIFEST,
  SE_DUYEN_V2_EDITOR_MANIFEST,
  HONG_AN_V1_EDITOR_MANIFEST,
  HONG_AN_V2_EDITOR_MANIFEST,
  KHAN_VOAN_V1_EDITOR_MANIFEST,
  REM_NHUNG_V1_EDITOR_MANIFEST,
];

describe("E. production editor registry / cross-manifest validation", () => {
  it("editor key list equals the production renderer key list, in order", () => {
    expect(PRODUCTION_EDITOR_MANIFESTS.map((manifest) => manifest.rendererKey)).toStrictEqual([...PRODUCTION_RENDERER_KEYS]);
    expect([...PRODUCTION_RENDERER_KEYS]).toStrictEqual([EE_KEY, VH_KEY, RM_KEY, OWS_KEY, VH2_KEY, OWS2_KEY, SD_KEY, SD2_KEY, HA_KEY, HA2_KEY, KV_KEY, RN_KEY]);
  });

  it("the production list is frozen and holds fresh validated copies", () => {
    expect(Object.isFrozen(PRODUCTION_EDITOR_MANIFESTS)).toBe(true);
    expect(PRODUCTION_EDITOR_MANIFESTS[0]).not.toBe(ELEGANT_EDITORIAL_V1_EDITOR_MANIFEST);
    expect(PRODUCTION_EDITOR_MANIFESTS[0]).toStrictEqual(ELEGANT_EDITORIAL_V1_EDITOR_MANIFEST);
    expect(PRODUCTION_EDITOR_MANIFESTS[1]).toStrictEqual(VIETNAMESE_HERITAGE_V1_EDITOR_MANIFEST);
    expect(PRODUCTION_EDITOR_MANIFESTS[2]).not.toBe(ROMANTIC_MINIMAL_V1_EDITOR_MANIFEST);
    expect(PRODUCTION_EDITOR_MANIFESTS[2]).toStrictEqual(ROMANTIC_MINIMAL_V1_EDITOR_MANIFEST);
    expect(PRODUCTION_EDITOR_MANIFESTS[3]).not.toBe(OUR_WEDDING_STORY_V1_EDITOR_MANIFEST);
    expect(PRODUCTION_EDITOR_MANIFESTS[3]).toStrictEqual(OUR_WEDDING_STORY_V1_EDITOR_MANIFEST);
    // VH-V2-01: appended fifth; the v2 editor contract is v1's with only its renderer key changed.
    expect(PRODUCTION_EDITOR_MANIFESTS[4]).not.toBe(VIETNAMESE_HERITAGE_V2_EDITOR_MANIFEST);
    expect(PRODUCTION_EDITOR_MANIFESTS[4]).toStrictEqual(VIETNAMESE_HERITAGE_V2_EDITOR_MANIFEST);
    expect({ ...VIETNAMESE_HERITAGE_V2_EDITOR_MANIFEST, rendererKey: VH_KEY }).toStrictEqual(VIETNAMESE_HERITAGE_V1_EDITOR_MANIFEST);
    // OWS-V2-01: appended sixth; likewise v1's editor contract with only its renderer key changed.
    expect(PRODUCTION_EDITOR_MANIFESTS[5]).not.toBe(OUR_WEDDING_STORY_V2_EDITOR_MANIFEST);
    expect(PRODUCTION_EDITOR_MANIFESTS[5]).toStrictEqual(OUR_WEDDING_STORY_V2_EDITOR_MANIFEST);
    expect({ ...OUR_WEDDING_STORY_V2_EDITOR_MANIFEST, rendererKey: OWS_KEY }).toStrictEqual(OUR_WEDDING_STORY_V1_EDITOR_MANIFEST);
    for (const manifest of PRODUCTION_EDITOR_MANIFESTS) {
      expect(Object.isFrozen(manifest)).toBe(true);
      expect(Object.isFrozen(manifest.mediaSlots)).toBe(true);
    }
  });

  it("rejects a non-array list", () => {
    expectFail(() => validateProductionEditorManifests({} as unknown as unknown[], PRODUCTION_RENDERER_MANIFESTS), M.MANIFEST_LIST);
  });

  it("rejects a duplicate rendererKey", () => {
    expectFail(
      () => validateProductionEditorManifests([...EDITORS, ELEGANT_EDITORIAL_V1_EDITOR_MANIFEST], PRODUCTION_RENDERER_MANIFESTS),
      M.DUPLICATE_RENDERER_KEY,
    );
  });

  it("rejects a missing editor manifest", () => {
    expectFail(() => validateProductionEditorManifests([ELEGANT_EDITORIAL_V1_EDITOR_MANIFEST], PRODUCTION_RENDERER_MANIFESTS), M.MISSING_EDITOR_MANIFEST);
  });

  it("rejects an orphan editor manifest (exact key; no normalization or alias)", () => {
    for (const rendererKey of ["wedding.romantic-minimal.v2", "wedding.elegant-editorial.v2", "Wedding.elegant-editorial.v1", "wedding.elegant-editorial"]) {
      const orphan = { ...clone(ELEGANT_EDITORIAL_V1_EDITOR_MANIFEST), rendererKey };
      expectFail(() => validateProductionEditorManifests([...EDITORS, orphan], PRODUCTION_RENDERER_MANIFESTS), M.ORPHAN_EDITOR_MANIFEST);
    }
  });

  it("rejects an order different from the production renderer manifests", () => {
    expectFail(() => validateProductionEditorManifests([...EDITORS].reverse(), PRODUCTION_RENDERER_MANIFESTS), M.ORDER_MISMATCH);
  });

  it("rejects a malformed editor manifest with the validator's own error", () => {
    const broken = { ...clone(VIETNAMESE_HERITAGE_V1_EDITOR_MANIFEST), mediaSlots: [] };
    expect(() => validateProductionEditorManifests([ELEGANT_EDITORIAL_V1_EDITOR_MANIFEST, broken, ROMANTIC_MINIMAL_V1_EDITOR_MANIFEST, OUR_WEDDING_STORY_V1_EDITOR_MANIFEST, VIETNAMESE_HERITAGE_V2_EDITOR_MANIFEST, OUR_WEDDING_STORY_V2_EDITOR_MANIFEST, SE_DUYEN_V1_EDITOR_MANIFEST, SE_DUYEN_V2_EDITOR_MANIFEST, HONG_AN_V1_EDITOR_MANIFEST, HONG_AN_V2_EDITOR_MANIFEST, KHAN_VOAN_V1_EDITOR_MANIFEST, REM_NHUNG_V1_EDITOR_MANIFEST], PRODUCTION_RENDERER_MANIFESTS)).toThrow(
      TemplateEditorManifestInvariantError,
    );
  });

  it("rejects a section-backed content item whose section is not capable", () => {
    expectFail(() => validateProductionEditorManifests(EDITORS, withCapability(EE_KEY, "loveStory", false)), M.CONTENT_SECTION_NOT_CAPABLE);
    expectFail(() => validateProductionEditorManifests(EDITORS, withCapability(VH_KEY, "music", false)), M.CONTENT_SECTION_NOT_CAPABLE);
    const withMessage = clone(VIETNAMESE_HERITAGE_V1_EDITOR_MANIFEST) as unknown as { contentItems: unknown[] };
    withMessage.contentItems.push({ key: "INVITATION_MESSAGE", label: "Lời mời", hint: "Lời mời.", requirement: "OPTIONAL", sectionKey: "invitationMessage" });
    expectFail(
      () => validateProductionEditorManifests([ELEGANT_EDITORIAL_V1_EDITOR_MANIFEST, withMessage, ROMANTIC_MINIMAL_V1_EDITOR_MANIFEST, OUR_WEDDING_STORY_V1_EDITOR_MANIFEST, VIETNAMESE_HERITAGE_V2_EDITOR_MANIFEST, OUR_WEDDING_STORY_V2_EDITOR_MANIFEST, SE_DUYEN_V1_EDITOR_MANIFEST, SE_DUYEN_V2_EDITOR_MANIFEST, HONG_AN_V1_EDITOR_MANIFEST, HONG_AN_V2_EDITOR_MANIFEST, KHAN_VOAN_V1_EDITOR_MANIFEST, REM_NHUNG_V1_EDITOR_MANIFEST], PRODUCTION_RENDERER_MANIFESTS),
      M.CONTENT_SECTION_NOT_CAPABLE,
    );
  });

  it("rejects a section-linked media slot whose section is not capable", () => {
    expectFail(() => validateProductionEditorManifests(EDITORS, withCapability(VH_KEY, "gallery", false)), M.SLOT_SECTION_NOT_CAPABLE);
    const photoStorySlot = clone(VIETNAMESE_HERITAGE_V1_EDITOR_MANIFEST) as unknown as { mediaSlots: Record<string, unknown>[] };
    photoStorySlot.mediaSlots.push({ ...photoStorySlot.mediaSlots[3], key: "storyStrip", sectionKey: "photoStory" });
    expectFail(
      () => validateProductionEditorManifests([ELEGANT_EDITORIAL_V1_EDITOR_MANIFEST, photoStorySlot, ROMANTIC_MINIMAL_V1_EDITOR_MANIFEST, OUR_WEDDING_STORY_V1_EDITOR_MANIFEST, VIETNAMESE_HERITAGE_V2_EDITOR_MANIFEST, OUR_WEDDING_STORY_V2_EDITOR_MANIFEST, SE_DUYEN_V1_EDITOR_MANIFEST, SE_DUYEN_V2_EDITOR_MANIFEST, HONG_AN_V1_EDITOR_MANIFEST, HONG_AN_V2_EDITOR_MANIFEST, KHAN_VOAN_V1_EDITOR_MANIFEST, REM_NHUNG_V1_EDITOR_MANIFEST], PRODUCTION_RENDERER_MANIFESTS),
      M.SLOT_SECTION_NOT_CAPABLE,
    );
  });

  it("lookup is exact-key, registry-owned and has no fallback", () => {
    expect(lookupTemplateEditorManifest(EE_KEY)).toStrictEqual(PRODUCTION_EDITOR_MANIFESTS[0]);
    expect(lookupTemplateEditorManifest(VH_KEY)).toStrictEqual(PRODUCTION_EDITOR_MANIFESTS[1]);
    expect(lookupTemplateEditorManifest(RM_KEY)).toStrictEqual(PRODUCTION_EDITOR_MANIFESTS[2]);
    expect(lookupTemplateEditorManifest(OWS_KEY)).toStrictEqual(PRODUCTION_EDITOR_MANIFESTS[3]);
    expect(lookupTemplateEditorManifest(VH2_KEY)).toStrictEqual(PRODUCTION_EDITOR_MANIFESTS[4]);
    expect(lookupTemplateEditorManifest(OWS2_KEY)).toStrictEqual(PRODUCTION_EDITOR_MANIFESTS[5]);
    expect(lookupTemplateEditorManifest(SD_KEY)).toStrictEqual(PRODUCTION_EDITOR_MANIFESTS[6]);
    expect(Object.isFrozen(lookupTemplateEditorManifest(VH_KEY)?.mediaSlots[0])).toBe(true);
    expect(lookupTemplateEditorManifest(VH_KEY)).toBe(lookupTemplateEditorManifest(VH_KEY));
    for (const key of ["", "wedding.vietnamese-heritage", "wedding.vietnamese-heritage.v3", ` ${VH_KEY}`, VH_KEY.toUpperCase(), "wedding.romantic-minimal", `${RM_KEY} `, "latest", "wedding.our-wedding-story.v3", "wedding.our-wedding-story"]) {
      expect(lookupTemplateEditorManifest(key)).toBeUndefined();
    }
  });

  it("a registry built from caller objects is unaffected by later mutation", () => {
    const editors = clone(EDITORS) as unknown as TemplateEditorManifestV1[];
    const registry = createProductionEditorRegistry(editors, PRODUCTION_RENDERER_MANIFESTS);
    (editors[1] as unknown as { mediaSlots: Record<string, unknown>[] }).mediaSlots[1]!.maxCount = 9;
    expect(registry.lookupEditorManifest(VH_KEY)?.mediaSlots[1]?.maxCount).toBe(3);
  });
});

describe("F. exact production editor manifests", () => {
  it("Elegant Editorial v1: LEGACY_ROLES, no slots, exact content items", () => {
    const manifest = lookupTemplateEditorManifest(EE_KEY);
    expect(manifest?.schemaVersion).toBe(1);
    expect(manifest?.mediaModel).toBe("LEGACY_ROLES");
    expect(manifest?.mediaSlots).toStrictEqual([]);
    expect(manifest?.contentItems.map((item) => [item.key, item.requirement, item.sectionKey])).toStrictEqual([
      ["COUPLE", "REQUIRED", null],
      ["EVENTS", "REQUIRED", null],
      ["FAMILIES", "RECOMMENDED", null],
      ["LOVE_STORY", "OPTIONAL", "loveStory"],
      ["TIMELINE", "OPTIONAL", "timeline"],
      ["DRESS_CODE", "OPTIONAL", "dressCode"],
      ["GIFT", "OPTIONAL", "gift"],
      ["MUSIC", "OPTIONAL", "music"],
    ]);
    expect(manifest?.contentItems.slice(0, 3).map((item) => item.label)).toStrictEqual(["Cô dâu & chú rể", "Sự kiện", "Gia đình hai bên"]);
  });

  it("Vietnamese Heritage v1: TEMPLATE_SLOTS, exact content items", () => {
    const manifest = lookupTemplateEditorManifest(VH_KEY);
    expect(manifest?.mediaModel).toBe("TEMPLATE_SLOTS");
    expect(manifest?.contentItems.map((item) => [item.key, item.requirement, item.sectionKey])).toStrictEqual([
      ["COUPLE", "REQUIRED", null],
      ["EVENTS", "REQUIRED", null],
      ["FAMILIES", "RECOMMENDED", null],
      ["LOVE_STORY", "OPTIONAL", "loveStory"],
      ["TIMELINE", "OPTIONAL", "timeline"],
      ["DRESS_CODE", "OPTIONAL", "dressCode"],
      ["GIFT", "OPTIONAL", "gift"],
      ["MUSIC", "OPTIONAL", "music"],
    ]);
  });

  it("Vietnamese Heritage v1: exact media slots", () => {
    const slots = lookupTemplateEditorManifest(VH_KEY)?.mediaSlots.map((slot) => ({
      key: slot.key,
      label: slot.label,
      cardinality: slot.cardinality,
      requirement: slot.requirement,
      minCount: slot.minCount,
      recommendedCount: slot.recommendedCount,
      maxCount: slot.maxCount,
      orientation: slot.orientation,
      aspectRatioHint: slot.aspectRatioHint,
      sectionKey: slot.sectionKey,
    }));
    expect(slots).toStrictEqual([
      { key: "heroPhoto", label: "Ảnh chính", cardinality: "SINGLE", requirement: "RECOMMENDED", minCount: 0, recommendedCount: 1, maxCount: 1, orientation: "PORTRAIT", aspectRatioHint: null, sectionKey: null },
      { key: "portraitCluster", label: "Cụm ảnh ba khung", cardinality: "ORDERED_MULTI", requirement: "RECOMMENDED", minCount: 0, recommendedCount: 3, maxCount: 3, orientation: "PORTRAIT", aspectRatioHint: null, sectionKey: null },
      { key: "loveStoryPhoto", label: "Ảnh chuyện tình yêu", cardinality: "SINGLE", requirement: "OPTIONAL", minCount: 0, recommendedCount: 0, maxCount: 1, orientation: "ANY", aspectRatioHint: null, sectionKey: "loveStory" },
      { key: "gallery", label: "Album ảnh", cardinality: "ORDERED_MULTI", requirement: "OPTIONAL", minCount: 0, recommendedCount: 0, maxCount: null, orientation: "ANY", aspectRatioHint: null, sectionKey: "gallery" },
    ]);
  });

  it("portraitCluster is exactly recommended 3 / max 3 and names positions, not people", () => {
    const cluster = lookupTemplateEditorManifest(VH_KEY)?.mediaSlots.find((slot) => slot.key === "portraitCluster");
    expect(cluster?.recommendedCount).toBe(3);
    expect(cluster?.maxCount).toBe(3);
    expect(cluster?.hint).toContain("1, 2, 3");
  });

  // OWS-01: the one approved exception is exactly groomPortrait / bridePortrait of Our Wedding Story (v1, and v2 by OWS-V2-01).
  it("no slot key carries groom/couple/bride semantics, except the person-bound portraits of OWS-01 and Khăn Voan v1", () => {
    for (const manifest of PRODUCTION_EDITOR_MANIFESTS) {
      const semantic = manifest.mediaSlots.filter((slot) => /groom|bride|couple/i.test(slot.key));
      expect(semantic.map((slot) => [slot.key, slot.cardinality, slot.maxCount]), manifest.rendererKey).toStrictEqual(
        manifest.rendererKey === OWS_KEY || manifest.rendererKey === OWS2_KEY || manifest.rendererKey === KV_KEY || manifest.rendererKey === RN_KEY
          ? [
              ["groomPortrait", "SINGLE", 1],
              ["bridePortrait", "SINGLE", 1],
            ]
          : [],
      );
    }
  });

  // SD-V1: Se Duyên v1 is the first renderer that really draws the customer's
  // invitation message, so the blanket "nobody has one" rule becomes the real
  // invariant: an INVITATION_MESSAGE item exists exactly where the capability
  // is true, and only there. SD-V2-01: v2 draws it too, on the same ivory
  // plate, so both Se Duyên versions are capable and both carry the item.
  // HA-INTEGRATION-01: Hồng Ân v1 draws it in "Hân Hoan Báo Tin", so it is
  // capable and carries the item too.
  it("an INVITATION_MESSAGE item exists exactly where the renderer capability is true", () => {
    const capableKeys = PRODUCTION_RENDERER_MANIFESTS.filter(
      (renderer) => renderer.compatibility.sectionCapabilities.invitationMessage,
    ).map((renderer) => renderer.compatibility.rendererKey);
    expect(capableKeys).toStrictEqual([SD_KEY, SD2_KEY, HA_KEY, HA2_KEY, KV_KEY]);
    for (const manifest of PRODUCTION_EDITOR_MANIFESTS) {
      expect(
        manifest.contentItems.some((item) => item.key === "INVITATION_MESSAGE"),
        manifest.rendererKey,
      ).toBe(capableKeys.includes(manifest.rendererKey));
    }
    for (const renderer of PRODUCTION_RENDERER_MANIFESTS.filter(
      (entry) => ![SD_KEY, SD2_KEY, HA_KEY, HA2_KEY, KV_KEY].includes(entry.compatibility.rendererKey),
    )) {
      expect(renderer.compatibility.sectionCapabilities.invitationMessage).toBe(false);
    }
  });

  it("only COUPLE and EVENTS are REQUIRED; no media slot is REQUIRED", () => {
    for (const manifest of PRODUCTION_EDITOR_MANIFESTS) {
      expect(manifest.contentItems.filter((item) => item.requirement === "REQUIRED").map((item) => item.key)).toStrictEqual(["COUPLE", "EVENTS"]);
      for (const slot of manifest.mediaSlots) expect(slot.minCount).toBe(0);
    }
  });

  it("manifests carry no variant-specific field", () => {
    const json = JSON.stringify(PRODUCTION_EDITOR_MANIFESTS);
    expect(json).not.toMatch(/"variant"|"COMMON"|"GROOM"|"BRIDE"/);
  });
});
