/**
 * ADL2 `template_overlay` sections: parsed as TEMPLATE_OVERLAY archetypes
 * local to the template, resolved by `use_archetype` when flattening, and
 * written back by the ADL2 serializer.
 */

import { assert, assertEquals, assertInstanceOf } from "@std/assert";
import * as openehr_am from "../../../am/openehr_am.ts";
import { flattenToOperationalTemplate } from "../../../am/util/flattening/template_flattener.ts";
import { ADL2Serializer } from "../../../generation/adl2_serializer.ts";
import { ArchetypeRepository } from "../../../parser/legacy/archetype_repository.ts";
import { parseAdl } from "../../../parser/mod.ts";

const TERMS = (codes: Record<string, string>) =>
  `terminology
    term_definitions = <
        ["en"] = <
${
    Object.entries(codes).map(([code, text]) =>
      `            ["${code}"] = <
                text = <"${text}">
                description = <"${text}">
            >`
    ).join("\n")
  }
        >
    >
`;

const HEADER = `(adl_version=2.0.6; rm_release=1.1.0)`;
const LANGUAGE = `language
    original_language = <[ISO_639-1::en]>
`;

const REPORT = `archetype ${HEADER}
    openEHR-EHR-COMPOSITION.test_report.v1.0.0

${LANGUAGE}
definition
    COMPOSITION[id1] matches {
        category matches {
            DV_CODED_TEXT[id2]
        }
    }

${TERMS({ id1: "Report", id2: "Category" })}`;

const SECTION = `archetype ${HEADER}
    openEHR-EHR-SECTION.test_section.v1.0.0

${LANGUAGE}
definition
    SECTION[id1]

${TERMS({ id1: "Section" })}`;

const OBSERVATION = `archetype ${HEADER}
    openEHR-EHR-OBSERVATION.test_obs.v1.0.0

${LANGUAGE}
definition
    OBSERVATION[id1] matches {
        data matches {
            HISTORY[id2] matches {
                events matches {
                    EVENT[id3]
                }
            }
        }
    }

${TERMS({ id1: "Observation", id2: "History", id3: "Any event" })}`;

const TEMPLATE = `template ${HEADER}
    openEHR-EHR-COMPOSITION.t_test.v1.0.0

specialize
    openEHR-EHR-COMPOSITION.test_report.v1.0.0

${LANGUAGE}
definition
    COMPOSITION[id1.1] matches {
        content matches {
            use_archetype SECTION[id0.1, openEHR-EHR-SECTION.t_test-section.v1]
        }
    }

${TERMS({ "id1.1": "Test template", "id0.1": "Findings" })}
------------------------------------------------------------
template_overlay
    openEHR-EHR-SECTION.t_test-section.v1.0.0

specialize
    openEHR-EHR-SECTION.test_section.v1.0.0

definition
    SECTION[id1.1] matches {
        items matches {
            use_archetype OBSERVATION[id0.1, openEHR-EHR-OBSERVATION.t_test-obs.v1]
        }
    }

${TERMS({ "id1.1": "Findings section", "id0.1": "Test observation" })}
------------------------------------------------------------
template_overlay
    openEHR-EHR-OBSERVATION.t_test-obs.v1.0.0

specialize
    openEHR-EHR-OBSERVATION.test_obs.v1.0.0

definition
    OBSERVATION[id1.1]

${TERMS({ "id1.1": "Overlay observation" })}`;

function parents(): ArchetypeRepository {
  const repo = new ArchetypeRepository();
  for (const text of [REPORT, SECTION, OBSERVATION]) {
    repo.add(parseAdl(text).archetype!);
  }
  return repo;
}

function child(
  obj: openehr_am.C_OBJECT | undefined,
  attribute: string,
): openehr_am.C_OBJECT | undefined {
  return (obj as openehr_am.C_COMPLEX_OBJECT | undefined)?.attributes
    ?.find((a) => a.rm_attribute_name === attribute)?.children?.[0];
}

function termCodes(archetype: openehr_am.ARCHETYPE): string[] {
  const ontology = archetype.ontology as {
    term_definitions?: Record<string, Record<string, unknown>>;
  };
  return Object.keys(ontology.term_definitions?.en ?? {}).sort();
}

Deno.test("template_overlay sections parse as TEMPLATE_OVERLAY archetypes", () => {
  const result = parseAdl(TEMPLATE);
  const template = result.template!;
  assertEquals(result.kind, "template");
  assertEquals(result.overlays?.length, 2);
  assertEquals(template.overlays, result.overlays);
  const [section, observation] = result.overlays!;
  assertInstanceOf(section, openehr_am.TEMPLATE_OVERLAY);
  assertEquals(section.archetype_id?.value, "openEHR-EHR-SECTION.t_test-section.v1.0.0");
  assertEquals(section.parent_archetype_id?.value, "openEHR-EHR-SECTION.test_section.v1.0.0");
  assertEquals(section.definition?.rm_type_name, "SECTION");
  assertEquals(termCodes(section), ["id0.1", "id1.1"]);
  assertEquals(observation.definition?.node_id, "id1.1");
  // The overlays' header metadata comes from the template.
  assertEquals(observation.adl_version, "2.0.6");

  // The template keeps its own definition and terminology.
  assertEquals(template.definition?.rm_type_name, "COMPOSITION");
  assertEquals(template.definition?.node_id, "id1.1");
  assertEquals(termCodes(template), ["id0.1", "id1.1"]);
});

Deno.test("flattening resolves use_archetype to the template's overlays, also nested", () => {
  const template = parseAdl(TEMPLATE).template!;
  const opt = flattenToOperationalTemplate(template, parents());
  assertEquals(opt.definition?.node_id, "id1.1");

  const section = child(opt.definition, "content");
  assertInstanceOf(section, openehr_am.C_ARCHETYPE_ROOT);
  assertEquals(section.archetype_ref, "openEHR-EHR-SECTION.t_test-section.v1");
  const observation = child(section, "items");
  assertInstanceOf(observation, openehr_am.C_ARCHETYPE_ROOT);
  // The OBSERVATION overlay is merged onto its parent archetype.
  const event = child(child(observation, "data"), "events");
  assertEquals(event?.node_id, "id3");
});

Deno.test("ArchetypeRepository registers the overlays of a loaded template", () => {
  const repo = parents();
  repo.loadFile("t_test.adls", TEMPLATE);
  const overlay = repo.resolve("openEHR-EHR-OBSERVATION.t_test-obs.v1");
  assertInstanceOf(overlay, openehr_am.TEMPLATE_OVERLAY);
});

Deno.test("ADL2 serializer writes a template with its overlays", () => {
  const template = parseAdl(TEMPLATE).template!;
  const text = new ADL2Serializer().serialize(template);
  assert(text.startsWith("template"), text.slice(0, 40));
  assertEquals(text.match(/^template_overlay$/gm)?.length, 2);

  const again = parseAdl(text);
  assertEquals(again.kind, "template");
  assertEquals(
    again.overlays?.map((o) => o.archetype_id?.value),
    [
      "openEHR-EHR-SECTION.t_test-section.v1.0.0",
      "openEHR-EHR-OBSERVATION.t_test-obs.v1.0.0",
    ],
  );
  assertEquals(again.template?.definition?.node_id, "id1.1");
});
