import type { RendererProductionManifestV1 } from "../../../core/renderer-manifest";

/**
 * Rèm Nhung v1 — production renderer manifest (`wedding.rem-nhung.v1`).
 *
 * Data only. The velvet stage-curtain invitation approved by the owner on
 * 2026-12-07 (prototype "bản thử 8"): a hanging playbill card on the closed
 * curtain, the couple's photo when it opens, crimson and ivory acts below.
 * Before the first paying customer publishes on it this version may still
 * change in place; after that, visual changes go to v2 (CLAUDE.md hard rule 5).
 */
export const REM_NHUNG_V1_MANIFEST: RendererProductionManifestV1 = {
  identity: {
    eventType: "WEDDING",
    templateCode: "rem-nhung",
    versionNumber: 1,
    displayName: "Rèm Nhung",
  },
  compatibility: {
    rendererKey: "wedding.rem-nhung.v1",
    supportedPayloadSchemaVersions: [1],
    supportedVariants: ["COMMON", "GROOM", "BRIDE"],
    sectionCapabilities: {
      invitationMessage: false,
      loveStory: true,
      gallery: true,
      music: true,
      gift: true,
      timeline: false,
      dressCode: false,
      photoStory: false,
    },
  },
  design: {
    schemaVersion: 1,
    palettes: ["crimson-velvet"],
    fontPresets: ["rem-nhung-classic"],
    effectPresets: ["STANDARD"],
    sectionSettingsSchema: {
      loveStory: { type: "boolean" },
      gallery: { type: "boolean" },
      music: { type: "boolean" },
      gift: { type: "boolean" },
    },
    designSettingsSchema: {},
  },
};
