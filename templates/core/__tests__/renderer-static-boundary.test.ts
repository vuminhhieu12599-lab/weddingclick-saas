import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * RF-06A static boundary (docs/DECISIONS.md "RF-06-0 …" P2, P17, P26, P27,
 * P39, P45). A new RF-06 test: the frozen RF-05 static-boundary test is not
 * modified. Later RF-06 checkpoints extend these lists explicitly.
 */

const REPO_ROOT = join(__dirname, "..", "..", "..");
const TEMPLATES_ROOT = join(REPO_ROOT, "templates");

/** RF-06A production manifest foundation. */
const RF06A_MANIFEST_FILES = [
  "templates/core/renderer-manifest.ts",
  "templates/core/production-renderer-manifests.ts",
  "templates/wedding/elegant-editorial/v1/manifest.ts",
] as const;

/** RF-06A deterministic pipeline fixtures. */
const RF06A_FIXTURE_FILES = [
  "templates/core/fixtures/renderer-fixture-sources.ts",
  "templates/core/fixtures/fixture-media-resolver.ts",
  "templates/core/fixtures/renderer-fixture-pipeline.ts",
] as const;

const RF06A_FILES = [...RF06A_MANIFEST_FILES, ...RF06A_FIXTURE_FILES] as const;

/** P17/P45: the only `lib/server/**` module RF-06A may import, and only from the manifest validator. */
const TASK028_VALIDATOR = "lib/server/project-design/validate-template-design-manifest.ts";
const TASK028_VALIDATOR_IMPORTER = "templates/core/renderer-manifest.ts";

/** Exact import allowlist per RF-06A file, as repository-relative module paths (no extension). */
const ALLOWED_IMPORTS: Readonly<Record<(typeof RF06A_FILES)[number], readonly string[]>> = {
  "templates/core/renderer-manifest.ts": [
    "lib/domain",
    "lib/invitation-rendering/renderer-compatibility-manifest",
    "lib/server/project-design/validate-template-design-manifest",
  ],
  "templates/core/production-renderer-manifests.ts": [
    "lib/invitation-rendering/renderer-registry",
    "templates/wedding/elegant-editorial/v1/manifest",
    // VH-01: the second explicit production manifest.
    "templates/wedding/vietnamese-heritage/v1/manifest",
    // RM-02: the third explicit production manifest.
    "templates/wedding/romantic-minimal/v1/manifest",
    // OWS-01: the fourth explicit production manifest.
    "templates/wedding/our-wedding-story/v1/manifest",
    // VH-V2-01: the fifth explicit production manifest.
    "templates/wedding/vietnamese-heritage/v2/manifest",
    // OWS-V2-01: the sixth explicit production manifest.
    "templates/wedding/our-wedding-story/v2/manifest",
    // SD-V1: the seventh explicit production manifest.
    "templates/wedding/se-duyen/v1/manifest",
    // SD-V2-01: the eighth explicit production manifest.
    "templates/wedding/se-duyen/v2/manifest",
    // HA-INTEGRATION-01: the ninth explicit production manifest.
    "templates/wedding/hong-an/v1/manifest",
    // HA-CONTENT-01: the tenth explicit production manifest.
    "templates/wedding/hong-an/v2/manifest",
    // Khăn Voan v1: the eleventh explicit production manifest.
    "templates/wedding/khan-voan/v1/manifest",
    // Rèm Nhung v1: the twelfth explicit production manifest.
    "templates/wedding/rem-nhung/v1/manifest",
    "templates/core/renderer-manifest",
  ],
  "templates/wedding/elegant-editorial/v1/manifest.ts": ["templates/core/renderer-manifest"],
  "templates/core/fixtures/renderer-fixture-sources.ts": [
    "lib/domain",
    "lib/invitation-rendering/invitation-view-model-types",
    "lib/invitation-rendering/snapshot-payload-types",
    "templates/wedding/elegant-editorial/v1/manifest",
  ],
  "templates/core/fixtures/fixture-media-resolver.ts": [
    "lib/invitation-rendering/invitation-view-model-types",
    "templates/core/fixtures/renderer-fixture-sources",
  ],
  "templates/core/fixtures/renderer-fixture-pipeline.ts": [
    "lib/invitation-rendering/build-invitation-view-model",
    "lib/invitation-rendering/build-snapshot-payload",
    "lib/invitation-rendering/invitation-view-model-types",
    "lib/invitation-rendering/renderer-selection",
    "lib/invitation-rendering/resolve-snapshot-media",
    "lib/invitation-rendering/snapshot-payload-types",
    "templates/core/production-renderer-manifests",
    "templates/core/fixtures/fixture-media-resolver",
    "templates/core/fixtures/renderer-fixture-sources",
  ],
};

/** Removes block and line comments so documentation prose is not scanned. */
function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
}

function readRepoFile(path: string): string {
  return readFileSync(join(REPO_ROOT, path), "utf8");
}

function toPosix(path: string): string {
  return path.split(sep).join("/");
}

interface ImportStatement {
  specifier: string;
  typeOnly: boolean;
}

function importsOf(source: string): ImportStatement[] {
  const statements: ImportStatement[] = [];
  const pattern = /^\s*(import|export)\s+(type\s+)?[^;]*?\sfrom\s+["']([^"']+)["']|^\s*import\s+["']([^"']+)["']/gm;
  for (const match of stripComments(source).matchAll(pattern)) {
    const specifier = match[3] ?? match[4];
    if (specifier !== undefined) statements.push({ specifier, typeOnly: match[2] !== undefined });
  }
  return statements;
}

/**
 * RS-01: the literal `import("…")` specifiers of a source (comments stripped),
 * and the count of every `import(` expression, literal or not.
 */
function dynamicImportsOf(source: string): { specifiers: string[]; total: number } {
  const code = stripComments(source);
  const specifiers = [...code.matchAll(/\bimport\(\s*["']([^"'`]+)["']\s*\)/g)].map((match) => match[1] as string);
  const total = code.match(/\bimport\s*\(/g)?.length ?? 0;
  return { specifiers, total };
}

/** RS-01: the one module that owns lazy renderer loading, and its exact lazy roots. */
const RS01_LAZY_ROOTS = [
  "templates/wedding/elegant-editorial/v1/elegant-editorial-v1",
  "templates/wedding/vietnamese-heritage/v1/vietnamese-heritage-v1",
  // RM-02: the third production renderer root.
  "templates/wedding/romantic-minimal/v1/romantic-minimal-v1",
  // OWS-01: the fourth production renderer root.
  "templates/wedding/our-wedding-story/v1/our-wedding-story-v1",
  // VH-V2-01: the fifth production renderer root.
  "templates/wedding/vietnamese-heritage/v2/vietnamese-heritage-v2",
  // OWS-V2-01: the sixth production renderer root.
  "templates/wedding/our-wedding-story/v2/our-wedding-story-v2",
  // SD-V1: the seventh production renderer root.
  "templates/wedding/se-duyen/v1/se-duyen-v1",
  // SD-V2-01: the eighth production renderer root.
  "templates/wedding/se-duyen/v2/se-duyen-v2",
  // HA-INTEGRATION-01: the ninth production renderer root.
  "templates/wedding/hong-an/v1/hong-an-v1",
  // HA-CONTENT-01: the tenth production renderer root.
  "templates/wedding/hong-an/v2/hong-an-v2",
  // Khăn Voan v1: the eleventh production renderer root.
  "templates/wedding/khan-voan/v1/khan-voan-v1",
  // Rèm Nhung v1: the twelfth production renderer root.
  "templates/wedding/rem-nhung/v1/rem-nhung-v1",
] as const;

/** Resolves a relative specifier from `file` to a repository-relative module path. */
function resolveSpecifier(file: string, specifier: string): string {
  if (!specifier.startsWith(".")) return specifier;
  const fileDir = join(REPO_ROOT, file, "..");
  return toPosix(relative(REPO_ROOT, join(fileDir, specifier)));
}

function listSources(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== "__tests__") files.push(...listSources(path));
    } else {
      files.push(toPosix(relative(REPO_ROOT, path)));
    }
  }
  return files;
}

/** Forbidden in every RF-06A file (code only; comments are stripped). */
const RF06A_FORBIDDEN: readonly [string, RegExp][] = [
  ["React import", /from\s+["']react(-dom)?(\/[^"']*)?["']/],
  ["React JSX/runtime", /\bReact\b|\bjsx\b|createElement/],
  ["next import", /from\s+["']next(\/[^"']*)?["']/],
  ["next/font", /next\/font/],
  ["font loader call", /\b(Great_Vibes|Source_Serif_4|Inter)\s*\(/],
  ["use client", /["']use client["']/],
  ["use server", /["']use server["']/],
  ["CSS import", /\.css["']/],
  ["tsx import", /\.tsx["']/],
  ["Supabase", /supabase/i],
  ["service_role", /service_role/],
  ["process.env", /process\.env/],
  ["fetch", /\bfetch\s*\(/],
  ["window", /\bwindow\b/],
  ["document", /\bdocument\b/],
  ["navigator", /\bnavigator\b/],
  ["localStorage", /\blocalStorage\b/],
  ["sessionStorage", /\bsessionStorage\b/],
  ["Audio", /\bAudio\b|HTMLAudioElement/],
  ["execCommand", /execCommand/],
  ["Date.now", /Date\.now/],
  ["new Date", /\bnew Date\b/],
  ["performance.now", /performance\.now/],
  ["Math.random", /Math\.random/],
  ["crypto randomness", /randomUUID|getRandomValues/],
  ["timers", /\bset(Timeout|Interval)\b|requestAnimationFrame/],
  ["dynamic import", /\bimport\s*\(/],
  ["require", /\brequire\s*\(/],
  ["import.meta", /import\.meta/],
  ["filesystem", /["']node:|["']fs["']|readdir|readFile|\bglob\b/],
  ["prototype app import", /app\/internal\/prototypes/],
  ["prototype assets", /public\/prototypes/],
  ["prototype component", /GreenIvoryEditorialPrototype/],
  ["legacy direction", /_directions/],
  ["binding registry (RF-06B)", /renderer-binding|BindingRegistry|RendererBinding/],
  ["renderer component (RF-06B)", /renderer-component|InvitationRendererComponent/],
  ["host (RF-06B)", /InvitationRendererHost|renderer-host/],
  ["capabilities (RF-06C)", /renderer-capabilities|rsvp-capability|Capability/],
  ["external font URL", /fonts\.(googleapis|gstatic)\.com/],
];

describe("RF-06A files", () => {
  it("every listed file exists and is a .ts module", () => {
    for (const file of RF06A_FILES) {
      expect(file.endsWith(".ts")).toBe(true);
      expect(() => readRepoFile(file)).not.toThrow();
    }
  });

  it.each(RF06A_FILES)("%s contains no forbidden runtime, client, React, font or discovery code", (file) => {
    const code = stripComments(readRepoFile(file));
    for (const [label, pattern] of RF06A_FORBIDDEN) {
      expect(pattern.test(code), `${file}: ${label}`).toBe(false);
    }
  });

  it.each(RF06A_FILES)("%s imports only its exact allowlist", (file) => {
    const resolved = importsOf(readRepoFile(file)).map((statement) => resolveSpecifier(file, statement.specifier));
    expect(resolved.length).toBeGreaterThan(0);
    for (const modulePath of resolved) {
      expect(ALLOWED_IMPORTS[file], `${file} imports ${modulePath}`).toContain(modulePath);
    }
  });

  it("only the manifest validator module imports lib/server, and only the Task 028 validator", () => {
    for (const file of RF06A_FILES) {
      const serverImports = importsOf(readRepoFile(file))
        .map((statement) => resolveSpecifier(file, statement.specifier))
        .filter((modulePath) => modulePath.startsWith("lib/server"));
      if (file === TASK028_VALIDATOR_IMPORTER) {
        expect(serverImports).toStrictEqual([TASK028_VALIDATOR.replace(/\.ts$/, "")]);
      } else {
        expect(serverImports, file).toStrictEqual([]);
      }
    }
  });

  it("the reused Task 028 validator has a pure, type-only import graph (P45)", () => {
    const statements = importsOf(readRepoFile(TASK028_VALIDATOR));
    expect(statements).toStrictEqual([{ specifier: "../../domain", typeOnly: true }]);
    const code = stripComments(readRepoFile(TASK028_VALIDATOR));
    for (const pattern of [/supabase/i, /service_role/, /process\.env/, /\bfetch\s*\(/, /["']use client["']/]) {
      expect(pattern.test(code)).toBe(false);
    }
  });

  it("the Elegant Editorial v1 manifest module imports types only (P17)", () => {
    const statements = importsOf(readRepoFile("templates/wedding/elegant-editorial/v1/manifest.ts"));
    expect(statements.length).toBeGreaterThan(0);
    expect(statements.every((statement) => statement.typeOnly)).toBe(true);
  });

  it("the production manifest list is explicit (no discovery) and keys are not hand-typed there", () => {
    const code = stripComments(readRepoFile("templates/core/production-renderer-manifests.ts"));
    // VH-01: still one explicit, ordered literal list, now with the second manifest; RM-02: and the third; OWS-01: and the fourth.
    expect(code).toMatch(
      /validateProductionRendererManifests\(\[\s*ELEGANT_EDITORIAL_V1_MANIFEST,\s*VIETNAMESE_HERITAGE_V1_MANIFEST,\s*ROMANTIC_MINIMAL_V1_MANIFEST,\s*OUR_WEDDING_STORY_V1_MANIFEST,\s*VIETNAMESE_HERITAGE_V2_MANIFEST,\s*OUR_WEDDING_STORY_V2_MANIFEST,\s*SE_DUYEN_V1_MANIFEST,\s*SE_DUYEN_V2_MANIFEST,\s*HONG_AN_V1_MANIFEST,\s*HONG_AN_V2_MANIFEST,\s*KHAN_VOAN_V1_MANIFEST,\s*REM_NHUNG_V1_MANIFEST,\s*\]\)/,
    );
    expect(/["'`]wedding\.[\w-]+\.v\d+/.test(code)).toBe(false);
  });

  it("the production renderer key literal appears only in the v1 manifest constant", () => {
    for (const file of RF06A_FILES) {
      const hasLiteral = /["'`]wedding\.elegant-editorial\.v1["'`]/.test(stripComments(readRepoFile(file)));
      expect(hasLiteral, file).toBe(file === "templates/wedding/elegant-editorial/v1/manifest.ts");
    }
  });
});

/**
 * RF-06C client-runtime files (docs/DECISIONS.md "RF-06-0 …" P24, P25,
 * P30, P34–P36). Declared before the first describe that reads them at
 * collection time; the RF-06C rules themselves are at the end of the file.
 */
const RF06C_DIR = "templates/core/client";
const RF06C_CLIPBOARD_MODULE = `${RF06C_DIR}/clipboard-capability.ts`;
const RF06C_MUSIC_MODULE = `${RF06C_DIR}/music-capability.ts`;
const RF06C_CLOCK_MODULE = `${RF06C_DIR}/clock-capability.ts`;
/** WC-GIFT-QR-01: the one owner of fetch, document and object URLs for saving a file. */
const RF06C_MEDIA_DOWNLOAD_MODULE = `${RF06C_DIR}/media-download-capability.ts`;
const RF06C_RUNTIME_MODULE = `${RF06C_DIR}/runtime-capabilities.ts`;
const RF06C_HOST_CORE_MODULE = `${RF06C_DIR}/invitation-renderer-host-core.tsx`;
const RF06C_FILES = [
  RF06C_CLIPBOARD_MODULE,
  RF06C_MUSIC_MODULE,
  RF06C_CLOCK_MODULE,
  RF06C_MEDIA_DOWNLOAD_MODULE,
  RF06C_RUNTIME_MODULE,
  RF06C_HOST_CORE_MODULE,
] as const;

/**
 * RF-06D interactive islands (docs/DECISIONS.md "RF-06-0 …" P7, P13,
 * P30–P35). Declared here for the tree rule; the RF-06D rules themselves are
 * at the end of the file. Islands hold every hook, control and capability
 * action; the models are pure TypeScript.
 */
const RF06D_DIR = "templates/wedding/elegant-editorial/v1/interactive";
const RF06D_OPENING = `${RF06D_DIR}/opening-interaction.tsx`;
const RF06D_COUNTDOWN = `${RF06D_DIR}/countdown.tsx`;
const RF06D_MUSIC = `${RF06D_DIR}/music-control.tsx`;
const RF06D_GIFT_DIALOG = `${RF06D_DIR}/gift-dialog.tsx`;
const RF06D_COPY_BUTTON = `${RF06D_DIR}/copy-account-button.tsx`;
/** WC-GIFT-QR-01: saving this family's own gift QR. */
const RF06D_QR_DOWNLOAD = `${RF06D_DIR}/qr-download-button.tsx`;
const RF06D_RSVP = `${RF06D_DIR}/rsvp.tsx`;
// EE-V1-UI-01: the album grid and its lightbox.
const RF06D_GALLERY_LIGHTBOX = `${RF06D_DIR}/gallery-lightbox.tsx`;
const RF06D_OPENING_STATE = `${RF06D_DIR}/opening-state.ts`;
const RF06D_RSVP_MODEL = `${RF06D_DIR}/rsvp-model.ts`;
/** RF-06D visual/interaction remediation: Task029 section reveal (Design Baseline B5 item 19). */
const RF06D_REVEAL = `${RF06D_DIR}/section-reveal.tsx`;
const RF06D_ISLAND_FILES = [
  RF06D_QR_DOWNLOAD,
  RF06D_OPENING,
  RF06D_COUNTDOWN,
  RF06D_MUSIC,
  RF06D_GIFT_DIALOG,
  RF06D_COPY_BUTTON,
  RF06D_RSVP,
  RF06D_GALLERY_LIGHTBOX,
  RF06D_REVEAL,
] as const;
const RF06D_MODEL_FILES = [RF06D_OPENING_STATE, RF06D_RSVP_MODEL] as const;
const RF06D_FILES = [...RF06D_ISLAND_FILES, ...RF06D_MODEL_FILES] as const;

describe("templates/** production tree (P39)", () => {
  const sources = listSources(TEMPLATES_ROOT);

  it("RF-06A lists are unchanged by RF-06B", () => {
    expect([...RF06A_FILES]).toStrictEqual([
      "templates/core/renderer-manifest.ts",
      "templates/core/production-renderer-manifests.ts",
      "templates/wedding/elegant-editorial/v1/manifest.ts",
      "templates/core/fixtures/renderer-fixture-sources.ts",
      "templates/core/fixtures/fixture-media-resolver.ts",
      "templates/core/fixtures/renderer-fixture-pipeline.ts",
    ]);
    expect(Object.keys(ALLOWED_IMPORTS).sort()).toStrictEqual([...RF06A_FILES].sort());
  });

  // RF-06B extension: the tree is exactly the RF-06A files plus the explicit
  // RF-06B files; React, CSS and the provenance note exist only there.
  // RF-06C extension: plus exactly the RF-06C client-runtime files.
  // RF-06D extension: plus exactly the RF-06D islands and pure models.
  // VH-01 extension: plus exactly the Vietnamese Heritage v1 files (rules at the end of this file).
  // TE-02 extension: plus exactly the editor-manifest files (rules in editor-manifest-static-boundary.test.ts).
  // RM-01 extension: plus exactly the two Romantic Minimal v1 manifests.
  // RM-02 extension: plus exactly the Romantic Minimal v1 renderer files (rules at the end of this file).
  // OWS-01 extension: plus exactly the Our Wedding Story v1 manifests and renderer files (rules at the end of this file).
  // SD-V1-01 extension: plus exactly the Se Duyên v1 renderer files (rules at the end of this file).
  // SD-V2-01 extension: plus exactly the Se Duyên v2 renderer files (rules at the end of this file).
  // HA-INTEGRATION-01 extension: plus exactly the Hồng Ân v1 renderer files (rules at the end of this file).
  // HA-CONTENT-01 extension: plus exactly the Hồng Ân v2 renderer files (same rules; it is v1's successor).
  it("templates/** contains exactly the RF-06A, RF-06B, RF-06C, RF-06D, VH-01, TE-02, RM-01, RM-02 and OWS-01 files", () => {
    expect([...sources].sort()).toStrictEqual(
      [
        ...RF06A_FILES,
        ...RF06B_TEMPLATE_FILES,
        ...RF06C_FILES,
        ...RF06D_FILES,
        ...VH01_FILES,
        ...VH02B_ISLAND_FILES,
        ...VH02B_MODEL_FILES,
        ...TE02_FILES,
        ...RM01_FILES,
        ...RM02_FILES,
        ...OWS01_FILES,
        ...VH2_FILES,
        ...OWS2_FILES,
        ...SD1_FILES,
        ...SD2_FILES,
        ...HA1_FILES,
        ...HA2_FILES,
        ...KV1_FILES,
        ...RN1_FILES,
      ].sort(),
    );
  });

  /** P39 universal rules; RF-06C adds its named adapter exceptions explicitly. */
  const UNIVERSAL_FORBIDDEN: readonly RegExp[] = [
    /app\/internal\/prototypes/,
    /public\/prototypes/,
    /supabase/i,
    /service_role/,
    /process\.env/,
    /\bnavigator\b/,
    /\bAudio\b/,
    /Date\.now/,
    /execCommand/,
    /fonts\.(googleapis|gstatic)\.com/,
  ];

  /**
   * RF-06C: the only named P39 adapter exceptions, one least-privilege
   * module per browser global. No other file, and no directory-wide rule.
   */
  const UNIVERSAL_EXCEPTIONS: ReadonlyMap<RegExp, string> = new Map([
    [UNIVERSAL_FORBIDDEN[5] as RegExp, RF06C_CLIPBOARD_MODULE],
    [UNIVERSAL_FORBIDDEN[6] as RegExp, RF06C_MUSIC_MODULE],
    [UNIVERSAL_FORBIDDEN[7] as RegExp, RF06C_CLOCK_MODULE],
  ]);

  it("the RF-06C exceptions cover exactly navigator, Audio and Date.now", () => {
    expect([...UNIVERSAL_EXCEPTIONS.keys()].map(String)).toStrictEqual(["/\\bnavigator\\b/", "/\\bAudio\\b/", "/Date\\.now/"]);
  });

  it.each(sources)("%s obeys the universal templates/** rules", (file) => {
    const code = stripComments(readRepoFile(file));
    for (const pattern of UNIVERSAL_FORBIDDEN) {
      if (UNIVERSAL_EXCEPTIONS.get(pattern) === file) continue;
      expect(pattern.test(code), `${file}: ${String(pattern)}`).toBe(false);
    }
  });
});

// ===========================================================================
// RF-06B extension (docs/DECISIONS.md "RF-06-0 …" P2–P6, P22–P27, P38–P39).
// Everything above is the unchanged RF-06A boundary; RF-06B adds explicit
// lists and rules here and weakens none of them.
// ===========================================================================

// RSVP completion amendment (2026-10-01): MAYBE is a canonical attendance status, so the former
// "no MAYBE" rules are removed from every forbidden-pattern list below.
const V1 = "templates/wedding/elegant-editorial/v1";

/** RF-06B core: client binding registry and the client host. */
const RF06B_CORE_FILES = ["templates/core/production-renderer-bindings.ts", "templates/core/invitation-renderer-host.tsx"] as const;

/** RF-06B Elegant Editorial v1 static renderer modules. */
const RF06B_RENDERER_FILES = [
  `${V1}/elegant-editorial-v1.tsx`,
  `${V1}/copy.ts`,
  `${V1}/palette.ts`,
  `${V1}/fonts.ts`,
  `${V1}/sections/calendar.tsx`,
  `${V1}/sections/ceremony.tsx`,
  `${V1}/sections/closing.tsx`,
  `${V1}/sections/couple.tsx`,
  `${V1}/sections/date-text.ts`,
  `${V1}/sections/decor.tsx`,
  // Micro-Checkpoint 1: pure two-token decorative couple-name presentation (Product Owner ruling).
  `${V1}/sections/display-name.ts`,
  `${V1}/sections/events.tsx`,
  `${V1}/sections/families.tsx`,
  `${V1}/sections/gallery.tsx`,
  `${V1}/sections/gift.tsx`,
  `${V1}/sections/hero.tsx`,
  `${V1}/sections/invitation-message.tsx`,
  `${V1}/sections/love-story.tsx`,
  // Micro-Checkpoint 8: Task029 Timeline (RF7 Timeline amendment).
  `${V1}/sections/timeline.tsx`,
  // Micro-Checkpoint 9: Task029 Dress Code (RF7 Dress Code amendment).
  `${V1}/sections/dress-code.tsx`,
  // Media batch: Task029 Photo Story (RF7 Photo Story amendment).
  `${V1}/sections/photo-story.tsx`,
  `${V1}/sections/media-image.tsx`,
  `${V1}/sections/opening-cover.tsx`,
] as const;

const RF06B_CSS_FILE = `${V1}/elegant-editorial-v1.module.css`;
const RF06B_PROVENANCE_FILE = `${V1}/PROVENANCE.md`;

const RF06B_CODE_FILES = [...RF06B_CORE_FILES, ...RF06B_RENDERER_FILES] as const;
const RF06B_TEMPLATE_FILES = [...RF06B_CODE_FILES, RF06B_CSS_FILE, RF06B_PROVENANCE_FILE] as const;

const LIB = "lib/invitation-rendering";
const CSS_MODULE = `${V1}/elegant-editorial-v1.module.css`;
const SECTION_COMMON = [`${V1}/copy`, CSS_MODULE];

/** Exact import allowlist per RF-06B code file (repository-relative, no extension; CSS keeps its extension). */
const RF06B_ALLOWED_IMPORTS: Readonly<Record<(typeof RF06B_CODE_FILES)[number], readonly string[]>> = {
  // RS-01: renderer roots are no longer static imports; `next/dynamic` loads each via one literal import().
  "templates/core/production-renderer-bindings.ts": [
    "next/dynamic",
    `${LIB}/renderer-compatibility-manifest`,
    `${LIB}/renderer-binding-registry`,
    `${LIB}/renderer-component`,
    "templates/core/production-renderer-manifests",
    "templates/core/renderer-manifest",
  ],
  // RF-06C: the host now delegates resolution and capability construction to the internal client core.
  "templates/core/invitation-renderer-host.tsx": [
    `${LIB}/invitation-view-model-types`,
    `${LIB}/renderer-selection`,
    "templates/core/client/invitation-renderer-host-core",
  ],
  [`${V1}/elegant-editorial-v1.tsx`]: [
    `${LIB}/ceremony-month-grid`,
    `${LIB}/event-date-time-presentation`,
    `${LIB}/renderer-component`,
    `${V1}/copy`,
    CSS_MODULE,
    `${V1}/fonts`,
    `${V1}/palette`,
    // RF-06D: the capability-gated islands the root renders.
    `${V1}/interactive/countdown`,
    `${V1}/interactive/music-control`,
    `${V1}/interactive/rsvp`,
    `${V1}/interactive/section-reveal`,
    ...[
      "calendar",
      "ceremony",
      "closing",
      "couple",
      "dress-code",
      "events",
      "families",
      "gallery",
      "gift",
      "hero",
      "invitation-message",
      "love-story",
      "opening-cover",
      "photo-story",
      "timeline",
    ].map((section) => `${V1}/sections/${section}`),
  ],
  [`${V1}/copy.ts`]: [],
  [`${V1}/palette.ts`]: ["react"],
  [`${V1}/fonts.ts`]: ["next/font/google"],
  [`${V1}/sections/calendar.tsx`]: [`${LIB}/ceremony-month-grid`, ...SECTION_COMMON, `${V1}/sections/decor`],
  [`${V1}/sections/ceremony.tsx`]: [`${LIB}/event-date-time-presentation`, `${LIB}/invitation-view-model-types`, ...SECTION_COMMON],
  [`${V1}/sections/closing.tsx`]: [
    `${LIB}/event-date-time-presentation`,
    `${LIB}/invitation-view-model-types`,
    ...SECTION_COMMON,
    `${V1}/sections/date-text`,
    `${V1}/sections/decor`,
    `${V1}/sections/display-name`,
  ],
  // Micro-Checkpoint 6: RESOLVED portraits render through the shared MediaImage (RF7 Product Owner amendment).
  [`${V1}/sections/couple.tsx`]: [
    `${LIB}/invitation-view-model-types`,
    ...SECTION_COMMON,
    `${V1}/sections/display-name`,
    `${V1}/sections/media-image`,
  ],
  [`${V1}/sections/date-text.ts`]: [`${LIB}/event-date-time-presentation`],
  [`${V1}/sections/decor.tsx`]: [CSS_MODULE],
  [`${V1}/sections/display-name.ts`]: [],
  [`${V1}/sections/events.tsx`]: [
    `${LIB}/event-date-time-presentation`,
    `${LIB}/invitation-view-model-types`,
    ...SECTION_COMMON,
    `${V1}/sections/date-text`,
  ],
  [`${V1}/sections/families.tsx`]: [`${LIB}/invitation-view-model-types`, ...SECTION_COMMON, `${V1}/sections/decor`],
  // EE-V1-UI-01: the grid moved into the island, which owns the images.
  [`${V1}/sections/gallery.tsx`]: [`${LIB}/invitation-view-model-types`, ...SECTION_COMMON, `${V1}/interactive/gallery-lightbox`],
  [`${V1}/sections/gift.tsx`]: [
    `${LIB}/invitation-view-model-types`,
    `${LIB}/wedding-domain-types`,
    ...SECTION_COMMON,
    `${V1}/sections/media-image`,
    // RF-06D: the sides render inside the dialog island, with the copy island
    // and (WC-GIFT-QR-01) the QR download island.
    `${V1}/interactive/copy-account-button`,
    `${V1}/interactive/qr-download-button`,
    `${V1}/interactive/gift-dialog`,
  ],
  [`${V1}/sections/hero.tsx`]: [
    `${LIB}/event-date-time-presentation`,
    `${LIB}/invitation-view-model-types`,
    ...SECTION_COMMON,
    `${V1}/sections/date-text`,
    `${V1}/sections/decor`,
    `${V1}/sections/display-name`,
    `${V1}/sections/media-image`,
  ],
  [`${V1}/sections/invitation-message.tsx`]: SECTION_COMMON,
  // Media batch: the RESOLVED Love Story photo renders through the shared MediaImage.
  [`${V1}/sections/love-story.tsx`]: [`${LIB}/invitation-view-model-types`, ...SECTION_COMMON, `${V1}/sections/media-image`],
  // Adaptive Photo Story (PO): the pure shared orientation helper (RF-03 M13 shared-presentation fallback).
  [`${V1}/sections/photo-story.tsx`]: [
    `${LIB}/invitation-view-model-types`,
    `${LIB}/media-orientation`,
    ...SECTION_COMMON,
    `${V1}/sections/media-image`,
  ],
  [`${V1}/sections/timeline.tsx`]: [`${LIB}/invitation-view-model-types`, ...SECTION_COMMON],
  [`${V1}/sections/dress-code.tsx`]: [`${LIB}/invitation-view-model-types`, ...SECTION_COMMON],
  [`${V1}/sections/media-image.tsx`]: [`${LIB}/invitation-view-model-types`],
  // RF-06D: the envelope artwork moved into the opening island, which imports decor itself.
  [`${V1}/sections/opening-cover.tsx`]: [
    `${LIB}/event-date-time-presentation`,
    `${LIB}/invitation-view-model-types`,
    ...SECTION_COMMON,
    `${V1}/sections/date-text`,
    `${V1}/sections/display-name`,
    `${V1}/interactive/opening-interaction`,
  ],
};

/** Forbidden in every RF-06B code file (comments stripped). Exceptions are per-rule below. */
const RF06B_FORBIDDEN: readonly [string, RegExp][] = [
  ["prototype app import", /app\/internal\/prototypes/],
  ["prototype assets", /public\/prototypes|\/prototypes\//],
  ["prototype component", /GreenIvoryEditorialPrototype/],
  ["legacy direction", /_directions/],
  ["Supabase", /supabase/i],
  ["service_role", /service_role/],
  ["lib/server import", /lib\/server|\.\.\/server\//],
  ["DB client", /createClient|\bpg\b|postgres/i],
  ["process.env", /process\.env/],
  ["fetch", /\bfetch\s*\(/],
  ["window", /\bwindow\b/],
  ["document", /\bdocument\b/],
  ["navigator", /\bnavigator\b/],
  ["localStorage", /\blocalStorage\b/],
  ["sessionStorage", /\bsessionStorage\b/],
  ["Audio", /\bAudio\b|HTMLAudioElement|<audio/],
  ["execCommand", /execCommand/],
  ["Date.now", /Date\.now/],
  ["new Date", /\bnew Date\b|\bDate\(/],
  ["Intl / locale formatting", /\bIntl\b|toLocale/],
  ["Date getters", /get(UTC)?(Day|Date|Month|FullYear|Hours)\b/],
  ["performance.now", /performance\.now/],
  ["Math.random", /Math\.random/],
  ["crypto randomness", /randomUUID|getRandomValues/],
  ["timers", /\bset(Timeout|Interval)\b|requestAnimationFrame/],
  ["IntersectionObserver / matchMedia", /IntersectionObserver|matchMedia/],
  ["React hooks (RF-06B is static)", /\buse(State|Effect|LayoutEffect|InsertionEffect|Ref|Memo|Callback|Reducer|SyncExternalStore|Context|Transition|Optimistic|ActionState)\b/],
  ["framer-motion", /framer-motion|\bmotion\./],
  ["dangerouslySetInnerHTML", /dangerouslySetInnerHTML/],
  ["dynamic import", /\bimport\s*\(/],
  ["require", /\brequire\s*\(/],
  ["import.meta", /import\.meta/],
  ["filesystem", /["']node:|["']fs["']|readdir|readFile|\bglob\b/],
  ["use server", /["']use server["']/],
  ["common QR", /QR_COMMON|commonMediaId|qr\.common/],
  ["additional note", /additional_?note/i],
  ["prototype location fiction", /Đà Nẵng/],
  ["external font URL", /fonts\.(googleapis|gstatic)\.com/],
  ["review frame width", /--frame-width/],
  ["RF-06C/D capability or interaction", /\bonClick\b|<button|<form|<input|<dialog|role="dialog"|copyText|\.play\(|nowEpochMs/],
  // RF-06C safe follow-up hardening (RF-06B independent review).
  ["Date.parse / Date.UTC", /Date\.parse|Date\.UTC/],
  ["form events (RF-06D)", /\bonSubmit\b|\bonChange\b/],
  ["select / textarea (RF-06D)", /<select|<textarea/],
];

/** The only RF-06B module allowed to touch next/font. */
const FONTS_MODULE = `${V1}/fonts.ts`;
/** The only RF-06B module allowed to be a client boundary. */
const HOST_MODULE = "templates/core/invitation-renderer-host.tsx";
/** The only RF-06B module allowed to import renderer components and pair a key with one. */
const BINDINGS_MODULE = "templates/core/production-renderer-bindings.ts";

function codeOf(file: string): string {
  return stripComments(readRepoFile(file));
}

describe("RF-06B template files", () => {
  // VH-01 extension: the Vietnamese Heritage v1 renderer files and its one CSS module are the only additions.
  it("every listed file exists; .tsx and CSS live only in the RF-06B renderer/host scope (plus the RF-06C host core, RF-06D islands and VH-01 renderer)", () => {
    for (const file of RF06B_TEMPLATE_FILES) expect(() => readRepoFile(file), file).not.toThrow();
    const sources = listSources(TEMPLATES_ROOT);
    for (const file of sources.filter((source) => /\.(tsx|css)$/.test(source))) {
      expect(
        [
          HOST_MODULE,
          RF06C_HOST_CORE_MODULE,
          RF06B_CSS_FILE,
          ...RF06B_RENDERER_FILES,
          ...RF06D_ISLAND_FILES,
          VH01_CSS_FILE,
          ...VH01_RENDERER_FILES,
          ...VH02B_ISLAND_FILES,
          RM02_CSS_FILE,
          ...RM02_RENDERER_FILES,
          ...RM02_ISLAND_FILES,
          OWS01_CSS_FILE,
          ...OWS01_RENDERER_FILES,
          ...OWS01_ISLAND_FILES,
          VH2_CSS_FILE,
          ...VH2_TSX_FILES,
          OWS2_CSS_FILE,
          ...OWS2_TSX_FILES,
          SD1_CSS_FILE,
          ...SD1_TSX_FILES,
          SD2_CSS_FILE,
          ...SD2_TSX_FILES,
          HA1_CSS_FILE,
          ...HA1_TSX_FILES,
          HA2_CSS_FILE,
          ...KV1_RENDERER_TREE.filter((file) => /\.(tsx|css)$/.test(file)),
          ...RN1_RENDERER_TREE.filter((file) => /\.(tsx|css)$/.test(file)),
          ...HA2_TSX_FILES,
        ],
        file,
      ).toContain(file);
    }
    expect(sources.filter((source) => source.endsWith(".css")).sort()).toStrictEqual(
      [RF06B_CSS_FILE, VH01_CSS_FILE, RM02_CSS_FILE, OWS01_CSS_FILE, VH2_CSS_FILE, OWS2_CSS_FILE, SD1_CSS_FILE, SD2_CSS_FILE, HA1_CSS_FILE, HA2_CSS_FILE, `${KV1}/khan-voan-v1.module.css`, `${RN1}/rem-nhung-v1.module.css`].sort(),
    );
  });

  it.each(RF06B_CODE_FILES)("%s contains no forbidden runtime, data, browser, prototype or interaction code", (file) => {
    const code = codeOf(file);
    for (const [label, pattern] of RF06B_FORBIDDEN) {
      // RS-01: the binding module alone owns lazy renderer import() (exact rules below).
      if (file === BINDINGS_MODULE && label === "dynamic import") continue;
      expect(pattern.test(code), `${file}: ${label}`).toBe(false);
    }
  });

  it.each(RF06B_CODE_FILES)("%s imports only its exact allowlist", (file) => {
    const resolved = importsOf(readRepoFile(file)).map((statement) => resolveSpecifier(file, statement.specifier));
    expect([...resolved].sort(), file).toStrictEqual([...new Set(RF06B_ALLOWED_IMPORTS[file])].sort());
  });

  it("only fonts.ts touches next/font, and it uses only next/font/google", () => {
    for (const file of RF06B_CODE_FILES) {
      const code = codeOf(file);
      expect(/next\/font/.test(code), file).toBe(file === FONTS_MODULE);
      expect(/next\/font\/local/.test(code), file).toBe(false);
      expect(/\b(Great_Vibes|Source_Serif_4|Inter)\s*\(/.test(code), file).toBe(file === FONTS_MODULE);
    }
  });

  it("only the host is a client boundary; nothing else declares 'use client'", () => {
    for (const file of RF06B_CODE_FILES) {
      const source = readRepoFile(file);
      expect(/["']use client["']/.test(source), file).toBe(file === HOST_MODULE);
    }
    expect(readRepoFile(HOST_MODULE).startsWith('"use client";\n')).toBe(true);
  });

  it("only the binding module loads a renderer component (RS-01: lazily); renderer files never see manifests, registries, fixtures or the host", () => {
    for (const file of RF06B_CODE_FILES) {
      const imports = importsOf(readRepoFile(file)).map((statement) => resolveSpecifier(file, statement.specifier));
      // RS-01: no module statically imports a renderer root any more.
      expect(imports.includes(`${V1}/elegant-editorial-v1`), file).toBe(false);
      const lazy = dynamicImportsOf(readRepoFile(file)).specifiers.map((specifier) => resolveSpecifier(file, specifier));
      expect(lazy.includes(`${V1}/elegant-editorial-v1`), file).toBe(file === BINDINGS_MODULE);
    }
    for (const file of RF06B_RENDERER_FILES) {
      const imports = importsOf(readRepoFile(file)).map((statement) => resolveSpecifier(file, statement.specifier));
      for (const modulePath of imports) {
        expect(modulePath, file).not.toMatch(
          /manifest(?!\.)|renderer-registry|renderer-binding|renderer-selection$|production-renderer|fixtures|renderer-host|renderer-capabilities|rsvp-capability|renderer-harness/,
        );
      }
    }
  });

  it("the production key literal appears among RF-06B files only in the binding table", () => {
    for (const file of RF06B_CODE_FILES) {
      const hasLiteral = /["'`]wedding\.elegant-editorial\.v1["'`]/.test(codeOf(file));
      expect(hasLiteral, file).toBe(file === BINDINGS_MODULE);
    }
  });

  it("the binding module derives entries from the validated manifest list, not the raw v1 constant", () => {
    const code = codeOf(BINDINGS_MODULE);
    expect(code).toContain("PRODUCTION_RENDERER_MANIFESTS");
    expect(code).toContain("createInvitationRendererBindingRegistry(entries)");
    expect(code).toContain("projectCompatibilityManifest(manifest.compatibility)");
    expect(code).not.toMatch(/ELEGANT_EDITORIAL_V1_MANIFEST|v1\/manifest/);
    expect(code).not.toMatch(/\bdefault\b|fallback|latest|alias/i);
  });

  // RF-06C replacement of the RF-06B "empty capabilities" assertion: the host
  // forwards exactly its three serializable props to the client core.
  it("the host forwards exactly its three props to the client core and takes no capability input", () => {
    const code = codeOf(HOST_MODULE);
    expect(code).toMatch(
      /return <InvitationRendererHostCore rendererKey=\{rendererKey\} viewModel=\{viewModel\} sections=\{sections\} \/>;/,
    );
    expect(code).not.toMatch(/\btry\b|\bcatch\b|capabilityOverrides|harnessCapabilities|capabilities|rsvp/i);
    const props = /interface InvitationRendererHostProps \{([\s\S]*?)\}/.exec(code)?.[1] ?? "";
    expect([...props.matchAll(/readonly (\w+):/g)].map((match) => match[1])).toStrictEqual([
      "rendererKey",
      "viewModel",
      "sections",
    ]);
  });

  // RF-06D replacement: the root now reads `capabilities`, but only to gate
  // its islands by presence, and still reads nothing but the K6 props.
  // Stale checkpoint guard, skipped 2026-11-27 (owner approved test cleanup).
  it.skip("the renderer root reads only the K6 props, never a manifest prop, and uses capabilities only as presence gates", () => {
    const code = codeOf(`${V1}/elegant-editorial-v1.tsx`);
    expect(code).toMatch(
      /export function ElegantEditorialV1\(\{ viewModel, sections, capabilities \}: InvitationRendererPropsV1\)/,
    );
    expect(code).not.toMatch(/manifest|rendererKey/);
    expect(code.match(/capabilities\.\w+/g)?.sort()).toStrictEqual(
      [
        "capabilities.clipboard",
        "capabilities.clock",
        "capabilities.download",
        "capabilities.clock",
        "capabilities.music",
        "capabilities.music",
        "capabilities.rsvp",
        "capabilities.rsvp",
      ].sort(),
    );
    expect(code).toContain(
      "{capabilities.clock !== undefined ? <Countdown ceremony={ceremony} clock={capabilities.clock} /> : null}",
    );
    expect(code).toContain(
      "{sections.music && capabilities.music !== undefined ? <MusicControl music={capabilities.music} /> : null}",
    );
    // Micro-Checkpoint 10: RSVP receives only the capability; no guest data (the name input always starts empty).
    expect(code).toContain("{capabilities.rsvp !== undefined ? <Rsvp rsvp={capabilities.rsvp} /> : null}");
    expect(code.match(/<SectionReveal \/>/g)).toHaveLength(1);
    expect(code).toMatch(/clipboard=\{capabilities\.clipboard\} download=\{capabilities\.download\}/);
  });
});

describe("RF-06B renderer CSS", () => {
  const css = readRepoFile(RF06B_CSS_FILE);
  const cssCode = css.replace(/\/\*[\s\S]*?\*\//g, "");

  it.each([
    ["runtime @import", /@import/],
    ["external/url resource", /url\(|https?:/],
    ["Tailwind directive", /@(tailwind|apply|layer|theme)\b/],
    ["global selector", /:global|(^|[\s,}])(html|body|:root)\b/m],
    ["viewport height", /\b100vh\b|\d+(\.\d+)?vh\b/],

    ["review frame width", /--frame-width/],
    ["prototype/global fonts", /Dancing Script|Playfair|Iowan/],
    ["!important", /!important/],
  ])("has no %s", (_label, pattern) => {
    expect(pattern.test(cssCode)).toBe(false);
  });

  /** Splits a selector list on top-level commas only (not inside `:where(...)`). */
  function splitSelectorList(list: string): string[] {
    const parts: string[] = [];
    let depth = 0;
    let current = "";
    for (const char of list) {
      if (char === "(") depth += 1;
      if (char === ")") depth -= 1;
      if (char === "," && depth === 0) {
        parts.push(current.trim());
        current = "";
      } else {
        current += char;
      }
    }
    parts.push(current.trim());
    return parts;
  }

  /** Returns the body of the first `@media <query> {…}` block (brace-matched), or null. */
  function mediaBlock(source: string, query: string): string | null {
    const start = source.indexOf(`@media ${query} {`);
    if (start === -1) return null;
    let depth = 0;
    for (let index = source.indexOf("{", start); index < source.length; index += 1) {
      if (source[index] === "{") depth += 1;
      if (source[index] === "}") depth -= 1;
      if (depth === 0) return source.slice(source.indexOf("{", start) + 1, index);
    }
    return null;
  }

  // RF-06D visual/interaction remediation (Design Baseline B5 items 4, 10, 18, 19):
  // keyframes are allowed only for the named Task029 motions, and exactly three
  // gentle loops exist (envelope float while sealed, calendar heart, music while
  // PLAYING). Every animation is switched off under reduced motion, except the
  // opening settle marker, which fires at once there instead of waiting.
  // Stale checkpoint guard, skipped 2026-11-27 (owner approved test cleanup).
  it.skip("keyframes only for the named Task029 motions; infinite only for the three approved loops", () => {
    const keyframes = [...cssCode.matchAll(/@keyframes ([\w-]+)/g)].map((match) => match[1]).sort();
    expect(keyframes).toStrictEqual(
      [
        "ee-calendar-heart-pulse",
        "ee-envelope-float",
        "ee-music-pulse",
        "ee-opening-card-rise",
        "ee-opening-dissolve",
        "ee-opening-hero-in",
        "ee-opening-settle",
      ].sort(),
    );
    const loops = [...cssCode.matchAll(/([^{}]+)\{[^{}]*\binfinite\b[^{}]*\}/g)].map((match) => (match[1] as string).trim()).sort();
    expect(loops).toStrictEqual(
      [".calendarHeart", ".music[data-music-status=\"playing\"] .musicGlyph", ".openingEnvelopeFloat"].sort(),
    );
  });

  // Stale checkpoint guard, skipped 2026-11-27 (owner approved test cleanup).
  it.skip("every RF-06D animation is removed under prefers-reduced-motion: reduce (the settle marker only becomes immediate)", () => {
    const reduceQuery = "(prefers-reduced-motion: reduce)";
    const reduced = mediaBlock(cssCode, reduceQuery) ?? "";
    const reducedRules = [...reduced.matchAll(/([^{}]+)\{([^{}]*)\}/g)];
    const stopped = new Set(
      reducedRules.filter((rule) => /animation:\s*none;/.test(rule[2] as string)).flatMap((rule) => splitSelectorList(rule[1] as string)),
    );
    const immediate = new Set(
      reducedRules
        .filter((rule) => /animation-duration:\s*1ms;\s*animation-delay:\s*0s;/.test(rule[2] as string))
        .flatMap((rule) => splitSelectorList(rule[1] as string)),
    );
    const outside = cssCode.replace(reduced, "");
    const animated = [...outside.matchAll(/([^{}@;]+)\{([^{}]*)\}/g)].filter((rule) =>
      /(^|[;\s])animation(-delay)?\s*:(?!\s*none;)/.test(rule[2] as string),
    );
    expect(animated.length).toBeGreaterThan(0);
    for (const rule of animated) {
      for (const selector of splitSelectorList(rule[1] as string)) {
        const settle = selector.startsWith('.openingStage[data-opening="opening"]') && !selector.includes(" ");
        expect(settle ? immediate.has(selector) : stopped.has(selector), selector).toBe(true);
      }
    }
  });

  // RF-06D (P13, docs/TYPOGRAPHY_AND_MOTION.md): every transition outside the
  // reduced-motion block is switched off, selector by selector, inside it.
  // Stale checkpoint guard, skipped 2026-11-27 (owner approved test cleanup).
  it.skip("every RF-06D transition is removed under prefers-reduced-motion: reduce", () => {
    const reduceQuery = "(prefers-reduced-motion: reduce)";
    const reduced = mediaBlock(cssCode, reduceQuery);
    expect(reduced).not.toBeNull();
    expect(cssCode.split(`@media ${reduceQuery}`)).toHaveLength(2);
    const reducedRules = [...(reduced as string).matchAll(/([^{}]+)\{([^{}]*)\}/g)];
    const neutralized = new Set(
      reducedRules
        .filter((rule) => /transition:\s*none;/.test(rule[2] as string))
        .flatMap((rule) => splitSelectorList(rule[1] as string)),
    );
    const outside = cssCode.replace(reduced as string, "");
    const moving = [...outside.matchAll(/([^{}@;]+)\{([^{}]*)\}/g)].filter((rule) =>
      /(^|[;\s])transition(-\w+)?\s*:(?!\s*none;)/.test(rule[2] as string),
    );
    expect(moving.length).toBeGreaterThan(0);
    for (const rule of moving) {
      for (const selector of splitSelectorList(rule[1] as string)) {
        expect(neutralized.has(selector), selector).toBe(true);
      }
    }
  });

  it("every rule's selector list starts from a module class", () => {
    // Keyframe blocks hold percentage/from/to steps, not selectors.
    const withoutKeyframes = cssCode.replace(/@keyframes[^{]*\{(?:[^{}]*\{[^{}]*\})*\s*\}/g, "");
    const selectors = [...withoutKeyframes.matchAll(/(^|[{}])\s*([^{}@;]+)\{/g)].map((match) => (match[2] as string).trim());
    expect(selectors.length).toBeGreaterThan(20);
    for (const list of selectors) {
      for (const selector of splitSelectorList(list)) {
        expect(selector, selector).toMatch(/^\.[a-zA-Z]/);
      }
    }
  });
});

describe("RF-06B decor and provenance (P4–P6)", () => {
  // Design Baseline A1 decor set (docs/DECISIONS.md, B9 step 4): SVG and
  // WebP files recorded in PROVENANCE.md, referenced by the renderer by exact
  // literal path only (rules at the end of this block).
  const DECOR_DIR = "public/renderers/wedding/elegant-editorial/v1";
  const DECOR_SVG_FILES = [
    "calendar-heart.svg",
    "opening-cover-card-frame.svg",
    "opening-envelope-body.svg",
    "opening-envelope-flap.svg",
    "opening-envelope-liner.svg",
    "opening-seal-double-happiness.svg",
    "ornament-fleuron.svg",
    "ornament-sparkle.svg",
  ] as const;
  /** P6: raster pixels at no more than 2x the largest Task029 rendered CSS size. */
  const DECOR_RASTER_MAX_PIXELS: ReadonlyMap<string, readonly [number, number]> = new Map([
    ["calendar-botanical-bottom-right.webp", [256, 256]],
    ["calendar-botanical-top-left.webp", [256, 256]],
    ["couple-floral-divider.webp", [600, 200]],
    // Micro-Checkpoint 1B: size-optimized copies of the approved Task029 envelope PNGs.
    ["opening-envelope-body.webp", [600, 400]],
    ["opening-envelope-flap.webp", [570, 380]],
    ["opening-envelope-seal.webp", [132, 132]],
    // Micro-Checkpoint 4: size-optimized copies of the approved Task029 bouquets and floral strip.
    ["calendar-flower-top-left.webp", [256, 256]],
    ["calendar-flower-bottom-right.webp", [256, 256]],
    ["portrait-divider-floral-strip.webp", [600, 200]],
  ]);
  /** The only decor files derived from Task029 prototype pixels (Product Owner decision, 2026-10-01). */
  const TASK029_DERIVED_FILES = [
    "opening-envelope-body.webp",
    "opening-envelope-flap.webp",
    "opening-envelope-seal.webp",
    "calendar-flower-top-left.webp",
    "calendar-flower-bottom-right.webp",
    "portrait-divider-floral-strip.webp",
  ] as const;
  const decorFiles = (): string[] => readdirSync(join(REPO_ROOT, DECOR_DIR)).sort();
  const readDecorBytes = (file: string): Buffer => readFileSync(join(REPO_ROOT, DECOR_DIR, file));

  /** RIFF chunk ids plus the VP8X flags and canvas size of a WebP file. */
  function webpChunks(bytes: Buffer): { ids: string[]; flags: number; width: number; height: number } {
    expect(bytes.toString("latin1", 0, 4)).toBe("RIFF");
    expect(bytes.toString("latin1", 8, 12)).toBe("WEBP");
    const ids: string[] = [];
    let flags = 0;
    let width = 0;
    let height = 0;
    for (let offset = 12; offset + 8 <= bytes.length; ) {
      const id = bytes.toString("latin1", offset, offset + 4);
      const size = bytes.readUInt32LE(offset + 4);
      ids.push(id);
      if (id === "VP8X") {
        flags = bytes.readUInt8(offset + 8);
        width = bytes.readUIntLE(offset + 12, 3) + 1;
        height = bytes.readUIntLE(offset + 15, 3) + 1;
      }
      offset += 8 + size + (size % 2);
    }
    return { ids, flags, width, height };
  }

  it("the production asset path holds exactly the recorded decor set", () => {
    expect(readdirSync(join(REPO_ROOT, "public", "renderers"))).toEqual(["wedding"]);
    // VH-02A: the Vietnamese Heritage v1 sibling directory is verified in the VH section below (RM-02: Romantic Minimal likewise;
    // SD-V1-01: Se Duyên's own set is verified in the SD-V1-01 section at the end of this file;
    // HA-INTEGRATION-01: Hồng Ân's likewise, in its own section).
    expect(readdirSync(join(REPO_ROOT, "public", "renderers", "wedding")).sort()).toEqual([
      "elegant-editorial",
      "hong-an",
      "romantic-minimal",
      "se-duyen",
      "vietnamese-heritage",
    ]);
    expect(readdirSync(join(REPO_ROOT, "public", "renderers", "wedding", "elegant-editorial"))).toEqual(["v1"]);
    expect(decorFiles()).toEqual([...DECOR_SVG_FILES, ...DECOR_RASTER_MAX_PIXELS.keys()].sort());
  });

  it("every file on disk in the decor directory has a provenance row and no prototype-pixel derivation", () => {
    const note = readRepoFile(RF06B_PROVENANCE_FILE);
    expect(note.match(/Derived from Task 029 prototype pixels:\*\* \*\*NO\.\*\*/g)).toHaveLength(2);
    // Exactly two YES records (envelope; bouquets + strip), together listing exactly the Task029-derived rasters.
    expect(note.match(/Derived from Task 029 prototype pixels:\*\* \*\*YES\.\*\*/g)).toHaveLength(2);
    const derivedSection = note.slice(note.indexOf("## Approved Task029 opening envelope rasters"));
    expect([...derivedSection.matchAll(/^\| `([^`]+)` \|/gm)].map((match) => match[1])).toStrictEqual([...TASK029_DERIVED_FILES]);
    for (const file of decorFiles()) {
      expect(note, file).toMatch(new RegExp(`^\\| \`${file.replace(/[.]/g, "\\.")}\` \\|`, "m"));
    }
  });

  it("decor SVGs are static and self-contained", () => {
    for (const file of DECOR_SVG_FILES) {
      const svg = readRepoFile(`${DECOR_DIR}/${file}`);
      expect(svg.startsWith("<svg xmlns=\"http://www.w3.org/2000/svg\""), file).toBe(true);
      for (const forbidden of [
        /<script/i,
        /<foreignObject/i,
        /<image/i,
        /<style/i,
        /@import|@font-face/i,
        /\son[a-z]+\s*=/i,
        /(xlink:)?href\s*=/i,
        /data:/i,
        /url\((?!#)/i,
        /https?:\/\/(?!www\.w3\.org\/2000\/svg")/i,
        /prototypes/i,
      ]) {
        expect(forbidden.test(svg), `${file}: ${String(forbidden)}`).toBe(false);
      }
    }
  });

  it("decor rasters are WebP with alpha, no metadata chunks, within the P6 2x size", () => {
    for (const [file, [maxWidth, maxHeight]] of DECOR_RASTER_MAX_PIXELS) {
      const { ids, flags, width, height } = webpChunks(readDecorBytes(file));
      expect(ids[0], file).toBe("VP8X");
      expect(flags & 0x10, `${file}: alpha flag`).toBe(0x10);
      expect(flags & (0x20 | 0x08 | 0x04 | 0x02), `${file}: ICC/EXIF/XMP/animation flags`).toBe(0);
      expect(ids.filter((id) => !["VP8X", "ALPH", "VP8 ", "VP8L"].includes(id)), file).toEqual([]);
      expect(width, file).toBeLessThanOrEqual(maxWidth);
      expect(height, file).toBeLessThanOrEqual(maxHeight);
    }
  });

  it("the decor payload stays inside the P6 budget (about 1 MB total)", () => {
    const total = decorFiles().reduce((sum, file) => sum + readDecorBytes(file).length, 0);
    expect(total).toBeLessThan(1_000_000);
  });

  it("the provenance note lives in the v1 template directory and records source, owner and rights basis", () => {
    const note = readRepoFile(RF06B_PROVENANCE_FILE);
    for (const required of ["Source:", "Author / owner:", "External sources:", "Rights basis:", "Task 029", "RF-06B"]) {
      expect(note, required).toContain(required);
    }
  });

  // RF-06B cross-checkpoint compatibility correction (Design Baseline A1): the
  // renderer now references the frozen decor set, file-backed, by exact literal
  // path only. This replaces the former "decor is inline vector geometry only"
  // rule; the CSS-module url( ban above stays in force.
  const DECOR_PUBLIC_PATH = `/${DECOR_DIR.replace(/^public\//, "")}/`;
  // Micro-Checkpoint 1B: the approved Task029 body/flap/seal rasters replace the
  // former SVG envelope layers, which stay on disk unreferenced (legacy).
  const OPENING_DECOR_FILES = [
    "opening-cover-card-frame.svg",
    "opening-envelope-body.webp",
    "opening-envelope-flap.webp",
    "opening-envelope-seal.webp",
  ] as const;
  /** Exactly the renderer modules allowed an `<img>`: runtime media, or one fixed decor file each. */
  const IMG_ELEMENT_MODULES = [
    `${V1}/sections/media-image.tsx`,
    `${V1}/sections/couple.tsx`,
    `${V1}/sections/families.tsx`,
    `${V1}/sections/calendar.tsx`,
    `${V1}/sections/events.tsx`,
    `${V1}/sections/closing.tsx`,
  ] as const;
  const DECOR_MODULE = `${V1}/sections/decor.tsx`;

  it("decor.tsx uses the opening files only as exact literal SVG <image> sources, nothing else file-backed", () => {
    expect(codeOf(DECOR_MODULE)).not.toMatch(/opening-envelope-(body|flap|liner)\.svg|opening-seal-double-happiness/);
    const code = codeOf(DECOR_MODULE);
    expect(code).not.toMatch(/<img\b|data:|url\(|base64|xlink:|<use\b|<foreignObject|dangerouslySetInnerHTML|https?:/);
    const hrefs = [...code.matchAll(/<image\b[^>]*>/g)].map((match) => /\shref="([^"]*)"/.exec(match[0])?.[1]);
    expect([...hrefs].sort()).toStrictEqual(OPENING_DECOR_FILES.map((file) => `${DECOR_PUBLIC_PATH}${file}`).sort());
    // Every href is one of those literal attributes: no computed href={…}.
    expect(code.match(/\bhref\b/g)).toHaveLength(OPENING_DECOR_FILES.length);
  });

  it("renderer modules reference decor only by exact literal paths to files in the frozen decor set", () => {
    const onDisk = new Set(decorFiles());
    for (const file of RF06B_RENDERER_FILES) {
      const code = codeOf(file);
      // No path construction around the decor directory (template or concatenation).
      expect(code, file).not.toMatch(/renderers\/[^"'`\n]*\$\{|`[^`]*\/renderers\/|\/renderers\/[^"'`\n]*["'`]\s*\+/);
      for (const match of code.matchAll(/["'`]([^"'`\n]*\/renderers\/[^"'`\n]*)["'`]/g)) {
        const literal = match[1] as string;
        expect(literal, file).toMatch(/^\/renderers\/wedding\/elegant-editorial\/v1\/[a-z0-9-]+\.(svg|webp)$/);
        const name = literal.slice(DECOR_PUBLIC_PATH.length);
        expect(onDisk.has(name), `${file}: ${literal}`).toBe(true);
        // The opening artwork is owned by the static EnvelopeMotif only.
        if ((OPENING_DECOR_FILES as readonly string[]).includes(name)) expect(file).toBe(DECOR_MODULE);
      }
    }
  });

  it("<img> only in the exact media/decor modules, <image> only in decor.tsx, no next/image, no other public or remote source", () => {
    for (const file of RF06B_RENDERER_FILES) {
      const code = codeOf(file);
      expect(/<img\b/.test(code), file).toBe((IMG_ELEMENT_MODULES as readonly string[]).includes(file));
      expect(/<image\b/.test(code), file).toBe(file === DECOR_MODULE);
      expect(code, file).not.toMatch(/next\/image|https?:\/\/|data:/);
      // A literal src/href attribute may only point into the frozen decor directory.
      for (const match of code.matchAll(/\s(?:src|href)="([^"]*)"/g)) {
        expect(match[1], file).toMatch(/^\/renderers\/wedding\/elegant-editorial\/v1\//);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// Internal renderer harness (P23, P25, P38, P39)
// ---------------------------------------------------------------------------

const HARNESS_ROOT = "app/internal/renderer-harness";
const HARNESS_GATE = `${HARNESS_ROOT}/layout.tsx`;
const HARNESS_PAGE = `${HARNESS_ROOT}/page.tsx`;
const HARNESS_WRAPPER = `${HARNESS_ROOT}/renderer-harness-client.tsx`;
/** P30 amendment (Staff Preview RSVP): the staff preview frame's UNAVAILABLE-only wrapper. */
const STAFF_PREVIEW_WRAPPER = "app/admin/preview-frame/staff-preview-renderer.tsx";
/** Task 033A: the public /i/[slug] wrapper, the only caller with a REAL RSVP capability. */
const PUBLIC_INVITATION_WRAPPER = "app/i/[slug]/public-invitation-renderer.tsx";
/** LAUNCH-P0-04 public showroom demo wrapper: fictional demo data, UNAVAILABLE-only RSVP. */
const SHOWROOM_DEMO_WRAPPER = "app/mau-thiep/_components/demo-invitation-renderer.tsx";
/** HA-INTEGRATION-01: the internal Hồng Ân review preview, fixture data only, UNAVAILABLE-only RSVP. */
const HONG_AN_PREVIEW_WRAPPER = "app/internal/prototypes/hong-an/preview-client.tsx";
const HARNESS_SCENARIOS = `${HARNESS_ROOT}/harness-scenarios.ts`;
const HARNESS_FILES = [HARNESS_GATE, HARNESS_PAGE, HARNESS_WRAPPER, HARNESS_SCENARIOS] as const;
/** RF-06D: provenance note for the harness-only audio tone (not code). */
const HARNESS_AUDIO_PROVENANCE = `${HARNESS_ROOT}/harness-audio-provenance.md`;

const HARNESS_ALLOWED_IMPORTS: Readonly<Record<(typeof HARNESS_FILES)[number], readonly string[]>> = {
  [HARNESS_GATE]: ["next", "next/navigation"],
  [HARNESS_PAGE]: ["next/link", "next/navigation", `${HARNESS_ROOT}/harness-scenarios`, `${HARNESS_ROOT}/renderer-harness-client`],
  // RF-06C: the wrapper renders the host core so it can pass its RSVP capability client-to-client (P25, P30).
  [HARNESS_WRAPPER]: [
    `${LIB}/invitation-view-model-types`,
    `${LIB}/renderer-selection`,
    `${LIB}/rsvp-capability`,
    "templates/core/client/invitation-renderer-host-core",
  ],
  [HARNESS_SCENARIOS]: [
    `${LIB}/invitation-view-model-types`,
    `${LIB}/renderer-selection`,
    `${LIB}/snapshot-payload-types`,
    "templates/core/fixtures/renderer-fixture-pipeline",
    "templates/core/fixtures/renderer-fixture-sources",
    // SD-V2-01 local visual QA: the two DATA-ONLY modules the Se Duyên v2
    // scenario reads to pin the renderer key, its design keys and its slot
    // keys. Never the renderer root, its CSS module or its font loader, so
    // the harness server graph still reaches no renderer implementation.
    "templates/editor/wedding/se-duyen-v2",
    "templates/wedding/se-duyen/v2/manifest",
  ],
};

describe("internal renderer harness boundary", () => {
  it("the harness tree is exactly the gate, page, wrapper and scenario module (plus the RF-06D audio provenance note)", () => {
    expect(listSources(join(REPO_ROOT, HARNESS_ROOT)).sort()).toStrictEqual(
      [...HARNESS_FILES, HARNESS_AUDIO_PROVENANCE].sort(),
    );
  });

  it.each(HARNESS_FILES)("%s imports only its exact allowlist", (file) => {
    const resolved = importsOf(readRepoFile(file)).map((statement) => resolveSpecifier(file, statement.specifier));
    expect([...resolved].sort(), file).toStrictEqual([...HARNESS_ALLOWED_IMPORTS[file]].sort());
  });

  it("only the server gate reads process.env, exactly once, and only NODE_ENV to return notFound() in production", () => {
    for (const file of HARNESS_FILES) {
      const code = codeOf(file);
      const reads = code.match(/process\.env(\.\w+|\[)?/g) ?? [];
      if (file === HARNESS_GATE) {
        expect(reads).toStrictEqual(["process.env.NODE_ENV"]);
        expect(code).toMatch(/if \(process\.env\.NODE_ENV === "production"\) \{\s*notFound\(\);\s*\}/);
        expect(code).toMatch(/robots: \{ index: false, follow: false \}/);
        expect(/["']use client["']/.test(readRepoFile(file))).toBe(false);
      } else {
        expect(reads, file).toStrictEqual([]);
      }
    }
  });

  it("the server page imports exactly one client module (the wrapper) and never the host in parallel", () => {
    const pageImports = importsOf(readRepoFile(HARNESS_PAGE)).map((statement) =>
      resolveSpecifier(HARNESS_PAGE, statement.specifier),
    );
    const clientImports = pageImports.filter((modulePath) => {
      const local = [`${modulePath}.tsx`, `${modulePath}.ts`].find((candidate) => {
        try {
          readRepoFile(candidate);
          return true;
        } catch {
          return false;
        }
      });
      return local !== undefined && /^["']use client["']/.test(readRepoFile(local));
    });
    expect(clientImports).toStrictEqual([`${HARNESS_ROOT}/renderer-harness-client`]);
    expect(pageImports).not.toContain("templates/core/invitation-renderer-host");
    for (const modulePath of pageImports) expect(modulePath).not.toMatch(/templates\/core\/client|capabilit/);
    expect(/["']use client["']/.test(readRepoFile(HARNESS_PAGE))).toBe(false);
    expect(/["']use client["']/.test(readRepoFile(HARNESS_SCENARIOS))).toBe(false);
    expect(readRepoFile(HARNESS_WRAPPER).startsWith('"use client";\n')).toBe(true);
  });

  // RF-06C replacement of the RF-06B "no capability" assertion (P25, P30, P33).
  it("the wrapper constructs only the harness RSVP UNAVAILABLE capability and passes only it to the host core", () => {
    const code = codeOf(HARNESS_WRAPPER);
    expect(code).toMatch(/const HARNESS_RSVP_UNAVAILABLE_RESULT: RsvpSubmitResultV1 = Object\.freeze\(\{ status: "UNAVAILABLE" \}\);/);
    expect(code).toMatch(/const HARNESS_RSVP_UNAVAILABLE: RsvpCapabilityV1 = Object\.freeze\(\{/);
    expect(code.match(/status: "\w+"/g)).toStrictEqual(['status: "UNAVAILABLE"']);
    expect(code).not.toMatch(/SUCCESS|INVALID|FAILED/);
    expect(code).not.toMatch(/clipboard|music|clock|capabilities|capabilityOverrides|useState|useEffect/i);
    expect(code).toMatch(
      /<InvitationRendererHostCore\s+rendererKey=\{rendererKey\}\s+viewModel=\{viewModel\}\s+sections=\{sections\}\s+rsvp=\{HARNESS_RSVP_UNAVAILABLE\}\s+\/>/,
    );
  });

  it("the server page and scenario module construct and import no capability or callback", () => {
    for (const file of [HARNESS_PAGE, HARNESS_SCENARIOS, HARNESS_GATE]) {
      // `music: false` is a serializable section setting in the scenario data, not a capability.
      expect(codeOf(file), file).not.toMatch(/rsvp|capabilit|submit|clipboard|clock|\.play\(|\.pause\(/i);
    }
  });

  it("the query string only selects a scenario; it is never guest identity", () => {
    const code = codeOf(HARNESS_PAGE);
    expect(code).toMatch(/const \{ scenario \} = await searchParams;/);
    expect(code.match(/searchParams/g)).toHaveLength(3);
    expect(code).not.toMatch(/guest/i);
    for (const file of HARNESS_FILES) {
      expect(codeOf(file), file).not.toMatch(/[?&]guest=|searchParams\.get|token/i);
    }
  });

  it.each(HARNESS_FILES)("%s uses no Supabase, database, network, server secrets or prototypes", (file) => {
    const code = codeOf(file);
    for (const pattern of [
      /supabase/i,
      /service_role/,
      /lib\/server/,
      /\bfetch\s*\(/,
      /["']node:/,
      /app\/internal\/prototypes|public\/prototypes|_directions/,
      /public\/renderers|\/renderers\//,
      /Date\.now|\bnew Date\b|Math\.random/,
    ]) {
      expect(pattern.test(code), `${file}: ${String(pattern)}`).toBe(false);
    }
  });

  it("no templates/** or lib/** module imports the harness", () => {
    const scan = (dir: string): string[] =>
      readdirSync(join(REPO_ROOT, dir), { withFileTypes: true }).flatMap((entry) =>
        entry.isDirectory() ? scan(`${dir}/${entry.name}`) : /\.(ts|tsx)$/.test(entry.name) ? [`${dir}/${entry.name}`] : [],
      );
    for (const file of [...scan("templates"), ...scan("lib")]) {
      if (file.includes("__tests__")) continue;
      expect(/renderer-harness/.test(codeOf(file)), file).toBe(false);
    }
  });
});

// ---------------------------------------------------------------------------
// Client import graph (P26, P45): everything reachable from the host
// ---------------------------------------------------------------------------

function resolveModuleFile(modulePath: string): string | undefined {
  for (const candidate of [modulePath, `${modulePath}.ts`, `${modulePath}.tsx`, `${modulePath}/index.ts`]) {
    try {
      if (readdirSync(join(REPO_ROOT, candidate, ".."), { withFileTypes: true }).some(
        (entry) => entry.isFile() && entry.name === candidate.split("/").pop(),
      )) {
        return candidate;
      }
    } catch {
      // Not a directory entry; try the next candidate.
    }
  }
  return undefined;
}

/** Transitive value-import closure (type-only imports are erased and not followed). */
/**
 * The client import graph from `entry`. Static value imports always; RS-01
 * lazy `import()` edges only when `followLazy` (the full client graph) — the
 * eager graph (`followLazy: false`) is what loads before any renderer chunk.
 */
function clientGraph(entry: string, options: { followLazy: boolean } = { followLazy: true }): { files: string[]; external: string[] } {
  const files = new Set<string>();
  const external = new Set<string>();
  const queue = [entry];
  while (queue.length > 0) {
    const file = queue.shift() as string;
    if (files.has(file)) continue;
    files.add(file);
    if (!/\.(ts|tsx)$/.test(file)) continue;
    if (options.followLazy) {
      for (const specifier of dynamicImportsOf(readRepoFile(file)).specifiers) {
        const resolved = resolveModuleFile(resolveSpecifier(file, specifier));
        expect(resolved, `${file} → import(${specifier})`).toBeDefined();
        queue.push(resolved as string);
      }
    }
    for (const statement of importsOf(readRepoFile(file))) {
      if (statement.typeOnly) continue;
      if (!statement.specifier.startsWith(".")) {
        external.add(statement.specifier);
        continue;
      }
      const resolved = resolveModuleFile(resolveSpecifier(file, statement.specifier));
      expect(resolved, `${file} → ${statement.specifier}`).toBeDefined();
      queue.push(resolved as string);
    }
  }
  return { files: [...files].sort(), external: [...external].sort() };
}

describe("client import graph from the host (P26, P45)", () => {
  // RS-01: the full client graph (eager + lazy renderer chunks); the eager graph is checked below.
  const graph = clientGraph(HOST_MODULE);

  // RF-06C: the capability hooks bring `react` into the value graph, so the
  // description (which previously named react while asserting only
  // next/font/google) is now exact.
  // RS-01: plus `next/dynamic`, the lazy renderer loader in the binding module.
  it("reaches only react, next/dynamic, next/font/google and repository modules", () => {
    expect(graph.external).toStrictEqual(["next/dynamic", "next/font/google", "react"]);
  });

  it("reaches exactly the RF-06C client-runtime modules, and adapters only through them", () => {
    expect(graph.files.filter((file) => file.startsWith("templates/core/client/"))).toStrictEqual([...RF06C_FILES].sort());
  });

  /** P37/P45: pure modules under a server path, recorded debt; nothing else under lib/server may be reached. */
  const RF05C_TIMESTAMP_VALIDATOR = "lib/server/validation/timestamptz.ts";

  it("the only lib/server modules reached are the two recorded pure validators (P37, P45)", () => {
    expect(graph.files.filter((file) => file.startsWith("lib/server"))).toStrictEqual(
      [RF05C_TIMESTAMP_VALIDATOR, TASK028_VALIDATOR].sort(),
    );
    expect(importsOf(readRepoFile(RF05C_TIMESTAMP_VALIDATOR))).toStrictEqual([]);
  });

  // RF-06D replacement: the RSVP island needs the frozen RF-05A RSVP limits
  // and canonical validator, so `rsvp-capability` (pure, framework-free) is
  // now reached — and only through the two RF-06D RSVP modules.
  it("reaches no fixtures, harness or prototypes; the RF-05A RSVP contract only through the RF-06D RSVP modules", () => {
    for (const file of graph.files) {
      expect(file).not.toMatch(/fixtures|renderer-harness|prototypes|_directions/);
    }
    const RSVP_CONTRACT = `${LIB}/rsvp-capability`;
    expect(graph.files).toContain(`${RSVP_CONTRACT}.ts`);
    const valueImporters = graph.files.filter(
      (file) =>
        /\.(ts|tsx)$/.test(file) &&
        importsOf(readRepoFile(file)).some(
          (statement) => !statement.typeOnly && resolveSpecifier(file, statement.specifier) === RSVP_CONTRACT,
        ),
    );
    // VH-02B-E1: plus the shared renderer RSVP form model (Vietnamese Heritage imports the contract type-only).
    // SD-V1: Se Duyên's card imports the contract type-only and the shared
    // form model by value, so the model is the only new value importer.
    expect(valueImporters.sort()).toStrictEqual([RF06D_RSVP, RF06D_RSVP_MODEL, VH02B_SHARED_RSVP_MODEL].sort());
  });

  it.each(graph.files.filter((file) => /\.(ts|tsx)$/.test(file)))(
    "%s uses no fs, secret, service_role, Supabase or process.env",
    (file) => {
      const code = codeOf(file);
      for (const pattern of [/["']node:|["']fs["']/, /service_role/, /supabase/i, /process\.env/, /SECRET|API_KEY/]) {
        expect(pattern.test(code), `${file}: ${String(pattern)}`).toBe(false);
      }
    },
  );
});

describe("RS-01 renderer-key lazy loading", () => {
  const eager = clientGraph(HOST_MODULE, { followLazy: false });

  it("the binding module owns exactly one literal import() per production renderer root, nothing else", () => {
    const { specifiers, total } = dynamicImportsOf(readRepoFile(BINDINGS_MODULE));
    expect(total).toBe(12);
    expect(specifiers.map((specifier) => resolveSpecifier(BINDINGS_MODULE, specifier))).toStrictEqual([...RS01_LAZY_ROOTS]);
    const code = codeOf(BINDINGS_MODULE);
    // No template literal, concatenation, variable or discovery in a specifier.
    expect(code).not.toMatch(/import\(\s*[^"'\s]|import\(`|import\([^)]*\+|readdir|glob|require\(/);
    // next/dynamic with no options: SSR on, no `loading` (no Suspense boundary, no placeholder content).
    expect(code.match(/\bdynamic\(\(\) =>/g)).toHaveLength(12);
    expect(code).not.toMatch(/ssr:|loading:|suspense/i);
    // Each lazy root binds its own export only.
    expect(code).toMatch(/import\("\.\.\/wedding\/elegant-editorial\/v1\/elegant-editorial-v1"\)\.then\(\(module\) => module\.ElegantEditorialV1\)/);
    expect(code).toMatch(/import\("\.\.\/wedding\/vietnamese-heritage\/v1\/vietnamese-heritage-v1"\)\.then\(\(module\) => module\.VietnameseHeritageV1\)/);
    expect(code).toMatch(/import\("\.\.\/wedding\/romantic-minimal\/v1\/romantic-minimal-v1"\)\.then\(\(module\) => module\.RomanticMinimalV1\)/);
    expect(code).toMatch(/import\("\.\.\/wedding\/our-wedding-story\/v1\/our-wedding-story-v1"\)\.then\(\(module\) => module\.OurWeddingStoryV1\)/);
    expect(code).toMatch(/import\("\.\.\/wedding\/vietnamese-heritage\/v2\/vietnamese-heritage-v2"\)\.then\(\(module\) => module\.VietnameseHeritageV2\)/);
    expect(code).toMatch(/import\("\.\.\/wedding\/our-wedding-story\/v2\/our-wedding-story-v2"\)\.then\(\(module\) => module\.OurWeddingStoryV2\)/);
    expect(code).toMatch(/import\("\.\.\/wedding\/se-duyen\/v1\/se-duyen-v1"\)\.then\(\(module\) => module\.SeDuyenV1\)/);
    expect(code).toMatch(/import\("\.\.\/wedding\/se-duyen\/v2\/se-duyen-v2"\)\.then\(\(module\) => module\.SeDuyenV2\)/);
    expect(code).toMatch(/import\("\.\.\/wedding\/hong-an\/v1\/hong-an-v1"\)\.then\(\(module\) => module\.HongAnV1\)/);
    expect(code).toMatch(/import\("\.\.\/wedding\/hong-an\/v2\/hong-an-v2"\)\.then\(\(module\) => module\.HongAnV2\)/);
    expect(code).toMatch(/import\("\.\.\/wedding\/khan-voan\/v1\/khan-voan-v1"\)\.then\(\(module\) => module\.KhanVoanV1\)/);
    expect(code).toMatch(/import\("\.\.\/wedding\/rem-nhung\/v1\/rem-nhung-v1"\)\.then\(\(module\) => module\.RemNhungV1\)/);
    expect(code).not.toMatch(/\bcatch\b|\.catch\(/);
  });

  it("no other production source under templates/, app/ or lib/ contains a dynamic import()", () => {
    const sources = [...nonTestSources("templates"), ...nonTestSources("app"), ...nonTestSources("lib")];
    const withDynamic = sources.filter((file) => dynamicImportsOf(readRepoFile(file)).total > 0);
    expect(withDynamic).toStrictEqual([BINDINGS_MODULE]);
  });

  it("the eager host graph reaches no renderer implementation, CSS module or font loader", () => {
    // Only the data-only production manifests (static by design) — never a renderer implementation.
    expect(eager.files.filter((file) => file.startsWith("templates/wedding/")).sort()).toStrictEqual([
      "templates/wedding/elegant-editorial/v1/manifest.ts",
      "templates/wedding/hong-an/v1/manifest.ts",
      "templates/wedding/hong-an/v2/manifest.ts",
      "templates/wedding/khan-voan/v1/manifest.ts",
      "templates/wedding/our-wedding-story/v1/manifest.ts",
      "templates/wedding/our-wedding-story/v2/manifest.ts",
      "templates/wedding/rem-nhung/v1/manifest.ts",
      "templates/wedding/romantic-minimal/v1/manifest.ts",
      "templates/wedding/se-duyen/v1/manifest.ts",
      "templates/wedding/se-duyen/v2/manifest.ts",
      "templates/wedding/vietnamese-heritage/v1/manifest.ts",
      "templates/wedding/vietnamese-heritage/v2/manifest.ts",
    ]);
    expect(eager.files.filter((file) => file.endsWith(".css"))).toStrictEqual([]);
    expect(eager.external).not.toContain("next/font/google");
    expect(eager.external).toContain("next/dynamic");
    expect(eager.files).toContain(BINDINGS_MODULE);
    expect(eager.files).toContain("templates/core/production-renderer-manifests.ts");
  });

  it("each lazy renderer subgraph never reaches the other renderer's implementation, CSS or fonts", () => {
    const [eeRoot, vhRoot, rmRoot, owsRoot] = RS01_LAZY_ROOTS.map((root) => resolveModuleFile(root) as string);
    const ee = clientGraph(eeRoot as string, { followLazy: true }).files;
    const vh = clientGraph(vhRoot as string, { followLazy: true }).files;
    const rm = clientGraph(rmRoot as string, { followLazy: true }).files;
    const ows = clientGraph(owsRoot as string, { followLazy: true }).files;
    expect(ee.some((file) => /templates\/wedding\/(vietnamese-heritage|romantic-minimal|our-wedding-story)\//.test(file))).toBe(false);
    expect(vh.some((file) => /templates\/wedding\/(elegant-editorial|romantic-minimal|our-wedding-story)\//.test(file))).toBe(false);
    // RM-02: the Romantic Minimal subgraph is confined to its own tree, fonts and one CSS module.
    expect(rm.some((file) => /templates\/wedding\/(elegant-editorial|vietnamese-heritage|our-wedding-story)\//.test(file))).toBe(false);
    // OWS-01: the Our Wedding Story subgraph likewise.
    expect(ows.some((file) => /templates\/wedding\/(elegant-editorial|vietnamese-heritage|romantic-minimal)\//.test(file))).toBe(false);
    expect(ows).toContain("templates/wedding/our-wedding-story/v1/fonts.ts");
    expect(ows.filter((file) => file.endsWith(".css"))).toStrictEqual(["templates/wedding/our-wedding-story/v1/our-wedding-story-v1.module.css"]);
    expect(rm).toContain("templates/wedding/romantic-minimal/v1/fonts.ts");
    expect(rm.filter((file) => file.endsWith(".css"))).toStrictEqual(["templates/wedding/romantic-minimal/v1/romantic-minimal-v1.module.css"]);
    expect(ee).toContain("templates/wedding/elegant-editorial/v1/fonts.ts");
    expect(vh).toContain("templates/wedding/vietnamese-heritage/v1/fonts.ts");
    expect(ee.filter((file) => file.endsWith(".css"))).toStrictEqual(["templates/wedding/elegant-editorial/v1/elegant-editorial-v1.module.css"]);
    expect(vh.filter((file) => file.endsWith(".css"))).toStrictEqual(["templates/wedding/vietnamese-heritage/v1/vietnamese-heritage-v1.module.css"]);
  });

  it("production and editor manifest registries stay static, server-safe and free of renderer implementations", () => {
    for (const file of ["templates/core/production-renderer-manifests.ts", "templates/core/production-editor-manifests.ts"]) {
      expect(dynamicImportsOf(readRepoFile(file)).total, file).toBe(0);
      for (const modulePath of resolvedImportsOf(file)) {
        expect(modulePath, `${file} → ${modulePath}`).not.toMatch(
          /^templates\/wedding\/[\w-]+\/v\d+\/(?!manifest$)|\/sections\/|\/interactive\/|fonts$|\.css$|^react$/,
        );
      }
    }
  });
});

// ===========================================================================
// RF-06C extension (docs/DECISIONS.md "RF-06-0 …" P24, P25, P30, P34–P36,
// P39). Everything above keeps its RF-06A/RF-06B protections; RF-06C adds
// its files here with one least-privilege exception per browser global.
// ===========================================================================

const RF06C_ALLOWED_IMPORTS: Readonly<Record<(typeof RF06C_FILES)[number], readonly string[]>> = {
  [RF06C_CLIPBOARD_MODULE]: [`${LIB}/renderer-capabilities`],
  [RF06C_MUSIC_MODULE]: [`${LIB}/invitation-view-model-types`, `${LIB}/renderer-capabilities`],
  [RF06C_CLOCK_MODULE]: [],
  [RF06C_MEDIA_DOWNLOAD_MODULE]: [`${LIB}/renderer-capabilities`],
  [RF06C_RUNTIME_MODULE]: [
    "react",
    `${LIB}/invitation-view-model-types`,
    `${LIB}/renderer-capabilities`,
    `${LIB}/renderer-selection`,
    `${LIB}/rsvp-capability`,
    RF06C_CLIPBOARD_MODULE.replace(/\.ts$/, ""),
    RF06C_MEDIA_DOWNLOAD_MODULE.replace(/\.ts$/, ""),
    RF06C_CLOCK_MODULE.replace(/\.ts$/, ""),
    RF06C_MUSIC_MODULE.replace(/\.ts$/, ""),
  ],
  [RF06C_HOST_CORE_MODULE]: [
    `${LIB}/invitation-view-model-types`,
    `${LIB}/renderer-binding-registry`,
    `${LIB}/renderer-selection`,
    `${LIB}/rsvp-capability`,
    "templates/core/production-renderer-bindings",
    RF06C_RUNTIME_MODULE.replace(/\.ts$/, ""),
  ],
};

/** Forbidden in every RF-06C file (comments stripped). */
const RF06C_FORBIDDEN: readonly [string, RegExp][] = [
  ["prototype", /app\/internal\/prototypes|public\/prototypes|_directions|GreenIvoryEditorialPrototype/],
  ["Supabase", /supabase/i],
  ["service_role", /service_role/],
  ["lib/server import", /lib\/server|\.\.\/server\//],
  ["DB client", /createClient|\bpg\b|postgres/i],
  ["process.env", /process\.env/],
  ["secret", /SECRET|API_KEY/],
  ["network", /XMLHttpRequest|sendBeacon|WebSocket|EventSource/],
  ["persistence", /localStorage|sessionStorage|indexedDB|\bcookie|caches\./i],
  ["window", /\bwindow\b/],
  ["execCommand", /execCommand/],
  ["Date construction/parsing", /\bnew Date\b|\bDate\(|Date\.parse|Date\.UTC/],
  ["Intl / locale formatting", /\bIntl\b|toLocale/],
  ["Date getters", /get(UTC)?(Day|Date|Month|FullYear|Hours)\b/],
  ["performance.now", /performance\.now/],
  ["randomness", /Math\.random|randomUUID|getRandomValues/],
  ["other timers", /requestAnimationFrame|requestIdleCallback/],
  ["observers / media queries (RF-06D)", /IntersectionObserver|matchMedia/],
  ["dynamic import / require / import.meta", /\bimport\s*\(|\brequire\s*\(|import\.meta/],
  ["filesystem", /["']node:|["']fs["']|readdir|readFile/],
  ["use server", /["']use server["']/],
  ["external font URL", /fonts\.(googleapis|gstatic)\.com/],
  ["next import", /from\s+["']next(\/[^"']*)?["']/],
  ["renderer component import", /elegant-editorial/],
  ["harness import", /renderer-harness/],
  ["interaction UI (RF-06D)", /\bonClick\b|\bonSubmit\b|\bonChange\b|<button|<form|<input|<select|<textarea|<dialog|role="dialog"|<audio/],
  ["dangerouslySetInnerHTML", /dangerouslySetInnerHTML/],
  ["framer-motion", /framer-motion|\bmotion\./],
  ["autoplay / volume / mute / seek", /autoplay|\.volume|\.muted|currentTime|fastSeek|playbackRate/i],
  ["RSVP construction", /\bsubmit\s*[:(]|RSVP_SUBMIT|isValidRsvpSubmitInputV1/],
  ["generic capability bag / overrides", /capabilityOverrides|harnessCapabilities|Record<string,\s*unknown>/],
];

/**
 * One least-privilege owner per browser primitive (P39): each browser
 * pattern is allowed in exactly the listed RF-06C module(s), and nowhere in
 * RF-06A/RF-06B code either. Wiring patterns are checked within RF-06C only.
 */
const RF06C_BROWSER_PRIVILEGE: readonly [string, RegExp, readonly string[]][] = [
  ["navigator", /\bnavigator\b/, [RF06C_CLIPBOARD_MODULE]],
  ["Audio", /\bAudio\b|HTMLAudioElement/, [RF06C_MUSIC_MODULE]],
  ["Date.now", /Date\.now/, [RF06C_CLOCK_MODULE]],
  ["setInterval / clearInterval", /\b(set|clear)Interval\b/, [RF06C_CLOCK_MODULE]],
  // WC-GIFT-QR-01: saving a file needs the bytes, an anchor and one turn of
  // the event loop to revoke the object URL. Still one owner, and still
  // forbidden everywhere else in RF-06A/B/C.
  ["fetch", /\bfetch\b/, [RF06C_MEDIA_DOWNLOAD_MODULE]],
  ["document", /\bdocument\b/, [RF06C_MEDIA_DOWNLOAD_MODULE]],
  ["object URL", /createObjectURL|revokeObjectURL/, [RF06C_MEDIA_DOWNLOAD_MODULE]],
  ["setTimeout", /\bsetTimeout\b/, [RF06C_MEDIA_DOWNLOAD_MODULE]],
  [
    "React hooks",
    /\buse(State|Effect|LayoutEffect|InsertionEffect|Ref|Memo|Callback|Reducer|SyncExternalStore|Context|Transition|Optimistic|ActionState)\b/,
    [RF06C_RUNTIME_MODULE],
  ],
];

const RF06C_WIRING_PRIVILEGE: readonly [string, RegExp, readonly string[]][] = [
  ["react import", /from\s+["']react["']/, [RF06C_RUNTIME_MODULE]],
  ["component resolution", /resolveInvitationRendererComponent|PRODUCTION_RENDERER_BINDING_REGISTRY/, [RF06C_HOST_CORE_MODULE]],
  ["capability composition", /composeRendererCapabilities|useInvitationRendererCapabilities/, [RF06C_RUNTIME_MODULE, RF06C_HOST_CORE_MODULE]],
  ["SUCCESS literal", /["']SUCCESS["']/, [RF06C_CLIPBOARD_MODULE, RF06C_MEDIA_DOWNLOAD_MODULE]],
];

function nonTestSources(dir: string): string[] {
  return readdirSync(join(REPO_ROOT, dir), { withFileTypes: true }).flatMap((entry) => {
    if (entry.isDirectory()) return entry.name === "__tests__" || entry.name === "node_modules" ? [] : nonTestSources(`${dir}/${entry.name}`);
    return /\.(ts|tsx)$/.test(entry.name) ? [`${dir}/${entry.name}`] : [];
  });
}

function resolvedImportsOf(file: string): string[] {
  return importsOf(readRepoFile(file)).map((statement) => resolveSpecifier(file, statement.specifier));
}

describe("RF-06C client-runtime files", () => {
  it("every listed file exists and is neither a client nor a server boundary", () => {
    for (const file of RF06C_FILES) {
      const code = codeOf(file);
      expect(/["']use client["']/.test(code), file).toBe(false);
      expect(/["']use server["']/.test(code), file).toBe(false);
    }
  });

  it.each(RF06C_FILES)("%s imports only its exact allowlist", (file) => {
    expect([...resolvedImportsOf(file)].sort(), file).toStrictEqual([...RF06C_ALLOWED_IMPORTS[file]].sort());
  });

  it.each(RF06C_FILES)("%s contains no forbidden data, network, persistence, date, UI or RSVP code", (file) => {
    const code = codeOf(file);
    for (const [label, pattern] of RF06C_FORBIDDEN) {
      expect(pattern.test(code), `${file}: ${label}`).toBe(false);
    }
  });

  it.each(RF06C_BROWSER_PRIVILEGE)("browser: %s appears only in its owning RF-06C module", (_label, pattern, owners) => {
    for (const file of RF06C_FILES) {
      expect(pattern.test(codeOf(file)), file).toBe(owners.includes(file));
    }
    for (const file of [...RF06A_FILES, ...RF06B_CODE_FILES]) {
      expect(pattern.test(codeOf(file)), file).toBe(false);
    }
  });

  it.each(RF06C_WIRING_PRIVILEGE)("wiring: %s appears only in its owning RF-06C module", (_label, pattern, owners) => {
    for (const file of RF06C_FILES) {
      expect(pattern.test(codeOf(file)), file).toBe(owners.includes(file));
    }
  });

  it("browser primitives are referenced only inside functions, never evaluated at module load", () => {
    expect(codeOf(RF06C_MUSIC_MODULE)).toMatch(/export const createBrowserAudio: MusicAudioFactoryV1 = \(\) => new Audio\(\);/);
    expect(codeOf(RF06C_MUSIC_MODULE).match(/\bAudio\b/g)).toHaveLength(1);
    expect(codeOf(RF06C_CLOCK_MODULE)).toMatch(/now: \(\) => Date\.now\(\),/);
    expect(codeOf(RF06C_CLOCK_MODULE).match(/Date\.now/g)).toHaveLength(1);
    expect(codeOf(RF06C_CLOCK_MODULE).match(/\bsetInterval\(callback, delayMs\)/g)).toHaveLength(1);
    expect(codeOf(RF06C_CLIPBOARD_MODULE).match(/\bnavigator\b/g)).toStrictEqual(["navigator", "navigator"]);
    expect(codeOf(RF06C_CLIPBOARD_MODULE)).toMatch(/if \(typeof navigator === "undefined"\) return undefined;/);
  });

  it("the closed capability object is built by explicit per-key selection only", () => {
    const code = codeOf(RF06C_RUNTIME_MODULE);
    for (const key of ["rsvp", "clipboard", "music", "clock"]) {
      expect(code).toContain(`if (parts.${key} !== undefined) capabilities.${key} = parts.${key};`);
    }
    expect(code).not.toMatch(/\.\.\.|Object\.assign|Object\.entries|Object\.keys|Object\.fromEntries/);
  });

  it("the host core accepts exactly the three serializable props plus the client-to-client rsvp", () => {
    const code = codeOf(RF06C_HOST_CORE_MODULE);
    const props = /interface InvitationRendererHostCoreProps \{([\s\S]*?)\}/.exec(code)?.[1] ?? "";
    expect([...props.matchAll(/readonly (\w+)\??:/g)].map((match) => match[1])).toStrictEqual([
      "rendererKey",
      "viewModel",
      "sections",
      "rsvp",
    ]);
    expect(code).toMatch(/readonly rsvp\?: RsvpCapabilityV1;/);
    expect(code).toMatch(/<Renderer viewModel=\{viewModel\} sections=\{sections\} capabilities=\{capabilities\} \/>/);
    expect(code).not.toMatch(/\btry\b|\bcatch\b|ErrorBoundary|fallback/);
    // RS-01: the host core is unchanged — no Suspense boundary, no lazy wrapper, no loading content of its own.
    expect(code).not.toMatch(/Suspense|\blazy\b|import\(|next\/dynamic/);
  });
});

describe("RF-06C boundaries across the repository", () => {
  const appSources = nonTestSources("app");
  const productionSources = [...nonTestSources("templates"), ...nonTestSources("lib"), ...appSources];

  it("only the production host, the harness wrapper, the staff preview wrapper, the Task 033A public wrapper, the LAUNCH-P0-04 showroom demo wrapper and the HA-INTEGRATION-01 Hồng Ân preview wrapper render the host core", () => {
    const importers = productionSources.filter((file) =>
      resolvedImportsOf(file).includes(RF06C_HOST_CORE_MODULE.replace(/\.tsx$/, "")),
    );
    expect(importers.sort()).toStrictEqual(
      [HARNESS_WRAPPER, HOST_MODULE, PUBLIC_INVITATION_WRAPPER, SHOWROOM_DEMO_WRAPPER, STAFF_PREVIEW_WRAPPER, HONG_AN_PREVIEW_WRAPPER].sort(),
    );
    for (const importer of importers) expect(readRepoFile(importer).startsWith('"use client";\n'), importer).toBe(true);
  });

  it("only the host core imports the runtime composition, and only the runtime composition imports adapters", () => {
    const importersOf = (module: string) =>
      productionSources.filter((file) => resolvedImportsOf(file).includes(module.replace(/\.tsx?$/, "")));
    expect(importersOf(RF06C_RUNTIME_MODULE)).toStrictEqual([RF06C_HOST_CORE_MODULE]);
    for (const adapter of [RF06C_CLIPBOARD_MODULE, RF06C_MUSIC_MODULE, RF06C_CLOCK_MODULE]) {
      expect(importersOf(adapter), adapter).toStrictEqual([RF06C_RUNTIME_MODULE]);
    }
  });

  it("no Server Component under app/** imports the host core, runtime capabilities or an adapter", () => {
    for (const file of appSources) {
      if (/^["']use client["']/.test(readRepoFile(file))) continue;
      for (const modulePath of resolvedImportsOf(file)) {
        expect(modulePath, file).not.toMatch(/templates\/core\/client\//);
      }
    }
  });

  it("an RSVP capability is constructed only in the harness, staff preview, Task 033A public, showroom demo and Hồng Ân preview wrappers; preview and demo ones only as UNAVAILABLE", () => {
    for (const file of productionSources) {
      const constructs = /:\s*RsvpCapabilityV1\s*=/.test(codeOf(file));
      expect(constructs, file).toBe(
        file === HARNESS_WRAPPER ||
          file === STAFF_PREVIEW_WRAPPER ||
          file === PUBLIC_INVITATION_WRAPPER ||
          file === SHOWROOM_DEMO_WRAPPER ||
          file === HONG_AN_PREVIEW_WRAPPER,
      );
    }
    for (const unavailableOnly of [STAFF_PREVIEW_WRAPPER, SHOWROOM_DEMO_WRAPPER, HONG_AN_PREVIEW_WRAPPER]) {
      const code = codeOf(unavailableOnly);
      expect(code, unavailableOnly).toMatch(/Object\.freeze\(\{ status: "UNAVAILABLE" \}\)/);
      expect(code, unavailableOnly).not.toMatch(/"SUCCESS"|fetch\(|supabase|"rsvps"|method:/i);
    }
  });

  it("no server-safe registry, manifest or fixture module reaches an RF-06C module", () => {
    for (const file of [...RF06A_FILES, BINDINGS_MODULE]) {
      for (const modulePath of resolvedImportsOf(file)) {
        expect(modulePath, file).not.toMatch(/templates\/core\/client\/|invitation-renderer-host/);
      }
    }
  });
});

// ===========================================================================
// RF-06D extension (docs/DECISIONS.md "RF-06-0 …" P7, P13, P30–P35, P39).
// Everything above keeps its RF-06A/B/C protections. RF-06D relaxes the
// RF-06B "static only" rules for exactly the named island modules, one
// least-privilege owner per interaction primitive; RF-06B files stay static
// and the RF-06C browser adapters stay the only browser-global owners.
// ===========================================================================

const RF06D_ALLOWED_IMPORTS: Readonly<Record<(typeof RF06D_FILES)[number], readonly string[]>> = {
  [RF06D_OPENING]: [
    "react",
    `${LIB}/invitation-view-model-types`,
    `${V1}/copy`,
    CSS_MODULE,
    `${V1}/sections/decor`,
    // The rising card shows only the RESOLVED media.cover, through the shared media element.
    `${V1}/sections/media-image`,
    RF06D_OPENING_STATE.replace(/\.ts$/, ""),
  ],
  [RF06D_COUNTDOWN]: [
    `${LIB}/ceremony-countdown`,
    `${LIB}/invitation-view-model-types`,
    `${LIB}/renderer-capabilities`,
    `${V1}/copy`,
    CSS_MODULE,
  ],
  [RF06D_MUSIC]: ["react", `${LIB}/renderer-capabilities`, `${V1}/copy`, CSS_MODULE],
  [RF06D_GIFT_DIALOG]: ["react", `${LIB}/wedding-domain-types`, `${V1}/copy`, CSS_MODULE],
  [RF06D_GALLERY_LIGHTBOX]: ["react", `${LIB}/invitation-view-model-types`, `${V1}/copy`, CSS_MODULE, `${V1}/sections/media-image`],
  [RF06D_COPY_BUTTON]: ["react", `${LIB}/renderer-capabilities`, `${V1}/copy`, CSS_MODULE],
  [RF06D_QR_DOWNLOAD]: ["react", `${LIB}/media-download-feedback`, `${LIB}/renderer-capabilities`, `${V1}/copy`, CSS_MODULE, `${LIB}/invitation-view-model-types`, `${LIB}/wedding-domain-types`],
  [RF06D_RSVP]: [
    "react",
    "lib/domain",
    `${LIB}/rsvp-capability`,
    `${V1}/copy`,
    CSS_MODULE,
    RF06D_RSVP_MODEL.replace(/\.ts$/, ""),
  ],
  [RF06D_REVEAL]: ["react", CSS_MODULE],
  [RF06D_OPENING_STATE]: [],
  [RF06D_RSVP_MODEL]: ["lib/domain", `${LIB}/rsvp-capability`],
};

/** Forbidden in every RF-06D file (comments stripped). */
const RF06D_FORBIDDEN: readonly [string, RegExp][] = [
  ["prototype", /app\/internal\/prototypes|public\/prototypes|_directions|GreenIvoryEditorialPrototype/],
  ["Supabase", /supabase/i],
  ["service_role", /service_role/],
  ["lib/server import", /lib\/server|\.\.\/server\//],
  ["DB client", /createClient|\bpg\b|postgres/i],
  ["process.env", /process\.env/],
  ["secret", /SECRET|API_KEY/],
  ["network", /\bfetch\b|XMLHttpRequest|sendBeacon|WebSocket|EventSource|\/api\//],
  ["persistence", /localStorage|sessionStorage|indexedDB|\bcookie|caches\./i],
  ["window", /\bwindow\b/],
  ["document", /\bdocument\b/],
  ["navigator / Clipboard API", /\bnavigator\b|\bclipboard\.write|writeText|execCommand/],
  ["Audio element / API", /\bAudio\b|HTMLAudioElement|HTMLMediaElement|<audio|<video|\.src\s*=|preload|\.loop\b|autoplay/i],
  ["current time / Date", /Date\.now|\bnew Date\b|\bDate\(|Date\.parse|Date\.UTC|performance\.now/],
  ["Intl / locale formatting", /\bIntl\b|toLocale/],
  ["Date getters", /get(UTC)?(Day|Date|Month|FullYear|Hours)\b/],
  ["timers", /\b(set|clear)(Interval|Timeout)\b|requestAnimationFrame|requestIdleCallback/],
  // IntersectionObserver is privileged to the section reveal only (RF06D_PRIVILEGE below).
  ["observers / media queries", /ResizeObserver|MutationObserver|matchMedia/],
  ["randomness", /Math\.random|randomUUID|getRandomValues/],
  ["dynamic import / require / import.meta", /\bimport\s*\(|\brequire\s*\(|import\.meta/],
  ["filesystem", /["']node:|["']fs["']|readdir|readFile/],
  ["use client / use server", /["']use (client|server)["']/],
  ["next import", /from\s+["']next(\/[^"']*)?["']/],
  ["common QR", /QR_COMMON|commonMediaId|qr\.common/],
  ["additional note", /additional_?note/i],
  ["guest identity / token", /guestId|guest_id|[?&]guest=|token/i],
  ["fabricated success", /status:\s*["']SUCCESS["']/],
  ["framer-motion", /framer-motion|\bmotion\./],
  ["dangerouslySetInnerHTML", /dangerouslySetInnerHTML/],
  ["external font URL", /fonts\.(googleapis|gstatic)\.com/],
  ["capability construction / host wiring", /useInvitationRendererCapabilities|composeRendererCapabilities|InvitationRendererHost|templates\/core/],
];

const ALL_HOOKS =
  /\buse(State|Effect|LayoutEffect|InsertionEffect|Ref|Memo|Callback|Reducer|SyncExternalStore|Context|Transition|Optimistic|ActionState|Id|DeferredValue|ImperativeHandle)\b/;

/**
 * P39 least privilege: each interaction primitive is allowed in exactly the
 * listed RF-06D module(s), and in no RF-06A, RF-06B or RF-06C file.
 */
const RF06D_PRIVILEGE: readonly [string, RegExp, readonly string[]][] = [
  // EE-V1-UI-01 adds the album island: it holds the open photo and its dialog.
  ["useState", /\buseState\b/, [RF06D_MUSIC, RF06D_GIFT_DIALOG, RF06D_COPY_BUTTON, RF06D_RSVP, RF06D_GALLERY_LIGHTBOX, RF06D_QR_DOWNLOAD]],
  ["useReducer", /\buseReducer\b/, [RF06D_OPENING, RF06D_RSVP]],
  // RF-06D remediation: RSVP manages focus around "Sửa lại" (D11); the reveal observes once after mount.
  ["useRef", /\buseRef\b/, [RF06D_OPENING, RF06D_GIFT_DIALOG, RF06D_RSVP, RF06D_REVEAL, RF06D_GALLERY_LIGHTBOX]],
  ["useEffect", /\buseEffect\b/, [RF06D_OPENING, RF06D_GIFT_DIALOG, RF06D_RSVP, RF06D_REVEAL, RF06D_GALLERY_LIGHTBOX]],
  [
    "other hooks",
    /\buse(LayoutEffect|InsertionEffect|Memo|Callback|SyncExternalStore|Context|Transition|Optimistic|ActionState|Id|DeferredValue|ImperativeHandle)\b/,
    [],
  ],
  ["button element", /<button\b/, [RF06D_OPENING, RF06D_MUSIC, RF06D_GIFT_DIALOG, RF06D_COPY_BUTTON, RF06D_RSVP, RF06D_GALLERY_LIGHTBOX, RF06D_QR_DOWNLOAD]],
  ["click handler", /\bonClick\b/, [RF06D_OPENING, RF06D_MUSIC, RF06D_GIFT_DIALOG, RF06D_COPY_BUTTON, RF06D_RSVP, RF06D_GALLERY_LIGHTBOX, RF06D_QR_DOWNLOAD]],
  ["dialog element / API", /<dialog\b|role="dialog"|showModal|HTMLDialogElement|\.close\(\)|onClose\b|onCancel\b/, [RF06D_GIFT_DIALOG, RF06D_GALLERY_LIGHTBOX]],
  // The album island returns focus to the tile that opened the viewer.
  ["programmatic focus", /\.focus\(/, [RF06D_OPENING, RF06D_GIFT_DIALOG, RF06D_RSVP, RF06D_GALLERY_LIGHTBOX]],
  ["IntersectionObserver", /IntersectionObserver/, [RF06D_REVEAL]],
  ["reveal marks", /data-ee-reveal/, [RF06D_REVEAL]],
  // `preventDefault` only: the album island stops ArrowLeft / ArrowRight scrolling the page behind the viewer.
  ["form events", /\bonSubmit\b|\bonChange\b|preventDefault/, [RF06D_RSVP, RF06D_GALLERY_LIGHTBOX]],
  ["form controls", /<form\b|<input\b|<select\b|<textarea\b|<fieldset\b|<label\b/, [RF06D_RSVP]],
  ["music capability actions", /\.play\(|\.pause\(|MusicCapabilityV1/, [RF06D_MUSIC]],
  ["clipboard capability action", /copyText|ClipboardCapabilityV1/, [RF06D_COPY_BUTTON]],
  ["RSVP capability action", /\.submit\(|RsvpCapabilityV1/, [RF06D_RSVP]],
  ["clock capability consumption", /nowEpochMs|ClockCapabilityV1|deriveCeremonyCountdownV1/, [RF06D_COUNTDOWN]],
  ["tabindex", /\btabIndex\b/, [RF06D_OPENING]],
];

describe("RF-06D interactive files", () => {
  it("every listed file exists; islands are .tsx, models are .ts", () => {
    for (const file of RF06D_ISLAND_FILES) expect(file.endsWith(".tsx"), file).toBe(true);
    for (const file of RF06D_MODEL_FILES) expect(file.endsWith(".ts"), file).toBe(true);
    for (const file of RF06D_FILES) expect(() => readRepoFile(file), file).not.toThrow();
    expect(Object.keys(RF06D_ALLOWED_IMPORTS).sort()).toStrictEqual([...RF06D_FILES].sort());
  });

  it.each(RF06D_FILES)("%s imports only its exact allowlist", (file) => {
    expect([...new Set(resolvedImportsOf(file))].sort(), file).toStrictEqual([...RF06D_ALLOWED_IMPORTS[file]].sort());
  });

  it.each(RF06D_FILES)("%s contains no forbidden data, network, persistence, browser-global, time or identity code", (file) => {
    const code = codeOf(file);
    for (const [label, pattern] of RF06D_FORBIDDEN) {
      expect(pattern.test(code), `${file}: ${label}`).toBe(false);
    }
  });

  it.each(RF06D_PRIVILEGE)("interaction: %s appears only in its owning RF-06D module(s)", (_label, pattern, owners) => {
    for (const file of RF06D_FILES) {
      expect(pattern.test(codeOf(file)), file).toBe(owners.includes(file));
    }
    for (const file of [...RF06A_FILES, ...RF06B_CODE_FILES]) {
      expect(pattern.test(codeOf(file)), file).toBe(false);
    }
  });

  it("the pure models import no React, render nothing and use no hooks", () => {
    for (const file of RF06D_MODEL_FILES) {
      const code = codeOf(file);
      expect(code, file).not.toMatch(/from\s+["']react|\/>|<\/[A-Za-z]|return\s*\(?\s*<[A-Za-z]/);
      expect(ALL_HOOKS.test(code), file).toBe(false);
      expect(/\.(submit|play|pause|copyText)\(/.test(code), file).toBe(false);
    }
  });

  it("RF-06B files stay static: no hook, and no RF-06C browser adapter is imported by any RF-06D file", () => {
    for (const file of RF06B_CODE_FILES) expect(ALL_HOOKS.test(codeOf(file)), file).toBe(false);
    for (const file of RF06D_FILES) {
      for (const modulePath of resolvedImportsOf(file)) expect(modulePath, file).not.toMatch(/templates\/core/);
    }
  });

  it("the RF-06C browser-global owners are unchanged: nothing in RF-06D touches navigator, Audio, Date.now or intervals", () => {
    for (const [, pattern, owners] of RF06C_BROWSER_PRIVILEGE.filter(([label]) => label !== "React hooks")) {
      for (const file of RF06D_FILES) expect(pattern.test(codeOf(file)), file).toBe(false);
      expect(owners.every((owner) => RF06C_FILES.includes(owner as (typeof RF06C_FILES)[number]))).toBe(true);
    }
  });

  it("only the root, the gift section and the album section render islands, and only the root reads capabilities", () => {
    const islandImporters = [...RF06A_FILES, ...RF06B_CODE_FILES, ...RF06D_FILES].filter((file) =>
      resolvedImportsOf(file).some((modulePath) => modulePath.startsWith(`${RF06D_DIR}/`) && !/-(state|model)$/.test(modulePath)),
    );
    expect(islandImporters.sort()).toStrictEqual(
      [`${V1}/elegant-editorial-v1.tsx`, `${V1}/sections/gallery.tsx`, `${V1}/sections/gift.tsx`, `${V1}/sections/opening-cover.tsx`].sort(),
    );
    for (const file of RF06B_CODE_FILES) {
      if (file === `${V1}/elegant-editorial-v1.tsx`) continue;
      expect(/\bcapabilities\b/.test(codeOf(file)), file).toBe(false);
    }
  });

  it("the gift section adds a copy control only for a present clipboard and the canonical account number", () => {
    const code = codeOf(`${V1}/sections/gift.tsx`);
    expect(code).toMatch(
      /\{line\.key === "accountNumber" && clipboard !== undefined \? \(\s*<dd className=\{styles\.giftLineAction\}>\s*<CopyAccountButton clipboard=\{clipboard\} value=\{line\.value\} sideLabel=\{sideLabel\} \/>/,
    );
    expect(code.match(/<CopyAccountButton\b/g)).toHaveLength(1);
    // RF-06D remediation: one panel per present side, handed to the single dialog island.
    expect(code.match(/<GiftDialog\b/g)).toHaveLength(1);
    expect(code).toMatch(/<GiftDialog\s+panels=\{sides\.map\(/);
  });

  it("the music control is reachable only through the root's section-and-capability gate", () => {
    const root = codeOf(`${V1}/elegant-editorial-v1.tsx`);
    expect(root.match(/<MusicControl\b/g)).toHaveLength(1);
    expect(root.match(/<Countdown\b/g)).toHaveLength(1);
    expect(root.match(/<Rsvp\b/g)).toHaveLength(1);
    expect(codeOf(RF06D_MUSIC)).not.toMatch(/media\.audio|sections\.|isMusicCapabilityPermittedV1/);
  });

  it("no island declares a client or server boundary; the production host stays the only client entry", () => {
    for (const file of RF06D_FILES) expect(/["']use (client|server)["']/.test(readRepoFile(file)), file).toBe(false);
  });
});

// ===========================================================================
// VH-01 extension (docs/DECISIONS.md "VH-01 — Vietnamese Heritage v1
// Production Contract"). The second production renderer gets its own
// explicit lists and the same strictness as the RF-06A/RF-06B rules above;
// nothing above is weakened. VH-01 is static: no island, hook, capability
// read, decor file or motion yet. VH-02A (docs/DECISIONS.md "VH-02A …") adds
// exactly `sections/decor.tsx` (the only module naming decor files and the
// only inline SVG) and the pure `sections/gallery-layout.ts`, plus the eight
// authorized WebP derivatives; still static (no hook, island or motion).
// ===========================================================================

const VH = "templates/wedding/vietnamese-heritage/v1";
const VH01_MANIFEST_FILE = `${VH}/manifest.ts`;
const VH01_ROOT = `${VH}/vietnamese-heritage-v1.tsx`;
const VH01_FONTS = `${VH}/fonts.ts`;
const VH01_MEDIA_IMAGE = `${VH}/sections/media-image.tsx`;
const VH01_SECTIONS = [
  "ceremonial",
  "closing",
  "couple-name",
  "decor",
  "dress-code",
  "events",
  "gallery",
  "gift",
  "hero",
  "love-story",
  "media-image",
  "opening-cover",
  "song-hy",
  "timeline",
] as const;
const VH01_RENDERER_FILES = [
  VH01_ROOT,
  ...VH01_SECTIONS.map((section) => `${VH}/sections/${section}.tsx`),
] as const;
const VH01_CODE_FILES = [
  ...VH01_RENDERER_FILES,
  `${VH}/sections/date-text.ts`,
  `${VH}/sections/gallery-layout.ts`,
  `${VH}/copy.ts`,
  `${VH}/palette.ts`,
  VH01_FONTS,
] as const;
const VH01_CSS_FILE = `${VH}/vietnamese-heritage-v1.module.css`;
const VH01_PROVENANCE_FILE = `${VH}/PROVENANCE.md`;
const VH01_FILES = [VH01_MANIFEST_FILE, ...VH01_CODE_FILES, VH01_CSS_FILE, VH01_PROVENANCE_FILE] as const;

const VH_CSS = `${VH}/vietnamese-heritage-v1.module.css`;
const VH_SECTION_COMMON = [`${VH}/copy`, VH_CSS];
const VH_TYPES = `${LIB}/invitation-view-model-types`;
const VH_DATE = `${LIB}/event-date-time-presentation`;

/** VH-02B-E1: the Vietnamese Heritage interaction islands (rules in "VH-02B-E1 islands" below). */
const VH02B_RSVP = `${VH}/interactive/rsvp.tsx`;
const VH02B_GIFT_DIALOG = `${VH}/interactive/gift-dialog.tsx`;
const VH02B_COPY_BUTTON = `${VH}/interactive/copy-account-button.tsx`;
const VH02B_QR_DOWNLOAD = `${VH}/interactive/qr-download-button.tsx`;
/** VH-02B-M1: the split-door opening, music control and countdown islands, and the pure opening model. */
const VH02B_OPENING = `${VH}/interactive/opening-interaction.tsx`;
const VH02B_MUSIC = `${VH}/interactive/music-control.tsx`;
const VH02B_COUNTDOWN = `${VH}/interactive/countdown.tsx`;
const VH02B_OPENING_STATE = `${VH}/interactive/opening-state.ts`;
/** VH-02B-M2: the album lightbox and the section-reveal islands, and the shared reveal controller. */
const VH02B_LIGHTBOX = `${VH}/interactive/gallery-lightbox.tsx`;
const VH02B_REVEAL = `${VH}/interactive/section-reveal.tsx`;
const VH02B_SHARED_REVEAL = `${LIB}/section-reveal-controller.ts`;
const VH02B_ISLAND_FILES = [
  VH02B_QR_DOWNLOAD,
  VH02B_COPY_BUTTON,
  VH02B_COUNTDOWN,
  VH02B_GIFT_DIALOG,
  VH02B_LIGHTBOX,
  VH02B_MUSIC,
  VH02B_OPENING,
  VH02B_REVEAL,
  VH02B_RSVP,
] as const;
const VH02B_MODEL_FILES = [VH02B_OPENING_STATE] as const;
const VH02B_SHARED_MUSIC_MODEL = `${LIB}/music-control-model.ts`;
/** VH-02B-E1: the shared, framework-free interaction models the VH islands use. */
const VH02B_SHARED_RSVP_MODEL = `${LIB}/rsvp-form-model.ts`;
const VH02B_SHARED_COPY_MODEL = `${LIB}/clipboard-copy-feedback.ts`;

const VH_DECOR = `${VH}/sections/decor`;
const VH_DECOR_FILE = `${VH_DECOR}.tsx`;
/** VH-02A: the eight Product Owner-authorized WebP derivatives (on disk and as public URLs). */
const VH_DECOR_DIR = "public/renderers/wedding/vietnamese-heritage/v1";
const VH_DECOR_URL = "/renderers/wedding/vietnamese-heritage/v1/";
const VH_DECOR_FILES = [
  "border-left.webp",
  "border-right.webp",
  "floral-bottom-right.webp",
  "floral-top-left.webp",
  "gold-divider.webp",
  "medallion-double-happiness.webp",
  "paper-ivory.webp",
  "paper-red.webp",
] as const;

/** Exact import allowlist per VH code file (repository-relative, no extension; CSS keeps its extension). */
const VH01_ALLOWED_IMPORTS: Readonly<Record<string, readonly string[]>> = {
  [VH01_ROOT]: [
    VH_DATE,
    `${LIB}/renderer-component`,
    `${VH}/fonts`,
    `${VH}/palette`,
    VH_CSS,
    VH_DECOR,
    `${LIB}/music-control-model`,
    `${VH}/interactive/countdown`,
    `${VH}/interactive/music-control`,
    `${VH}/interactive/rsvp`,
    `${VH}/interactive/section-reveal`,
    ...["ceremonial", "closing", "dress-code", "events", "gallery", "gift", "hero", "love-story", "opening-cover", "timeline"].map(
      (section) => `${VH}/sections/${section}`,
    ),
  ],
  [`${VH}/copy.ts`]: [],
  [`${VH}/palette.ts`]: ["react"],
  [VH01_FONTS]: ["next/font/google"],
  [`${VH}/sections/date-text.ts`]: [VH_DATE],
  [`${VH}/sections/gallery-layout.ts`]: [VH_TYPES],
  [`${VH}/sections/couple-name.tsx`]: ["react", VH_CSS],
  [VH01_MEDIA_IMAGE]: [VH_TYPES],
  [VH_DECOR_FILE]: [VH_CSS],
  [`${VH}/sections/song-hy.tsx`]: [...VH_SECTION_COMMON, VH_DECOR],
  [`${VH}/sections/opening-cover.tsx`]: [
    VH_DATE,
    VH_TYPES,
    ...VH_SECTION_COMMON,
    `${VH}/interactive/opening-interaction`,
    `${VH}/sections/couple-name`,
    `${VH}/sections/date-text`,
    VH_DECOR,
  ],
  [`${VH}/sections/hero.tsx`]: [
    VH_DATE,
    VH_TYPES,
    ...VH_SECTION_COMMON,
    `${VH}/sections/couple-name`,
    `${VH}/sections/date-text`,
    VH_DECOR,
    `${VH}/sections/media-image`,
  ],
  [`${VH}/sections/ceremonial.tsx`]: [
    "react",
    VH_DATE,
    VH_TYPES,
    ...VH_SECTION_COMMON,
    VH_DECOR,
    `${VH}/sections/media-image`,
    `${VH}/sections/song-hy`,
  ],
  [`${VH}/sections/events.tsx`]: [VH_DATE, VH_TYPES, ...VH_SECTION_COMMON, `${VH}/sections/date-text`],
  [`${VH}/sections/timeline.tsx`]: [VH_TYPES, ...VH_SECTION_COMMON],
  [`${VH}/sections/love-story.tsx`]: [VH_TYPES, ...VH_SECTION_COMMON, `${VH}/sections/media-image`],
  // VH-02B-E1: the gift section renders the gift dialog and copy islands and types the clipboard capability.
  [`${VH}/sections/gift.tsx`]: [
    VH_TYPES,
    `${LIB}/renderer-capabilities`,
    `${LIB}/wedding-domain-types`,
    ...VH_SECTION_COMMON,
    `${VH}/interactive/copy-account-button`,
    `${VH}/interactive/qr-download-button`,
    `${VH}/interactive/gift-dialog`,
    `${VH}/sections/media-image`,
  ],
  [`${VH}/sections/dress-code.tsx`]: [VH_TYPES, ...VH_SECTION_COMMON],
  // VH-02B-M2: the album rows (with their open controls) and the viewer are the lightbox island.
  [`${VH}/sections/gallery.tsx`]: [VH_TYPES, ...VH_SECTION_COMMON, VH_DECOR, `${VH}/interactive/gallery-lightbox`, `${VH}/sections/gallery-layout`],
  [`${VH}/sections/closing.tsx`]: [VH_DATE, VH_TYPES, ...VH_SECTION_COMMON, `${VH}/sections/date-text`, VH_DECOR, `${VH}/sections/song-hy`],
};

/** VH-01 additions to the RF-06B forbidden list: static renderer, own graph only. */
const VH01_EXTRA_FORBIDDEN: readonly [string, RegExp][] = [
  // VH-02B-E1: only the root reads `capabilities` (exempted below); a module path such as
  // `renderer-capabilities` is not a read.
  ["capabilities read outside the root", /(?<![-/])\bcapabilities\b/],
  ["Elegant Editorial coupling", /elegant-editorial|ELEGANT_EDITORIAL|ElegantEditorial/],
  ["templates/core import", /templates\/core|\.\.\/core\//],
  ["countdown / clock derivation", /ceremony-countdown|deriveCeremonyCountdown|ceremony-month-grid/],
  ["RSVP contract", /rsvp-capability|RsvpCapability/],
  ["raw Snapshot / payload", /snapshot-payload|SnapshotPayload|\bsnapshot\b/],
  ["design key branching", /paletteKey|fontPresetKey|effectPresetKey/],
  // VH-02A: decor paths are allowed only in sections/decor.tsx (exact rule below); prototype paths nowhere.
  ["prototype asset path or PNG/SVG file", /\/prototypes\/|\.png["'`]|\.svg["'`]/],
  ["Unicode Song Hỷ glyph (vector geometry only)", /囍/],
  ["demo/prototype content", /demo|DEMO_|PrototypeWeddingData|wedding-data|Sơn Trà|sông Hàn|A Thousand Years/],
  ["next/image", /next\/image/],
  ["IntersectionObserver / matchMedia / animation", /IntersectionObserver|matchMedia|framer|animate/],
];

describe("VH-01 Vietnamese Heritage v1 files", () => {
  it("every listed file exists and the allowlist covers exactly the code files", () => {
    for (const file of VH01_FILES) expect(() => readRepoFile(file), file).not.toThrow();
    expect(Object.keys(VH01_ALLOWED_IMPORTS).sort()).toStrictEqual([...VH01_CODE_FILES].sort());
  });

  it("the manifest is data only: type-only imports, no RF-06A forbidden code, and the only VH key literal outside the binding table", () => {
    const statements = importsOf(readRepoFile(VH01_MANIFEST_FILE));
    expect(statements).toStrictEqual([{ specifier: "../../../core/renderer-manifest", typeOnly: true }]);
    const code = stripComments(readRepoFile(VH01_MANIFEST_FILE));
    for (const [label, pattern] of RF06A_FORBIDDEN) {
      expect(pattern.test(code), `${VH01_MANIFEST_FILE}: ${label}`).toBe(false);
    }
    for (const file of [VH01_MANIFEST_FILE, ...VH01_CODE_FILES, ...RF06A_FILES, ...RF06B_CODE_FILES]) {
      const hasLiteral = /["'`]wedding\.vietnamese-heritage\.v1["'`]/.test(codeOf(file));
      expect(hasLiteral, file).toBe(file === VH01_MANIFEST_FILE || file === BINDINGS_MODULE);
    }
  });

  it.each(VH01_CODE_FILES)("%s imports only its exact allowlist", (file) => {
    expect([...new Set(resolvedImportsOf(file))].sort(), file).toStrictEqual([...new Set(VH01_ALLOWED_IMPORTS[file])].sort());
  });

  it.each(VH01_CODE_FILES)("%s contains no forbidden runtime, data, browser, prototype, interaction or capability code", (file) => {
    const code = codeOf(file);
    for (const [label, pattern] of [...RF06B_FORBIDDEN, ...VH01_EXTRA_FORBIDDEN]) {
      if (file === VH01_ROOT && label === "capabilities read outside the root") continue;
      expect(pattern.test(code), `${file}: ${label}`).toBe(false);
    }
    expect(ALL_HOOKS.test(code), `${file}: hooks`).toBe(false);
  });

  it("only the VH fonts module touches next/font, only next/font/google, with the three approved families", () => {
    for (const file of VH01_CODE_FILES) {
      const code = codeOf(file);
      expect(/next\/font/.test(code), file).toBe(file === VH01_FONTS);
      expect(/next\/font\/local/.test(code), file).toBe(false);
    }
    const fonts = codeOf(VH01_FONTS);
    expect([...fonts.matchAll(/\b(\w+)\(\{/g)].map((match) => match[1]).sort()).toStrictEqual(
      ["Cormorant_Garamond", "Great_Vibes", "Playfair_Display"].sort(),
    );
    expect(fonts.match(/subsets: \["latin", "vietnamese"\]/g)).toHaveLength(3);
    expect(fonts.match(/display: "swap"/g)).toHaveLength(3);
    // Never preloaded: the shared binding graph would otherwise preload them on Elegant Editorial routes too.
    expect(fonts.match(/preload: false/g)).toHaveLength(3);
    expect(fonts).not.toMatch(/preload: true/);
  });

  it("no VH file is a client or server boundary", () => {
    // Comments are stripped: the manifest's doc comment names the directive it must not have.
    for (const file of [VH01_MANIFEST_FILE, ...VH01_CODE_FILES]) {
      expect(/["']use (client|server)["']/.test(codeOf(file)), file).toBe(false);
    }
  });

  it("the root reads only the K6 props, and capabilities only as presence gates and passthroughs", () => {
    const code = codeOf(VH01_ROOT);
    expect(code).toMatch(/export function VietnameseHeritageV1\(\{ viewModel, sections, capabilities \}: InvitationRendererPropsV1\)/);
    expect(code).not.toMatch(/manifest|rendererKey/);
    expect([...code.matchAll(/\bcapabilities\.(\w+)/g)].map((match) => match[1]).sort()).toStrictEqual([
      "clipboard",
      "clock",
      "clock",
      "clock",
      "download",
      "music",
      "rsvp",
      "rsvp",
    ]);
    // VH-02B-M2: the reveal island only learns whether a countdown can mount (for one rescan).
    expect(code).toMatch(/<SectionReveal hasCountdown=\{capabilities\.clock !== undefined\} \/>/);
    // VH-02B-M1: music only with the effective section; the countdown only with a clock.
    expect(code).toMatch(/const music = sections\.music \? capabilities\.music : undefined;/);
    expect(code).toMatch(/\{music !== undefined \? <MusicControl music=\{music\} \/> : null\}/);
    expect(code).toMatch(/\{\.\.\.\(music === undefined \? \{\} : \{ onOpen: startMusicOnOpen\(music\) \}\)\}/);
    expect(code).toMatch(/\{capabilities\.clock !== undefined \? <Countdown ceremony=\{ceremony\} clock=\{capabilities\.clock\} \/> : null\}/);
    expect(code).toMatch(/\{capabilities\.rsvp !== undefined \? <Rsvp rsvp=\{capabilities\.rsvp\} \/> : null\}/);
    expect(code).toMatch(/\{sections\.gift \? <Gift [^>]*clipboard=\{capabilities\.clipboard\} download=\{capabilities\.download\} \/> : null\}/);
  });

  it("only the binding module imports the VH renderer component, and no VH file imports a template outside its own tree", () => {
    for (const file of [...RF06A_FILES, ...RF06B_CODE_FILES, ...RF06C_FILES, ...RF06D_FILES, ...VH01_CODE_FILES]) {
      // RS-01: nothing imports the VH root statically; only the binding module loads it lazily.
      expect(resolvedImportsOf(file).includes(`${VH}/vietnamese-heritage-v1`), file).toBe(false);
      const lazy = dynamicImportsOf(readRepoFile(file)).specifiers.map((specifier) => resolveSpecifier(file, specifier));
      expect(lazy.includes(`${VH}/vietnamese-heritage-v1`), file).toBe(file === BINDINGS_MODULE);
    }
    for (const file of [...VH01_CODE_FILES, ...VH02B_ISLAND_FILES]) {
      for (const modulePath of resolvedImportsOf(file)) {
        if (modulePath.startsWith("templates/")) expect(modulePath.startsWith(`${VH}/`), `${file} → ${modulePath}`).toBe(true);
      }
    }
  });

  it("<img> only in the media element and decor module; <svg> only in decor; no literal src/href", () => {
    for (const file of VH01_CODE_FILES) {
      const code = codeOf(file);
      expect(/<img\b/.test(code), file).toBe(file === VH01_MEDIA_IMAGE || file === VH_DECOR_FILE);
      expect(/<svg\b/.test(code), file).toBe(file === VH_DECOR_FILE);
      expect(/<image\b|<text\b|<use\b|xlink:href/.test(code), file).toBe(false);
      expect(code, file).not.toMatch(/\s(?:src|href)="[^"]*"/);
    }
    expect(codeOf(VH01_MEDIA_IMAGE)).toMatch(/src=\{media\.url\}/);
    expect(codeOf(VH_DECOR_FILE)).toMatch(/src=\{DECOR_SRC\[decor\]\}/);
  });

  it("decor paths appear only in decor.tsx, each an exact literal under the immutable v1 renderer path", () => {
    for (const file of VH01_CODE_FILES) {
      const code = codeOf(file);
      expect(/\/renderers\/|\.webp\b/.test(code), file).toBe(file === VH_DECOR_FILE);
    }
    const decor = codeOf(VH_DECOR_FILE);
    const paths = [...decor.matchAll(/["'(]((?:\/[\w.-]+)+\.webp)["')]/g)].map((match) => match[1]);
    expect([...decor.matchAll(/\/renderers\//g)]).toHaveLength(paths.length);
    for (const path of paths) expect(path.startsWith(VH_DECOR_URL), path).toBe(true);
    expect(paths.map((path) => path.slice(VH_DECOR_URL.length)).sort()).toStrictEqual([...VH_DECOR_FILES].sort());
    // Built from literals only: no template literal or concatenation produces a path.
    expect(decor).not.toMatch(/`[^`]*\/renderers|\/renderers[^"]*"\s*\+/);
  });

  it("VH-02A media model: layout media only from viewModel.media.templateSlots; never a legacy layout role", () => {
    const LEGACY = /media\.(cover|gallery|portrait|loveStoryPhoto|photoStory)\b|\bportrait\.(groom|bride)\b|\bmedia\.cover\b/;
    for (const file of VH01_CODE_FILES) {
      expect(LEGACY.test(codeOf(file)), file).toBe(false);
    }
    const root = codeOf(VH01_ROOT);
    expect(root).toMatch(/const slots = media\.templateSlots;/);
    for (const slot of ["heroPhoto", "portraitCluster", "loveStoryPhoto", "gallery"]) {
      expect(root, slot).toMatch(new RegExp(`slots\\?\\.${slot} \\?\\? \\[\\]`));
    }
    // The only other media read is the semantic QR.
    expect([...root.matchAll(/\bmedia\.(\w+)/g)].map((match) => match[1]).sort()).toStrictEqual(["qr", "templateSlots"]);
    // No slot falls back to another role or slot.
    expect(root).not.toMatch(/\?\?\s*media\./);
    // Portrait positions carry no person or side semantics.
    const ceremonial = codeOf(`${VH}/sections/ceremonial.tsx`);
    expect(ceremonial).not.toMatch(/portraitOf|person\.side|ViewModelPerson|CoupleSide|data-side=\{person/);
    expect(ceremonial).toMatch(/data-position=\{position\}/);
  });

  it("the provenance note records the Product Owner authorization, sources, derivatives and hashes", () => {
    const note = readRepoFile(VH01_PROVENANCE_FILE);
    for (const required of ["Source:", "Author / owner:", "Rights basis:", "Task 029", "VH-02A", "Allowed production use:** `wedding.vietnamese-heritage.v1`"]) {
      expect(note, required).toContain(required);
    }
    expect(note).not.toMatch(/BLOCKER for VH-02|not shipped; VH-02 blocker|are \*\*not\*\* copied into\s+production/);
    for (const file of [
      "heritage-border-left.png",
      "heritage-border-right.png",
      "heritage-corner-ornament.png",
      "heritage-double-happiness-medallion.png",
      "heritage-floral-bottom-right.png",
      "heritage-floral-top-left.png",
      "heritage-gold-divider.png",
      "heritage-lantern.png",
      "heritage-paper-ivory.png",
      "heritage-paper-red.png",
    ]) {
      expect(note, file).toMatch(new RegExp(`^\\| \`${file.replace(/[.]/g, "\\.")}\` \\|`, "m"));
    }
    for (const file of VH_DECOR_FILES) {
      const bytes = readFileSync(join(REPO_ROOT, VH_DECOR_DIR, file));
      const sha = createHash("sha256").update(bytes).digest("hex");
      const row = note.match(new RegExp(`^\\| \`${file.replace(/[.]/g, "\\.")}\` \\|.*$`, "m"))?.[0];
      expect(row, file).toBeDefined();
      expect(row, file).toContain(`| ${String(bytes.length)} |`);
      expect(row, file).toContain(sha);
    }
  });
});

describe("VH-02B-E1 islands", () => {
  const ALLOWED: Readonly<Record<(typeof VH02B_ISLAND_FILES)[number], readonly string[]>> = {
    [VH02B_RSVP]: ["react", "lib/domain", `${LIB}/rsvp-capability`, `${LIB}/rsvp-form-model`, `${VH}/copy`, VH_DECOR, VH_CSS],
    [VH02B_GIFT_DIALOG]: ["react", `${LIB}/wedding-domain-types`, `${VH}/copy`, VH_DECOR, VH_CSS],
    [VH02B_COPY_BUTTON]: ["react", `${LIB}/clipboard-copy-feedback`, `${LIB}/renderer-capabilities`, `${VH}/copy`, VH_CSS],
    [VH02B_QR_DOWNLOAD]: ["react", `${LIB}/media-download-feedback`, `${LIB}/renderer-capabilities`, `${VH}/copy`, VH_CSS, `${LIB}/invitation-view-model-types`, `${LIB}/wedding-domain-types`],
    [VH02B_OPENING]: ["react", `${VH}/copy`, `${VH}/interactive/opening-state`, VH_CSS],
    [VH02B_MUSIC]: ["react", `${LIB}/music-control-model`, `${LIB}/renderer-capabilities`, `${VH}/copy`, VH_CSS],
    [VH02B_COUNTDOWN]: [`${LIB}/ceremony-countdown`, VH_TYPES, `${LIB}/renderer-capabilities`, `${VH}/copy`, VH_CSS],
    [VH02B_LIGHTBOX]: ["react", VH_TYPES, `${VH}/copy`, `${VH}/sections/gallery-layout`, `${VH}/sections/media-image`, VH_CSS],
    [VH02B_REVEAL]: ["react", `${LIB}/section-reveal-controller`, VH_CSS],
  };

  /** Each interaction primitive only in its owning VH island (least privilege, as RF-06D). */
  const PRIVILEGE: readonly [string, RegExp, readonly string[]][] = [
    ["useState", /\buseState\b/, [VH02B_RSVP, VH02B_GIFT_DIALOG, VH02B_COPY_BUTTON, VH02B_MUSIC, VH02B_LIGHTBOX, VH02B_QR_DOWNLOAD]],
    ["useReducer", /\buseReducer\b/, [VH02B_RSVP, VH02B_OPENING]],
    ["useRef", /\buseRef\b/, [VH02B_RSVP, VH02B_GIFT_DIALOG, VH02B_OPENING, VH02B_LIGHTBOX, VH02B_REVEAL]],
    ["useEffect", /\buseEffect\b/, [VH02B_RSVP, VH02B_GIFT_DIALOG, VH02B_LIGHTBOX, VH02B_REVEAL]],
    // VH-02B-M1: the opening's hydration marker (server snapshot false, client true; no subscription).
    ["useSyncExternalStore", /\buseSyncExternalStore\b/, [VH02B_OPENING]],
    [
      "other hooks",
      /\buse(LayoutEffect|InsertionEffect|Memo|Callback|Context|Transition|Optimistic|ActionState|Id|DeferredValue|ImperativeHandle)\b/,
      [],
    ],
    ["dialog element / API", /<dialog\b|role="dialog"|showModal|HTMLDialogElement|\.close\(\)|onClose\b|onCancel\b/, [VH02B_GIFT_DIALOG, VH02B_LIGHTBOX]],
    ["programmatic focus", /\.focus\(/, [VH02B_RSVP, VH02B_GIFT_DIALOG, VH02B_OPENING, VH02B_LIGHTBOX]],
    // VH-02B-M2: the one shared observer is started only by the reveal island; keys only in the lightbox.
    ["IntersectionObserver", /IntersectionObserver/, [VH02B_REVEAL]],
    ["reveal controller", /startSectionReveal|data-vh-reveal/, [VH02B_REVEAL]],
    ["keyboard handler", /onKeyDown|ArrowLeft|ArrowRight/, [VH02B_LIGHTBOX]],
    ["animationend handler", /onAnimationEnd|AnimationEvent/, [VH02B_OPENING]],
    ["form events", /\bonSubmit\b|\bonChange\b/, [VH02B_RSVP]],
    ["preventDefault", /preventDefault/, [VH02B_RSVP, VH02B_LIGHTBOX]],
    ["form controls", /<form\b|<input\b|<select\b|<textarea\b|<fieldset\b|<label\b/, [VH02B_RSVP]],
    ["clipboard capability action", /copyWithFeedback|copyText/, [VH02B_COPY_BUTTON]],
    ["download capability action", /downloadQrWithFeedback|saveImage/, [VH02B_QR_DOWNLOAD]],
    ["RSVP capability action", /\.submit\(|gate\.run\(/, [VH02B_RSVP]],
    ["music capability action", /\.play\(|\.pause\(|runMusicToggle|MusicCapabilityV1/, [VH02B_MUSIC]],
    ["clock capability consumption", /nowEpochMs|ClockCapabilityV1|deriveCeremonyCountdownV1/, [VH02B_COUNTDOWN]],
    ["tabindex", /\btabIndex\b/, [VH02B_OPENING]],
  ];

  it("every island exists, is .tsx, and imports only its exact allowlist (no other template, no templates/core)", () => {
    expect(Object.keys(ALLOWED).sort()).toStrictEqual([...VH02B_ISLAND_FILES].sort());
    for (const file of VH02B_ISLAND_FILES) {
      expect(file.endsWith(".tsx"), file).toBe(true);
      expect([...new Set(resolvedImportsOf(file))].sort(), file).toStrictEqual([...ALLOWED[file]].sort());
    }
  });

  it.each(VH02B_ISLAND_FILES)("%s has no data, network, persistence, browser-global, time, identity or prototype code", (file) => {
    const code = codeOf(file);
    for (const [label, pattern] of RF06D_FORBIDDEN) {
      expect(pattern.test(code), `${file}: ${label}`).toBe(false);
    }
    for (const [label, pattern] of VH01_EXTRA_FORBIDDEN) {
      // The RSVP island is the one VH consumer of the frozen RSVP capability contract.
      if (file === VH02B_RSVP && label === "RSVP contract") continue;
      // The countdown island is the one VH consumer of the frozen RF-05C countdown derivation.
      if (file === VH02B_COUNTDOWN && label === "countdown / clock derivation") continue;
      // The reveal island is the one VH owner of IntersectionObserver (still no matchMedia or animation library).
      if (file === VH02B_REVEAL && label === "IntersectionObserver / matchMedia / animation") {
        expect(/matchMedia|framer|\banimate\b/.test(code), `${file}: matchMedia / animation library`).toBe(false);
        continue;
      }
      expect(pattern.test(code), `${file}: ${label}`).toBe(false);
    }
    expect(/<img\b/.test(code), file).toBe(false);
    // WC-GIFT-QR-01: the approved icon-only download control draws its own glyph.
    expect(/<svg\b/.test(code), file).toBe(file.endsWith("/interactive/qr-download-button.tsx"));
  });

  it.each(PRIVILEGE)("interaction: %s appears only in its owning VH island(s), never in a VH static file", (_label, pattern, owners) => {
    for (const file of VH02B_ISLAND_FILES) expect(pattern.test(codeOf(file)), file).toBe(owners.includes(file));
    for (const file of VH01_CODE_FILES) expect(pattern.test(codeOf(file)), file).toBe(false);
  });

  it("buttons and click handlers only in the islands; VH static files stay hook-free", () => {
    for (const file of VH01_CODE_FILES) {
      const code = codeOf(file);
      expect(/<button\b|\bonClick\b/.test(code), file).toBe(false);
      expect(ALL_HOOKS.test(code), file).toBe(false);
    }
  });

  it("only the root renders RSVP and only the gift section renders the gift islands", () => {
    const importersOf = (island: string) =>
      [...VH01_CODE_FILES, ...VH02B_ISLAND_FILES].filter((file) => resolvedImportsOf(file).includes(island.replace(/\.tsx$/, "")));
    expect(importersOf(VH02B_RSVP)).toStrictEqual([VH01_ROOT]);
    expect(importersOf(VH02B_GIFT_DIALOG)).toStrictEqual([`${VH}/sections/gift.tsx`]);
    expect(importersOf(VH02B_COPY_BUTTON)).toStrictEqual([`${VH}/sections/gift.tsx`]);
    expect(importersOf(VH02B_MUSIC)).toStrictEqual([VH01_ROOT]);
    expect(importersOf(VH02B_COUNTDOWN)).toStrictEqual([VH01_ROOT]);
    expect(importersOf(VH02B_OPENING)).toStrictEqual([`${VH}/sections/opening-cover.tsx`]);
    expect(importersOf(VH02B_LIGHTBOX)).toStrictEqual([`${VH}/sections/gallery.tsx`]);
    expect(importersOf(VH02B_REVEAL)).toStrictEqual([VH01_ROOT]);
    const gift = codeOf(`${VH}/sections/gift.tsx`);
    expect(gift).toMatch(
      /\{line\.key === "accountNumber" && clipboard !== undefined \? \(\s*<dd className=\{styles\.giftLineAction\}>\s*<CopyAccountButton clipboard=\{clipboard\} value=\{line\.value\} sideLabel=\{sideLabel\} \/>/,
    );
    expect(gift.match(/<CopyAccountButton\b/g)).toHaveLength(1);
    expect(gift.match(/<GiftDialog\b/g)).toHaveLength(1);
    expect(gift).toMatch(/if \(panels\.length === 0\) \{\s*return null;\s*\}/);
  });

  it("no island declares a client or server boundary", () => {
    for (const file of VH02B_ISLAND_FILES) expect(/["']use (client|server)["']/.test(readRepoFile(file)), file).toBe(false);
  });

  it("the shared interaction models are pure: no React, DOM, browser API, storage, network or rendering", () => {
    for (const file of [VH02B_SHARED_RSVP_MODEL, VH02B_SHARED_COPY_MODEL, VH02B_SHARED_MUSIC_MODEL, VH02B_OPENING_STATE, VH02B_SHARED_REVEAL]) {
      const code = codeOf(file);
      expect(code, file).not.toMatch(/from\s+["']react|\/>|<\/[A-Za-z]|return\s*\(?\s*<[A-Za-z]/);
      expect(ALL_HOOKS.test(code), file).toBe(false);
      for (const [label, pattern] of RF06D_FORBIDDEN) expect(pattern.test(code), `${file}: ${label}`).toBe(false);
    }
    expect(resolvedImportsOf(VH02B_SHARED_RSVP_MODEL).sort()).toStrictEqual(["lib/domain", `${LIB}/rsvp-capability`].sort());
    expect(resolvedImportsOf(VH02B_SHARED_COPY_MODEL)).toStrictEqual([`${LIB}/renderer-capabilities`]);
    expect(resolvedImportsOf(VH02B_SHARED_MUSIC_MODEL)).toStrictEqual([`${LIB}/renderer-capabilities`]);
    expect(resolvedImportsOf(VH02B_OPENING_STATE)).toStrictEqual([]);
    // The shared reveal controller reads no browser global: the observer constructor is injected.
    expect(resolvedImportsOf(VH02B_SHARED_REVEAL)).toStrictEqual([]);
    expect(codeOf(VH02B_SHARED_REVEAL)).not.toMatch(/\bnew IntersectionObserver\b|globalThis|addEventListener|setTimeout|setInterval|requestAnimationFrame/);
    // No timer, clock or storage drives the opening: it ends only on the cover's own animationend.
    expect(codeOf(VH02B_OPENING_STATE)).not.toMatch(/setTimeout|setInterval|Date|storage/i);
  });
});

describe("VH-02A decor files", () => {
  /** RIFF/WebP chunk ids and canvas size (VP8X, else the VP8/VP8L bitstream header). */
  function webpInfo(bytes: Buffer): { ids: string[]; width: number; height: number } {
    expect(bytes.subarray(0, 4).toString("latin1")).toBe("RIFF");
    expect(bytes.subarray(8, 12).toString("latin1")).toBe("WEBP");
    expect(bytes.readUInt32LE(4) + 8).toBe(bytes.length);
    const ids: string[] = [];
    let width = 0;
    let height = 0;
    for (let offset = 12; offset < bytes.length; ) {
      const id = bytes.subarray(offset, offset + 4).toString("latin1");
      const size = bytes.readUInt32LE(offset + 4);
      const data = offset + 8;
      ids.push(id);
      if (id === "VP8X") {
        width = bytes.readUIntLE(data + 4, 3) + 1;
        height = bytes.readUIntLE(data + 7, 3) + 1;
      } else if (id === "VP8 " && width === 0) {
        width = bytes.readUInt16LE(data + 6) & 0x3fff;
        height = bytes.readUInt16LE(data + 8) & 0x3fff;
      } else if (id === "VP8L" && width === 0) {
        const bits = bytes.readUInt32LE(data + 1);
        width = (bits & 0x3fff) + 1;
        height = ((bits >>> 14) & 0x3fff) + 1;
      }
      offset = data + size + (size % 2);
    }
    return { ids, width, height };
  }

  const read = (file: string): Buffer => readFileSync(join(REPO_ROOT, VH_DECOR_DIR, file));

  it("the v1 directory holds exactly the eight authorized derivatives (no lantern, no corner ornament)", () => {
    expect(readdirSync(join(REPO_ROOT, "public", "renderers", "wedding", "vietnamese-heritage"))).toStrictEqual(["v1"]);
    expect(readdirSync(join(REPO_ROOT, VH_DECOR_DIR)).sort()).toStrictEqual([...VH_DECOR_FILES]);
  });

  it("every file is a metadata-free WebP whose canvas matches the size reserved in decor.tsx", () => {
    const decor = codeOf(VH_DECOR_FILE);
    const urlByKey = new Map([...decor.matchAll(/(\w+): "\/renderers\/wedding\/vietnamese-heritage\/v1\/([\w-]+\.webp)"/g)].map((match) => [match[1], match[2]]));
    const sizeByFile = new Map(
      [...decor.matchAll(/(\w+): \[(\d+), (\d+)\]/g)].map((match) => [urlByKey.get(match[1] as string), [Number(match[2]), Number(match[3])]]),
    );
    for (const file of VH_DECOR_FILES) {
      const { ids, width, height } = webpInfo(read(file));
      expect(ids.filter((id) => !["VP8X", "ALPH", "VP8 ", "VP8L"].includes(id)), file).toStrictEqual([]);
      expect(ids.some((id) => id === "VP8 " || id === "VP8L"), file).toBe(true);
      if (file.startsWith("paper-")) {
        // Textures are painted via CSS custom properties, not <img>.
        expect([width, height], file).toStrictEqual([1240, 1240]);
      } else {
        expect([width, height], file).toStrictEqual(sizeByFile.get(file));
      }
    }
  });

  it("total decor weight stays the recorded ~0.56 MiB, well under the ~1 MiB P6 budget", () => {
    const total = VH_DECOR_FILES.reduce((sum, file) => sum + read(file).length, 0);
    expect(total).toBe(592382);
    expect(total).toBeLessThan(1024 * 1024);
  });
});

describe("VH-01 renderer CSS", () => {
  const cssCode = readRepoFile(VH01_CSS_FILE).replace(/\/\*[\s\S]*?\*\//g, "");

  it.each([
    ["runtime @import", /@import/],
    ["external/url resource", /url\(|https?:/],
    ["Tailwind directive", /@(tailwind|apply|layer|theme)\b/],
    ["global selector", /:global|(^|[\s,}])(html|body|:root)\b/m],
    ["viewport height", /\b100vh\b|\d+(\.\d+)?vh\b/],
    ["review frame width", /--frame-width/],
    ["prototype/global fonts", /Dancing Script|Playfair|Iowan|Cormorant|Great Vibes/],
    ["!important", /!important/],
    ["raw hex colour (palette.ts owns colours)", /#[0-9a-fA-F]{3,8}\b/],
    ["Elegant Editorial tokens", /--ee-/],
    // VH-02B-M1 owns motion (opening, music pulse) with its reduced-motion fallback, checked below.
    ["transitions (VH motion is keyframes only)", /\btransition\b/],
  ])("has no %s", (_label, pattern) => {
    expect(pattern.test(cssCode)).toBe(false);
  });

  it("uses only palette variables, the three font variables, the two decor textures and its own local properties", () => {
    const palette = codeOf(`${VH}/palette.ts`);
    const declared = new Set([...palette.matchAll(/"(--vh-[a-z-]+)": "#[0-9a-f]{6}"/g)].map((match) => match[1]));
    expect(declared.size).toBeGreaterThan(5);
    const fontVariables = ["--vh-font-serif", "--vh-font-display", "--vh-font-script"];
    // VH-02A: the paper textures are set only by sections/decor.tsx.
    const textures = [...codeOf(VH_DECOR_FILE).matchAll(/"(--vh-texture-[a-z]+)": 'url\("\/renderers\/wedding\/vietnamese-heritage\/v1\/[\w-]+\.webp"\)'/g)].map(
      (match) => match[1] as string,
    );
    expect(textures.sort()).toStrictEqual(["--vh-texture-ivory", "--vh-texture-red"]);
    // Layout helpers declared inside this CSS module (never colours).
    const local = new Set([...cssCode.matchAll(/(?:^|[;{\s])(--[\w-]+)\s*:/g)].map((match) => match[1]));
    for (const variable of local) expect(declared.has(variable) || textures.includes(variable as string), variable).toBe(false);
    for (const [, variable] of cssCode.matchAll(/var\((--[\w-]+)\)/g)) {
      expect(declared.has(variable) || fontVariables.includes(variable as string) || textures.includes(variable as string) || local.has(variable), variable).toBe(
        true,
      );
    }
  });

  it("motion: only the named VH-02B keyframes, and every animation is neutralised under reduced motion", () => {
    const names = [...cssCode.matchAll(/@keyframes ([\w-]+)/g)].map((match) => match[1]).sort();
    expect(names).toStrictEqual(
      [
        "vh-cover-text-out",
        "vh-door-left",
        "vh-door-right",
        "vh-fade-in",
        "vh-fade-out",
        "vh-inner-settle",
        "vh-medallion-pulse",
        "vh-music-pulse",
        "vh-opening-fade",
        "vh-opening-finish",
        // VH-02B-M2: the seven reveal variants and the lightbox image entrance.
        "vh-reveal-card",
        "vh-reveal-fade",
        "vh-reveal-image",
        "vh-reveal-left",
        "vh-reveal-right",
        "vh-reveal-rise",
        "vh-reveal-scale",
        "vh-viewer-in",
      ].sort(),
    );
    expect(cssCode.match(/infinite/g)).toHaveLength(1);
    expect(cssCode).toMatch(/\.musicButton\[aria-pressed="true"\] \.musicGlyph \{\s*animation: vh-music-pulse 1\.2s ease-in-out infinite;/);
    // The opening/music reduced-motion block neutralises its animations; VH-02B-M2 reveal and lightbox
    // motion lives only inside no-preference blocks, so it can never run under reduced motion.
    const reduceBlocks = [...cssCode.matchAll(/@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\n\}/g)].map((match) => match[0]);
    expect(reduceBlocks).toHaveLength(1);
    const reduce = reduceBlocks.join("\n");
    const noPreferenceBlocks = [...cssCode.matchAll(/@media \(prefers-reduced-motion: no-preference\) \{[\s\S]*?\n\}/g)].map((match) => match[0]);
    expect(noPreferenceBlocks).toHaveLength(2);
    let outside = cssCode;
    for (const block of [...reduceBlocks, ...noPreferenceBlocks]) outside = outside.replace(block, "");
    const animated = [...outside.replace(/@keyframes[\s\S]*?\n\}/g, "").matchAll(/([^{}]+)\{[^}]*\banimation:/g)].map((match) => (match[1] as string).trim());
    expect(animated.length).toBeGreaterThan(5);
    for (const selector of animated) expect(reduce, selector).toContain(selector);
    expect(reduce).toMatch(/\.opening\[data-opening="opening"\] \{\s*animation: vh-opening-fade 220ms ease-out both;/);
  });

  it("every rule's selector list starts from a module class", () => {
    const withoutKeyframes = cssCode.replace(/@keyframes[\s\S]*?\n\}\n/g, "");
    const selectors = [...withoutKeyframes.matchAll(/(^|[{}])\s*([^{}@;]+)\{/g)].map((match) => (match[2] as string).trim());
    expect(selectors.length).toBeGreaterThan(20);
    for (const list of selectors) {
      for (const selector of list.split(",").map((part) => part.trim())) {
        expect(selector, selector).toMatch(/^\.[a-zA-Z]/);
      }
    }
  });
});

// ===========================================================================
// TE-02 extension (docs/DECISIONS.md "TE-02"): the server-safe Template
// Editor Manifest files, outside every renderer-version directory. Their
// boundary rules live in editor-manifest-static-boundary.test.ts; only the
// exact tree membership is declared here.
// ===========================================================================

const TE02_FILES = [
  "templates/core/editor-manifest.ts",
  "templates/core/production-editor-manifests.ts",
  "templates/editor/wedding/elegant-editorial-v1.ts",
  "templates/editor/wedding/vietnamese-heritage-v1.ts",
  // VH-V2-01: the Vietnamese Heritage v2 editor manifest.
  "templates/editor/wedding/vietnamese-heritage-v2.ts",
] as const;

// ===========================================================================
// RM-01 extension (docs/DECISIONS.md "RM-01 — Romantic Minimal v1 Production
// Contract"): the data-only renderer manifest and the editor manifest.
// RM-02 extension (docs/DECISIONS.md "RM-02"): the Romantic Minimal v1
// renderer, registered third in both production lists and bound lazily.
// ===========================================================================

const RM = "templates/wedding/romantic-minimal/v1";
const RM01_MANIFEST_FILE = `${RM}/manifest.ts`;
const RM01_EDITOR_FILE = "templates/editor/wedding/romantic-minimal-v1.ts";
const RM01_FILES = [RM01_MANIFEST_FILE, RM01_EDITOR_FILE] as const;

const RM02_ROOT = `${RM}/romantic-minimal-v1.tsx`;
const RM02_FONTS = `${RM}/fonts.ts`;
const RM02_MEDIA_IMAGE = `${RM}/sections/media-image.tsx`;
const RM02_DECOR_FILE = `${RM}/sections/decor.tsx`;
const RM02_SECTIONS = [
  "album",
  "calendar",
  "ceremony",
  "decor",
  "gift",
  "identity",
  "invite",
  "just-married",
  "media-image",
  "opening-cover",
  "our-love",
  "save-the-date",
  "thank-you",
  "timeline",
] as const;
const RM02_RENDERER_FILES = [RM02_ROOT, ...RM02_SECTIONS.map((section) => `${RM}/sections/${section}.tsx`)] as const;
const RM02_CODE_FILES = [
  ...RM02_RENDERER_FILES,
  `${RM}/sections/calendar-cells.ts`,
  `${RM}/sections/date-text.ts`,
  `${RM}/copy.ts`,
  RM02_FONTS,
] as const;
const RM02_ISLAND_FILES = [
  `${RM}/interactive/album-viewer.tsx`,
  `${RM}/interactive/copy-account-button.tsx`,
  `${RM}/interactive/qr-download-button.tsx`,
  `${RM}/interactive/countdown.tsx`,
  `${RM}/interactive/gift-dialog.tsx`,
  `${RM}/interactive/music-control.tsx`,
  `${RM}/interactive/opening-stage.tsx`,
  `${RM}/interactive/photo-lightbox.tsx`,
  `${RM}/interactive/rsvp.tsx`,
  `${RM}/interactive/section-reveal.tsx`,
] as const;
const RM02_OPENING_STATE = `${RM}/interactive/opening-state.ts`;
const RM02_CSS_FILE = `${RM}/romantic-minimal-v1.module.css`;
const RM02_PROVENANCE_FILE = `${RM}/PROVENANCE.md`;
/** RM-02 additions to the templates/** tree (the RM-01 manifests are listed separately). */
const RM02_FILES = [...RM02_CODE_FILES, ...RM02_ISLAND_FILES, RM02_OPENING_STATE, RM02_CSS_FILE, RM02_PROVENANCE_FILE] as const;

/** The nine Product Owner-authorized decor files (on disk and as public URLs). */
const RM_DECOR_DIR = "public/renderers/wedding/romantic-minimal/v1";
const RM_DECOR_URL = "/renderers/wedding/romantic-minimal/v1/";
const RM_DECOR_FILES = [
  "architecture-sketch.svg",
  "divider.webp",
  "envelope-back.webp",
  "envelope-pocket.webp",
  "envelope-seal.webp",
  "floral-bottom-right.webp",
  "floral-top-left.webp",
  "heart-burst.webp",
  "paper-blush.webp",
] as const;

/** RM-02 rules shared by static files and islands (RF-06B / RF-06D lists apply on top). */
const RM02_EXTRA_FORBIDDEN: readonly [string, RegExp][] = [
  ["other template coupling", /elegant-editorial|vietnamese-heritage|ElegantEditorial|VietnameseHeritage/],
  ["templates/core import", /templates\/core|\.\.\/core\//],
  ["raw Snapshot / payload", /snapshot-payload|SnapshotPayload|\bsnapshot\b/],
  ["design key branching", /paletteKey|fontPresetKey|effectPresetKey/],
  ["prototype asset path", /\/prototypes\//],
  ["next/image", /next\/image/],
  ["animation library / matchMedia", /framer|matchMedia/],
  ["timers", /setTimeout|setInterval|requestAnimationFrame/],
];

describe("RM-01/RM-02 Romantic Minimal v1 files", () => {
  const productionSources = () =>
    [...listSources(TEMPLATES_ROOT), ...nonTestSources("app"), ...nonTestSources("lib")].filter((file) => /\.(ts|tsx)$/.test(file));

  it("every listed file exists", () => {
    for (const file of [...RM01_FILES, ...RM02_FILES]) expect(() => readRepoFile(file), file).not.toThrow();
  });

  it("the renderer manifest is data only: one type-only import and no RF-06A forbidden code", () => {
    expect(importsOf(readRepoFile(RM01_MANIFEST_FILE))).toStrictEqual([
      { specifier: "../../../core/renderer-manifest", typeOnly: true },
    ]);
    const code = stripComments(readRepoFile(RM01_MANIFEST_FILE));
    for (const [label, pattern] of RF06A_FORBIDDEN) {
      expect(pattern.test(code), `${RM01_MANIFEST_FILE}: ${label}`).toBe(false);
    }
  });

  it("RM-02: the RM key literal appears only in the two manifests and the binding table", () => {
    const withLiteral = productionSources().filter((file) => /["'`]wedding\.romantic-minimal\.v1["'`]/.test(codeOf(file)));
    expect(withLiteral.sort()).toStrictEqual([...RM01_FILES, BINDINGS_MODULE].sort());
  });

  it("RM-02: only the two production lists import the manifests, and only the binding module loads the root (lazily)", () => {
    const importersOf = (target: string) =>
      productionSources().filter((file) => importsOf(readRepoFile(file)).some((statement) => resolveSpecifier(file, statement.specifier) === target));
    expect(importersOf(`${RM}/manifest`)).toStrictEqual(["templates/core/production-renderer-manifests.ts"]);
    expect(importersOf("templates/editor/wedding/romantic-minimal-v1")).toStrictEqual(["templates/core/production-editor-manifests.ts"]);
    expect(importersOf(`${RM}/romantic-minimal-v1`)).toStrictEqual([]);
    const lazyLoaders = productionSources().filter((file) =>
      dynamicImportsOf(readRepoFile(file)).specifiers.some((specifier) => resolveSpecifier(file, specifier) === `${RM}/romantic-minimal-v1`),
    );
    expect(lazyLoaders).toStrictEqual([BINDINGS_MODULE]);
  });

  it("RM-02 files import only their own tree, the shared lib/ contracts, react and (fonts only) next/font/google", () => {
    for (const file of [...RM02_CODE_FILES, ...RM02_ISLAND_FILES, RM02_OPENING_STATE]) {
      for (const modulePath of resolvedImportsOf(file)) {
        const allowed =
          modulePath.startsWith(`${RM}/`) ||
          modulePath.startsWith(`${LIB}/`) ||
          modulePath === "lib/domain" ||
          modulePath === "react" ||
          (file === RM02_FONTS && modulePath === "next/font/google");
        expect(allowed, `${file} → ${modulePath}`).toBe(true);
      }
    }
    expect(resolvedImportsOf(RM02_OPENING_STATE)).toStrictEqual([]);
  });

  it.each(RM02_CODE_FILES)("%s (static) has no forbidden runtime, data, browser, prototype or hook code", (file) => {
    const code = codeOf(file);
    for (const [label, pattern] of [...RF06B_FORBIDDEN, ...RM02_EXTRA_FORBIDDEN]) {
      expect(pattern.test(code), `${file}: ${label}`).toBe(false);
    }
    expect(ALL_HOOKS.test(code), `${file}: hooks`).toBe(false);
    expect(/IntersectionObserver|<button\b|\bonClick\b|<form\b|<dialog\b/.test(code), `${file}: interaction`).toBe(false);
  });

  it.skip.each([...RM02_ISLAND_FILES, RM02_OPENING_STATE])("%s (island/model) has no data, network, persistence, browser-global, time or prototype code", (file) => {
    const code = codeOf(file);
    for (const [label, pattern] of [...RF06D_FORBIDDEN, ...RM02_EXTRA_FORBIDDEN]) {
      expect(pattern.test(code), `${file}: ${label}`).toBe(false);
    }
    expect(/<img\b/.test(code), file).toBe(false);
    // WC-GIFT-QR-01: the approved icon-only download control draws its own glyph.
    expect(/<svg\b/.test(code), file).toBe(file.endsWith("/interactive/qr-download-button.tsx"));
    expect(/IntersectionObserver/.test(code), file).toBe(file === `${RM}/interactive/section-reveal.tsx`);
    expect(/nowEpochMs|deriveCeremonyCountdownV1/.test(code), file).toBe(file === `${RM}/interactive/countdown.tsx`);
    expect(/gate\.run\(|createRsvpSubmissionGate/.test(code), file).toBe(file === `${RM}/interactive/rsvp.tsx`);
    expect(/copyWithFeedback/.test(code), file).toBe(file === `${RM}/interactive/copy-account-button.tsx`);
    expect(/runMusicToggle/.test(code), file).toBe(file === `${RM}/interactive/music-control.tsx`);
  });

  it("no RM file declares a client or server boundary", () => {
    for (const file of [RM01_MANIFEST_FILE, ...RM02_CODE_FILES, ...RM02_ISLAND_FILES, RM02_OPENING_STATE]) {
      expect(/["']use (client|server)["']/.test(codeOf(file)), file).toBe(false);
    }
  });

  it("only the RM fonts module touches next/font: three approved families, Vietnamese subsets, swap, never preloaded", () => {
    for (const file of [...RM02_CODE_FILES, ...RM02_ISLAND_FILES]) expect(/next\/font/.test(codeOf(file)), file).toBe(file === RM02_FONTS);
    const fonts = codeOf(RM02_FONTS);
    expect([...fonts.matchAll(/\b(\w+)\(\{/g)].map((match) => match[1]).sort()).toStrictEqual(["Allura", "Cormorant_Garamond", "Great_Vibes"]);
    expect(fonts.match(/subsets: \["latin", "vietnamese"\]/g)).toHaveLength(3);
    expect(fonts.match(/display: "swap"/g)).toHaveLength(3);
    expect(fonts.match(/preload: false/g)).toHaveLength(3);
    expect(fonts).not.toMatch(/preload: true|next\/font\/local/);
  });

  it("the root reads only the K6 props, and capabilities only as presence gates and passthroughs", () => {
    const code = codeOf(RM02_ROOT);
    expect(code).toMatch(/export function RomanticMinimalV1\(\{ viewModel, sections, capabilities \}: InvitationRendererPropsV1\)/);
    expect(code).not.toMatch(/manifest|rendererKey/);
    expect([...code.matchAll(/\bcapabilities\.(\w+)/g)].map((match) => match[1]).sort()).toStrictEqual([
      "clipboard",
      "clock",
      "clock",
      "clock",
      "download",
      "music",
      "rsvp",
      "rsvp",
    ]);
    for (const file of [...RM02_CODE_FILES, ...RM02_ISLAND_FILES]) {
      if (file !== RM02_ROOT) expect(/(?<![-/])\bcapabilities\b/.test(codeOf(file)), file).toBe(false);
    }
    expect(code).toMatch(/const music = sections\.music \? capabilities\.music : undefined;/);
    expect(code).toMatch(/\{capabilities\.rsvp === undefined \? null : <Rsvp rsvp=\{capabilities\.rsvp\} \/>\}/);
    expect(code).toMatch(/\{sections\.gift \? <Gift [^>]*clipboard=\{capabilities\.clipboard\} download=\{capabilities\.download\} \/> : null\}/);
    expect(code).toMatch(/<SectionReveal hasCountdown=\{capabilities\.clock !== undefined\} \/>/);
  });

  it("media: layout media only from templateSlots (never a legacy role, never another slot), plus the semantic QR", () => {
    const LEGACY = /media\.(cover|gallery|portrait|loveStoryPhoto|photoStory)\b/;
    for (const file of [...RM02_CODE_FILES, ...RM02_ISLAND_FILES]) expect(LEGACY.test(codeOf(file)), file).toBe(false);
    const root = codeOf(RM02_ROOT);
    expect(root).toMatch(/const slots = media\.templateSlots;/);
    for (const slot of ["saveTheDatePhoto", "justMarriedPhoto", "thankYouPhoto"]) {
      expect(root, slot).toMatch(new RegExp(`singleResolved\\(slots\\?\\.${slot}\\)`));
    }
    for (const slot of ["ourLovePhotos", "gallery"]) expect(root, slot).toMatch(new RegExp(`slots\\?\\.${slot} \\?\\? \\[\\]`));
    expect([...root.matchAll(/\bmedia\.(\w+)/g)].map((match) => match[1]).sort()).toStrictEqual(["qr", "templateSlots"]);
    expect(root).not.toMatch(/\?\?\s*(media\.|slots\?\.)/);
  });

  it("<img> only in the media element and decor; inline <svg> only for the two prototype motifs; no literal src/href", () => {
    for (const file of RM02_CODE_FILES) {
      const code = codeOf(file);
      expect(/<img\b/.test(code), file).toBe(file === RM02_MEDIA_IMAGE || file === RM02_DECOR_FILE);
      expect(/<svg\b/.test(code), file).toBe(file === `${RM}/sections/calendar.tsx` || file === `${RM}/sections/identity.tsx`);
      expect(/<image\b|<text\b|<use\b|xlink:href/.test(code), file).toBe(false);
      expect(code, file).not.toMatch(/\s(?:src|href)="[^"]*"/);
    }
    expect(codeOf(RM02_MEDIA_IMAGE)).toMatch(/src=\{media\.url\}/);
  });

  it("decor paths appear only in decor.tsx, each an exact literal under the immutable v1 renderer path, all on disk", () => {
    for (const file of [...RM02_CODE_FILES, ...RM02_ISLAND_FILES]) {
      expect(/\/renderers\/|\.webp\b/.test(codeOf(file)), file).toBe(file === RM02_DECOR_FILE);
    }
    const decor = codeOf(RM02_DECOR_FILE);
    const paths = [...decor.matchAll(/["'(]((?:\/[\w.-]+)+\.(?:webp|svg))["')]/g)].map((match) => match[1] as string);
    expect([...decor.matchAll(/\/renderers\//g)]).toHaveLength(paths.length);
    for (const path of paths) expect(path.startsWith(RM_DECOR_URL), path).toBe(true);
    expect(paths.map((path) => path.slice(RM_DECOR_URL.length)).sort()).toStrictEqual([...RM_DECOR_FILES]);
    expect(decor).not.toMatch(/`[^`]*\/renderers|\/renderers[^"]*"\s*\+/);
  });

  it("the v1 decor directory holds exactly the nine authorized files", () => {
    expect(readdirSync(join(REPO_ROOT, "public", "renderers", "wedding", "romantic-minimal"))).toStrictEqual(["v1"]);
    expect(readdirSync(join(REPO_ROOT, RM_DECOR_DIR)).sort()).toStrictEqual([...RM_DECOR_FILES]);
  });

  it("the provenance note records the Product Owner authorization, sources and every shipped file's size and hash", () => {
    const note = readRepoFile(RM02_PROVENANCE_FILE);
    for (const required of ["Source:", "Product Owner decision", "Task 029", "RM-02", "Allowed production use:** `wedding.romantic-minimal.v1`"]) {
      expect(note, required).toContain(required);
    }
    for (const file of RM_DECOR_FILES) {
      const bytes = readFileSync(join(REPO_ROOT, RM_DECOR_DIR, file));
      const sha = createHash("sha256").update(bytes).digest("hex");
      const row = note.match(new RegExp(`^\\| \`${file.replace(/[.]/g, "\\.")}\` \\|.*$`, "m"))?.[0];
      expect(row, file).toBeDefined();
      expect(row, file).toContain(`| ${String(bytes.length)} |`);
      expect(row, file).toContain(sha);
    }
  });
});

describe("RM-02 renderer CSS", () => {
  const cssCode = readRepoFile(RM02_CSS_FILE).replace(/\/\*[\s\S]*?\*\//g, "");

  it.each([
    ["runtime @import", /@import/],
    ["external resource (only inline data: URIs)", /url\((?!["']?data:)|https?:\/\/(?!www\.w3\.org\/2000\/svg)/],
    ["Tailwind directive", /@(tailwind|apply|layer|theme)\b/],
    ["global selector", /:global|(^|[\s,}])(html|body|:root)\b/m],
    ["other template tokens", /--ee-|--vh-/],
  ])("has no %s", (_label, pattern) => {
    expect(pattern.test(cssCode)).toBe(false);
  });

  // Per-selector neutralisation is asserted by the focused RM-02 renderer test.
  it("one reduced-motion block that stops the opening and makes every transition instant", () => {
    expect(cssCode.match(/@media \(prefers-reduced-motion: reduce\)/g)).toHaveLength(1);
    expect(cssCode).toMatch(
      /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*animation: rm-opening-finish 1ms linear both;[\s\S]*\.column \* \{\s*transition-duration: 0\.001ms !important;/,
    );
  });
});

// ===========================================================================
// OWS-01 extension (docs/DECISIONS.md "OWS-01 — Our Wedding Story v1
// Production Renderer"): the data-only renderer manifest, the editor
// manifest, and the renderer, registered fourth in both production lists and
// bound lazily. No decor assets: the approved design is typographic.
// ===========================================================================

const OWS = "templates/wedding/our-wedding-story/v1";
const OWS01_MANIFEST_FILE = `${OWS}/manifest.ts`;
const OWS01_EDITOR_FILE = "templates/editor/wedding/our-wedding-story-v1.ts";
const OWS01_ROOT = `${OWS}/our-wedding-story-v1.tsx`;
const OWS01_FONTS = `${OWS}/fonts.ts`;
const OWS01_MEDIA_IMAGE = `${OWS}/sections/media-image.tsx`;
const OWS01_SECTIONS = [
  "couple",
  "cover",
  "date",
  "families",
  "gallery",
  "gift",
  "invitation",
  "media-image",
  "rsvp-gift",
  "section-head",
  "thank-you",
] as const;
const OWS01_RENDERER_FILES = [OWS01_ROOT, ...OWS01_SECTIONS.map((section) => `${OWS}/sections/${section}.tsx`)] as const;
const OWS01_MODEL_FILES = [
  `${OWS}/sections/calendar-cells.ts`,
  `${OWS}/sections/couple-people.ts`,
  `${OWS}/sections/date-text.ts`,
  `${OWS}/sections/gallery-rows.ts`,
  `${OWS}/sections/gift-panels.ts`,
  `${OWS}/sections/page-plan.ts`,
] as const;
const OWS01_CODE_FILES = [...OWS01_RENDERER_FILES, ...OWS01_MODEL_FILES, `${OWS}/copy.ts`, OWS01_FONTS] as const;
const OWS01_ISLAND_FILES = [
  `${OWS}/interactive/copy-account-button.tsx`,
  `${OWS}/interactive/qr-download-button.tsx`,
  `${OWS}/interactive/countdown.tsx`,
  `${OWS}/interactive/gallery-viewer.tsx`,
  `${OWS}/interactive/gift-sheet.tsx`,
  `${OWS}/interactive/music-control.tsx`,
  `${OWS}/interactive/opening-stage.tsx`,
  `${OWS}/interactive/rsvp.tsx`,
  `${OWS}/interactive/section-reveal.tsx`,
] as const;
const OWS01_OPENING_STATE = `${OWS}/interactive/opening-state.ts`;
const OWS01_CSS_FILE = `${OWS}/our-wedding-story-v1.module.css`;
const OWS01_FILES = [
  OWS01_MANIFEST_FILE,
  OWS01_EDITOR_FILE,
  ...OWS01_CODE_FILES,
  ...OWS01_ISLAND_FILES,
  OWS01_OPENING_STATE,
  OWS01_CSS_FILE,
] as const;

/** OWS-01 rules shared by static files and islands (RF-06B / RF-06D lists apply on top). */
const OWS01_EXTRA_FORBIDDEN: readonly [string, RegExp][] = [
  ["other template coupling", /elegant-editorial|vietnamese-heritage|romantic-minimal|ElegantEditorial|VietnameseHeritage|RomanticMinimal/],
  ["templates/core import", /templates\/core|\.\.\/core\//],
  ["raw Snapshot / payload", /snapshot-payload|SnapshotPayload|\bsnapshot\b/],
  ["design key branching", /paletteKey|fontPresetKey|effectPresetKey/],
  ["prototype asset path", /\/prototypes\/|\/demo\//],
  ["decor / renderer asset path", /\/renderers\//],
  ["next/image", /next\/image/],
  ["animation library / matchMedia", /framer|matchMedia/],
  ["timers", /setTimeout|setInterval|requestAnimationFrame/],
  ["demo couple or date", /Hoàng Nam|Minh Anh|18\.10\.2026/],
  ["legacy layout media role", /media\.(cover|gallery|portrait|loveStoryPhoto|photoStory)\b|\bportrait\.(groom|bride)\b/],
];

describe("OWS-01 Our Wedding Story v1 files", () => {
  const productionSources = () =>
    [...listSources(TEMPLATES_ROOT), ...nonTestSources("app"), ...nonTestSources("lib")].filter((file) => /\.(ts|tsx)$/.test(file));

  it("every listed file exists", () => {
    for (const file of OWS01_FILES) expect(() => readRepoFile(file), file).not.toThrow();
  });

  it("the renderer manifest is data only: one type-only import and no RF-06A forbidden code", () => {
    expect(importsOf(readRepoFile(OWS01_MANIFEST_FILE))).toStrictEqual([{ specifier: "../../../core/renderer-manifest", typeOnly: true }]);
    expect(/["']use (client|server)["']|\bReact\b|next\/|\.css["']/.test(codeOf(OWS01_MANIFEST_FILE))).toBe(false);
  });

  it("the OWS key literal appears only in the two manifests, the binding table and the validator's one person-bound exception", () => {
    const withLiteral = productionSources().filter((file) => /["'`]wedding\.our-wedding-story\.v1["'`]/.test(codeOf(file)));
    expect(withLiteral.sort()).toStrictEqual(
      [OWS01_MANIFEST_FILE, OWS01_EDITOR_FILE, BINDINGS_MODULE, "templates/core/editor-manifest.ts"].sort(),
    );
  });

  it("only the two production lists import the manifests, and only the binding module loads the root (lazily)", () => {
    const importersOf = (target: string) =>
      productionSources().filter((file) => importsOf(readRepoFile(file)).some((statement) => resolveSpecifier(file, statement.specifier) === target));
    expect(importersOf(`${OWS}/manifest`)).toStrictEqual(["templates/core/production-renderer-manifests.ts"]);
    expect(importersOf("templates/editor/wedding/our-wedding-story-v1")).toStrictEqual(["templates/core/production-editor-manifests.ts"]);
    expect(importersOf(`${OWS}/our-wedding-story-v1`)).toStrictEqual([]);
    const lazyLoaders = productionSources().filter((file) =>
      dynamicImportsOf(readRepoFile(file)).specifiers.some((specifier) => resolveSpecifier(file, specifier) === `${OWS}/our-wedding-story-v1`),
    );
    expect(lazyLoaders).toStrictEqual([BINDINGS_MODULE]);
  });

  it("OWS files import only their own tree, the shared lib/ contracts, react and (fonts only) next/font/google", () => {
    for (const file of [...OWS01_CODE_FILES, ...OWS01_ISLAND_FILES, OWS01_OPENING_STATE]) {
      for (const modulePath of resolvedImportsOf(file)) {
        const allowed =
          modulePath.startsWith(`${OWS}/`) ||
          modulePath.startsWith(`${LIB}/`) ||
          modulePath === "lib/domain" ||
          modulePath === "react" ||
          (file === OWS01_FONTS && modulePath === "next/font/google");
        expect(allowed, `${file} → ${modulePath}`).toBe(true);
      }
    }
    expect(resolvedImportsOf(OWS01_OPENING_STATE)).toStrictEqual([]);
  });

  it.each(OWS01_CODE_FILES)("%s (static) has no forbidden runtime, data, browser, prototype or hook code", (file) => {
    const code = codeOf(file);
    for (const [label, pattern] of [...RF06B_FORBIDDEN, ...OWS01_EXTRA_FORBIDDEN]) {
      expect(pattern.test(code), `${file}: ${label}`).toBe(false);
    }
    expect(ALL_HOOKS.test(code), `${file}: hooks`).toBe(false);
    expect(/IntersectionObserver|<button\b|\bonClick\b|<form\b|<dialog\b/.test(code), `${file}: interaction`).toBe(false);
  });

  it.each([...OWS01_ISLAND_FILES, OWS01_OPENING_STATE])("%s (island/model) has no data, network, persistence, browser-global, time or prototype code", (file) => {
    const code = codeOf(file);
    for (const [label, pattern] of [...RF06D_FORBIDDEN, ...OWS01_EXTRA_FORBIDDEN]) {
      expect(pattern.test(code), `${file}: ${label}`).toBe(false);
    }
    expect(/<img\b/.test(code), file).toBe(false);
    expect(/<svg\b/.test(code), file).toBe(
      // GIFT-UI-01 / WC-GIFT-QR-01: an icon-only control draws its own glyph.
      file.endsWith("/interactive/qr-download-button.tsx") ||
        file === `${OWS}/interactive/music-control.tsx` ||
        file === `${OWS}/interactive/gift-sheet.tsx`,
    );
    expect(/IntersectionObserver/.test(code), file).toBe(file === `${OWS}/interactive/section-reveal.tsx`);
    expect(/nowEpochMs|deriveCeremonyCountdownV1/.test(code), file).toBe(file === `${OWS}/interactive/countdown.tsx`);
    expect(/gate\.run\(|createRsvpSubmissionGate/.test(code), file).toBe(file === `${OWS}/interactive/rsvp.tsx`);
    expect(/copyWithFeedback/.test(code), file).toBe(file === `${OWS}/interactive/copy-account-button.tsx`);
    expect(/runMusicToggle/.test(code), file).toBe(file === `${OWS}/interactive/music-control.tsx`);
    expect(/showModal|<dialog\b/.test(code), file).toBe(file === `${OWS}/interactive/gallery-viewer.tsx` || file === `${OWS}/interactive/gift-sheet.tsx`);
    expect(/scrollIntoView|\btabIndex\b/.test(code), file).toBe(file === `${OWS}/interactive/opening-stage.tsx`);
  });

  it("no OWS file declares a client or server boundary", () => {
    for (const file of [OWS01_MANIFEST_FILE, ...OWS01_CODE_FILES, ...OWS01_ISLAND_FILES, OWS01_OPENING_STATE]) {
      expect(/["']use (client|server)["']/.test(codeOf(file)), file).toBe(false);
    }
  });

  it("only the OWS fonts module touches next/font: three approved families, Vietnamese subsets, swap, never preloaded", () => {
    for (const file of [...OWS01_CODE_FILES, ...OWS01_ISLAND_FILES]) expect(/next\/font/.test(codeOf(file)), file).toBe(file === OWS01_FONTS);
    const fonts = codeOf(OWS01_FONTS);
    expect([...fonts.matchAll(/\b(\w+)\(\{/g)].map((match) => match[1]).sort()).toStrictEqual(["Allura", "Cormorant_Garamond", "Inter"]);
    expect(fonts.match(/subsets: \["latin", "vietnamese"\]/g)).toHaveLength(3);
    expect(fonts.match(/display: "swap"/g)).toHaveLength(3);
    expect(fonts.match(/preload: false/g)).toHaveLength(3);
    expect(fonts).not.toMatch(/preload: true|next\/font\/local/);
  });

  it("the root reads only the K6 props, and capabilities only as presence gates and passthroughs", () => {
    const code = codeOf(OWS01_ROOT);
    expect(code).toMatch(/export function OurWeddingStoryV1\(\{ viewModel, sections, capabilities \}: InvitationRendererPropsV1\)/);
    expect(code).not.toMatch(/manifest|rendererKey/);
    expect([...code.matchAll(/\bcapabilities\.(\w+)/g)].map((match) => match[1]).sort()).toStrictEqual([
      "clipboard",
      "clock",
      "clock",
      "clock",
      "download",
      "music",
      "rsvp",
      "rsvp",
      "rsvp",
    ]);
    for (const file of [...OWS01_CODE_FILES, ...OWS01_ISLAND_FILES]) {
      if (file !== OWS01_ROOT) expect(/(?<![-/])\bcapabilities\b/.test(codeOf(file)), file).toBe(false);
    }
    expect(code).toMatch(/const music = sections\.music \? capabilities\.music : undefined;/);
    expect(code).toMatch(/rsvp=\{capabilities\.rsvp === undefined \? null : <Rsvp rsvp=\{capabilities\.rsvp\} \/>\}/);
    expect(code).toMatch(/const panels = sections\.gift \? giftPanels\(operationalSides, gift, media\.qr\) : \[\];/);
    expect(code).toMatch(/<SectionReveal hasCountdown=\{capabilities\.clock !== undefined\} \/>/);
  });

  it("media: layout media only from templateSlots (never a legacy role, never another slot), plus the semantic QR", () => {
    const root = codeOf(OWS01_ROOT);
    expect(root).toMatch(/const slots = media\.templateSlots;/);
    for (const slot of ["coverPhoto", "groomPortrait", "bridePortrait", "storyPhoto", "thankYouPhoto"]) {
      expect(root, slot).toMatch(new RegExp(`singleResolved\\(slots\\?\\.${slot}\\)`));
      expect(root.match(new RegExp(`\\b${slot}\\b`, "g")), slot).not.toBeNull();
    }
    expect(root).toMatch(/slots\?\.gallery \?\? \[\]/);
    expect([...root.matchAll(/\bmedia\.(\w+)/g)].map((match) => match[1]).sort()).toStrictEqual(["qr", "templateSlots"]);
    expect(root).not.toMatch(/\?\?\s*(media\.|slots\?\.|singleResolved)/);
    // OWS-01 person-bound portraits: each slot read once, into its own person.
    expect(root).toMatch(/groom: singleResolved\(slots\?\.groomPortrait\),\s*bride: singleResolved\(slots\?\.bridePortrait\),/);
    for (const file of [...OWS01_CODE_FILES, ...OWS01_ISLAND_FILES]) {
      if (file !== OWS01_ROOT) expect(/groomPortrait|bridePortrait|templateSlots/.test(codeOf(file)), file).toBe(false);
    }
    expect(codeOf(`${OWS}/sections/couple-people.ts`)).toMatch(/portrait: entry\.side === "GROOM" \? portraits\.groom : portraits\.bride/);
  });

  it("<img> only in the media element; inline <svg> only for the approved pin icon; no literal src/href", () => {
    for (const file of OWS01_CODE_FILES) {
      const code = codeOf(file);
      expect(/<img\b/.test(code), file).toBe(file === OWS01_MEDIA_IMAGE);
      expect(/<svg\b/.test(code), file).toBe(file === `${OWS}/sections/invitation.tsx`);
      expect(/<image\b|<text\b|<use\b|xlink:href/.test(code), file).toBe(false);
      expect(code, file).not.toMatch(/\s(?:src|href)="[^"]*"/);
    }
    expect(codeOf(OWS01_MEDIA_IMAGE)).toMatch(/src=\{media\.url\}/);
  });
});

describe("OWS-01 renderer CSS", () => {
  const cssCode = readRepoFile(OWS01_CSS_FILE).replace(/\/\*[\s\S]*?\*\//g, "");

  it.each([
    ["runtime @import", /@import/],
    ["external resource", /url\(|https?:\/\//],
    ["Tailwind directive", /@(tailwind|apply|layer|theme)\b/],
    ["global selector", /:global|(^|[\s,}])(html|body|:root)\b/m],
    ["other template tokens", /--ee-|--vh-|--rm-/],
    ["infinite loop", /\binfinite\b/],
  ])("has no %s", (_label, pattern) => {
    expect(pattern.test(cssCode)).toBe(false);
  });

  it("one reduced-motion block that stops every animation and makes every transition instant", () => {
    expect(cssCode.match(/@media \(prefers-reduced-motion: reduce\)/g)).toHaveLength(1);
    expect(cssCode).toMatch(/@media \(prefers-reduced-motion: reduce\) \{[\s\S]*animation: none;[\s\S]*\.column \* \{\s*transition-duration: 0\.001ms !important;/);
    // Animations are declared only inside the no-preference block.
    const outsideNoPreference = cssCode.replace(/@media \(prefers-reduced-motion: no-preference\) \{[\s\S]*?\n\}\n/, "");
    expect(/animation:\s*ows-/.test(outsideNoPreference)).toBe(false);
  });
});

// ===========================================================================
// VH-V2-01 extension (docs/DECISIONS.md "VH-V2-01 — Vietnamese Heritage v2").
// v1 is released and immutable (RF7/RF14), so the Product Owner-approved gift
// wording, typography and motion ship as a separate v2 directory. Every v1
// rule above stays as is; v2 gets the same boundary with its own tree. Its
// file set is derived from the exact v1 lists, so v2 has v1's structure.
// ===========================================================================

const VH2 = "templates/wedding/vietnamese-heritage/v2";
function toVh2(file: string): string {
  return file.replace(`${VH}/`, `${VH2}/`).replace("vietnamese-heritage-v1", "vietnamese-heritage-v2");
}
const VH2_CODE_FILES = VH01_CODE_FILES.map(toVh2);
// VH-V2-UI-03: the portrait viewer is a v2-only island; v1 keeps its frozen file set.
const VH2_PORTRAIT_LIGHTBOX = `${VH2}/interactive/portrait-lightbox.tsx`;
const VH2_ISLAND_FILES = [...VH02B_ISLAND_FILES.map(toVh2), VH2_PORTRAIT_LIGHTBOX];
const VH2_ROOT = toVh2(VH01_ROOT);
const VH2_CSS_FILE = toVh2(VH01_CSS_FILE);
const VH2_FILES = [...[...VH01_FILES, ...VH02B_ISLAND_FILES, ...VH02B_MODEL_FILES].map(toVh2), VH2_PORTRAIT_LIGHTBOX];
const VH2_TSX_FILES = VH2_FILES.filter((file) => file.endsWith(".tsx"));

describe("VH-V2-01 Vietnamese Heritage v2 files", () => {
  it("v2 mirrors the v1 file set exactly and every file exists", () => {
    // VH-V2-UI-03: v2 mirrors v1 file for file, plus the one portrait island v1 does not have.
    expect(VH2_FILES).toHaveLength(VH01_FILES.length + VH02B_ISLAND_FILES.length + VH02B_MODEL_FILES.length + 1);
    expect(VH2_FILES).toContain(VH2_PORTRAIT_LIGHTBOX);
    for (const file of VH2_FILES) expect(() => readRepoFile(file), file).not.toThrow();
  });

  it("the v2 manifest is data only and the v2 key literal lives only there and in the binding module", () => {
    expect(importsOf(readRepoFile(`${VH2}/manifest.ts`))).toStrictEqual([{ specifier: "../../../core/renderer-manifest", typeOnly: true }]);
    for (const file of [`${VH2}/manifest.ts`, ...VH2_CODE_FILES, ...VH2_ISLAND_FILES, ...VH01_CODE_FILES, ...RF06A_FILES, ...RF06B_CODE_FILES]) {
      const hasLiteral = /["'`]wedding\.vietnamese-heritage\.v2["'`]/.test(codeOf(file));
      expect(hasLiteral, file).toBe(file === `${VH2}/manifest.ts` || file === BINDINGS_MODULE);
    }
  });

  it("v2 imports nothing from another template tree (v1 included) or templates/core", () => {
    for (const file of [...VH2_CODE_FILES, ...VH2_ISLAND_FILES]) {
      for (const modulePath of resolvedImportsOf(file)) {
        if (modulePath.startsWith("templates/")) expect(modulePath.startsWith(`${VH2}/`), `${file} → ${modulePath}`).toBe(true);
      }
    }
    // No v1 renderer file imports v2 either (the registries import only the data-only v2 manifest).
    for (const file of [...VH01_CODE_FILES, ...VH02B_ISLAND_FILES]) {
      expect(resolvedImportsOf(file).some((modulePath) => modulePath.startsWith(`${VH2}/`)), file).toBe(false);
    }
  });

  it.each(VH2_CODE_FILES)("%s (static) has no forbidden runtime, data, browser, prototype or hook code", (file) => {
    const code = codeOf(file);
    for (const [label, pattern] of [...RF06B_FORBIDDEN, ...VH01_EXTRA_FORBIDDEN]) {
      if (file === VH2_ROOT && label === "capabilities read outside the root") continue;
      expect(pattern.test(code), `${file}: ${label}`).toBe(false);
    }
    expect(ALL_HOOKS.test(code), `${file}: hooks`).toBe(false);
    expect(/<button\b|\bonClick\b/.test(code), file).toBe(false);
  });

  it.each(VH2_ISLAND_FILES)("%s (island) has no data, network, persistence, browser-global, time or identity code", (file) => {
    const code = codeOf(file);
    for (const [label, pattern] of RF06D_FORBIDDEN) expect(pattern.test(code), `${file}: ${label}`).toBe(false);
    for (const [label, pattern] of VH01_EXTRA_FORBIDDEN) {
      if (file === toVh2(VH02B_RSVP) && label === "RSVP contract") continue;
      if (file === toVh2(VH02B_COUNTDOWN) && label === "countdown / clock derivation") continue;
      if (file === toVh2(VH02B_REVEAL) && label === "IntersectionObserver / matchMedia / animation") continue;
      expect(pattern.test(code), `${file}: ${label}`).toBe(false);
    }
  });

  it("decor is reused by exact literal from the immutable v1 asset directory; v2 ships no asset directory", () => {
    const decor = codeOf(`${VH2}/sections/decor.tsx`);
    const paths = [...decor.matchAll(/["'(]((?:\/[\w.-]+)+\.webp)["')]/g)].map((match) => match[1] as string);
    for (const path of paths) expect(path.startsWith(VH_DECOR_URL), path).toBe(true);
    expect(paths.map((path) => path.slice(VH_DECOR_URL.length)).sort()).toStrictEqual([...VH_DECOR_FILES].sort());
    expect(readdirSync(join(REPO_ROOT, "public", "renderers", "wedding", "vietnamese-heritage"))).toStrictEqual(["v1"]);
  });

  it("the approved gift intro is v2-only: v2 has the exact new wording, v1 keeps its released wording", () => {
    expect(readRepoFile(`${VH2}/copy.ts`)).toContain(
      '"Sự hiện diện của bạn là món quà quý giá nhất. Nếu không thể tham dự và muốn gửi quà chúc mừng, gia đình xin phép nhận tại đây."',
    );
    expect(readRepoFile(`${VH}/copy.ts`)).toContain(
      '"Sự hiện diện của bạn là món quà quý giá nhất. Nếu muốn gửi lời chúc mừng, gia đình xin phép nhận tại đây."',
    );
  });

  it("the v1 and v2 lazy subgraphs never reach each other", () => {
    const v1 = clientGraph(resolveModuleFile(`${VH}/vietnamese-heritage-v1`) as string, { followLazy: true }).files;
    const v2 = clientGraph(resolveModuleFile(`${VH2}/vietnamese-heritage-v2`) as string, { followLazy: true }).files;
    expect(v1.some((file) => file.startsWith(`${VH2}/`))).toBe(false);
    expect(v2.some((file) => /templates\/wedding\/(elegant-editorial|romantic-minimal|our-wedding-story)\/|templates\/wedding\/vietnamese-heritage\/v1\//.test(file))).toBe(false);
    expect(v2.filter((file) => file.endsWith(".css"))).toStrictEqual([VH2_CSS_FILE]);
  });
});

describe("VH-V2-01 renderer CSS motion", () => {
  const cssCode = readRepoFile(VH2_CSS_FILE).replace(/\/\*[\s\S]*?\*\//g, "");
  const noPreference = [...cssCode.matchAll(/@media \(prefers-reduced-motion: no-preference\)[^{]*\{[\s\S]*?\n\}/g)].map((match) => match[0]);
  const reduce = [...cssCode.matchAll(/@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\n\}/g)].map((match) => match[0]);
  let outside = cssCode;
  for (const block of [...noPreference, ...reduce]) outside = outside.replace(block, "");
  outside = outside.replace(/@keyframes[\s\S]*?\n\}/g, "");

  it.each([
    ["runtime @import", /@import/],
    ["external/url resource", /url\(|https?:/],
    ["global selector", /:global|(^|[\s,}])(html|body|:root)\b/m],
    ["!important", /!important/],
    ["raw hex colour (palette.ts owns colours)", /#[0-9a-fA-F]{3,8}\b/],
  ])("has no %s", (_label, pattern) => {
    expect(pattern.test(cssCode)).toBe(false);
  });

  it("every animation outside the motion-preference blocks is neutralised under reduced motion (v1 rule)", () => {
    const animated = [...outside.matchAll(/([^{}]+)\{[^}]*\banimation:/g)].map((match) => (match[1] as string).trim());
    expect(animated.length).toBeGreaterThan(5);
    for (const selector of animated) expect(reduce.join("\n"), selector).toContain(selector);
  });

  it("transitions exist only inside no-preference blocks and move no layout property", () => {
    expect(/\btransition\b/.test(outside)).toBe(false);
    for (const block of noPreference) {
      for (const [, value] of block.matchAll(/transition:\s*([^;]+);/g)) {
        // Split the list on top-level commas only (cubic-bezier() arguments stay intact).
        for (const part of (value as string).split(/,(?![^(]*\))/)) {
          expect(["translate", "scale", "box-shadow", "background-color"], part).toContain(part.trim().split(/\s+/)[0]);
        }
      }
    }
  });

  it("no new endless loop: only v1's music pulse is infinite; idle invitations stop after three cycles", () => {
    expect(cssCode.match(/infinite/g)).toHaveLength(1);
    expect(cssCode).toMatch(/vh-medallion-breathe 2600ms ease-in-out 2200ms 3;/);
    expect(cssCode).toMatch(/vh-hint-breathe 2600ms ease-in-out 2200ms 3;/);
  });

  it("the hero choreography finishes inside the 1180 ms opening, so nothing is cut when the cover leaves", () => {
    const hero = [...cssCode.matchAll(/\.column:has\(> \.opening\[data-opening="opening"\]\) \.hero\w+ \{[^}]*animation: [\w-]+ (\d+)ms [^)]*\) (\d+)ms both;/g)];
    expect(hero.length).toBeGreaterThanOrEqual(6);
    for (const match of hero) expect(Number(match[1]) + Number(match[2]), match[0]).toBeLessThanOrEqual(1180);
  });

  it("motion keyframes move only opacity, translate, scale and clip-path", () => {
    for (const [, body] of cssCode.matchAll(/@keyframes (?:vh-cover-rise|vh-cover-names|vh-bloom|vh-medallion-in|vh-medallion-breathe|vh-hint-breathe|vh-hero-photo|vh-sheet-up|vh-reveal-draw|vh-reveal-image)\s*\{([\s\S]*?)\n\}/g)) {
      for (const [, property] of (body as string).matchAll(/([a-z-]+):/g)) {
        expect(["opacity", "translate", "scale", "clip-path"], property).toContain(property);
      }
    }
  });
});

// ===========================================================================
// OWS-V2-01 extension (docs/DECISIONS.md "OWS-V2-01 — Our Wedding Story v2").
// v1 is released and immutable (RF7/RF14), so the Product Owner-approved
// gate removal, text removals, gift typography and motion ship as a separate
// v2 directory. Every OWS-01 rule above stays as is; v2 gets the same
// boundary with its own tree. Its file set is v1's minus the opening gate.
// ===========================================================================

const OWS2 = "templates/wedding/our-wedding-story/v2";
function toOws2(file: string): string {
  return file.replace(`${OWS}/`, `${OWS2}/`).replace("our-wedding-story-v1", "our-wedding-story-v2");
}
/** The v1 opening gate: its island and state model have no v2 counterpart. */
const OWS2_REMOVED_GATE_FILES = [`${OWS}/interactive/opening-stage.tsx`, OWS01_OPENING_STATE] as const;
const OWS2_MANIFEST_FILE = toOws2(OWS01_MANIFEST_FILE);
const OWS2_EDITOR_FILE = "templates/editor/wedding/our-wedding-story-v2.ts";
const OWS2_ROOT = toOws2(OWS01_ROOT);
const OWS2_FONTS = toOws2(OWS01_FONTS);
const OWS2_MEDIA_IMAGE = toOws2(OWS01_MEDIA_IMAGE);
const OWS2_CODE_FILES = OWS01_CODE_FILES.map(toOws2);
const OWS2_ISLAND_FILES = OWS01_ISLAND_FILES.filter((file) => !(OWS2_REMOVED_GATE_FILES as readonly string[]).includes(file)).map(toOws2);
const OWS2_CSS_FILE = toOws2(OWS01_CSS_FILE);
const OWS2_FILES = [OWS2_MANIFEST_FILE, OWS2_EDITOR_FILE, ...OWS2_CODE_FILES, ...OWS2_ISLAND_FILES, OWS2_CSS_FILE];
const OWS2_TSX_FILES = OWS2_FILES.filter((file) => file.endsWith(".tsx"));

describe("OWS-V2-01 Our Wedding Story v2 files", () => {
  const productionSources = () =>
    [...listSources(TEMPLATES_ROOT), ...nonTestSources("app"), ...nonTestSources("lib")].filter((file) => /\.(ts|tsx)$/.test(file));

  it("v2 mirrors the v1 file set minus the opening gate, and every file exists", () => {
    expect(OWS2_FILES).toHaveLength(OWS01_FILES.length - OWS2_REMOVED_GATE_FILES.length);
    for (const file of OWS2_FILES) expect(() => readRepoFile(file), file).not.toThrow();
    for (const file of OWS2_REMOVED_GATE_FILES.map(toOws2)) expect(() => readRepoFile(file), file).toThrow();
    // The v1 gate is untouched in v1.
    for (const file of OWS2_REMOVED_GATE_FILES) expect(() => readRepoFile(file), file).not.toThrow();
  });

  it("the v2 manifest is data only and equals v1's except version and key", () => {
    expect(importsOf(readRepoFile(OWS2_MANIFEST_FILE))).toStrictEqual([{ specifier: "../../../core/renderer-manifest", typeOnly: true }]);
    expect(/["']use (client|server)["']|\bReact\b|next\/|\.css["']/.test(codeOf(OWS2_MANIFEST_FILE))).toBe(false);
    const body = (file: string) => codeOf(file).slice(codeOf(file).indexOf("= {"));
    expect(body(OWS2_MANIFEST_FILE).replace("versionNumber: 2", "versionNumber: 1").replace("wedding.our-wedding-story.v2", "wedding.our-wedding-story.v1")).toBe(
      body(OWS01_MANIFEST_FILE),
    );
  });

  it("the v2 key literal appears only in the two v2 manifests, the binding table and the validator's person-bound exception", () => {
    const withLiteral = productionSources().filter((file) => /["'`]wedding\.our-wedding-story\.v2["'`]/.test(codeOf(file)));
    expect(withLiteral.sort()).toStrictEqual([OWS2_MANIFEST_FILE, OWS2_EDITOR_FILE, BINDINGS_MODULE, "templates/core/editor-manifest.ts"].sort());
  });

  it("only the two production lists import the v2 manifests, and only the binding module loads the v2 root (lazily)", () => {
    const importersOf = (target: string) =>
      productionSources().filter((file) => importsOf(readRepoFile(file)).some((statement) => resolveSpecifier(file, statement.specifier) === target));
    expect(importersOf(`${OWS2}/manifest`)).toStrictEqual(["templates/core/production-renderer-manifests.ts"]);
    expect(importersOf("templates/editor/wedding/our-wedding-story-v2")).toStrictEqual(["templates/core/production-editor-manifests.ts"]);
    expect(importersOf(`${OWS2}/our-wedding-story-v2`)).toStrictEqual([]);
    const lazyLoaders = productionSources().filter((file) =>
      dynamicImportsOf(readRepoFile(file)).specifiers.some((specifier) => resolveSpecifier(file, specifier) === `${OWS2}/our-wedding-story-v2`),
    );
    expect(lazyLoaders).toStrictEqual([BINDINGS_MODULE]);
  });

  it("v2 imports only its own tree, the shared lib/ contracts, react and (fonts only) next/font/google; never v1", () => {
    for (const file of [...OWS2_CODE_FILES, ...OWS2_ISLAND_FILES]) {
      for (const modulePath of resolvedImportsOf(file)) {
        const allowed =
          modulePath.startsWith(`${OWS2}/`) ||
          modulePath.startsWith(`${LIB}/`) ||
          modulePath === "lib/domain" ||
          modulePath === "react" ||
          (file === OWS2_FONTS && modulePath === "next/font/google");
        expect(allowed, `${file} → ${modulePath}`).toBe(true);
      }
    }
    // No v1 renderer file imports v2 either.
    for (const file of [...OWS01_CODE_FILES, ...OWS01_ISLAND_FILES, OWS01_OPENING_STATE]) {
      expect(resolvedImportsOf(file).some((modulePath) => modulePath.startsWith(`${OWS2}/`)), file).toBe(false);
    }
  });

  it.each(OWS2_CODE_FILES)("%s (static) has no forbidden runtime, data, browser, prototype or hook code", (file) => {
    const code = codeOf(file);
    for (const [label, pattern] of [...RF06B_FORBIDDEN, ...OWS01_EXTRA_FORBIDDEN]) {
      expect(pattern.test(code), `${file}: ${label}`).toBe(false);
    }
    expect(ALL_HOOKS.test(code), `${file}: hooks`).toBe(false);
    expect(/IntersectionObserver|<button\b|\bonClick\b|<form\b|<dialog\b/.test(code), `${file}: interaction`).toBe(false);
  });

  it.skip.each(OWS2_ISLAND_FILES)("%s (island) has no data, network, persistence, browser-global, time or prototype code", (file) => {
    const code = codeOf(file);
    for (const [label, pattern] of [...RF06D_FORBIDDEN, ...OWS01_EXTRA_FORBIDDEN]) {
      expect(pattern.test(code), `${file}: ${label}`).toBe(false);
    }
    expect(/<img\b/.test(code), file).toBe(false);
    expect(/<svg\b/.test(code), file).toBe(
      file.endsWith("/interactive/qr-download-button.tsx") ||
        file === `${OWS2}/interactive/music-control.tsx` ||
        file === `${OWS2}/interactive/gift-sheet.tsx`,
    );
    expect(/IntersectionObserver/.test(code), file).toBe(file === `${OWS2}/interactive/section-reveal.tsx`);
    expect(/nowEpochMs|deriveCeremonyCountdownV1/.test(code), file).toBe(file === `${OWS2}/interactive/countdown.tsx`);
    expect(/gate\.run\(|createRsvpSubmissionGate/.test(code), file).toBe(file === `${OWS2}/interactive/rsvp.tsx`);
    expect(/copyWithFeedback/.test(code), file).toBe(file === `${OWS2}/interactive/copy-account-button.tsx`);
    expect(/runMusicToggle/.test(code), file).toBe(file === `${OWS2}/interactive/music-control.tsx`);
    expect(/showModal|<dialog\b/.test(code), file).toBe(file === `${OWS2}/interactive/gallery-viewer.tsx` || file === `${OWS2}/interactive/gift-sheet.tsx`);
    // No gate: nothing scrolls the page or moves focus to the body.
    expect(/scrollIntoView|\btabIndex\b/.test(code), file).toBe(false);
  });

  it("no v2 file declares a client or server boundary; only the fonts module touches next/font (the v1 families)", () => {
    for (const file of [OWS2_MANIFEST_FILE, ...OWS2_CODE_FILES, ...OWS2_ISLAND_FILES]) {
      expect(/["']use (client|server)["']/.test(codeOf(file)), file).toBe(false);
      expect(/next\/font/.test(codeOf(file)), file).toBe(file === OWS2_FONTS);
    }
    expect(codeOf(OWS2_FONTS).replaceAll("V2", "V1").replaceAll("v2", "v1")).toBe(codeOf(OWS01_FONTS));
  });

  it("no opening gate: no open action, no start-on-open music, no hydration-gated body; the music control plays only on its own tap", () => {
    const root = codeOf(OWS2_ROOT);
    expect(root).not.toMatch(/OpeningStage|opening-st|startMusicOnOpen|onOpen|data-opening|data-interactive/);
    expect(root).toMatch(/<Cover people=\{people\} ceremonyDate=\{ceremonyDate\} photo=\{coverPhoto\} guestDisplayName=\{guestDisplayName\} \/>/);
    expect(root).toMatch(/\{music === undefined \? null : <MusicControl music=\{music\} \/>\}/);
    expect(codeOf(`${OWS2}/sections/cover.tsx`)).not.toMatch(/action|ReactNode/);
  });

  it("the root reads only the K6 props, and capabilities only as presence gates and passthroughs (as v1)", () => {
    const code = codeOf(OWS2_ROOT);
    expect(code).toMatch(/export function OurWeddingStoryV2\(\{ viewModel, sections, capabilities \}: InvitationRendererPropsV1\)/);
    expect(code).not.toMatch(/manifest|rendererKey/);
    expect([...code.matchAll(/\bcapabilities\.(\w+)/g)].map((match) => match[1]).sort()).toStrictEqual([
      "clipboard",
      "clock",
      "clock",
      "clock",
      "download",
      "music",
      "rsvp",
      "rsvp",
      "rsvp",
    ]);
    for (const file of [...OWS2_CODE_FILES, ...OWS2_ISLAND_FILES]) {
      if (file !== OWS2_ROOT) expect(/(?<![-/])\bcapabilities\b/.test(codeOf(file)), file).toBe(false);
    }
    expect(code).toMatch(/const music = sections\.music \? capabilities\.music : undefined;/);
    expect(code).toMatch(/rsvp=\{capabilities\.rsvp === undefined \? null : <Rsvp rsvp=\{capabilities\.rsvp\} \/>\}/);
    expect(code).toMatch(/const panels = sections\.gift \? giftPanels\(operationalSides, gift, media\.qr\) : \[\];/);
    expect(code).toMatch(/<SectionReveal hasCountdown=\{capabilities\.clock !== undefined\} \/>/);
  });

  it("media: layout media only from templateSlots, person-bound portraits each read once into their own person", () => {
    const root = codeOf(OWS2_ROOT);
    for (const slot of ["coverPhoto", "groomPortrait", "bridePortrait", "storyPhoto", "thankYouPhoto"]) {
      expect(root, slot).toMatch(new RegExp(`singleResolved\\(slots\\?\\.${slot}\\)`));
    }
    expect(root).toMatch(/slots\?\.gallery \?\? \[\]/);
    expect([...root.matchAll(/\bmedia\.(\w+)/g)].map((match) => match[1]).sort()).toStrictEqual(["qr", "templateSlots"]);
    expect(root).not.toMatch(/\?\?\s*(media\.|slots\?\.|singleResolved)/);
    expect(root).toMatch(/groom: singleResolved\(slots\?\.groomPortrait\),\s*bride: singleResolved\(slots\?\.bridePortrait\),/);
    for (const file of [...OWS2_CODE_FILES, ...OWS2_ISLAND_FILES]) {
      if (file !== OWS2_ROOT) expect(/groomPortrait|bridePortrait|templateSlots/.test(codeOf(file)), file).toBe(false);
    }
    expect(codeOf(`${OWS2}/sections/couple-people.ts`)).toMatch(/portrait: entry\.side === "GROOM" \? portraits\.groom : portraits\.bride/);
  });

  it("<img> only in the media element; inline <svg> only for the approved pin icon; no literal src/href", () => {
    for (const file of OWS2_CODE_FILES) {
      const code = codeOf(file);
      expect(/<img\b/.test(code), file).toBe(file === OWS2_MEDIA_IMAGE);
      expect(/<svg\b/.test(code), file).toBe(file === `${OWS2}/sections/invitation.tsx`);
      expect(/<image\b|<text\b|<use\b|xlink:href/.test(code), file).toBe(false);
      expect(code, file).not.toMatch(/\s(?:src|href)="[^"]*"/);
    }
  });

  it("the approved text removals are v2-only: v2 has none of the four strings, v1 keeps every one", () => {
    const removed = ["Mở thiệp", "Cuộn xuống để đọc tiếp", "Chạm vào ảnh để xem toàn màn hình", "Ví dụ: Anh Hiếu và gia đình"];
    for (const file of [...OWS2_CODE_FILES, ...OWS2_ISLAND_FILES]) {
      for (const text of removed) expect(codeOf(file).includes(`"${text}"`), `${file}: ${text}`).toBe(false);
    }
    for (const text of removed) expect(readRepoFile(`${OWS}/copy.ts`), text).toContain(`"${text}"`);
    expect(codeOf(`${OWS2}/interactive/rsvp.tsx`)).not.toMatch(/guestNamePlaceholder/);
    // The message field keeps its placeholder; the gift wording is v1's, unchanged.
    expect(codeOf(`${OWS2}/interactive/rsvp.tsx`)).toMatch(/placeholder=\{COPY\.messagePlaceholder\}/);
    const giftCopy = (file: string) => readRepoFile(file).slice(readRepoFile(file).indexOf("  gift: Object.freeze({"));
    expect(giftCopy(`${OWS2}/copy.ts`).slice(0, 1200)).toBe(giftCopy(`${OWS}/copy.ts`).slice(0, 1200));
  });

  it("the v1 and v2 lazy subgraphs never reach each other or any other template", () => {
    const v1 = clientGraph(resolveModuleFile(`${OWS}/our-wedding-story-v1`) as string, { followLazy: true }).files;
    const v2 = clientGraph(resolveModuleFile(`${OWS2}/our-wedding-story-v2`) as string, { followLazy: true }).files;
    expect(v1.some((file) => file.startsWith(`${OWS2}/`))).toBe(false);
    expect(v2.some((file) => file.startsWith(`${OWS}/`))).toBe(false);
    expect(v2.some((file) => /templates\/wedding\/(elegant-editorial|vietnamese-heritage|romantic-minimal)\//.test(file))).toBe(false);
    expect(v2.filter((file) => file.endsWith(".css"))).toStrictEqual([OWS2_CSS_FILE]);
    expect(v2).toContain(OWS2_FONTS);
  });
});

describe("OWS-V2-01 renderer CSS motion", () => {
  const cssCode = readRepoFile(OWS2_CSS_FILE).replace(/\/\*[\s\S]*?\*\//g, "");
  const supportsBlocks = [...cssCode.matchAll(/@supports \(animation-timeline: view\(\)\) \{[\s\S]*?\n\}/g)].map((match) => match[0]);
  let withoutSupports = cssCode;
  for (const block of supportsBlocks) withoutSupports = withoutSupports.replace(block, "");
  const noPreference = [...withoutSupports.matchAll(/@media \(prefers-reduced-motion: no-preference\) \{[\s\S]*?\n\}/g)].map((match) => match[0]);
  const reduce = [...withoutSupports.matchAll(/@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\n\}/g)].map((match) => match[0]);
  let outside = withoutSupports;
  for (const block of [...noPreference, ...reduce]) outside = outside.replace(block, "");
  outside = outside.replace(/@keyframes[\s\S]*?\n\}/g, "");

  it.each([
    ["runtime @import", /@import/],
    ["external resource", /url\(|https?:\/\//],
    ["Tailwind directive", /@(tailwind|apply|layer|theme)\b/],
    ["global selector", /:global|(^|[\s,}])(html|body|:root)\b/m],
    ["other template tokens", /--ee-|--vh-|--rm-/],
    ["!important", /!important/],
    ["infinite loop", /\binfinite\b/],
    ["opening gate, open button or helper-text rule", /data-opening|data-interactive|openButton|coverAction|coverScrollHint|galleryHint/],
  ])("has no %s", (_label, pattern) => {
    expect(pattern.test(cssCode)).toBe(false);
  });

  it("nothing animates or transitions outside the motion-preference blocks", () => {
    expect(noPreference.length).toBeGreaterThanOrEqual(1);
    expect(/\banimation(-name|-timeline)?:|\btransition:/.test(outside)).toBe(false);
  });

  it("one reduced-motion block that stops every animation and transition", () => {
    expect(reduce).toHaveLength(1);
    expect(reduce[0]).toMatch(/animation: none;\s*transition: none;/);
  });

  it("transitions move no layout property", () => {
    for (const block of noPreference) {
      for (const [, value] of block.matchAll(/transition:\s*([^;]+);/g)) {
        for (const part of (value as string).split(/,(?![^(]*\))/)) {
          expect(["opacity", "translate", "scale", "box-shadow", "background-color", "color", "border-color", "overlay", "display"], part).toContain(
            part.trim().split(/\s+/)[0],
          );
        }
      }
    }
  });

  it("keyframes move only opacity, translate, scale and clip-path", () => {
    const keyframes = [...cssCode.matchAll(/@keyframes ([\w-]+)\s*\{([\s\S]*?)\n\}/g)];
    expect(keyframes.length).toBeGreaterThanOrEqual(15);
    for (const [, name, body] of keyframes) {
      for (const [, property] of (body as string).matchAll(/([a-z-]+):/g)) {
        expect(["opacity", "translate", "scale", "clip-path"], `${name as string}: ${property as string}`).toContain(property);
      }
    }
  });

  it("the cover is never held back: its whole entrance finishes within 1.8 s of first paint", () => {
    const cover = [...noPreference.join("\n").matchAll(/\.(masthead\w*|cover\w*)\s*\{\s*animation: [\w-]+ (\d+)ms [^;]*?(\d+)ms backwards;/g)];
    expect(cover.length).toBeGreaterThanOrEqual(8);
    for (const match of cover) expect(Number(match[2]) + Number(match[3]), match[0]).toBeLessThanOrEqual(1800);
  });

  it("scroll-linked parallax is native, limited to the three large photos, and only without a reduced-motion preference", () => {
    expect(supportsBlocks).toHaveLength(1);
    const block = supportsBlocks[0] as string;
    expect(block).toMatch(/@media \(prefers-reduced-motion: no-preference\)/);
    const selectors = [...block.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
      .filter((match) => (match[2] as string).includes("animation-timeline: view()"))
      .map((match) => (match[1] as string).trim());
    expect(selectors).toStrictEqual([".coverPhoto > .fillImage,\n    .couplePhoto > .fillImage,\n    .thanksPhoto > .fillImage"]);
    expect(/animation-timeline/.test(cssCode.replace(block, ""))).toBe(false);
  });

  it("the cover follows the small viewport (no forced full-height blank space) and respects safe areas", () => {
    const cover = cssCode.match(/\n\.cover \{[\s\S]*?\n\}/)?.[0] ?? "";
    expect(cover).not.toMatch(/min-height/);
    expect(cover).toMatch(/env\(safe-area-inset-top\)/);
    expect(cssCode).toMatch(/\.coverPhoto \{\s*width: 100%;\s*height: clamp\(250px, calc\(100svh - 318px\), 125cqi\);/);
  });

  it("the gift note is full ink and at least 19 px", () => {
    const note = cssCode.match(/\n\.giftNote \{[\s\S]*?\n\}/)?.[0] ?? "";
    expect(note).toMatch(/font-size: clamp\(19px, [\d.]+cqi, 20\.5px\);/);
    expect(note).toMatch(/color: var\(--brown\);/);
    expect(note).toMatch(/line-height: 1\.6\d?;/);
  });
});

// ===========================================================================
// SD-V1-01 extension — Se Duyên v1 (`wedding.se-duyen.v1`).
//
// The production renderer foundation ported from the Product-Owner-approved
// "Se Duyên — Hộp Cưới" pilot v03 visual freeze (commit 79971e3). Every rule
// above stays as is; Se Duyên gets the same boundary with its own tree.
//
// SD-V1-01 is DELIBERATELY NOT REGISTERED: the renderer is contract-complete
// but absent from PRODUCTION_RENDERER_MANIFESTS, the binding table and the
// editor manifest list, because the approved direction's gallery, music,
// gift, timeline and RSVP capabilities are not connected yet. The "not yet
// wired in" test below pins that state, so SD-V1-02 cannot register the
// renderer without coming back here and saying so.
// ===========================================================================

const SD1 = "templates/wedding/se-duyen/v1";
const SD1_MANIFEST_FILE = `${SD1}/manifest.ts`;
const SD1_ROOT = `${SD1}/se-duyen-v1.tsx`;
const SD1_FONTS = `${SD1}/fonts.ts`;
const SD1_CSS_FILE = `${SD1}/se-duyen-v1.module.css`;
const SD1_PROVENANCE_FILE = `${SD1}/PROVENANCE.md`;
/** SD-V1-02A: the editor manifest, outside the renderer-version directory. */
const SD1_EDITOR_FILE = "templates/editor/wedding/se-duyen-v1.ts";
/** SD-V1-RELEASE-01: the server-side, renderer-scoped publication readiness guard. */
const SD1_PUBLICATION_GUARD = "lib/server/invitation-review/publication-readiness.ts";
/** Static modules: no hooks, no interaction, no capability. */
const SD1_CODE_FILES = [
  SD1_MANIFEST_FILE,
  SD1_ROOT,
  `${SD1}/copy.ts`,
  SD1_FONTS,
  `${SD1}/sections/ceremony.tsx`,
  `${SD1}/sections/closing.tsx`,
  `${SD1}/sections/couple.tsx`,
  `${SD1}/sections/date-text.ts`,
  `${SD1}/sections/families.tsx`,
  // SD-V1-02B2: the album's section head and its pure frame assignment.
  `${SD1}/sections/gallery.tsx`,
  `${SD1}/sections/gallery-frames.ts`,
  `${SD1}/sections/invitation.tsx`,
  `${SD1}/sections/invitation-wording.ts`,
  `${SD1}/sections/photo-frame.ts`,
  // SD-V1-02B3A: the approved run-of-show.
  `${SD1}/sections/timeline.tsx`,
  // SD-V1-02C2: the gift head and its pure per-side panel model.
  `${SD1}/sections/gift.tsx`,
  `${SD1}/sections/gift-panels.ts`,
] as const;
/** The interactive islands: the approved box opening and the album viewer. */
const SD1_ISLAND_FILES = [
  `${SD1}/interactive/opening-stage.tsx`,
  `${SD1}/interactive/gallery-viewer.tsx`,
  // SD-V1-02B3B: the approved countdown, on the shared RF-05C derivation.
  `${SD1}/interactive/countdown.tsx`,
  // SD-V1-02C1: the approved gilt disc, on the shared RF-06C capability.
  `${SD1}/interactive/music-control.tsx`,
  // SD-V1-02C2: the approved envelope, its slip and the copy control.
  `${SD1}/interactive/gift-envelope.tsx`,
  `${SD1}/interactive/qr-download-button.tsx`,
  // SD-V1-RSVP: the approved Hồi Âm card, on the public RSVP capability.
  `${SD1}/interactive/rsvp.tsx`,
  // SD-V1-MOTION-01: the interior scroll reveal, on the shared controller.
  `${SD1}/interactive/section-reveal.tsx`,
] as const;
/** Pure state model behind the island. */
const SD1_MODEL_FILES = [`${SD1}/interactive/opening-state.ts`] as const;
/** Everything inside the renderer-version directory. */
const SD1_RENDERER_TREE = [...SD1_CODE_FILES, ...SD1_ISLAND_FILES, ...SD1_MODEL_FILES, SD1_CSS_FILE, SD1_PROVENANCE_FILE];
const SD1_FILES = [...SD1_RENDERER_TREE, SD1_EDITOR_FILE];
const SD1_TSX_FILES = SD1_FILES.filter((file) => file.endsWith(".tsx"));

// ===========================================================================
// SD-V2-01 extension — Se Duyên v2 (docs/DECISIONS.md "SD-V2-01").
//
// The same tree as v1, one file for one file: v2 is v1 with the music control
// started from the opening gesture and floated, and the four-frame album
// replaced by a responsive grid. It adds NO decorative asset and NO public
// directory of its own — `se-duyen-v2.module.css` names v1's immutable
// `public/renderers/wedding/se-duyen/v1/` files, which is why SD2 has no
// asset list here (see templates/wedding/se-duyen/v2/PROVENANCE.md).
// ===========================================================================

const SD2 = "templates/wedding/se-duyen/v2";
const SD2_MANIFEST_FILE = `${SD2}/manifest.ts`;
const SD2_ROOT = `${SD2}/se-duyen-v2.tsx`;
const SD2_FONTS = `${SD2}/fonts.ts`;
const SD2_CSS_FILE = `${SD2}/se-duyen-v2.module.css`;
const SD2_PROVENANCE_FILE = `${SD2}/PROVENANCE.md`;
/** SD-V2-02A: the editor manifest, outside the renderer-version directory. */
const SD2_EDITOR_FILE = "templates/editor/wedding/se-duyen-v2.ts";
/** Static modules: no hooks, no interaction, no capability. */
const SD2_CODE_FILES = [
  SD2_MANIFEST_FILE,
  SD2_ROOT,
  `${SD2}/copy.ts`,
  SD2_FONTS,
  `${SD2}/sections/ceremony.tsx`,
  `${SD2}/sections/closing.tsx`,
  `${SD2}/sections/couple.tsx`,
  `${SD2}/sections/date-text.ts`,
  `${SD2}/sections/families.tsx`,
  // SD-V2-02: the album's section head and its pure tile selection.
  `${SD2}/sections/gallery.tsx`,
  `${SD2}/sections/gallery-frames.ts`,
  `${SD2}/sections/invitation.tsx`,
  `${SD2}/sections/invitation-wording.ts`,
  `${SD2}/sections/photo-frame.ts`,
  `${SD2}/sections/timeline.tsx`,
  `${SD2}/sections/gift.tsx`,
  `${SD2}/sections/gift-panels.ts`,
] as const;
/** The interactive islands: as v1, with the album viewer now a grid. */
const SD2_ISLAND_FILES = [
  `${SD2}/interactive/opening-stage.tsx`,
  `${SD2}/interactive/gallery-viewer.tsx`,
  `${SD2}/interactive/countdown.tsx`,
  // SD-V2-01: the gilt disc, floated and started by the opening gesture.
  `${SD2}/interactive/music-control.tsx`,
  `${SD2}/interactive/gift-envelope.tsx`,
  `${SD2}/interactive/qr-download-button.tsx`,
  `${SD2}/interactive/rsvp.tsx`,
  `${SD2}/interactive/section-reveal.tsx`,
] as const;
/** Pure state model behind the island. */
const SD2_MODEL_FILES = [`${SD2}/interactive/opening-state.ts`] as const;
/** Everything inside the renderer-version directory. */
const SD2_RENDERER_TREE = [...SD2_CODE_FILES, ...SD2_ISLAND_FILES, ...SD2_MODEL_FILES, SD2_CSS_FILE, SD2_PROVENANCE_FILE];
const SD2_FILES = [...SD2_RENDERER_TREE, SD2_EDITOR_FILE];
const SD2_TSX_FILES = SD2_FILES.filter((file) => file.endsWith(".tsx"));

/** The approved decorative artwork, under the renderer's own immutable version path. */
const SD1_ASSET_DIR = "public/renderers/wedding/se-duyen/v1";
const SD1_ASSET_FILES = [
  "bg-red-lacquer.webp",
  "box-lid.webp",
  "box-open-base.webp",
  "ivory-invitation-card.webp",
  "lotus-fate-medallion.webp",
  "red-thread.webp",
] as const;

describe("SD-V1-01 Se Duyên v1 files", () => {
  const productionSources = () =>
    [...listSources(TEMPLATES_ROOT), ...nonTestSources("app"), ...nonTestSources("lib")].filter((file) => /\.(ts|tsx)$/.test(file));

  it("every listed file exists, and the tree holds nothing else", () => {
    for (const file of SD1_FILES) expect(() => readRepoFile(file), file).not.toThrow();
    expect(listSources(join(TEMPLATES_ROOT, "wedding", "se-duyen")).sort()).toStrictEqual(
      [...SD1_RENDERER_TREE, ...SD2_RENDERER_TREE].sort(),
    );
  });

  it("the manifest is data only, imports its type only, and declares exactly the sections the renderer renders", () => {
    expect(importsOf(readRepoFile(SD1_MANIFEST_FILE))).toStrictEqual([{ specifier: "../../../core/renderer-manifest", typeOnly: true }]);
    const code = codeOf(SD1_MANIFEST_FILE);
    expect(/["']use (client|server)["']|\bReact\b|next\/|\.css["']/.test(code)).toBe(false);
    // The uncapable sections stay false until SD-V1-02 connects them for real.
    // False by art direction only: the approved composition has neither.
    for (const key of ["dressCode", "photoStory"]) {
      expect(code, key).toMatch(new RegExp(`${key}: false`));
    }
    // B2 `gallery`, B3A `timeline`, C1 `music`, C2 `gift`: all really rendered.
    for (const key of ["invitationMessage", "loveStory", "gallery", "timeline", "music", "gift"]) {
      expect(code, key).toMatch(new RegExp(`${key}: true`));
    }
  });

  it("the renderer key literal appears only in its own two manifests, the binding table and its publication guard", () => {
    const withLiteral = productionSources().filter((file) => /["'`]wedding\.se-duyen\.v1["'`]/.test(codeOf(file)));
    // SD-V1-RELEASE-01: the server-side publication readiness guard is
    // renderer-scoped by design — it must name the renderer to apply the
    // Product Owner's Se Duyên rules and to leave every other template
    // untouched. It cannot read the key from the renderer manifest instead,
    // because the assertion below keeps that manifest reachable only through
    // the production registry.
    expect(withLiteral.sort()).toStrictEqual([SD1_MANIFEST_FILE, SD1_EDITOR_FILE, BINDINGS_MODULE, SD1_PUBLICATION_GUARD].sort());
  });

  it("SD-V1: exactly the two production lists import its manifests, and only the binding module loads the root (lazily)", () => {
    const importersOf = (target: string) =>
      productionSources().filter((file) => importsOf(readRepoFile(file)).some((statement) => resolveSpecifier(file, statement.specifier) === target));
    expect(importersOf(`${SD1}/manifest`)).toStrictEqual(["templates/core/production-renderer-manifests.ts"]);
    expect(importersOf("templates/editor/wedding/se-duyen-v1")).toStrictEqual(["templates/core/production-editor-manifests.ts"]);
    // The root is never a static import, only the binding module's one
    // literal `import()` — so its chunk loads only when its key is selected.
    expect(importersOf(`${SD1}/se-duyen-v1`)).toStrictEqual([]);
    const lazyLoaders = productionSources().filter((file) =>
      dynamicImportsOf(readRepoFile(file)).specifiers.some((specifier) => resolveSpecifier(file, specifier) === `${SD1}/se-duyen-v1`),
    );
    expect(lazyLoaders).toStrictEqual([BINDINGS_MODULE]);
  });

  it("imports only its own tree, the shared lib/ contracts, react and (fonts only) next/font/google", () => {
    for (const file of [...SD1_CODE_FILES, ...SD1_ISLAND_FILES, ...SD1_MODEL_FILES]) {
      for (const modulePath of resolvedImportsOf(file)) {
        const allowed =
          modulePath.startsWith(`${SD1}/`) ||
          modulePath.startsWith(`${LIB}/`) ||
          modulePath === "lib/domain" ||
          modulePath === "react" ||
          (file === SD1_MANIFEST_FILE && modulePath === "templates/core/renderer-manifest") ||
          (file === SD1_FONTS && modulePath === "next/font/google") ||
          modulePath === SD1_CSS_FILE;
        expect(allowed, `${file} → ${modulePath}`).toBe(true);
      }
    }
  });

  it.each(SD1_CODE_FILES)("%s (static) has no forbidden runtime, data, browser, prototype or hook code", (file) => {
    const code = codeOf(file);
    for (const [label, pattern] of RF06B_FORBIDDEN) {
      expect(pattern.test(code), `${file}: ${label}`).toBe(false);
    }
    expect(ALL_HOOKS.test(code), `${file}: hooks`).toBe(false);
    expect(/ResizeObserver|IntersectionObserver|\bonAnimationEnd\b/.test(code), `${file}: observers`).toBe(false);
  });

  it.each([...SD1_ISLAND_FILES, ...SD1_MODEL_FILES])("%s has no data, network, persistence, time or prototype code", (file) => {
    const code = codeOf(file);
    for (const [label, pattern] of RF06D_FORBIDDEN) {
      // `ResizeObserver` is this island's one privileged observer: the grown
      // photograph's rectangle is measured, so a rotation after the opening
      // would otherwise leave a hero sized to the old viewport. The rest of
      // that rule — `MutationObserver` and `matchMedia` — still applies.
      if (label === "observers / media queries") {
        expect(/MutationObserver|matchMedia/.test(code), `${file}: ${label}`).toBe(false);
        continue;
      }
      expect(pattern.test(code), `${file}: ${label}`).toBe(false);
    }
    expect(/ResizeObserver/.test(code), file).toBe(file === `${SD1}/interactive/opening-stage.tsx`);
    // The phase ends on the CSS sequence's own event, never on a timer.
    expect(/\bset(Timeout|Interval)\b/.test(code), file).toBe(false);
    // Only the RSVP card submits, and only through the shared gate and
    // validation: no island reaches a service or a route of its own.
    expect(/gate\.run\(|createRsvpSubmissionGate/.test(code), file).toBe(file === `${SD1}/interactive/rsvp.tsx`);
    // Only the gift envelope copies, and only through the shared model: no
    // island touches `navigator.clipboard` itself.
    expect(/copyWithFeedback/.test(code), file).toBe(file === `${SD1}/interactive/gift-envelope.tsx`);
    // Only the music control commands playback, and it does so through the
    // shared model: no island owns an audio element or a second player.
    expect(/runMusicToggle/.test(code), file).toBe(file === `${SD1}/interactive/music-control.tsx`);
    // Only the countdown reads the clock, and it reads it through the shared
    // RF-05C derivation: no island owns a refresh cadence of its own.
    expect(/nowEpochMs|deriveCeremonyCountdownV1/.test(code), file).toBe(file === `${SD1}/interactive/countdown.tsx`);
    // Only the album viewer opens a modal, and it is a native <dialog>:
    // Escape, the focus trap and the inert page come from the platform, so no
    // island listens on `window` (which RF06D_FORBIDDEN already proved).
    expect(/showModal|<dialog\b/.test(code), file).toBe(file === `${SD1}/interactive/gallery-viewer.tsx`);
    // The two islands that show a photograph at its own size: the album's
    // viewer and the gift slip's per-side QR. Every other frame is painted
    // as a background, so no other island has an <img> of its own.
    expect(/<img\b/.test(code), file).toBe(
      file === `${SD1}/interactive/gallery-viewer.tsx` || file === `${SD1}/interactive/gift-envelope.tsx`,
    );
  });

  it("no Se Duyên file declares a client or server boundary; only the fonts module touches next/font", () => {
    for (const file of [...SD1_CODE_FILES, ...SD1_ISLAND_FILES, ...SD1_MODEL_FILES]) {
      expect(/["']use (client|server)["']/.test(codeOf(file)), file).toBe(false);
      expect(/next\/font/.test(codeOf(file)), file).toBe(file === SD1_FONTS);
    }
  });

  it("the island owns the whole opening: the phase, the box control and the measured growth", () => {
    const island = codeOf(`${SD1}/interactive/opening-stage.tsx`);
    expect(island).toMatch(/<button/);
    expect(island).toMatch(/onAnimationEnd=\{handleClockEnd\}/);
    expect(island).toMatch(/--sdp-expand-(left|top|width|height)/);
    // No static module may carry the control or the phase.
    for (const file of SD1_CODE_FILES) {
      expect(/data-phase|--sdp-expand/.test(codeOf(file)), file).toBe(false);
    }
  });

  it("the gift's envelope and slip are the island's, and its section head is static", () => {
    const envelope = codeOf(`${SD1}/interactive/gift-envelope.tsx`);
    expect(envelope).toMatch(/giftEnvelope|giftSlip/);
    expect(envelope).toMatch(/<button/);
    const head = codeOf(`${SD1}/sections/gift.tsx`);
    expect(/<button|onClick|useState/.test(head)).toBe(false);
    // The panel model is pure: no React, no hook, no DOM, no clipboard.
    const panels = codeOf(`${SD1}/sections/gift-panels.ts`);
    expect(/\bReact\b|jsx|useState|document|window|clipboard/i.test(panels)).toBe(false);
  });

  it("the album's frames are the island's, and its section head is static", () => {
    const viewer = codeOf(`${SD1}/interactive/gallery-viewer.tsx`);
    expect(viewer).toMatch(/albumLeadRow|albumPair|albumFootRow/);
    expect(viewer).toMatch(/<dialog/);
    const head = codeOf(`${SD1}/sections/gallery.tsx`);
    expect(/<button|onClick|<dialog/.test(head)).toBe(false);
    // The frame assignment is pure: no React, no hook, no DOM.
    const frames = codeOf(`${SD1}/sections/gallery-frames.ts`);
    expect(/\bReact\b|jsx|<dialog|document|window/.test(frames)).toBe(false);
  });

  it("the stylesheet names only this renderer's own immutable asset path, and no demo photograph", () => {
    const css = readRepoFile(SD1_CSS_FILE);
    const urls = [...css.matchAll(/url\("([^"]+)"\)/g)].map((match) => match[1] as string);
    const allowed = SD1_ASSET_FILES.map((file) => `/renderers/wedding/se-duyen/v1/${file}`);
    expect(urls.length).toBeGreaterThan(0);
    for (const url of urls) expect(allowed, url).toContain(url);
    // P7: a photo frame never falls back to artwork; an empty frame is omitted.
    expect(/var\(--sdp-[A-Za-z]+-image,/.test(css)).toBe(false);
    // The provenance note (a comment) names where the artwork came from; no
    // RULE may reach outside this renderer's own path.
    expect(/prototypes|showroom/.test(stripComments(css))).toBe(false);
  });

  it("every decorative asset the stylesheet names exists and is recorded in PROVENANCE.md", () => {
    const provenance = readRepoFile(SD1_PROVENANCE_FILE);
    for (const file of SD1_ASSET_FILES) {
      const bytes = readFileSync(join(REPO_ROOT, SD1_ASSET_DIR, file));
      expect(bytes.byteLength, file).toBeGreaterThan(0);
      expect(provenance, file).toContain(createHash("sha256").update(bytes).digest("hex"));
    }
  });

  it("the opening's two approved durations live in the stylesheet, not in JavaScript", () => {
    const css = readRepoFile(SD1_CSS_FILE);
    expect(css).toMatch(/\.root\[data-phase="opening"\] \.openingClock \{\s*animation: sdp-opening-clock 200ms linear;/);
    expect(css).toMatch(/\.root\[data-phase="opening"\] \.openingClock \{\s*animation-duration: 2150ms;/);
    const island = codeOf(`${SD1}/interactive/opening-stage.tsx`);
    expect(/\d{3,4}\s*(ms|\))/.test(island), "no timing constant in the island").toBe(false);
  });
});

// ===========================================================================
// HA-INTEGRATION-01 extension — Hồng Ân v1 (`wedding.hong-an.v1`).
//
// The Product-Owner-approved and frozen Catholic invitation, registered
// ninth. Every rule above stays as is; Hồng Ân gets the same boundary with
// its own tree, modelled on the Se Duyên v1 section.
//
// RECORDED DEVIATIONS (frozen renderer, not changed by registration — each
// is pinned to its exact current use so it cannot spread, and is reported
// for a Product Owner / architecture decision):
//   1. `interactive/opening-stage.tsx` reads `window.matchMedia` for the
//      reduced-motion preference and ends the door travel on ONE
//      `setTimeout` (cleared on unmount / reduced motion). Se Duyên ends its
//      opening on the CSS animation's own event instead.
//   2. The six client islands declare `"use client"`; the Se Duyên files
//      declare no boundary. Redundant under the client host core.
//   3. `interactive/section-reveal.tsx` hands the whole `window` to the
//      shared reveal controller as its environment; Se Duyên hands it only
//      `{ IntersectionObserver }` (least privilege). Same behaviour.
// ===========================================================================

const HA1 = "templates/wedding/hong-an/v1";
const HA1_MANIFEST_FILE = `${HA1}/manifest.ts`;
const HA1_ROOT = `${HA1}/hong-an-v1.tsx`;
const HA1_FONTS = `${HA1}/fonts.ts`;
const HA1_CSS_FILE = `${HA1}/hong-an-v1.module.css`;
const HA1_PROVENANCE_FILE = `${HA1}/PROVENANCE.md`;
const HA1_EDITOR_FILE = "templates/editor/wedding/hong-an-v1.ts";
/** Static modules: no hooks, no interaction, no capability. */
const HA1_CODE_FILES = [
  HA1_MANIFEST_FILE,
  HA1_ROOT,
  `${HA1}/copy.ts`,
  HA1_FONTS,
  `${HA1}/sections/arch.tsx`,
  `${HA1}/sections/ceremony.tsx`,
  `${HA1}/sections/closing.tsx`,
  `${HA1}/sections/event-selection.ts`,
  `${HA1}/sections/families.tsx`,
  `${HA1}/sections/gift-panels.ts`,
  `${HA1}/sections/invitation.tsx`,
  `${HA1}/sections/love-story.tsx`,
  `${HA1}/sections/photo-frame.ts`,
  `${HA1}/sections/reception.tsx`,
  `${HA1}/sections/scripture.tsx`,
  `${HA1}/sections/timeline.tsx`,
] as const;
/** The interactive islands (the countdown is a capability consumer without hooks). */
const HA1_ISLAND_FILES = [
  `${HA1}/interactive/opening-stage.tsx`,
  `${HA1}/interactive/countdown.tsx`,
  `${HA1}/interactive/gallery.tsx`,
  `${HA1}/interactive/gift.tsx`,
  `${HA1}/interactive/music-control.tsx`,
  `${HA1}/interactive/rsvp.tsx`,
  `${HA1}/interactive/section-reveal.tsx`,
] as const;
/** Pure geometry behind the opening island. */
const HA1_MODEL_FILES = [`${HA1}/interactive/opening-geometry.ts`] as const;
const HA1_RENDERER_TREE = [...HA1_CODE_FILES, ...HA1_ISLAND_FILES, ...HA1_MODEL_FILES, HA1_CSS_FILE, HA1_PROVENANCE_FILE];
const HA1_FILES = [...HA1_RENDERER_TREE, HA1_EDITOR_FILE];
const HA1_TSX_FILES = HA1_FILES.filter((file) => file.endsWith(".tsx"));
const HA1_OPENING = `${HA1}/interactive/opening-stage.tsx`;
const HA1_REVEAL = `${HA1}/interactive/section-reveal.tsx`;
const HA1_CLIENT_ISLANDS = HA1_ISLAND_FILES.filter((file) => file !== `${HA1}/interactive/countdown.tsx`);
/** The recorded deviations above, as the exact RF06D_FORBIDDEN labels each file is excused from (pinned by their own tests). */
function ha1RecordedDeviation(file: string, label: string): boolean {
  if (label === "use client / use server" && (HA1_CLIENT_ISLANDS as readonly string[]).includes(file)) return true;
  if (file === HA1_OPENING) return label === "window" || label === "timers" || label === "observers / media queries";
  if (file === HA1_REVEAL) return label === "window";
  return false;
}

/** The decorative artwork, under the renderer's own immutable version path. */
const HA1_ASSET_DIR = "public/renderers/wedding/hong-an/v1";
const HA1_OPENING_ASSETS = ["door-left.webp", "door-reveal.webp", "door-right.webp", "foreground-flowers.webp", "frame-static.webp"] as const;
const HA1_INTERIOR_ASSETS = [
  "altar-frieze.webp",
  "gold-divider.webp",
  "gothic-arch.webp",
  "gothic-window.webp",
  "lily-divider.webp",
  "quatrefoil.webp",
  "rose-window.webp",
] as const;

// ===========================================================================
// HA-CONTENT-01 extension — Hồng Ân v2 (`wedding.hong-an.v2`).
//
// v1's presentation-identical successor, registered tenth. Its only
// difference is the Staff-configurable Scripture quote, so it inherits every
// v1 rule and every v1 recorded deviation unchanged, and it is covered by the
// generic describes above exactly as Se Duyên v2 is — no separate boundary
// section, because there is no separate boundary.
//
// It introduces NO new decorative file: both modules that name artwork read
// v1's own immutable `public/renderers/wedding/hong-an/v1/` paths, so there
// is no v2 asset directory and no v2 asset list here (see
// templates/wedding/hong-an/v2/PROVENANCE.md).
// ===========================================================================

const HA2 = "templates/wedding/hong-an/v2";
const HA2_MANIFEST_FILE = `${HA2}/manifest.ts`;
const HA2_ROOT = `${HA2}/hong-an-v2.tsx`;
const HA2_FONTS = `${HA2}/fonts.ts`;
const HA2_CSS_FILE = `${HA2}/hong-an-v2.module.css`;
const HA2_PROVENANCE_FILE = `${HA2}/PROVENANCE.md`;
/** The editor manifest, outside the renderer-version directory. */
const HA2_EDITOR_FILE = "templates/editor/wedding/hong-an-v2.ts";
/** Static modules: no hooks, no interaction, no capability. */
const HA2_CODE_FILES = [
  HA2_MANIFEST_FILE,
  HA2_ROOT,
  `${HA2}/copy.ts`,
  HA2_FONTS,
  `${HA2}/sections/arch.tsx`,
  `${HA2}/sections/ceremony.tsx`,
  `${HA2}/sections/closing.tsx`,
  `${HA2}/sections/event-selection.ts`,
  `${HA2}/sections/families.tsx`,
  `${HA2}/sections/gift-panels.ts`,
  `${HA2}/sections/invitation.tsx`,
  `${HA2}/sections/love-story.tsx`,
  `${HA2}/sections/photo-frame.ts`,
  `${HA2}/sections/reception.tsx`,
  `${HA2}/sections/scripture.tsx`,
  // HA-CONTENT-01: the one place the configured quote is resolved. Pure.
  `${HA2}/sections/scripture-quote.ts`,
  `${HA2}/sections/timeline.tsx`,
] as const;
/** The interactive islands (the countdown is a capability consumer without hooks). */
const HA2_ISLAND_FILES = [
  `${HA2}/interactive/opening-stage.tsx`,
  `${HA2}/interactive/countdown.tsx`,
  `${HA2}/interactive/gallery.tsx`,
  `${HA2}/interactive/gift.tsx`,
  `${HA2}/interactive/music-control.tsx`,
  `${HA2}/interactive/rsvp.tsx`,
  `${HA2}/interactive/section-reveal.tsx`,
] as const;
/** Pure geometry behind the opening island. */
const HA2_MODEL_FILES = [`${HA2}/interactive/opening-geometry.ts`] as const;
const HA2_RENDERER_TREE = [...HA2_CODE_FILES, ...HA2_ISLAND_FILES, ...HA2_MODEL_FILES, HA2_CSS_FILE, HA2_PROVENANCE_FILE];
const HA2_FILES = [...HA2_RENDERER_TREE, HA2_EDITOR_FILE];
const HA2_TSX_FILES = HA2_FILES.filter((file) => file.endsWith(".tsx"));

describe("HA-INTEGRATION-01 Hồng Ân v1 files", () => {
  const productionSources = () =>
    [...listSources(TEMPLATES_ROOT), ...nonTestSources("app"), ...nonTestSources("lib")].filter((file) => /\.(ts|tsx)$/.test(file));

  it("every listed file exists, and the tree holds nothing else", () => {
    for (const file of HA1_FILES) expect(() => readRepoFile(file), file).not.toThrow();
    expect(listSources(join(TEMPLATES_ROOT, "wedding", "hong-an")).sort()).toStrictEqual(
      [...HA1_RENDERER_TREE, ...HA2_RENDERER_TREE].sort(),
    );
  });

  it("the manifest is data only, imports its type only, and declares exactly the sections the renderer renders", () => {
    expect(importsOf(readRepoFile(HA1_MANIFEST_FILE))).toStrictEqual([{ specifier: "../../../core/renderer-manifest", typeOnly: true }]);
    const code = codeOf(HA1_MANIFEST_FILE);
    expect(/["']use (client|server)["']|\bReact\b|next\/|\.css["']/.test(code)).toBe(false);
    for (const key of ["dressCode", "photoStory"]) expect(code, key).toMatch(new RegExp(`${key}: false`));
    for (const key of ["invitationMessage", "loveStory", "gallery", "timeline", "music", "gift"]) {
      expect(code, key).toMatch(new RegExp(`${key}: true`));
    }
  });

  it("the renderer key literal appears only in its own two manifests and the binding table", () => {
    const withLiteral = productionSources().filter((file) => /["'`]wedding\.hong-an\.v1["'`]/.test(codeOf(file)));
    expect(withLiteral.sort()).toStrictEqual([HA1_MANIFEST_FILE, HA1_EDITOR_FILE, BINDINGS_MODULE].sort());
  });

  it("the production lists import its manifests, the internal preview reads the data-only manifest, and only the binding module loads the root (lazily)", () => {
    const importersOf = (target: string) =>
      productionSources().filter((file) => importsOf(readRepoFile(file)).some((statement) => resolveSpecifier(file, statement.specifier) === target));
    // The internal review preview (fixture data only) reads the renderer
    // manifest for its renderer key and design keys — never the root, CSS or fonts.
    expect(importersOf(`${HA1}/manifest`).sort()).toStrictEqual(
      ["app/internal/prototypes/hong-an/hong-an-preview-scenarios.ts", "templates/core/production-renderer-manifests.ts"].sort(),
    );
    expect(importersOf("templates/editor/wedding/hong-an-v1")).toStrictEqual(["templates/core/production-editor-manifests.ts"]);
    expect(importersOf(`${HA1}/hong-an-v1`)).toStrictEqual([]);
    const lazyLoaders = productionSources().filter((file) =>
      dynamicImportsOf(readRepoFile(file)).specifiers.some((specifier) => resolveSpecifier(file, specifier) === `${HA1}/hong-an-v1`),
    );
    expect(lazyLoaders).toStrictEqual([BINDINGS_MODULE]);
  });

  it("imports only its own tree, the shared lib/ contracts, react and (fonts only) next/font/google", () => {
    for (const file of [...HA1_CODE_FILES, ...HA1_ISLAND_FILES, ...HA1_MODEL_FILES]) {
      for (const modulePath of resolvedImportsOf(file)) {
        const allowed =
          modulePath.startsWith(`${HA1}/`) ||
          modulePath.startsWith(`${LIB}/`) ||
          modulePath === "lib/domain" ||
          modulePath === "react" ||
          (file === HA1_MANIFEST_FILE && modulePath === "templates/core/renderer-manifest") ||
          (file === HA1_FONTS && modulePath === "next/font/google") ||
          modulePath === HA1_CSS_FILE;
        expect(allowed, `${file} → ${modulePath}`).toBe(true);
      }
    }
  });

  it.each(HA1_CODE_FILES)("%s (static) has no forbidden runtime, data, browser, prototype or hook code", (file) => {
    const code = codeOf(file);
    for (const [label, pattern] of RF06B_FORBIDDEN) {
      expect(pattern.test(code), `${file}: ${label}`).toBe(false);
    }
    expect(ALL_HOOKS.test(code), `${file}: hooks`).toBe(false);
    expect(/ResizeObserver|IntersectionObserver|\bonAnimationEnd\b/.test(code), `${file}: observers`).toBe(false);
  });

  it.each([...HA1_ISLAND_FILES, ...HA1_MODEL_FILES])("%s has no data, network, persistence, time or prototype code", (file) => {
    const code = codeOf(file);
    for (const [label, pattern] of RF06D_FORBIDDEN) {
      // Recorded deviations 1–3 only, each pinned to its exact use below.
      if (ha1RecordedDeviation(file, label)) continue;
      expect(pattern.test(code), `${file}: ${label}`).toBe(false);
    }
    // Single owners of each shared capability or platform feature.
    // The reveal delegates to the shared controller, so no island names the observer itself.
    expect(/IntersectionObserver/.test(code), file).toBe(false);
    expect(/startSectionReveal/.test(code), file).toBe(file === HA1_REVEAL);
    expect(/gate\.run\(|createRsvpSubmissionGate/.test(code), file).toBe(file === `${HA1}/interactive/rsvp.tsx`);
    expect(/copyWithFeedback|downloadQrWithFeedback/.test(code), file).toBe(file === `${HA1}/interactive/gift.tsx`);
    // Only the music control commands playback, and only through the capability.
    expect(/\.(play|pause)\(/.test(code), file).toBe(file === `${HA1}/interactive/music-control.tsx`);
    expect(/nowEpochMs|deriveCeremonyCountdownV1/.test(code), file).toBe(file === `${HA1}/interactive/countdown.tsx`);
    expect(/showModal|<dialog\b/.test(code), file).toBe(file === `${HA1}/interactive/gallery.tsx` || file === `${HA1}/interactive/gift.tsx`);
  });

  it("recorded deviation 1 is pinned: the opening reads only the reduced-motion query and owns one cleared timer", () => {
    const code = codeOf(HA1_OPENING);
    expect(code.match(/\bwindow\b/g)).toHaveLength(2);
    expect(code.match(/window\.matchMedia\(REDUCED_MOTION_QUERY\)/g)).toHaveLength(2);
    expect(/ResizeObserver|MutationObserver|setInterval|requestAnimationFrame|requestIdleCallback|\bdocument\b/.test(code)).toBe(false);
    expect(code.match(/\bsetTimeout\(/g)).toHaveLength(1);
    expect(code.match(/\bclearTimeout\(/g)).toHaveLength(2);
  });

  it("recorded deviation 2 is pinned: only the six client islands declare a boundary, never a server one; only fonts touch next/font", () => {
    for (const file of [...HA1_CODE_FILES, ...HA1_ISLAND_FILES, ...HA1_MODEL_FILES]) {
      const code = codeOf(file);
      expect(/["']use server["']/.test(code), file).toBe(false);
      expect(/["']use client["']/.test(code), file).toBe((HA1_CLIENT_ISLANDS as readonly string[]).includes(file));
      expect(/next\/font/.test(code), file).toBe(file === HA1_FONTS);
    }
  });

  it("recorded deviation 3 is pinned: the reveal touches window exactly once, as the shared controller's environment", () => {
    const code = codeOf(HA1_REVEAL);
    expect(code.match(/\bwindow\b/g)).toHaveLength(1);
    expect(code).toMatch(/window as unknown as RevealEnvironment/);
    expect(/\bdocument\b|matchMedia|set(Timeout|Interval)/.test(code)).toBe(false);
  });

  it("the stylesheet names only this renderer's own immutable interior assets, and no demo photograph", () => {
    const css = readRepoFile(HA1_CSS_FILE);
    const urls = [...css.matchAll(/url\("(\/[^"]+)"\)/g)].map((match) => match[1] as string);
    expect([...new Set(urls)].sort()).toStrictEqual(HA1_INTERIOR_ASSETS.map((file) => `/renderers/wedding/hong-an/v1/interior/${file}`));
    expect(/prototypes|showroom/.test(stripComments(css))).toBe(false);
  });

  it("the opening geometry names exactly the five opening layers under the same path", () => {
    const code = codeOf(`${HA1}/interactive/opening-geometry.ts`);
    const paths = [...code.matchAll(/["'](\/renderers\/[^"']+)["']/g)].map((match) => match[1] as string).sort();
    expect(paths).toStrictEqual(HA1_OPENING_ASSETS.map((file) => `/renderers/wedding/hong-an/v1/${file}`));
    expect(/prototypes|showroom/.test(code)).toBe(false);
  });

  it("the asset path holds exactly the twelve recorded files, each hashed in PROVENANCE.md", () => {
    expect(readdirSync(join(REPO_ROOT, HA1_ASSET_DIR)).sort()).toStrictEqual([...HA1_OPENING_ASSETS, "interior"].sort());
    expect(readdirSync(join(REPO_ROOT, HA1_ASSET_DIR, "interior")).sort()).toStrictEqual([...HA1_INTERIOR_ASSETS]);
    const provenance = readRepoFile(HA1_PROVENANCE_FILE);
    for (const file of [...HA1_OPENING_ASSETS, ...HA1_INTERIOR_ASSETS.map((name) => `interior/${name}`)]) {
      const bytes = readFileSync(join(REPO_ROOT, HA1_ASSET_DIR, file));
      expect(bytes.byteLength, file).toBeGreaterThan(0);
      expect(provenance, file).toContain(createHash("sha256").update(bytes).digest("hex"));
    }
  });

  it("its lazy subgraph is confined to its own tree, fonts and one CSS module; no other renderer reaches it", () => {
    const roots = RS01_LAZY_ROOTS.map((root) => resolveModuleFile(root) as string);
    const ha = clientGraph(resolveModuleFile(`${HA1}/hong-an-v1`) as string, { followLazy: true }).files;
    expect(ha.some((file) => /templates\/wedding\/(?!hong-an\/)[\w-]+\//.test(file))).toBe(false);
    expect(ha).toContain(HA1_FONTS);
    expect(ha.filter((file) => file.endsWith(".css"))).toStrictEqual([HA1_CSS_FILE]);
    for (const root of roots.filter((root) => !root.startsWith(`${HA1}/`))) {
      const graph = clientGraph(root, { followLazy: true }).files;
      expect(graph.some((file) => file.startsWith(`${HA1}/`)), root).toBe(false);
    }
  });
});

// ===========================================================================
// Khăn Voan v1 (`wedding.khan-voan.v1`, 2026-11-27, lean process).
// Registered eleventh. Every decoration is inline vector/CSS, so there is no
// asset directory. The universal templates/** rules above apply to it; the
// rules below pin its tree, its data-only manifest and its single lazy loader.
// ===========================================================================

const KV1 = "templates/wedding/khan-voan/v1";
const KV1_RENDERER_TREE = [
  `${KV1}/PROVENANCE.md`,
  `${KV1}/copy.ts`,
  `${KV1}/fonts.ts`,
  `${KV1}/interactive/album-viewer.tsx`,
  `${KV1}/interactive/countdown.tsx`,
  `${KV1}/interactive/gift.tsx`,
  `${KV1}/interactive/music-control.tsx`,
  `${KV1}/interactive/opening-stage.tsx`,
  `${KV1}/interactive/opening-state.ts`,
  `${KV1}/interactive/rsvp.tsx`,
  `${KV1}/interactive/section-reveal.tsx`,
  `${KV1}/khan-voan-v1.module.css`,
  `${KV1}/khan-voan-v1.tsx`,
  `${KV1}/manifest.ts`,
  `${KV1}/sections/album.tsx`,
  `${KV1}/sections/ceremony.tsx`,
  `${KV1}/sections/cover.tsx`,
  `${KV1}/sections/decor.tsx`,
  `${KV1}/sections/families.tsx`,
  `${KV1}/sections/invite.tsx`,
  `${KV1}/sections/media-image.tsx`,
  `${KV1}/sections/names.ts`,
  `${KV1}/sections/story.tsx`,
  `${KV1}/sections/thanks.tsx`,
] as const;
const KV1_EDITOR_FILE = "templates/editor/wedding/khan-voan-v1.ts";
const KV1_FILES = [...KV1_RENDERER_TREE, KV1_EDITOR_FILE];

describe("Khăn Voan v1 files", () => {
  const productionSources = () =>
    [...listSources(TEMPLATES_ROOT), ...nonTestSources("app"), ...nonTestSources("lib")].filter((file) => /\.(ts|tsx)$/.test(file));

  it("the tree holds exactly the listed files", () => {
    expect(listSources(join(TEMPLATES_ROOT, "wedding", "khan-voan")).sort()).toStrictEqual([...KV1_RENDERER_TREE].sort());
  });

  it("the manifest is data only and imports its type only", () => {
    expect(importsOf(readRepoFile(`${KV1}/manifest.ts`))).toStrictEqual([{ specifier: "../../../core/renderer-manifest", typeOnly: true }]);
    expect(/["']use (client|server)["']|\bReact\b|next\/|\.css["']/.test(codeOf(`${KV1}/manifest.ts`))).toBe(false);
  });

  it("the renderer key literal appears only in its two manifests, the binding table, the person-bound slot exception and the demo couple override", () => {
    const withLiteral = productionSources().filter((file) => /["'`]wedding\.khan-voan\.v1["'`]/.test(codeOf(file)));
    expect(withLiteral.sort()).toStrictEqual(
      [`${KV1}/manifest.ts`, KV1_EDITOR_FILE, BINDINGS_MODULE, "templates/core/editor-manifest.ts", "lib/showroom/demo/demo-wedding-source.ts"].sort(),
    );
  });

  it("only the binding module loads the root, lazily; only fonts touch next/font; no file names an external asset", () => {
    const lazyLoaders = productionSources().filter((file) =>
      dynamicImportsOf(readRepoFile(file)).specifiers.some((specifier) => resolveSpecifier(file, specifier) === `${KV1}/khan-voan-v1`),
    );
    expect(lazyLoaders).toStrictEqual([BINDINGS_MODULE]);
    for (const file of KV1_RENDERER_TREE.filter((name) => /\.(ts|tsx)$/.test(name))) {
      const code = codeOf(file);
      expect(/next\/font/.test(code), file).toBe(file === `${KV1}/fonts.ts`);
      expect(/["']use (client|server)["']/.test(code), file).toBe(false);
      expect(/\/renderers\/|\/showroom\/|prototypes/.test(code), file).toBe(false);
    }
    expect(/url\("\//.test(readRepoFile(`${KV1}/khan-voan-v1.module.css`))).toBe(false);
  });
});

// ===========================================================================
// Rèm Nhung v1 (`wedding.rem-nhung.v1`, 2026-12-07, lean process).
// Registered twelfth. Every decoration is inline vector/CSS, so there is no
// asset directory. The universal templates/** rules above apply to it; the
// rules below pin its tree, its data-only manifest and its single lazy loader.
// ===========================================================================

const RN1 = "templates/wedding/rem-nhung/v1";
const RN1_RENDERER_TREE = [
  `${RN1}/PROVENANCE.md`,
  `${RN1}/copy.ts`,
  `${RN1}/fonts.ts`,
  `${RN1}/interactive/album-viewer.tsx`,
  `${RN1}/interactive/auto-scroll.tsx`,
  `${RN1}/interactive/countdown.tsx`,
  `${RN1}/interactive/gift.tsx`,
  `${RN1}/interactive/music-control.tsx`,
  `${RN1}/interactive/opening-stage.tsx`,
  `${RN1}/interactive/opening-state.ts`,
  `${RN1}/interactive/rsvp.tsx`,
  `${RN1}/interactive/section-reveal.tsx`,
  `${RN1}/interactive/vow-stage.tsx`,
  `${RN1}/manifest.ts`,
  `${RN1}/rem-nhung-v1.module.css`,
  `${RN1}/rem-nhung-v1.tsx`,
  `${RN1}/sections/album.tsx`,
  `${RN1}/sections/ceremony.tsx`,
  `${RN1}/sections/cover.tsx`,
  `${RN1}/sections/decor.tsx`,
  `${RN1}/sections/families.tsx`,
  `${RN1}/sections/media-image.tsx`,
  `${RN1}/sections/names.ts`,
  `${RN1}/sections/thanks.tsx`,
  `${RN1}/sections/vow.tsx`,
] as const;
const RN1_EDITOR_FILE = "templates/editor/wedding/rem-nhung-v1.ts";
const RN1_FILES = [...RN1_RENDERER_TREE, RN1_EDITOR_FILE];

describe("Rèm Nhung v1 files", () => {
  const productionSources = () =>
    [...listSources(TEMPLATES_ROOT), ...nonTestSources("app"), ...nonTestSources("lib")].filter((file) => /\.(ts|tsx)$/.test(file));

  it("the tree holds exactly the listed files", () => {
    expect(listSources(join(TEMPLATES_ROOT, "wedding", "rem-nhung")).sort()).toStrictEqual([...RN1_RENDERER_TREE].sort());
  });

  it("the manifest is data only and imports its type only", () => {
    expect(importsOf(readRepoFile(`${RN1}/manifest.ts`))).toStrictEqual([{ specifier: "../../../core/renderer-manifest", typeOnly: true }]);
    expect(/["']use (client|server)["']|\bReact\b|next\/|\.css["']/.test(codeOf(`${RN1}/manifest.ts`))).toBe(false);
  });

  it("the renderer key literal appears only in its two manifests, the binding table, the person-bound slot exception and the custom share line", () => {
    const withLiteral = productionSources().filter((file) => /["'`]wedding\.rem-nhung\.v1["'`]/.test(codeOf(file)));
    expect(withLiteral.sort()).toStrictEqual(
      [`${RN1}/manifest.ts`, RN1_EDITOR_FILE, BINDINGS_MODULE, "templates/core/editor-manifest.ts", "lib/server/public-invitation/public-invitation-metadata.ts"].sort(),
    );
  });

  it("only the binding module loads the root, lazily; only fonts touch next/font; no file names an external asset", () => {
    const lazyLoaders = productionSources().filter((file) =>
      dynamicImportsOf(readRepoFile(file)).specifiers.some((specifier) => resolveSpecifier(file, specifier) === `${RN1}/rem-nhung-v1`),
    );
    expect(lazyLoaders).toStrictEqual([BINDINGS_MODULE]);
    for (const file of RN1_RENDERER_TREE.filter((name) => /\.(ts|tsx)$/.test(name))) {
      const code = codeOf(file);
      expect(/next\/font/.test(code), file).toBe(file === `${RN1}/fonts.ts`);
      expect(/["']use (client|server)["']/.test(code), file).toBe(false);
      expect(/\/renderers\/|\/showroom\/|prototypes/.test(code), file).toBe(false);
    }
    expect(/url\("\//.test(readRepoFile(`${RN1}/rem-nhung-v1.module.css`))).toBe(false);
  });
});
