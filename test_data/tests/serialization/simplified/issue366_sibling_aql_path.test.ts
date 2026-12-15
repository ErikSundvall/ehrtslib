/**
 * Regression test for #366: when an OPT constrains two sibling ELEMENTs with
 * the same node id and fixed name (producing two Web Template nodes with the
 * same `aqlPath`, e.g. `DV_CODED_TEXT` + `DV_TEXT`), FLAT/STRUCTURED
 * serialization must route each RM value exclusively to the best-matching
 * sibling instead of duplicating it onto the incompatible sibling.
 */
import { assert, assertEquals } from "@std/assert";
import { parseOptXml } from "../../../../parser/legacy/opt_xml_parser.ts";
import {
  buildWebTemplate,
  deserializeFromFlat,
  deserializeFromFlatWithIssues,
  deserializeFromStructured,
  serializeToFlat,
  serializeToStructured,
  validateFlatPayload,
} from "../../../../serialization/simplified/mod.ts";

function buildSpecimenOptXml(codedFirst: boolean): string {
  const occ1 = `<occurrences><lower_included>true</lower_included><upper_included>true</upper_included><lower_unbounded>false</lower_unbounded><upper_unbounded>false</upper_unbounded><lower>1</lower><upper>1</upper></occurrences>`;
  const occ01 = `<occurrences><lower_included>true</lower_included><upper_included>true</upper_included><lower_unbounded>false</lower_unbounded><upper_unbounded>false</upper_unbounded><lower>0</lower><upper>1</upper></occurrences>`;
  const ex01 = `<existence><lower_included>true</lower_included><upper_included>true</upper_included><lower_unbounded>false</lower_unbounded><upper_unbounded>false</upper_unbounded><lower>0</lower><upper>1</upper></existence>`;
  const ex1 = `<existence><lower_included>true</lower_included><upper_included>true</upper_included><lower_unbounded>false</lower_unbounded><upper_unbounded>false</upper_unbounded><lower>1</lower><upper>1</upper></existence>`;
  const fixedName = `<attributes xsi:type="C_SINGLE_ATTRIBUTE"><rm_attribute_name>name</rm_attribute_name>${ex1}<match_negated>false</match_negated><children xsi:type="C_COMPLEX_OBJECT"><rm_type_name>DV_TEXT</rm_type_name>${occ1}<node_id></node_id><attributes xsi:type="C_SINGLE_ATTRIBUTE"><rm_attribute_name>value</rm_attribute_name>${ex1}<match_negated>false</match_negated><children xsi:type="C_PRIMITIVE_OBJECT"><rm_type_name>STRING</rm_type_name>${occ1}<node_id></node_id><item xsi:type="C_STRING"><list>Adequacy for testing</list></item></children></attributes></children></attributes>`;

  const codedElement = `<children xsi:type="C_COMPLEX_OBJECT">
    <rm_type_name>ELEMENT</rm_type_name>${occ01}<node_id>at0041</node_id>
    <attributes xsi:type="C_SINGLE_ATTRIBUTE"><rm_attribute_name>value</rm_attribute_name>${ex01}<match_negated>false</match_negated>
      <children xsi:type="C_COMPLEX_OBJECT"><rm_type_name>DV_CODED_TEXT</rm_type_name>${occ1}<node_id></node_id>
        <attributes xsi:type="C_SINGLE_ATTRIBUTE"><rm_attribute_name>defining_code</rm_attribute_name>${ex1}<match_negated>false</match_negated>
          <children xsi:type="C_CODE_REFERENCE"><rm_type_name>CODE_PHRASE</rm_type_name>${occ01}<node_id></node_id>
            <referenceSetUri>ValueSet/$expand?url=http://hl7.org/fhir/ValueSet/specimen-status</referenceSetUri>
          </children>
        </attributes>
      </children>
    </attributes>
    ${fixedName}
  </children>`;

  const textElement = `<children xsi:type="C_COMPLEX_OBJECT">
    <rm_type_name>ELEMENT</rm_type_name>${occ01}<node_id>at0041</node_id>
    <attributes xsi:type="C_SINGLE_ATTRIBUTE"><rm_attribute_name>value</rm_attribute_name>${ex01}<match_negated>false</match_negated>
      <children xsi:type="C_COMPLEX_OBJECT"><rm_type_name>DV_TEXT</rm_type_name>${occ1}<node_id></node_id></children>
    </attributes>
    ${fixedName}
  </children>`;

  const elements = codedFirst ? `${codedElement}${textElement}` : `${textElement}${codedElement}`;

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<template xmlns="http://schemas.openehr.org/v1" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <language><terminology_id><value>ISO_639-1</value></terminology_id><code_string>en</code_string></language>
  <template_id><value>KDS_Specimen_Sibling_Test</value></template_id>
  <concept>Laborbericht</concept>
  <definition>
    <rm_type_name>COMPOSITION</rm_type_name>${occ1}<node_id>at0000</node_id>
    <archetype_id><value>openEHR-EHR-COMPOSITION.report-result.v1</value></archetype_id>
    <attributes xsi:type="C_SINGLE_ATTRIBUTE"><rm_attribute_name>category</rm_attribute_name>${ex1}<match_negated>false</match_negated>
      <children xsi:type="C_COMPLEX_OBJECT"><rm_type_name>DV_CODED_TEXT</rm_type_name>${occ1}<node_id></node_id>
        <attributes xsi:type="C_SINGLE_ATTRIBUTE"><rm_attribute_name>defining_code</rm_attribute_name>${ex1}<match_negated>false</match_negated>
          <children xsi:type="C_CODE_PHRASE"><rm_type_name>CODE_PHRASE</rm_type_name>${occ1}<node_id></node_id>
            <terminology_id><value>openehr</value></terminology_id><code_list>433</code_list>
          </children>
        </attributes>
      </children>
    </attributes>
    <attributes xsi:type="C_MULTIPLE_ATTRIBUTE"><rm_attribute_name>content</rm_attribute_name>${ex01}<match_negated>false</match_negated>
      <cardinality><is_ordered>false</is_ordered><is_unique>false</is_unique><interval><lower_included>true</lower_included><lower_unbounded>false</lower_unbounded><upper_unbounded>true</upper_unbounded><lower>0</lower></interval></cardinality>
      <children xsi:type="C_ARCHETYPE_ROOT">
        <rm_type_name>OBSERVATION</rm_type_name>${occ01}<node_id>at0000</node_id>
        <archetype_id><value>openEHR-EHR-OBSERVATION.laboratory_test_result.v1</value></archetype_id>
        <attributes xsi:type="C_SINGLE_ATTRIBUTE"><rm_attribute_name>data</rm_attribute_name>${ex1}<match_negated>false</match_negated>
          <children xsi:type="C_COMPLEX_OBJECT"><rm_type_name>HISTORY</rm_type_name>${occ1}<node_id>at0001</node_id>
            <attributes xsi:type="C_MULTIPLE_ATTRIBUTE"><rm_attribute_name>events</rm_attribute_name>${ex01}<match_negated>false</match_negated>
              <cardinality><is_ordered>false</is_ordered><is_unique>false</is_unique><interval><lower_included>true</lower_included><lower_unbounded>false</lower_unbounded><upper_unbounded>true</upper_unbounded><lower>0</lower></interval></cardinality>
              <children xsi:type="C_COMPLEX_OBJECT"><rm_type_name>POINT_EVENT</rm_type_name>${occ01}<node_id>at0002</node_id>
                <attributes xsi:type="C_SINGLE_ATTRIBUTE"><rm_attribute_name>data</rm_attribute_name>${ex1}<match_negated>false</match_negated>
                  <children xsi:type="C_COMPLEX_OBJECT"><rm_type_name>ITEM_TREE</rm_type_name>${occ1}<node_id>at0003</node_id>
                    <attributes xsi:type="C_MULTIPLE_ATTRIBUTE"><rm_attribute_name>items</rm_attribute_name>${ex01}<match_negated>false</match_negated>
                      <cardinality><is_ordered>false</is_ordered><is_unique>false</is_unique><interval><lower_included>true</lower_included><lower_unbounded>false</lower_unbounded><upper_unbounded>true</upper_unbounded><lower>0</lower></interval></cardinality>
                      <children xsi:type="C_ARCHETYPE_ROOT">
                        <rm_type_name>CLUSTER</rm_type_name>${occ01}<node_id>at0000</node_id>
                        <archetype_id><value>openEHR-EHR-CLUSTER.specimen.v1</value></archetype_id>
                        <attributes xsi:type="C_MULTIPLE_ATTRIBUTE"><rm_attribute_name>items</rm_attribute_name>${ex01}<match_negated>false</match_negated>
                          <cardinality><is_ordered>false</is_ordered><is_unique>false</is_unique><interval><lower_included>true</lower_included><lower_unbounded>false</lower_unbounded><upper_unbounded>true</upper_unbounded><lower>0</lower></interval></cardinality>
                          ${elements}
                        </attributes>
                        <term_definitions code="at0000"><items id="text">Specimen</items></term_definitions>
                        <term_definitions code="at0041"><items id="text">Adequacy for testing</items></term_definitions>
                        <term_definitions code="at0062"><items id="text">Satisfactory</items></term_definitions>
                      </children>
                    </attributes>
                    <term_definitions code="at0003"><items id="text">Tree</items></term_definitions>
                  </children>
                </attributes>
                <term_definitions code="at0002"><items id="text">Any event</items></term_definitions>
              </children>
            </attributes>
            <term_definitions code="at0001"><items id="text">History</items></term_definitions>
          </children>
        </attributes>
        <term_definitions code="at0000"><items id="text">Laboratory test result</items></term_definitions>
      </children>
    </attributes>
    <term_definitions code="at0000"><items id="text">Laborbericht</items></term_definitions>
  </definition>
</template>`;
}

function makeComposition(element: Record<string, unknown>) {
  return {
    _type: "COMPOSITION",
    archetype_node_id: "openEHR-EHR-COMPOSITION.report-result.v1",
    name: { _type: "DV_TEXT", value: "Laborbericht" },
    archetype_details: {
      archetype_id: { value: "openEHR-EHR-COMPOSITION.report-result.v1" },
      template_id: { value: "KDS_Specimen_Sibling_Test" },
      rm_version: "1.0.4",
    },
    language: {
      _type: "CODE_PHRASE",
      terminology_id: { _type: "TERMINOLOGY_ID", value: "ISO_639-1" },
      code_string: "en",
    },
    territory: {
      _type: "CODE_PHRASE",
      terminology_id: { _type: "TERMINOLOGY_ID", value: "ISO_3166-1" },
      code_string: "DE",
    },
    category: {
      _type: "DV_CODED_TEXT",
      value: "event",
      defining_code: {
        _type: "CODE_PHRASE",
        terminology_id: { _type: "TERMINOLOGY_ID", value: "openehr" },
        code_string: "433",
      },
    },
    composer: { _type: "PARTY_IDENTIFIED", name: "Test Lab" },
    context: {
      _type: "EVENT_CONTEXT",
      start_time: { _type: "DV_DATE_TIME", value: "2024-08-22T08:30:00Z" },
      setting: {
        _type: "DV_CODED_TEXT",
        value: "other care",
        defining_code: {
          _type: "CODE_PHRASE",
          terminology_id: { _type: "TERMINOLOGY_ID", value: "openehr" },
          code_string: "238",
        },
      },
    },
    content: [
      {
        _type: "OBSERVATION",
        archetype_node_id: "openEHR-EHR-OBSERVATION.laboratory_test_result.v1",
        name: { _type: "DV_TEXT", value: "Laboratory test result" },
        language: {
          _type: "CODE_PHRASE",
          terminology_id: { _type: "TERMINOLOGY_ID", value: "ISO_639-1" },
          code_string: "en",
        },
        encoding: {
          _type: "CODE_PHRASE",
          terminology_id: { _type: "TERMINOLOGY_ID", value: "IANA_character-sets" },
          code_string: "UTF-8",
        },
        subject: { _type: "PARTY_SELF" },
        data: {
          _type: "HISTORY",
          archetype_node_id: "at0001",
          name: { _type: "DV_TEXT", value: "History" },
          origin: { _type: "DV_DATE_TIME", value: "2024-08-22T08:30:00Z" },
          events: [
            {
              _type: "POINT_EVENT",
              archetype_node_id: "at0002",
              name: { _type: "DV_TEXT", value: "Any event" },
              time: { _type: "DV_DATE_TIME", value: "2024-08-22T08:30:00Z" },
              data: {
                _type: "ITEM_TREE",
                archetype_node_id: "at0003",
                name: { _type: "DV_TEXT", value: "Tree" },
                items: [
                  {
                    _type: "CLUSTER",
                    archetype_node_id: "openEHR-EHR-CLUSTER.specimen.v1",
                    name: { _type: "DV_TEXT", value: "Specimen" },
                    items: [element],
                  },
                ],
              },
            },
          ],
        },
      },
    ],
  };
}

function getSpecimenElement(comp: Record<string, unknown>): Record<string, unknown> {
  const obs = (comp.content as Record<string, unknown>[])[0];
  const history = obs.data as Record<string, unknown>;
  const event = (history.events as Record<string, unknown>[])[0];
  const tree = event.data as Record<string, unknown>;
  const cluster = (tree.items as Record<string, unknown>[])[0];
  return (cluster.items as Record<string, unknown>[])[0];
}

const optCodedFirst = parseOptXml(buildSpecimenOptXml(true)).operationalTemplate!;
const wtCodedFirst = buildWebTemplate(optCodedFirst);

Deno.test("#366: DV_CODED_TEXT with local code routes only to coded sibling and round-trips", () => {
  const comp = makeComposition({
    _type: "ELEMENT",
    archetype_node_id: "at0041",
    name: { _type: "DV_TEXT", value: "Adequacy for testing" },
    value: {
      _type: "DV_CODED_TEXT",
      value: "Satisfactory ",
      defining_code: {
        _type: "CODE_PHRASE",
        terminology_id: { _type: "TERMINOLOGY_ID", value: "local" },
        code_string: "at0062",
      },
    },
  });

  const flat = serializeToFlat(comp, wtCodedFirst);
  const codedKeys = Object.keys(flat).filter((k) => k.includes("adequacy_for_testing"));
  assertEquals(codedKeys.some((k) => k.includes("adequacy_for_testing_1")), false);
  assertEquals(
    flat["laborbericht/laboratory_test_result/specimen/adequacy_for_testing|code"],
    "at0062",
  );
  assertEquals(
    flat["laborbericht/laboratory_test_result/specimen/adequacy_for_testing|terminology"],
    "local",
  );
  assertEquals(
    flat["laborbericht/laboratory_test_result/specimen/adequacy_for_testing|value"],
    "Satisfactory ",
  );

  const validation = validateFlatPayload(flat, wtCodedFirst);
  assert(validation.valid, JSON.stringify(validation.errors));

  const roundTripped = deserializeFromFlat(flat, wtCodedFirst);
  const el = getSpecimenElement(roundTripped);
  const val = el.value as Record<string, unknown>;
  assertEquals(val._type, "DV_CODED_TEXT");
  assertEquals(val.value, "Satisfactory ");
  const dc = val.defining_code as Record<string, unknown>;
  assertEquals(dc.code_string, "at0062");
  assertEquals((dc.terminology_id as Record<string, unknown>).value, "local");

  const structured = serializeToStructured(comp, wtCodedFirst);
  const fromStructured = deserializeFromStructured(structured, wtCodedFirst);
  const sEl = getSpecimenElement(fromStructured);
  const sVal = sEl.value as Record<string, unknown>;
  assertEquals(sVal._type, "DV_CODED_TEXT");
  assertEquals((sVal.defining_code as Record<string, unknown>).code_string, "at0062");
});

Deno.test("#366: plain DV_TEXT routes only to DV_TEXT sibling without emitting |other", () => {
  const comp = makeComposition({
    _type: "ELEMENT",
    archetype_node_id: "at0041",
    name: { _type: "DV_TEXT", value: "Adequacy for testing" },
    value: {
      _type: "DV_TEXT",
      value: "Sample looks okay",
    },
  });

  const flat = serializeToFlat(comp, wtCodedFirst);
  const keys = Object.keys(flat).filter((k) => k.includes("adequacy_for_testing"));
  assertEquals(keys, [
    "laborbericht/laboratory_test_result/specimen/adequacy_for_testing_1",
  ]);
  assertEquals(
    flat["laborbericht/laboratory_test_result/specimen/adequacy_for_testing_1"],
    "Sample looks okay",
  );

  const roundTripped = deserializeFromFlat(flat, wtCodedFirst);
  const el = getSpecimenElement(roundTripped);
  const val = el.value as Record<string, unknown>;
  assertEquals(val._type, "DV_TEXT");
  assertEquals(val.value, "Sample looks okay");
});

Deno.test("#366: null_flavour-only ELEMENT is emitted once across siblings", () => {
  const comp = makeComposition({
    _type: "ELEMENT",
    archetype_node_id: "at0041",
    name: { _type: "DV_TEXT", value: "Adequacy for testing" },
    null_flavour: {
      _type: "DV_CODED_TEXT",
      value: "no information",
      defining_code: {
        _type: "CODE_PHRASE",
        terminology_id: { _type: "TERMINOLOGY_ID", value: "openehr" },
        code_string: "271",
      },
    },
  });

  const flat = serializeToFlat(comp, wtCodedFirst);
  const nfKeys = Object.keys(flat).filter((k) => k.includes("adequacy_for_testing"));
  assertEquals(nfKeys.some((k) => k.includes("adequacy_for_testing_1")), false);
  assert(nfKeys.some((k) => k.includes("adequacy_for_testing/_null_flavour|code")));

  const roundTripped = deserializeFromFlat(flat, wtCodedFirst);
  const el = getSpecimenElement(roundTripped);
  const nf = el.null_flavour as Record<string, unknown>;
  assertEquals((nf.defining_code as Record<string, unknown>).code_string, "271");
});

Deno.test("#366: reversed sibling order (DV_TEXT first, DV_CODED_TEXT second) routes DV_CODED_TEXT to exact sibling", () => {
  const optTextFirst = parseOptXml(buildSpecimenOptXml(false)).operationalTemplate!;
  const wtTextFirst = buildWebTemplate(optTextFirst);

  const comp = makeComposition({
    _type: "ELEMENT",
    archetype_node_id: "at0041",
    name: { _type: "DV_TEXT", value: "Adequacy for testing" },
    value: {
      _type: "DV_CODED_TEXT",
      value: "Satisfactory ",
      defining_code: {
        _type: "CODE_PHRASE",
        terminology_id: { _type: "TERMINOLOGY_ID", value: "local" },
        code_string: "at0062",
      },
    },
  });

  const flat = serializeToFlat(comp, wtTextFirst);
  const keys = Object.keys(flat).filter((k) => k.includes("adequacy_for_testing"));
  // DV_CODED_TEXT is the second sibling (`adequacy_for_testing_1`), so exact type match wins over subtype DV_TEXT.
  assert(keys.every((k) => k.includes("adequacy_for_testing_1|")));

  const { composition, issues } = deserializeFromFlatWithIssues(flat, wtTextFirst);
  assertEquals(issues.filter((i) => i.severity === "error"), []);
  const el = getSpecimenElement(composition);
  const val = el.value as Record<string, unknown>;
  assertEquals(val._type, "DV_CODED_TEXT");
  assertEquals((val.defining_code as Record<string, unknown>).code_string, "at0062");
});

Deno.test("#366: ehrbase dialect round-trips DV_CODED_TEXT sibling cleanly", () => {
  const wtEhrbase = buildWebTemplate(optCodedFirst, { dialect: "ehrbase" });
  const comp = makeComposition({
    _type: "ELEMENT",
    archetype_node_id: "at0041",
    name: { _type: "DV_TEXT", value: "Adequacy for testing" },
    value: {
      _type: "DV_CODED_TEXT",
      value: "Satisfactory ",
      defining_code: {
        _type: "CODE_PHRASE",
        terminology_id: { _type: "TERMINOLOGY_ID", value: "local" },
        code_string: "at0062",
      },
    },
  });

  const flat = serializeToFlat(comp, wtEhrbase);
  const keys = Object.keys(flat).filter((k) => k.includes("adequacy_for_testing"));
  assertEquals(keys.some((k) => k.includes("adequacy_for_testing2")), false);

  const { composition, issues } = deserializeFromFlatWithIssues(flat, wtEhrbase, {
    dialect: "ehrbase",
  });
  assertEquals(issues.filter((i) => i.severity === "error"), []);
  const el = getSpecimenElement(composition);
  const val = el.value as Record<string, unknown>;
  assertEquals(val._type, "DV_CODED_TEXT");
  assertEquals((val.defining_code as Record<string, unknown>).code_string, "at0062");
});
