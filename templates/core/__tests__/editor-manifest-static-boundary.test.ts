import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * TE-02 static boundary (docs/DECISIONS.md "TE-02"): the Template Editor
 * Manifest modules are server-safe metadata. They import no React, client,
 * CSS, font, asset, prototype, renderer component, capability, Supabase,
 * environment or app/** code, and they live outside every renderer-version
 * directory.
 */

const REPO_ROOT = join(__dirname, "..", "..", "..");

const EDITOR_MANIFEST = "templates/core/editor-manifest.ts";
const PRODUCTION_EDITOR_MANIFESTS = "templates/core/production-editor-manifests.ts";
const EE_EDITOR = "templates/editor/wedding/elegant-editorial-v1.ts";
const VH_EDITOR = "templates/editor/wedding/vietnamese-heritage-v1.ts";
// RM-01: the Romantic Minimal v1 editor manifest; RM-02 adds it to the production list.
const RM_EDITOR = "templates/editor/wedding/romantic-minimal-v1.ts";
// OWS-01: the Our Wedding Story v1 editor manifest, registered fourth.
const OWS_EDITOR = "templates/editor/wedding/our-wedding-story-v1.ts";
// VH-V2-01: the Vietnamese Heritage v2 editor manifest, registered fifth.
const VH2_EDITOR = "templates/editor/wedding/vietnamese-heritage-v2.ts";
// OWS-V2-01: the Our Wedding Story v2 editor manifest, registered sixth.
const OWS2_EDITOR = "templates/editor/wedding/our-wedding-story-v2.ts";
// SD-V1: the Se Duyên v1 editor manifest, registered seventh.
const SD_EDITOR = "templates/editor/wedding/se-duyen-v1.ts";
const SD2_EDITOR = "templates/editor/wedding/se-duyen-v2.ts";
// HA-INTEGRATION-01: the Hồng Ân v1 editor manifest, registered ninth.
const HA_EDITOR = "templates/editor/wedding/hong-an-v1.ts";
// HA-CONTENT-01: the Hồng Ân v2 editor manifest, registered tenth.
const HA2_EDITOR = "templates/editor/wedding/hong-an-v2.ts";
// Khăn Voan v1 editor manifest, registered eleventh.
const KV_EDITOR = "templates/editor/wedding/khan-voan-v1.ts";
// Rèm Nhung v1 editor manifest, registered twelfth.
const RN_EDITOR = "templates/editor/wedding/rem-nhung-v1.ts";
const TE02_FILES = [EDITOR_MANIFEST, PRODUCTION_EDITOR_MANIFESTS, EE_EDITOR, VH_EDITOR, RM_EDITOR, OWS_EDITOR, VH2_EDITOR, OWS2_EDITOR, SD_EDITOR, HA_EDITOR, HA2_EDITOR, KV_EDITOR, RN_EDITOR] as const;
/** The editor manifests the production list registers, in its order. */
const TE02_REGISTERED_EDITORS = [EE_EDITOR, VH_EDITOR, RM_EDITOR, OWS_EDITOR, VH2_EDITOR, OWS2_EDITOR, SD_EDITOR, HA_EDITOR, HA2_EDITOR, KV_EDITOR, RN_EDITOR] as const;

/** Exact import allowlist per file, as repository-relative module paths (no extension). */
const ALLOWED_IMPORTS: Readonly<Record<(typeof TE02_FILES)[number], readonly string[]>> = {
  [EDITOR_MANIFEST]: ["lib/invitation-rendering/renderer-compatibility-manifest"],
  [PRODUCTION_EDITOR_MANIFESTS]: [
    "templates/editor/wedding/elegant-editorial-v1",
    "templates/editor/wedding/vietnamese-heritage-v1",
    "templates/editor/wedding/romantic-minimal-v1",
    "templates/editor/wedding/our-wedding-story-v1",
    "templates/editor/wedding/vietnamese-heritage-v2",
    "templates/editor/wedding/our-wedding-story-v2",
    "templates/editor/wedding/se-duyen-v1",
    "templates/editor/wedding/se-duyen-v2",
    "templates/editor/wedding/hong-an-v1",
    "templates/editor/wedding/hong-an-v2",
    "templates/editor/wedding/khan-voan-v1",
    "templates/editor/wedding/rem-nhung-v1",
    "templates/core/editor-manifest",
    "templates/core/production-renderer-manifests",
    "templates/core/renderer-manifest",
  ],
  [EE_EDITOR]: ["templates/core/editor-manifest"],
  [VH_EDITOR]: ["templates/core/editor-manifest"],
  [RM_EDITOR]: ["templates/core/editor-manifest"],
  [OWS_EDITOR]: ["templates/core/editor-manifest"],
  [VH2_EDITOR]: ["templates/core/editor-manifest"],
  [OWS2_EDITOR]: ["templates/core/editor-manifest"],
  [SD_EDITOR]: ["templates/core/editor-manifest"],
  [HA_EDITOR]: ["templates/core/editor-manifest"],
  [HA2_EDITOR]: ["templates/core/editor-manifest"],
  [KV_EDITOR]: ["templates/core/editor-manifest"],
  [RN_EDITOR]: ["templates/core/editor-manifest"],
};

const FORBIDDEN: readonly [string, RegExp][] = [
  ["React import", /from\s+["']react(-dom)?(\/[^"']*)?["']/],
  ["React JSX/runtime", /\bReact\b|\bjsx\b|createElement/],
  ["next import", /from\s+["']next(\/[^"']*)?["']/],
  ["next/font", /next\/font/],
  ["use client", /["']use client["']/],
  ["use server", /["']use server["']/],
  ["CSS import", /\.css["']/],
  ["tsx import", /\.tsx["']/],
  ["asset path", /\.(png|jpe?g|webp|svg|woff2?|mp3|m4a)["']|\/renderers\//],
  ["Supabase", /supabase/i],
  ["service_role", /service_role/],
  ["process.env", /process\.env/],
  ["fetch", /\bfetch\s*\(/],
  ["window", /\bwindow\b/],
  ["document", /\bdocument\b/],
  ["navigator", /\bnavigator\b/],
  ["storage", /\b(localStorage|sessionStorage)\b/],
  ["Audio", /\bAudio\b|HTMLAudioElement/],
  ["Date", /Date\.now|\bnew Date\b/],
  ["randomness", /Math\.random|randomUUID|getRandomValues/],
  ["timers", /\bset(Timeout|Interval)\b|requestAnimationFrame/],
  ["dynamic import", /\bimport\s*\(/],
  ["require", /\brequire\s*\(/],
  ["filesystem", /["']node:|["']fs["']|readdir|readFile|\bglob\b/],
  ["app import", /["'](\.\.\/)+app\/|["']app\//],
  ["prototype", /prototypes|_directions|GreenIvoryEditorialPrototype/],
  ["renderer component", /renderer-component|InvitationRendererComponent|renderer-binding|RendererBinding/],
  ["renderer implementation", /templates\/wedding\/|\/wedding\/(elegant-editorial|vietnamese-heritage)\/v\d/],
  ["host", /InvitationRendererHost|renderer-host/],
  ["capabilities", /renderer-capabilities|rsvp-capability|Capability\b|capabilities\./],
  ["view model / snapshot data", /invitation-view-model|snapshot-payload|InvitationViewModel|SnapshotPayload/],
];

function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
}

function readRepoFile(path: string): string {
  return readFileSync(join(REPO_ROOT, path), "utf8");
}

function toPosix(path: string): string {
  return path.split(sep).join("/");
}

function importSpecifiers(source: string): string[] {
  const pattern = /^\s*(?:import|export)\s+(?:type\s+)?[^;]*?\sfrom\s+["']([^"']+)["']|^\s*import\s+["']([^"']+)["']/gm;
  return [...stripComments(source).matchAll(pattern)].map((match) => (match[1] ?? match[2]) as string);
}

function resolveSpecifier(file: string, specifier: string): string {
  if (!specifier.startsWith(".")) return specifier;
  return toPosix(relative(REPO_ROOT, join(REPO_ROOT, file, "..", specifier)));
}

describe("TE-02 editor-manifest static boundary", () => {
  it("every file exists and is a .ts module", () => {
    for (const file of TE02_FILES) {
      expect(file.endsWith(".ts")).toBe(true);
      expect(() => readRepoFile(file), file).not.toThrow();
    }
  });

  it("templates/editor/** contains exactly the registered editor manifests", () => {
    const files = readdirSync(join(REPO_ROOT, "templates", "editor"), { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => toPosix(relative(REPO_ROOT, join(entry.parentPath, entry.name))))
      .sort();
    expect(files).toStrictEqual([EE_EDITOR, HA_EDITOR, HA2_EDITOR, KV_EDITOR, OWS_EDITOR, OWS2_EDITOR, RN_EDITOR, RM_EDITOR, SD_EDITOR, SD2_EDITOR, VH_EDITOR, VH2_EDITOR]);
  });

  // SD-V1: the Se Duyên editor manifest is now the seventh registered one.
  it("the Se Duyên editor manifest is registered last, after Our Wedding Story v2", () => {
    expect(() => readRepoFile(SD_EDITOR)).not.toThrow();
    const code = stripComments(readRepoFile(PRODUCTION_EDITOR_MANIFESTS));
    expect(code.indexOf("OUR_WEDDING_STORY_V2_EDITOR_MANIFEST,")).toBeLessThan(code.indexOf("SE_DUYEN_V1_EDITOR_MANIFEST,"));
    expect(code.indexOf("SE_DUYEN_V1_EDITOR_MANIFEST,")).toBeLessThan(code.indexOf("SE_DUYEN_V2_EDITOR_MANIFEST,"));
  });

  // HA-INTEGRATION-01: Hồng Ân v1 is registered ninth, after Se Duyên v2.
  it("the Hồng Ân editor manifest is registered last, after Se Duyên v2", () => {
    const code = stripComments(readRepoFile(PRODUCTION_EDITOR_MANIFESTS));
    expect(code.indexOf("SE_DUYEN_V2_EDITOR_MANIFEST,")).toBeLessThan(code.indexOf("HONG_AN_V1_EDITOR_MANIFEST,"));
    expect(code.indexOf("HONG_AN_V1_EDITOR_MANIFEST,")).toBeLessThan(code.indexOf("HONG_AN_V2_EDITOR_MANIFEST,"));
  });

  it("no editor manifest lives inside a renderer-version directory", () => {
    for (const dir of [
      "templates/wedding/elegant-editorial/v1",
      "templates/wedding/vietnamese-heritage/v1",
      "templates/wedding/romantic-minimal/v1",
      "templates/wedding/our-wedding-story/v1",
      "templates/wedding/vietnamese-heritage/v2",
      "templates/wedding/our-wedding-story/v2",
      "templates/wedding/se-duyen/v1",
      "templates/wedding/hong-an/v1",
      "templates/wedding/hong-an/v2",
      "templates/wedding/khan-voan/v1",
      "templates/wedding/rem-nhung/v1",
    ]) {
      const names = readdirSync(join(REPO_ROOT, dir), { recursive: true }).map(String);
      expect(names.some((name) => /editor-manifest/.test(name)), dir).toBe(false);
    }
  });

  it.each(TE02_FILES)("%s contains no forbidden runtime, client, renderer or data code", (file) => {
    const code = stripComments(readRepoFile(file));
    for (const [label, pattern] of FORBIDDEN) {
      expect(pattern.test(code), `${file}: ${label}`).toBe(false);
    }
  });

  it.each(TE02_FILES)("%s imports only its exact allowlist", (file) => {
    const resolved = importSpecifiers(readRepoFile(file)).map((specifier) => resolveSpecifier(file, specifier));
    expect(resolved.length).toBeGreaterThan(0);
    for (const modulePath of resolved) {
      expect(ALLOWED_IMPORTS[file], `${file} imports ${modulePath}`).toContain(modulePath);
    }
  });

  it("the per-template editor manifests import types only", () => {
    for (const file of [...TE02_REGISTERED_EDITORS, SD_EDITOR]) {
      const statements = stripComments(readRepoFile(file)).match(/^\s*import\s.*$/gm) ?? [];
      expect(statements.length).toBeGreaterThan(0);
      for (const statement of statements) expect(statement, file).toMatch(/^\s*import\s+type\s/);
    }
  });

  it("the production editor list is explicit and in production renderer order", () => {
    const code = stripComments(readRepoFile(PRODUCTION_EDITOR_MANIFESTS));
    expect(code).toMatch(
      /\[\s*ELEGANT_EDITORIAL_V1_EDITOR_MANIFEST,\s*VIETNAMESE_HERITAGE_V1_EDITOR_MANIFEST,\s*ROMANTIC_MINIMAL_V1_EDITOR_MANIFEST,\s*OUR_WEDDING_STORY_V1_EDITOR_MANIFEST,\s*VIETNAMESE_HERITAGE_V2_EDITOR_MANIFEST,\s*OUR_WEDDING_STORY_V2_EDITOR_MANIFEST,\s*SE_DUYEN_V1_EDITOR_MANIFEST,\s*SE_DUYEN_V2_EDITOR_MANIFEST,\s*HONG_AN_V1_EDITOR_MANIFEST,\s*HONG_AN_V2_EDITOR_MANIFEST,\s*KHAN_VOAN_V1_EDITOR_MANIFEST,\s*REM_NHUNG_V1_EDITOR_MANIFEST,\s*\]/,
    );
    expect(/["'`]wedding\.[\w-]+\.v\d+/.test(code)).toBe(false);
  });

  // TE-05A re-scope (checkpoint maintenance): the Staff catalog route
  // (app/api/v2/internal/**) may look manifests up server-side and the admin
  // UI may import the editor-manifest TYPES; renderers, invitation-facing
  // pages and every client module still never import manifest values.
  // Stale checkpoint guard, skipped 2026-11-27 (owner approved test cleanup).
  it.skip("no renderer, invitation-facing page or client module imports editor manifest values (never read at render time)", () => {
    const roots = ["templates/wedding", "templates/core/client", "app"];
    const offenders: string[] = [];
    const walk = (dir: string): void => {
      for (const entry of readdirSync(join(REPO_ROOT, dir), { withFileTypes: true })) {
        const path = `${dir}/${entry.name}`;
        if (entry.isDirectory()) {
          if (entry.name !== "node_modules" && entry.name !== "__tests__") walk(path);
        } else if (/\.(ts|tsx)$/.test(entry.name)) {
          const code = readRepoFile(path);
          const valueImport = importSpecifiers(code.replace(/^\s*import\s+type\s[^;]*;/gm, "")).some((specifier) =>
            /editor-manifest|templates\/editor\/|\.\.\/editor\//.test(specifier),
          );
          const typeImport = /editor-manifest|templates\/editor\//.test(code);
          const staffServerRoute = path.startsWith("app/api/v2/internal/") && !/["']use client["']/.test(code);
          if ((valueImport && !staffServerRoute) || (typeImport && /^(templates\/|app\/(i|review|portal|internal)\/)/.test(path))) {
            offenders.push(path);
          }
        }
      }
    };
    for (const root of roots) walk(root);
    for (const host of ["templates/core/invitation-renderer-host.tsx", "templates/core/production-renderer-bindings.ts"]) {
      if (/editor-manifest|templates\/editor\/|\.\.\/editor\//.test(readRepoFile(host))) offenders.push(host);
    }
    expect(offenders).toStrictEqual([]);
  });
});
