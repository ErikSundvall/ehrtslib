/**
 * Tests that flattenToOperationalTemplate() preserves template-level,
 * specialisation-parent, and re-prefixed template_overlay/inlined-archetype
 * annotations on opt.annotations (#386).
 */

import { assert, assertEquals, assertInstanceOf } from "@std/assert";
import * as openehr_am from "../../../am/openehr_am.ts";
import * as openehr_base from "../../../base/openehr_base.ts";
import { flattenToOperationalTemplate } from "../../../am/util/flattening/template_flattener.ts";
import { OPT2Serializer } from "../../../generation/opt2_serializer.ts";
import { getAnnotationsDocumentation } from "../../../parser/aom_odin_sections.ts";
import { ArchetypeRepository } from "../../../parser/legacy/archetype_repository.ts";
import { parseAdl } from "../../../parser/mod.ts";

const HEADER = `(adl_version=2.0.6; rm_release=1.1.0)`;
const LANGUAGE = `language
    original_language = <[ISO_639-1::en]>
`;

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

const REPORT_BASE = `archetype ${HEADER}
    openEHR-EHR-COMPOSITION.test_report.v1.0.0

${LANGUAGE}
definition
    COMPOSITION[id1] matches {
        category matches {
            DV_CODED_TEXT[id2]
        }
    }

${TERMS({ id1: "Report", id2: "Category" })}`;

const SYMPTOM_SIGN_BASE = `archetype ${HEADER}
    openEHR-EHR-CLUSTER.symptom_sign.v2.0.0

${LANGUAGE}
definition
    CLUSTER[id1] matches {
        items matches {
            ELEMENT[id4] matches {
                value matches {
                    DV_TEXT[id5]
                }
            }
        }
    }

${TERMS({ id1: "Symptom/Sign", id4: "Name", id5: "Text" })}`;

const REPRO_TEMPLATE_386 = `template ${HEADER}
    openEHR-EHR-COMPOSITION.t_thumb_check.v1.0.0

specialize
    openEHR-EHR-COMPOSITION.test_report.v1.0.0

${LANGUAGE}
definition
    COMPOSITION[id1.1] matches {
        content matches {
            use_archetype CLUSTER[id0.1, openEHR-EHR-CLUSTER.thumb_pain.v2.0.0]
            use_archetype CLUSTER[id0.2, openEHR-EHR-CLUSTER.thumb_swelling.v2.0.0]
        }
    }

${TERMS({ "id1.1": "Thumb check", "id0.1": "Thumb pain", "id0.2": "Thumb swelling" })}
annotations
    documentation = <
        ["en"] = <
            ["/content[id0.1]"] = <
                ["ui.section"] = <"pain">
            >
            ["/content[id0.2]"] = <
                ["ui.section"] = <"swelling">
            >
        >
    >
------------------------------------------------------------
template_overlay
    openEHR-EHR-CLUSTER.thumb_pain.v2.0.0

specialize
    openEHR-EHR-CLUSTER.symptom_sign.v2.0.0

definition
    CLUSTER[id1.1]

${TERMS({ "id1.1": "Thumb pain" })}
annotations
    documentation = <
        ["en"] = <
            ["/items[id4]"] = <
                ["ui.detail_priority"] = <"1">
                ["ui.disclosure"] = <"on_demand">
            >
        >
    >
------------------------------------------------------------
template_overlay
    openEHR-EHR-CLUSTER.thumb_swelling.v2.0.0

specialize
    openEHR-EHR-CLUSTER.symptom_sign.v2.0.0

definition
    CLUSTER[id1.1]

${TERMS({ "id1.1": "Thumb swelling" })}
annotations
    documentation = <
        ["en"] = <
            ["/items[id4]"] = <
                ["ui.detail_priority"] = <"0">
            >
        >
    >`;

function makeRepo(adlTexts: string[]): ArchetypeRepository {
  const repo = new ArchetypeRepository();
  for (const text of adlTexts) {
    repo.add(parseAdl(text).archetype!);
  }
  return repo;
}

Deno.test("#386: flattenToOperationalTemplate preserves template and distinct per-overlay annotations and round-trips OPT2", () => {
  const parsed = parseAdl(REPRO_TEMPLATE_386);
  const template = parsed.template!;
  assertEquals(parsed.kind, "template");
  assertEquals(parsed.overlays?.length, 2);

  const opt = flattenToOperationalTemplate(
    template,
    makeRepo([REPORT_BASE, SYMPTOM_SIGN_BASE]),
  );

  // Definition keeps both distinct C_ARCHETYPE_ROOT siblings.
  const content = opt.definition?.attributes?.find(
    (a) => a.rm_attribute_name === "content",
  ) as { children?: openehr_am.C_OBJECT[] } | undefined;
  assertEquals(
    content?.children?.map((c) => c.node_id),
    ["id0.1", "id0.2"],
  );
  assertInstanceOf(content?.children?.[0], openehr_am.C_ARCHETYPE_ROOT);
  assertInstanceOf(content?.children?.[1], openehr_am.C_ARCHETYPE_ROOT);

  assertInstanceOf(opt.annotations, openehr_base.RESOURCE_ANNOTATIONS);
  const doc = getAnnotationsDocumentation(opt) as Record<
    string,
    Record<string, Record<string, string>>
  >;
  assertEquals(doc.en["/content[id0.1]"], { "ui.section": "pain" });
  assertEquals(doc.en["/content[id0.2]"], { "ui.section": "swelling" });
  assertEquals(doc.en["/content[id0.1]/items[id4]"], {
    "ui.detail_priority": "1",
    "ui.disclosure": "on_demand",
  });
  assertEquals(doc.en["/content[id0.2]/items[id4]"], {
    "ui.detail_priority": "0",
  });

  // OPT2 serialize -> parse round-trip preserves annotations identically.
  const opt2Text = new OPT2Serializer().serializeOperationalTemplate(opt);
  assert(opt2Text.includes("annotations"), "expected annotations section in OPT2");
  const reparsed = parseAdl(opt2Text);
  assertEquals(reparsed.kind, "operational_template");
  const roundTrippedDoc = getAnnotationsDocumentation(
    reparsed.operationalTemplate!,
  ) as Record<string, Record<string, Record<string, string>>>;
  assertEquals(roundTrippedDoc, doc);
});

Deno.test("#386: nested overlays re-prefix multi-level paths with base < overlay < template precedence", () => {
  const sectionBase = `archetype ${HEADER}
    openEHR-EHR-SECTION.test_section.v1.0.0

${LANGUAGE}
definition
    SECTION[id1]

${TERMS({ id1: "Section" })}`;

  const obsBase = `archetype ${HEADER}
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

${TERMS({ id1: "Observation", id2: "History", id3: "Any event" })}
annotations
    documentation = <
        ["en"] = <
            ["/data[id2]"] = <
                ["base.only"] = <"from_base">
                ["shared.overlay"] = <"from_base">
                ["shared.template"] = <"from_base">
            >
        >
    >`;

  const nestedTemplate = `template ${HEADER}
    openEHR-EHR-COMPOSITION.t_nested.v1.0.0

specialize
    openEHR-EHR-COMPOSITION.test_report.v1.0.0

${LANGUAGE}
definition
    COMPOSITION[id1.1] matches {
        content matches {
            use_archetype SECTION[id0.1, openEHR-EHR-SECTION.t_nested-section.v1.0.0]
        }
    }

${TERMS({ "id1.1": "Nested template", "id0.1": "Findings" })}
annotations
    documentation = <
        ["en"] = <
            ["/content[id0.1]/items[id0.1]/data[id2]"] = <
                ["shared.template"] = <"from_template">
                ["template.only"] = <"from_template">
            >
        >
    >
------------------------------------------------------------
template_overlay
    openEHR-EHR-SECTION.t_nested-section.v1.0.0

specialize
    openEHR-EHR-SECTION.test_section.v1.0.0

definition
    SECTION[id1.1] matches {
        items matches {
            use_archetype OBSERVATION[id0.1, openEHR-EHR-OBSERVATION.t_nested-obs.v1.0.0]
        }
    }

${TERMS({ "id1.1": "Findings section", "id0.1": "Obs" })}
annotations
    documentation = <
        ["en"] = <
            ["/items[id0.1]/data[id2]"] = <
                ["section.only"] = <"from_section">
            >
        >
    >
------------------------------------------------------------
template_overlay
    openEHR-EHR-OBSERVATION.t_nested-obs.v1.0.0

specialize
    openEHR-EHR-OBSERVATION.test_obs.v1.0.0

definition
    OBSERVATION[id1.1]

${TERMS({ "id1.1": "Overlay obs" })}
annotations
    documentation = <
        ["en"] = <
            ["/data[id2]"] = <
                ["shared.overlay"] = <"from_overlay">
                ["shared.template"] = <"from_overlay">
                ["overlay.only"] = <"from_overlay">
            >
        >
    >`;

  const template = parseAdl(nestedTemplate).template!;
  const opt = flattenToOperationalTemplate(
    template,
    makeRepo([REPORT_BASE, sectionBase, obsBase]),
  );

  const doc = getAnnotationsDocumentation(opt) as Record<
    string,
    Record<string, Record<string, string>>
  >;
  assertEquals(doc.en["/content[id0.1]/items[id0.1]/data[id2]"], {
    "base.only": "from_base",
    "shared.overlay": "from_overlay",
    "overlay.only": "from_overlay",
    "section.only": "from_section",
    "shared.template": "from_template",
    "template.only": "from_template",
  });
});

Deno.test("#386: root overlay annotations ('/' and '') map to mount path without trailing slash and merge with template", () => {
  const rootAnnTemplate = `template ${HEADER}
    openEHR-EHR-COMPOSITION.t_root_ann.v1.0.0

specialize
    openEHR-EHR-COMPOSITION.test_report.v1.0.0

${LANGUAGE}
definition
    COMPOSITION[id1.1] matches {
        content matches {
            use_archetype CLUSTER[id0.1, openEHR-EHR-CLUSTER.ovl_slash.v2.0.0]
            use_archetype CLUSTER[id0.2, openEHR-EHR-CLUSTER.ovl_empty.v2.0.0]
        }
    }

${TERMS({ "id1.1": "Root ann", "id0.1": "Slash", "id0.2": "Empty" })}
annotations
    documentation = <
        ["en"] = <
            ["/content[id0.1]"] = <
                ["winner"] = <"template">
                ["tpl.key"] = <"kept">
            >
        >
    >
------------------------------------------------------------
template_overlay
    openEHR-EHR-CLUSTER.ovl_slash.v2.0.0

specialize
    openEHR-EHR-CLUSTER.symptom_sign.v2.0.0

definition
    CLUSTER[id1.1]

${TERMS({ "id1.1": "Slash" })}
annotations
    documentation = <
        ["en"] = <
            ["/"] = <
                ["winner"] = <"overlay">
                ["ovl.key"] = <"from_slash">
            >
        >
    >
------------------------------------------------------------
template_overlay
    openEHR-EHR-CLUSTER.ovl_empty.v2.0.0

specialize
    openEHR-EHR-CLUSTER.symptom_sign.v2.0.0

definition
    CLUSTER[id1.1]

${TERMS({ "id1.1": "Empty" })}
annotations
    documentation = <
        ["en"] = <
            [""] = <
                ["ovl.key"] = <"from_empty">
            >
        >
    >`;

  const template = parseAdl(rootAnnTemplate).template!;
  const opt = flattenToOperationalTemplate(
    template,
    makeRepo([REPORT_BASE, SYMPTOM_SIGN_BASE]),
  );

  const doc = getAnnotationsDocumentation(opt) as Record<
    string,
    Record<string, Record<string, string>>
  >;
  assertEquals(doc.en["/content[id0.1]"], {
    winner: "template",
    "tpl.key": "kept",
    "ovl.key": "from_slash",
  });
  assertEquals(doc.en["/content[id0.2]"], {
    "ovl.key": "from_empty",
  });
  assertEquals(doc.en["/content[id0.1]/"], undefined);
  assertEquals(doc.en["/content[id0.2]/"], undefined);
});

Deno.test("#386: multiple languages and empty-string annotation values are preserved", () => {
  const multiLangTemplate = `template ${HEADER}
    openEHR-EHR-COMPOSITION.t_multilang.v1.0.0

specialize
    openEHR-EHR-COMPOSITION.test_report.v1.0.0

${LANGUAGE}
definition
    COMPOSITION[id1.1] matches {
        content matches {
            use_archetype CLUSTER[id0.1, openEHR-EHR-CLUSTER.ovl_lang.v2.0.0]
        }
    }

${TERMS({ "id1.1": "Multilang", "id0.1": "Symptom" })}
------------------------------------------------------------
template_overlay
    openEHR-EHR-CLUSTER.ovl_lang.v2.0.0

specialize
    openEHR-EHR-CLUSTER.symptom_sign.v2.0.0

definition
    CLUSTER[id1.1]

${TERMS({ "id1.1": "Symptom" })}
annotations
    documentation = <
        ["en"] = <
            ["/items[id4]"] = <
                ["ui.label"] = <"Pain">
                ["ui.empty"] = <"">
            >
        >
        ["sv"] = <
            ["/items[id4]"] = <
                ["ui.label"] = <"Smärta">
            >
        >
    >`;

  const template = parseAdl(multiLangTemplate).template!;
  const opt = flattenToOperationalTemplate(
    template,
    makeRepo([REPORT_BASE, SYMPTOM_SIGN_BASE]),
  );

  const doc = getAnnotationsDocumentation(opt) as Record<
    string,
    Record<string, Record<string, string>>
  >;
  assertEquals(doc.en["/content[id0.1]/items[id4]"], {
    "ui.label": "Pain",
    "ui.empty": "",
  });
  assertEquals(doc.sv["/content[id0.1]/items[id4]"], {
    "ui.label": "Smärta",
  });
});

Deno.test("#386: mutating opt.annotations does not mutate source or overlays, and unannotated templates stay undefined", () => {
  const parsed = parseAdl(REPRO_TEMPLATE_386);
  const template = parsed.template!;
  const overlay0 = template.overlays![0];

  const opt = flattenToOperationalTemplate(
    template,
    makeRepo([REPORT_BASE, SYMPTOM_SIGN_BASE]),
  );
  const optDoc = getAnnotationsDocumentation(opt) as Record<
    string,
    Record<string, Record<string, string>>
  >;
  optDoc.en["/content[id0.1]"]["ui.section"] = "mutated";
  optDoc.en["/content[id0.1]/items[id4]"]["ui.detail_priority"] = "99";

  const srcDoc = getAnnotationsDocumentation(template) as Record<
    string,
    Record<string, Record<string, string>>
  >;
  const ovlDoc = getAnnotationsDocumentation(overlay0) as Record<
    string,
    Record<string, Record<string, string>>
  >;
  assertEquals(srcDoc.en["/content[id0.1]"]["ui.section"], "pain");
  assertEquals(ovlDoc.en["/items[id4]"]["ui.detail_priority"], "1");

  const plainTemplate = `template ${HEADER}
    openEHR-EHR-COMPOSITION.t_plain.v1.0.0

specialize
    openEHR-EHR-COMPOSITION.test_report.v1.0.0

${LANGUAGE}
definition
    COMPOSITION[id1.1]

${TERMS({ "id1.1": "Plain" })}`;

  const plainOpt = flattenToOperationalTemplate(
    parseAdl(plainTemplate).template!,
    makeRepo([REPORT_BASE]),
  );
  assertEquals(plainOpt.annotations, undefined);
});
