/**
 * A file holding a single `template_overlay` on its own parses as a
 * TEMPLATE_OVERLAY archetype, and ArchetypeRepository.loadDirectory reads
 * `.adlt` source template files.
 */

import { assert, assertEquals, assertInstanceOf } from "@std/assert";
import { fromFileUrl } from "@std/path";
import * as openehr_am from "../../../am/openehr_am.ts";
import { ArchetypeRepository } from "../../../parser/legacy/archetype_repository.ts";
import { parseAdl } from "../../../parser/mod.ts";

const REPO_DIR = new URL("../../fixtures/template_overlay_repo/", import.meta.url);

Deno.test("a lone template_overlay parses as a TEMPLATE_OVERLAY archetype", async () => {
  const text = await Deno.readTextFile(new URL("t_lone_overlay.adlt", REPO_DIR));
  const result = parseAdl(text);
  assertEquals(result.errors, []);
  assertEquals(result.kind, "archetype");
  const overlay = result.archetype!;
  assertInstanceOf(overlay, openehr_am.TEMPLATE_OVERLAY);
  assertEquals(overlay.archetype_id?.value, "openEHR-EHR-SECTION.t_lone_overlay.v1.0.0");
  assertEquals(overlay.parent_archetype_id?.value, "openEHR-EHR-SECTION.test_section.v1.0.0");
  assertEquals(overlay.definition?.rm_type_name, "SECTION");
  assertEquals(overlay.definition?.node_id, "id1.1");
});

Deno.test("ArchetypeRepository.loadDirectory reads .adlt templates and overlays", async () => {
  const repo = new ArchetypeRepository();
  await repo.loadDirectory(fromFileUrl(REPO_DIR).replace(/\/$/, ""));
  assertEquals(repo.getWarnings(), []);

  const template = repo.getTemplate("openEHR-EHR-SECTION.t_test_section.v1.0.0");
  assert(template, "template indexed by archetype id");
  // Indexed by the file basename without the .adlt extension too.
  assertEquals(repo.getTemplate("t_test_section"), template);

  // The template's own overlay and the lone overlay file both resolve.
  assertInstanceOf(
    repo.get("openEHR-EHR-SECTION.t_test_section-inner.v1.0.0"),
    openehr_am.TEMPLATE_OVERLAY,
  );
  assertInstanceOf(
    repo.get("openEHR-EHR-SECTION.t_lone_overlay.v1.0.0"),
    openehr_am.TEMPLATE_OVERLAY,
  );
});
