/**
 * #382: `DV_DURATION` constraints in ADL 1.4, Better `.t.json`, flattening,
 * `OPT2Serializer` / `ADL2Serializer`, and Archie ADL2 round-trip.
 */

import {
  assert,
  assertEquals,
  assertFalse,
  assertInstanceOf,
  assertStringIncludes,
} from "@std/assert";
import * as openehr_am from "../../../am/openehr_am.ts";
import { ADL2Serializer } from "../../../generation/adl2_serializer.ts";
import { OPT2Serializer } from "../../../generation/opt2_serializer.ts";
import {
  ClinicalModelWorkspace,
  parseAdl,
  parseTemplateInput,
} from "../../../parser/mod.ts";
import { TemplateValidator } from "../../../validation/template_validator.ts";

function findDurationObjects(
  node: unknown,
): openehr_am.C_COMPLEX_OBJECT[] {
  const out: openehr_am.C_COMPLEX_OBJECT[] = [];
  const walk = (x: unknown) => {
    if (!x || typeof x !== "object") return;
    if (
      x instanceof openehr_am.C_COMPLEX_OBJECT &&
      x.rm_type_name === "DV_DURATION"
    ) {
      out.push(x);
    }
    const rec = x as {
      attributes?: openehr_am.C_ATTRIBUTE[];
      children?: unknown[];
    };
    for (const a of rec.attributes ?? []) walk(a);
    for (const c of rec.children ?? []) walk(c);
  };
  walk(node);
  return out;
}

function durationValueChildren(dv: openehr_am.C_COMPLEX_OBJECT): unknown[] {
  const attr = dv.attributes?.find((a) => a.rm_attribute_name === "value");
  return (attr as { children?: unknown[] } | undefined)?.children ?? [];
}

function buildReproWorkspace(
  parentConstraint: string,
  tjsonDuration: Record<string, unknown>,
) {
  const parentAdl = `archetype (adl_version=1.4)
\topenEHR-EHR-EVALUATION.repro_duration.v1
concept
\t[at0000]
language
\toriginal_language = <[ISO_639-1::en]>
definition
\tEVALUATION[at0000] matches {
\t\tdata matches {
\t\t\tITEM_TREE[at0001] matches {
\t\t\t\titems cardinality matches {0..*; unordered} matches {
\t\t\t\t\tELEMENT[at0002] occurrences matches {0..1} matches {
\t\t\t\t\t\tvalue matches {
\t\t\t\t\t\t\tDV_DURATION matches {
\t\t\t\t\t\t\t\tvalue matches {${parentConstraint}}
\t\t\t\t\t\t\t}
\t\t\t\t\t\t}
\t\t\t\t\t}
\t\t\t\t}
\t\t\t}
\t\t}
\t}
ontology
\tterm_definitions = <
\t\t["en"] = <
\t\t\titems = <
\t\t\t\t["at0000"] = <text = <"Test">>
\t\t\t\t["at0001"] = <text = <"Tree">>
\t\t\t\t["at0002"] = <text = <"Duration">>
\t\t\t>
\t\t>
\t>
`;

  const tjson = JSON.stringify({
    "@type": "TEMPLATE",
    "templateId": "ReproDuration.v1",
    "archetypeId": {
      "@type": "ARCHETYPE_HRID",
      "value": "openEHR-EHR-EVALUATION.repro_duration.v1",
    },
    "parentArchetypeId": "openEHR-EHR-EVALUATION.repro_duration.v1",
    "definition": {
      "@type": "C_COMPLEX_OBJECT",
      "rmTypeName": "EVALUATION",
      "nodeId": "at0000.1",
      "attributes": [{
        "@type": "C_ATTRIBUTE",
        "rmAttributeName": "data",
        "children": [{
          "@type": "C_COMPLEX_OBJECT",
          "rmTypeName": "ITEM_TREE",
          "nodeId": "at0001",
          "attributes": [{
            "@type": "C_ATTRIBUTE",
            "rmAttributeName": "items",
            "children": [{
              "@type": "C_COMPLEX_OBJECT",
              "rmTypeName": "ELEMENT",
              "nodeId": "at0002",
              "attributes": [{
                "@type": "C_ATTRIBUTE",
                "rmAttributeName": "value",
                "children": [{
                  "@type": "C_COMPLEX_OBJECT",
                  "rmTypeName": "DV_DURATION",
                  "attributes": [{
                    "@type": "C_ATTRIBUTE",
                    "rmAttributeName": "value",
                    "children": [tjsonDuration],
                  }],
                }],
              }],
            }],
          }],
        }],
      }],
    },
  });

  const ws = new ClinicalModelWorkspace();
  ws.addFiles([
    {
      path: "openEHR-EHR-EVALUATION.repro_duration.v1.adl",
      content: parentAdl,
    },
    { path: "ReproDuration.v1.t.json", content: tjson },
  ]);
  ws.setGenerationRootPath("ReproDuration.v1.t.json");
  ws.setActivePath("ReproDuration.v1.t.json");
  return ws;
}

Deno.test("#382: Better .t.json C_DURATION + ADL 1.4 parent round-trips through OPT2Serializer without /.../ or NaN", () => {
  const ws = buildReproWorkspace("PYM/|>=P0M|", {
    "@type": "C_DURATION",
    "rmTypeName": "DURATION",
    "patternedConstraint": "PYM",
    "constraint": [{
      "lower": "P0M",
      "lowerIncluded": true,
      "upperUnbounded": true,
    }],
  });

  const opt = ws.resolveOperational().operationalTemplate;
  const opt2 = new OPT2Serializer().serializeOperationalTemplate(opt);
  assertStringIncludes(opt2, "value matches {PYM/|>=P0M|}");
  assertFalse(opt2.includes("/PYM/"));
  assertFalse(opt2.includes("NaN"));

  const reparsed = parseTemplateInput(opt2);
  const dvs = findDurationObjects(reparsed.operationalTemplate?.definition);
  assertEquals(dvs.length, 1);
  const children = durationValueChildren(dvs[0]);
  assertEquals(children.length, 1);

  const prim = children[0] as openehr_am.C_PRIMITIVE_OBJECT;
  assertInstanceOf(prim, openehr_am.C_PRIMITIVE_OBJECT);
  assertInstanceOf(prim.item, openehr_am.C_DURATION);
  const dur = prim.item as openehr_am.C_DURATION & {
    pattern?: string;
    range?: {
      lower?: string;
      lower_included?: boolean;
      upper_unbounded?: boolean;
    };
  };
  assertEquals(dur.pattern, "PYM");
  assertEquals(dur.range?.lower, "P0M");
  assertEquals(dur.range?.lower_included, true);
  assertEquals(dur.range?.upper_unbounded, true);
});

Deno.test("#382: bounded, exclusive, pattern-only, and range-only duration variants round-trip", () => {
  const cases: Array<{
    parent: string;
    tjson: Record<string, unknown>;
    expectedText: string;
    expectedPattern?: string;
    expectedLower?: string;
    expectedUpper?: string;
    lowerIncl?: boolean;
    upperIncl?: boolean;
  }> = [
    {
      parent: "PWD/|P0W..P60W|",
      tjson: {
        "@type": "C_DURATION",
        "rmTypeName": "DURATION",
        "patternedConstraint": "PWD",
        "constraint": [{
          "lower": "P0W",
          "upper": "P60W",
          "lowerIncluded": true,
          "upperIncluded": true,
        }],
      },
      expectedText: "value matches {PWD/|P0W..P60W|}",
      expectedPattern: "PWD",
      expectedLower: "P0W",
      expectedUpper: "P60W",
      lowerIncl: true,
      upperIncl: true,
    },
    {
      parent: "PWD/|>P0W..<P60W|",
      tjson: {
        "@type": "C_DURATION",
        "rmTypeName": "DURATION",
        "patternedConstraint": "PWD",
        "constraint": [{
          "lower": "P0W",
          "upper": "P60W",
          "lowerIncluded": false,
          "upperIncluded": false,
        }],
      },
      expectedText: "value matches {PWD/|>P0W..<P60W|}",
      expectedPattern: "PWD",
      expectedLower: "P0W",
      expectedUpper: "P60W",
      lowerIncl: false,
      upperIncl: false,
    },
    {
      parent: "PYM",
      tjson: {
        "@type": "C_DURATION",
        "rmTypeName": "DURATION",
        "patternedConstraint": "PYM",
      },
      expectedText: "PYM",
      expectedPattern: "PYM",
    },
    {
      parent: "|>=P0M|",
      tjson: {
        "@type": "C_DURATION",
        "rmTypeName": "DURATION",
        "constraint": [{
          "lower": "P0M",
          "lowerIncluded": true,
          "upperUnbounded": true,
        }],
      },
      expectedText: "|>=P0M|",
    },
  ];

  for (const c of cases) {
    const ws = buildReproWorkspace(c.parent, c.tjson);
    const opt = ws.resolveOperational().operationalTemplate;
    const opt2 = new OPT2Serializer().serializeOperationalTemplate(opt);
    assertStringIncludes(opt2, c.expectedText);
    assertFalse(opt2.includes("NaN"));
    assertFalse(opt2.includes(`/${c.expectedPattern ?? "NO_PAT"}/`));

    const reparsed = parseTemplateInput(opt2);
    const dvs = findDurationObjects(reparsed.operationalTemplate?.definition);
    assertEquals(dvs.length, 1);
    const children = durationValueChildren(dvs[0]);
    assertEquals(children.length, 1);
    if (c.expectedPattern) {
      const prim = children[0] as openehr_am.C_PRIMITIVE_OBJECT;
      const dur = prim.item as openehr_am.C_DURATION & {
        pattern?: string;
        range?: {
          lower?: string;
          upper?: string;
          lower_included?: boolean;
          upper_included?: boolean;
        };
      };
      assertEquals(dur.pattern, c.expectedPattern);
      if (c.expectedLower) assertEquals(dur.range?.lower, c.expectedLower);
      if (c.expectedUpper) assertEquals(dur.range?.upper, c.expectedUpper);
      if (c.lowerIncl !== undefined) {
        assertEquals(dur.range?.lower_included, c.lowerIncl);
      }
      if (c.upperIncl !== undefined) {
        assertEquals(dur.range?.upper_included, c.upperIncl);
      }
    }
  }
});

Deno.test("#382: standalone ADL 1.4 duration and multi-line value constraints parse cleanly", () => {
  const adl14 = `archetype (adl_version=1.4)
\topenEHR-EHR-EVALUATION.standalone_dur.v1
concept
\t[at0000]
language
\toriginal_language = <[ISO_639-1::en]>
definition
\tEVALUATION[at0000] matches {
\t\tdata matches {
\t\t\tITEM_TREE[at0001] matches {
\t\t\t\titems cardinality matches {0..*; unordered} matches {
\t\t\t\t\tELEMENT[at0002] occurrences matches {0..1} matches {
\t\t\t\t\t\tvalue matches {
\t\t\t\t\t\t\tDV_DURATION matches {
\t\t\t\t\t\t\t\tvalue matches {
\t\t\t\t\t\t\t\t\tPYM/|>=P0M|
\t\t\t\t\t\t\t\t\t|>=P1M|
\t\t\t\t\t\t\t\t}
\t\t\t\t\t\t\t}
\t\t\t\t\t\t}
\t\t\t\t\t}
\t\t\t\t}
\t\t\t}
\t\t}
\t}
ontology
\tterm_definitions = <
\t\t["en"] = <
\t\t\titems = <
\t\t\t\t["at0000"] = <text = <"Test">>
\t\t\t\t["at0001"] = <text = <"Tree">>
\t\t\t\t["at0002"] = <text = <"Dur">>
\t\t\t>
\t\t>
\t>
`;

  const parsed = parseAdl(adl14);
  const dvs = findDurationObjects(parsed.archetype?.definition);
  assertEquals(dvs.length, 1);
  const children = durationValueChildren(dvs[0]);
  assertEquals(children.length, 2);

  const adl2 = new ADL2Serializer().serialize(parsed.archetype!);
  assertFalse(adl2.includes("/PYM/"));
  assertStringIncludes(adl2, "PYM/|>=P0M|");
  assertStringIncludes(adl2, "|>=P1M|");
  const reparsed = parseAdl(adl2);
  assertEquals(
    durationValueChildren(
      findDurationObjects(reparsed.archetype?.definition)[0],
    )
      .length,
    2,
  );
});

Deno.test("#382: Archie primitive_types.adls duration_attr* survive ADL2Serializer round-trip", async () => {
  const adl = await Deno.readTextFile(
    new URL(
      "../../archie-tests/primitives/openehr-TEST_PKG-WHOLE.primitive_types.v1.0.0.adls",
      import.meta.url,
    ),
  );
  const parsed = parseAdl(adl);
  assert(parsed.archetype?.definition);
  const adl2 = new ADL2Serializer().serialize(parsed.archetype);

  // Exclusive bounds must retain 'P', and pattern/range durations must not be /.../-wrapped.
  assertStringIncludes(adl2, "|>P38W..P39W4D|");
  assertStringIncludes(adl2, "|P38W..<P39W4D|");
  assertStringIncludes(adl2, "|>P38W..<P39W4D|");
  assertStringIncludes(adl2, "PWD/|P38W..P39W4D|");
  assertFalse(adl2.includes("/PWD/"));
  assertFalse(adl2.includes("/Pw/"));
  assertFalse(adl2.includes("NaN"));

  const reparsed = parseAdl(adl2);
  assertEquals(
    reparsed.archetype?.archetype_id?.value,
    "openehr-TEST_PKG-WHOLE.primitive_types.v1.0.0",
  );
  const attrs = reparsed.archetype?.definition?.attributes ?? [];
  const durAttrs = attrs.filter((a) =>
    a.rm_attribute_name?.startsWith("duration_attr")
  );
  assertEquals(durAttrs.length, 36);
});

Deno.test("#382: TemplateValidator enforces parsed PYM/|>=P0M| pattern and range", () => {
  const adl14 = `archetype (adl_version=1.4)
\topenEHR-EHR-EVALUATION.val_dur.v1
concept
\t[at0000]
language
\toriginal_language = <[ISO_639-1::en]>
definition
\tEVALUATION[at0000] matches {
\t\tdata matches {
\t\t\tITEM_TREE[at0001] matches {
\t\t\t\titems cardinality matches {0..*; unordered} matches {
\t\t\t\t\tELEMENT[at0002] occurrences matches {0..1} matches {
\t\t\t\t\t\tvalue matches {
\t\t\t\t\t\t\tDV_DURATION matches {
\t\t\t\t\t\t\t\tvalue matches {PYM/|>=P0M|}
\t\t\t\t\t\t\t}
\t\t\t\t\t\t}
\t\t\t\t\t}
\t\t\t\t}
\t\t\t}
\t\t}
\t}
ontology
\tterm_definitions = <
\t\t["en"] = <
\t\t\titems = <
\t\t\t\t["at0000"] = <text = <"Test">>
\t\t\t\t["at0001"] = <text = <"Tree">>
\t\t\t\t["at0002"] = <text = <"Dur">>
\t\t\t>
\t\t>
\t>
`;
  const arch = parseAdl(adl14).archetype!;
  const dv = findDurationObjects(arch.definition)[0];
  const validator = new TemplateValidator({ validateRMSpecification: false });

  const ok = validator.validateObject(
    { _type: "DV_DURATION", value: "P1Y2M" },
    dv,
  );
  assertEquals(ok.errors, []);

  const wrongUnits = validator.validateObject({
    _type: "DV_DURATION",
    value: "P2D",
  }, dv);
  assert(
    wrongUnits.errors.some((e) => e.constraintType === "temporal_pattern"),
  );

  const negative = validator.validateObject({
    _type: "DV_DURATION",
    value: "-P1M",
  }, dv);
  assert(negative.errors.some((e) => e.constraintType === "temporal_range"));
});
