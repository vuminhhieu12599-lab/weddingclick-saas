import dynamic from "next/dynamic";

import { projectCompatibilityManifest } from "../../lib/invitation-rendering/renderer-compatibility-manifest";
import {
  createInvitationRendererBindingRegistry,
  type InvitationRendererBindingRegistryV1,
  type RendererBindingEntryV1,
} from "../../lib/invitation-rendering/renderer-binding-registry";
import type { InvitationRendererComponentV1 } from "../../lib/invitation-rendering/renderer-component";
import { PRODUCTION_RENDERER_MANIFESTS } from "./production-renderer-manifests";
import { RendererProductionManifestInvariantError, type RendererProductionManifestV1 } from "./renderer-manifest";

/**
 * Invitation Rendering Foundation RF-06B — the client-graph production
 * RF-05 binding registry (docs/DECISIONS.md "RF-06-0 …" P24, P27 B, P28).
 *
 * Entries are derived only from the already-validated
 * `PRODUCTION_RENDERER_MANIFESTS` (P19/P20 ran in RF-06A), projected through
 * the frozen RF-04 `projectCompatibilityManifest`, and built with the frozen
 * RF-05B `createInvitationRendererBindingRegistry`. The raw v1 manifest
 * constant is never registry authority. There is no discovery, fallback,
 * default, "latest" or alias.
 *
 * The component table below is the one place a production renderer key is
 * paired with its component. It must bind exactly the validated key set:
 * an unbound production manifest or an orphan component binding fails closed
 * at module load with a `RendererProductionManifestInvariantError`.
 *
 * RS-01 (docs/DECISIONS.md "RS-01"): each component is a `next/dynamic`
 * component over exactly one literal `import()` of its renderer root, so a
 * renderer's implementation, CSS and font declarations are a separate chunk
 * set that loads only when its key is the selected one; the root modules are
 * never statically imported here. `next/dynamic` (SSR on, no `loading`) is
 * React.lazy without a Suspense boundary plus Next's server-side preload of
 * exactly the selected chunk set: the server HTML still contains the
 * invitation inline, its stylesheet is linked in that HTML (no unstyled first
 * paint) and its scripts are preloaded. The frozen RF-05 registry accepts
 * these function components unchanged. A failed chunk load rejects into the
 * normal React error path: nothing is caught and no other renderer is ever
 * substituted.
 */

const ElegantEditorialV1 = dynamic(() =>
  import("../wedding/elegant-editorial/v1/elegant-editorial-v1").then((module) => module.ElegantEditorialV1),
);

const VietnameseHeritageV1 = dynamic(() =>
  import("../wedding/vietnamese-heritage/v1/vietnamese-heritage-v1").then((module) => module.VietnameseHeritageV1),
);

const RomanticMinimalV1 = dynamic(() =>
  import("../wedding/romantic-minimal/v1/romantic-minimal-v1").then((module) => module.RomanticMinimalV1),
);

const OurWeddingStoryV1 = dynamic(() =>
  import("../wedding/our-wedding-story/v1/our-wedding-story-v1").then((module) => module.OurWeddingStoryV1),
);

const VietnameseHeritageV2 = dynamic(() =>
  import("../wedding/vietnamese-heritage/v2/vietnamese-heritage-v2").then((module) => module.VietnameseHeritageV2),
);

const OurWeddingStoryV2 = dynamic(() =>
  import("../wedding/our-wedding-story/v2/our-wedding-story-v2").then((module) => module.OurWeddingStoryV2),
);

const SeDuyenV1 = dynamic(() => import("../wedding/se-duyen/v1/se-duyen-v1").then((module) => module.SeDuyenV1));

const SeDuyenV2 = dynamic(() => import("../wedding/se-duyen/v2/se-duyen-v2").then((module) => module.SeDuyenV2));

const HongAnV1 = dynamic(() => import("../wedding/hong-an/v1/hong-an-v1").then((module) => module.HongAnV1));

const HongAnV2 = dynamic(() => import("../wedding/hong-an/v2/hong-an-v2").then((module) => module.HongAnV2));

const KhanVoanV1 = dynamic(() => import("../wedding/khan-voan/v1/khan-voan-v1").then((module) => module.KhanVoanV1));

const RemNhungV1 = dynamic(() => import("../wedding/rem-nhung/v1/rem-nhung-v1").then((module) => module.RemNhungV1));

/** P27 B: explicit, closed rendererKey → component table (RS-01: one literal dynamic import per key). */
const PRODUCTION_RENDERER_COMPONENTS: ReadonlyMap<string, InvitationRendererComponentV1> = new Map<string, InvitationRendererComponentV1>([
  ["wedding.elegant-editorial.v1", ElegantEditorialV1],
  ["wedding.vietnamese-heritage.v1", VietnameseHeritageV1],
  ["wedding.romantic-minimal.v1", RomanticMinimalV1],
  ["wedding.our-wedding-story.v1", OurWeddingStoryV1],
  ["wedding.vietnamese-heritage.v2", VietnameseHeritageV2],
  ["wedding.our-wedding-story.v2", OurWeddingStoryV2],
  ["wedding.se-duyen.v1", SeDuyenV1],
  ["wedding.se-duyen.v2", SeDuyenV2],
  ["wedding.hong-an.v1", HongAnV1],
  ["wedding.hong-an.v2", HongAnV2],
  ["wedding.khan-voan.v1", KhanVoanV1],
  ["wedding.rem-nhung.v1", RemNhungV1],
]);

/** Fixed messages (docs/SECURITY.md): never a key or other manifest content. */
export const PRODUCTION_RENDERER_BINDING_ERROR_MESSAGES = Object.freeze({
  UNBOUND_MANIFEST: "Production renderer manifest has no production component binding",
  ORPHAN_COMPONENT: "Production component binding has no validated production renderer manifest",
} as const);

/**
 * Pairs each validated production manifest, in list order, with its
 * component and builds the RF-05 registry. RF-04/RF-05 errors propagate
 * unchanged; key-set disagreement is an RF-06 invariant error.
 */
export function createProductionRendererBindingRegistry(
  manifests: readonly RendererProductionManifestV1[],
  components: ReadonlyMap<string, InvitationRendererComponentV1>,
): InvitationRendererBindingRegistryV1 {
  const entries: RendererBindingEntryV1[] = manifests.map((manifest) => {
    const component = components.get(manifest.compatibility.rendererKey);
    if (component === undefined) {
      throw new RendererProductionManifestInvariantError(PRODUCTION_RENDERER_BINDING_ERROR_MESSAGES.UNBOUND_MANIFEST);
    }
    return { compatibilityManifest: projectCompatibilityManifest(manifest.compatibility), component };
  });

  const manifestKeys = new Set(manifests.map((manifest) => manifest.compatibility.rendererKey));
  for (const rendererKey of components.keys()) {
    if (!manifestKeys.has(rendererKey)) {
      throw new RendererProductionManifestInvariantError(PRODUCTION_RENDERER_BINDING_ERROR_MESSAGES.ORPHAN_COMPONENT);
    }
  }

  return createInvitationRendererBindingRegistry(entries);
}

/** P27 B: the production instance, built only from `PRODUCTION_RENDERER_MANIFESTS`. */
export const PRODUCTION_RENDERER_BINDING_REGISTRY: InvitationRendererBindingRegistryV1 =
  createProductionRendererBindingRegistry(PRODUCTION_RENDERER_MANIFESTS, PRODUCTION_RENDERER_COMPONENTS);
