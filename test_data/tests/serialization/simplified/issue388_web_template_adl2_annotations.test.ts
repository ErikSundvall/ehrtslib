/**
 * Regression tests for #388: buildWebTemplate(opt) must match ADL2 id-coded
 * opt.annotations produced by flattenToOperationalTemplate() against at-coded
 * WebTemplate aqlPaths (and HRID-substituted C_ARCHETYPE_ROOT paths).
 */

import { assertEquals, assertExists } from "@std/assert";
import * as openehr_am from "../../../../am/openehr_am.ts";
import { flattenToOperationalTemplate } from "../../../../am/util/flattening/template_flattener.ts";
import {
  annotationsForAqlPath,
  flattenOptPathAnnotations,
  normalizeAnnotationPath,
} from "../../../../generation/opt_l10n.ts";
import { createTemplateLabelResolver } from "../../../../generation/template_label_resolver.ts";
import { ArchetypeRepository } from "../../../../parser/legacy/archetype_repository.ts";
import { parseAdl } from "../../../../parser/mod.ts";
import { buildWebTemplate } from "../../../../serialization/simplified/mod.ts";
import type { WebTemplateNode } from "../../../../serialization/simplified/types.ts";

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

const OBSERVATION_BASE = `archetype ${HEADER}
    openEHR-EHR-OBSERVATION.test_obs.v1.0.0

${LANGUAGE}
definition
    OBSERVATION[id1] matches {
        data matches {
            HISTORY[id2] matches {
                events matches {
                    EVENT[id3] matches {
                        data matches {
                            ITEM_TREE[id4]
                        }
                    }
                }
            }
        }
    }

${TERMS({ id1: "Observation", id2: "History", id3: "Any event", id4: "Tree" })}`;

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

${TERMS({ id1: "Symptom/Sign", id4: "Onset", id5: "Text" })}`;

const REPRO_TEMPLATE_388 = `template ${HEADER}
    openEHR-EHR-COMPOSITION.t_thumb_check.v1.0.0

specialize
    openEHR-EHR-COMPOSITION.test_report.v1.0.0

${LANGUAGE}
definition
    COMPOSITION[id1.1] matches {
        content matches {
            use_archetype OBSERVATION[id0.1, openEHR-EHR-OBSERVATION.t_thumb_obs.v1.0.0]
        }
    }

${TERMS({ "id1.1": "Thumb check", "id0.1": "Thumb symptoms" })}
annotations
    documentation = <
        ["en"] = <
            ["/content[id0.1]"] = <
                ["ui.section"] = <"symptoms">
            >
        >
    >
------------------------------------------------------------
template_overlay
    openEHR-EHR-OBSERVATION.t_thumb_obs.v1.0.0

specialize
    openEHR-EHR-OBSERVATION.test_obs.v1.0.0

definition
    OBSERVATION[id1.1] matches {
        /data[id2]/events[id3]/data[id4]/items matches {
            use_archetype CLUSTER[id0.1, openEHR-EHR-CLUSTER.thumb_pain.v2.0.0]
            use_archetype CLUSTER[id0.2, openEHR-EHR-CLUSTER.thumb_swelling.v2.0.0]
        }
    }

${TERMS({ "id1.1": "Thumb obs", "id0.1": "Thumb pain", "id0.2": "Thumb swelling" })}
annotations
    documentation = <
        ["en"] = <
            ["/data[id2]/events[id3]/data[id4]/items[id0.1]"] = <
                ["ui.group"] = <"pain">
            >
            ["/data[id2]/events[id3]/data[id4]/items[id0.2]"] = <
                ["ui.group"] = <"swelling">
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
                ["L10n.sv"] = <"Debut (smärta)">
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
                ["L10n.sv"] = <"Debut (svullnad)">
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

function collectNodes(
  node: WebTemplateNode,
  out: WebTemplateNode[] = [],
): WebTemplateNode[] {
  out.push(node);
  for (const child of node.children ?? []) {
    collectNodes(child, out);
  }
  return out;
}

function findComplexByPath(
  root: openehr_am.C_COMPLEX_OBJECT,
  segments: Array<{ attr: string; nodeId: string }>,
): openehr_am.C_OBJECT | undefined {
  let current: openehr_am.C_OBJECT = root;
  for (const seg of segments) {
    if (!(current instanceof openehr_am.C_COMPLEX_OBJECT)) return undefined;
    const attr = current.attributes?.find((a) => a.rm_attribute_name === seg.attr);
    const next = (attr as { children?: openehr_am.C_OBJECT[] } | undefined)
      ?.children?.find((c) => c.node_id === seg.nodeId);
    if (!next) return undefined;
    current = next;
  }
  return current;
}

Deno.test("#388: buildWebTemplate matches all 5 flattened ADL2 id-coded annotations and promotes L10n", () => {
  const template = parseAdl(REPRO_TEMPLATE_388).template!;
  const opt = flattenToOperationalTemplate(
    template,
    makeRepo([REPORT_BASE, OBSERVATION_BASE, SYMPTOM_SIGN_BASE]),
  );

  const flatAnnotations = flattenOptPathAnnotations(opt);
  assertEquals(Object.keys(flatAnnotations).length, 5);
  assertExists(
    flatAnnotations[
      "/content[id0.1]/data[id2]/events[id3]/data[id4]/items[id0.1]/items[id4]"
    ],
  );

  const wt = buildWebTemplate(opt);
  const annotated = collectNodes(wt.tree).filter((n) =>
    n.annotations && Object.keys(n.annotations).length > 0
  );
  assertEquals(annotated.length, 5);

  const byPath = new Map(annotated.map((n) => [n.aqlPath, n]));

  assertEquals(byPath.get("/content[at0.1]")?.annotations, {
    "ui.section": "symptoms",
  });
  assertEquals(
    byPath.get(
      "/content[at0.1]/data[at0001]/events[at0002]/data[at0003]/items[at0.1]",
    )?.annotations,
    { "ui.group": "pain" },
  );
  assertEquals(
    byPath.get(
      "/content[at0.1]/data[at0001]/events[at0002]/data[at0003]/items[at0.2]",
    )?.annotations,
    { "ui.group": "swelling" },
  );

  const painLeafPath =
    "/content[at0.1]/data[at0001]/events[at0002]/data[at0003]/items[at0.1]/items[at0003]";
  const swellingLeafPath =
    "/content[at0.1]/data[at0001]/events[at0002]/data[at0003]/items[at0.2]/items[at0003]";

  const painLeaf = byPath.get(painLeafPath);
  const swellingLeaf = byPath.get(swellingLeafPath);
  assertExists(painLeaf);
  assertExists(swellingLeaf);

  assertEquals(painLeaf.annotations, {
    "ui.detail_priority": "1",
    "ui.disclosure": "on_demand",
    "L10n.sv": "Debut (smärta)",
  });
  assertEquals(painLeaf.localizedNames?.sv, "Debut (smärta)");

  assertEquals(swellingLeaf.annotations, {
    "ui.detail_priority": "0",
    "L10n.sv": "Debut (svullnad)",
  });
  assertEquals(swellingLeaf.localizedNames?.sv, "Debut (svullnad)");

  // Swedish primary language uses promoted L10n.sv directly as node name.
  const wtSv = buildWebTemplate(opt, { languages: ["sv", "en"] });
  const svNodes = new Map(collectNodes(wtSv.tree).map((n) => [n.aqlPath, n]));
  assertEquals(svNodes.get(painLeafPath)?.name, "Debut (smärta)");
  assertEquals(svNodes.get(swellingLeafPath)?.name, "Debut (svullnad)");

  // createTemplateLabelResolver also resolves L10n.sv via at-coded aqlPath.
  const painObj = findComplexByPath(opt.definition!, [
    { attr: "content", nodeId: "id0.1" },
    { attr: "data", nodeId: "id2" },
    { attr: "events", nodeId: "id3" },
    { attr: "data", nodeId: "id4" },
    { attr: "items", nodeId: "id0.1" },
    { attr: "items", nodeId: "id4" },
  ]);
  assertExists(painObj);
  const resolver = createTemplateLabelResolver(opt, { languages: ["sv", "en"] });
  const resolved = resolver.resolveNode(painObj, painLeafPath);
  assertEquals(resolved.primaryName, "Debut (smärta)");
  assertEquals(resolved.annotations?.["ui.detail_priority"], "1");
});

Deno.test("#388: root-code C_ARCHETYPE_ROOT falls back to raw AOM path for annotations", () => {
  const annotatedSymptom = `archetype ${HEADER}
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

${TERMS({ id1: "Symptom/Sign", id4: "Onset", id5: "Text" })}
annotations
    documentation = <
        ["en"] = <
            ["/items[id4]"] = <
                ["ui.detail_priority"] = <"2">
            >
        >
    >`;

  const rootCodeTemplate = `template ${HEADER}
    openEHR-EHR-COMPOSITION.t_root_code.v1.0.0

specialize
    openEHR-EHR-COMPOSITION.test_report.v1.0.0

${LANGUAGE}
definition
    COMPOSITION[id1.1] matches {
        content matches {
            use_archetype CLUSTER[id1, openEHR-EHR-CLUSTER.symptom_sign.v2.0.0]
        }
    }

${TERMS({ "id1.1": "Root code template" })}`;

  const template = parseAdl(rootCodeTemplate).template!;
  const opt = flattenToOperationalTemplate(
    template,
    makeRepo([REPORT_BASE, annotatedSymptom]),
  );

  // Flattener stores the annotation under /content[id1]/items[id4].
  assertEquals(
    flattenOptPathAnnotations(opt)["/content[id1]/items[id4]"],
    { "ui.detail_priority": "2" },
  );

  const wt = buildWebTemplate(opt);
  const leaf = collectNodes(wt.tree).find((n) =>
    n.aqlPath ===
      "/content[openEHR-EHR-CLUSTER.symptom_sign.v2.0.0]/items[at0003]"
  );
  assertExists(leaf);
  assertEquals(leaf.annotations, { "ui.detail_priority": "2" });
});

Deno.test("#388: normalizeAnnotationPath and annotationsForAqlPath bridge id-codes and at-codes", () => {
  assertEquals(
    normalizeAnnotationPath(
      "/content[id0.1]/data[id2]/events[id3]/data[id4]/items[id1.1]/items[id1]",
    ),
    "/content[at0.1]/data[at0001]/events[at0002]/data[at0003]/items[at0000.1]/items[at0000]",
  );
  // Name predicates are stripped before id->at canonicalization.
  assertEquals(
    normalizeAnnotationPath(
      "[openEHR-EHR-COMPOSITION.x.v1]/content[id1 and name/value='A']/items[id4, 'B']",
    ),
    "/content[at0000]/items[at0003]",
  );
  // Archetype HRIDs containing `id1` in the concept name are untouched.
  assertEquals(
    normalizeAnnotationPath("/content[openEHR-EHR-CLUSTER.id1_info.v1]/items[id4]"),
    "/content[openEHR-EHR-CLUSTER.id1_info.v1]/items[at0003]",
  );

  // Lookup works in both directions (id-coded map queried by at-coded path, and vice versa).
  const idMap = {
    "/content[id0.1]/items[id4]": { "ui.disclosure": "on_demand" },
  };
  assertEquals(
    annotationsForAqlPath(idMap, "/content[at0.1]/items[at0003]"),
    { "ui.disclosure": "on_demand" },
  );

  const atMap = {
    "/content[at0.1]/items[at0003]": { "ui.disclosure": "always" },
  };
  assertEquals(
    annotationsForAqlPath(atMap, "/content[id0.1]/items[id4]"),
    { "ui.disclosure": "always" },
  );
});
