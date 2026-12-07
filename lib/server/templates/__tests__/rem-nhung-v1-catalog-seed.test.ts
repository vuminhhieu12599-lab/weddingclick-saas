import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { validateTemplateDesignManifest } from "../../project-design/validate-template-design-manifest";
import { REM_NHUNG_V1_MANIFEST } from "../../../../templates/wedding/rem-nhung/v1/manifest";
import { HEAD_MIGRATION } from "../../__tests__/migration-head";

const MIGRATIONS = join(__dirname, "../../../../supabase/migrations");
const M0061 = "20260911041221_0061_seed_rem_nhung_v1_catalog.sql";
const sql = readFileSync(join(MIGRATIONS, M0061), "utf8");
const code = sql.replace(/--.*$/gm, "");

function jsonLiterals(): unknown[] {
  return [...code.matchAll(/'(\{[\s\S]*?\})'::jsonb/g)].map((match) => JSON.parse(match[1] as string) as unknown);
}

describe("Rèm Nhung v1 catalog seed migration 0061", () => {
  it("is the head migration", () => {
    expect(readdirSync(MIGRATIONS).sort().at(-1)).toBe(HEAD_MIGRATION);
  });

  it("seeds the code identity: template code, display name and renderer key", () => {
    const { identity, compatibility } = REM_NHUNG_V1_MANIFEST;
    expect(code).toContain(`('${identity.templateCode}', 'WEDDING', '${identity.displayName}', true, 7)`);
    expect(code).toContain(`'${compatibility.rendererKey}'`);
  });

  it("inserts and verifies a manifest exactly equal to the code manifest's design subset", () => {
    const literals = jsonLiterals();
    expect(literals).toHaveLength(2);
    for (const literal of literals) {
      expect(literal).toEqual(REM_NHUNG_V1_MANIFEST.design);
      expect(validateTemplateDesignManifest(literal)).toEqual(REM_NHUNG_V1_MANIFEST.design);
    }
    const capable = Object.entries(REM_NHUNG_V1_MANIFEST.compatibility.sectionCapabilities)
      .filter(([, value]) => value)
      .map(([key]) => key)
      .sort();
    expect(Object.keys(REM_NHUNG_V1_MANIFEST.design.sectionSettingsSchema).sort()).toStrictEqual(capable);
  });

  it("is data only and idempotent", () => {
    expect(/\b(CREATE|ALTER|DROP|GRANT|REVOKE|TRUNCATE|DELETE)\b/i.test(code)).toBe(false);
    expect(code.match(/ON CONFLICT (\(code\) )?DO NOTHING;/g)).toHaveLength(2);
  });
});
