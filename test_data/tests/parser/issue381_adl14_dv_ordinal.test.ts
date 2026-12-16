/**
 * #381: ADL 1.4 `DV_ORDINAL` shorthand (`0|[local::at0005], …`) conversion to
 * ADL2 `[value, symbol]` tuple form without disturbing ADL2 sources.
 */

import {
  assert,
  assertEquals,
  assertInstanceOf,
  assertStringIncludes,
} from "@std/assert";
import * as openehr_am from "../../../am/openehr_am.ts";
import { ADL2Serializer } from "../../../generation/adl2_serializer.ts";
import { OPT2Serializer } from "../../../generation/opt2_serializer.ts";
import { convertAdl14ToAdl2 } from "../../../parser/adl14_to_adl2_converter.ts";
import { parseAdl } from "../../../parser/mod.ts";

function findOrdinals(
  node: unknown,
): Array<
  openehr_am.C_ORDINAL & {
    list?: openehr_am.ORDINAL[];
    attribute_tuples?: openehr_am.C_ATTRIBUTE_TUPLE[];
  }
> {
  const out: Array<
    openehr_am.C_ORDINAL & {
      list?: openehr_am.ORDINAL[];
      attribute_tuples?: openehr_am.C_ATTRIBUTE_TUPLE[];
    }
  > = [];
  const walk = (x: unknown) => {
    if (!x || typeof x !== "object") return;
    if (x instanceof openehr_am.C_ORDINAL) {
      out.push(
        x as openehr_am.C_ORDINAL & {
          list?: openehr_am.ORDINAL[];
          attribute_tuples?: openehr_am.C_ATTRIBUTE_TUPLE[];
        },
      );
      return;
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

const REPRO_ADL14 = `archetype (adl_version=1.4)
\topenEHR-EHR-OBSERVATION.repro_ordinal.v1
concept
\t[at0000]
language
\toriginal_language = <[ISO_639-1::en]>
definition
\tOBSERVATION[at0000] matches {
\t\tdata matches {
\t\t\tHISTORY[at0001] matches {
\t\t\t\tevents cardinality matches {1..*; unordered} matches {
\t\t\t\t\tEVENT[at0002] matches {
\t\t\t\t\t\tdata matches {
\t\t\t\t\t\t\tITEM_TREE[at0003] matches {
\t\t\t\t\t\t\t\titems cardinality matches {0..*; unordered} matches {
\t\t\t\t\t\t\t\t\tELEMENT[at0004] occurrences matches {0..1} matches {
\t\t\t\t\t\t\t\t\t\tvalue matches {
\t\t\t\t\t\t\t\t\t\t\t0|[local::at0005],
\t\t\t\t\t\t\t\t\t\t\t1|[local::at0006]
\t\t\t\t\t\t\t\t\t\t}
\t\t\t\t\t\t\t\t\t}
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
\t\t\t\t["at0001"] = <text = <"History">>
\t\t\t\t["at0002"] = <text = <"Any event">>
\t\t\t\t["at0003"] = <text = <"Tree">>
\t\t\t\t["at0004"] = <text = <"Strength">>
\t\t\t\t["at0005"] = <text = <"None">>
\t\t\t\t["at0006"] = <text = <"Mild">>
\t\t\t>
\t\t>
\t>
`;

Deno.test("#381: ADL 1.4 DV_ORDINAL shorthand parses and round-trips via ADL2Serializer & OPT2Serializer", () => {
  const parsed = parseAdl(REPRO_ADL14);
  assertEquals(parsed.detectedVersion, "1.4");
  assert(parsed.convertedFrom14);
  const ordinals = findOrdinals(parsed.archetype?.definition);
  assertEquals(ordinals.length, 1);

  const ord = ordinals[0];
  assertInstanceOf(ord, openehr_am.C_ORDINAL);
  assertEquals(ord.attribute_tuples?.length, 1);
  assertEquals(ord.list?.map((i) => i.value), [0, 1]);
  assertEquals(ord.list?.map((i) => i.symbol?.code_string), [
    "at0005",
    "at0006",
  ]);
  assertEquals(ord.list?.map((i) => i.symbol?.terminology_id?.value), [
    "local",
    "local",
  ]);

  const adl2 = new ADL2Serializer().serialize(parsed.archetype!);
  assertStringIncludes(adl2, "DV_ORDINAL matches {");
  assertStringIncludes(adl2, "[value, symbol] matches {");
  const reparsed = parseAdl(adl2);
  assertEquals(
    findOrdinals(reparsed.archetype?.definition)[0]?.list?.map((i) => i.value),
    [0, 1],
  );

  // Also round-trip via OPT2Serializer.
  const opt = new openehr_am.OPERATIONAL_TEMPLATE();
  opt.archetype_id = parsed.archetype!.archetype_id;
  opt.original_language = parsed.archetype!.original_language;
  opt.definition = parsed.archetype!.definition;
  opt.ontology = parsed.archetype!.ontology;
  const opt2 = new OPT2Serializer().serializeOperationalTemplate(opt);
  assertStringIncludes(opt2, "[value, symbol] matches {");
  const reparsedOpt = parseAdl(opt2);
  assertEquals(
    findOrdinals(reparsedOpt.operationalTemplate?.definition)[0]?.list?.map((
      i,
    ) => i.symbol?.code_string),
    ["at0005", "at0006"],
  );
});

Deno.test("#381: CKM-style comments, negative/+ values, assumed value, external terminology, mixed siblings", () => {
  const adl14 = `archetype (adl_version=1.4)
\topenEHR-EHR-CLUSTER.ordinal_variants.v1
concept
\t[at0000]
language
\toriginal_language = <[ISO_639-1::en]>
definition
\tCLUSTER[at0000] matches {
\t\titems cardinality matches {0..*; unordered} matches {
\t\t\tELEMENT[at0001] occurrences matches {0..1} matches {
\t\t\t\tvalue matches {
\t\t\t\t\t-5|[local::at0002], \t-- Severe deficit
\t\t\t\t\t0|[local::at0003], \t-- Normal
\t\t\t\t\t+1|[SNOMED-CT::12345]; \t-- Elevated
\t\t\t\t\t0 \t-- Assumed normal
\t\t\t\t}
\t\t\t}
\t\t\tELEMENT[at0004] occurrences matches {0..1} matches {
\t\t\t\tvalue matches {
\t\t\t\t\t0|[local::at0005],
\t\t\t\t\t1|[local::at0006],
\t\t\t\t\tDV_TEXT matches {*}
\t\t\t\t}
\t\t\t}
\t\t}
\t}
ontology
\tterm_definitions = <
\t\t["en"] = <
\t\t\titems = <
\t\t\t\t["at0000"] = <text = <"Root">>
\t\t\t\t["at0001"] = <text = <"Score">>
\t\t\t\t["at0002"] = <text = <"Deficit">>
\t\t\t\t["at0003"] = <text = <"Normal">>
\t\t\t\t["at0004"] = <text = <"Mixed">>
\t\t\t\t["at0005"] = <text = <"Low">>
\t\t\t\t["at0006"] = <text = <"High">>
\t\t\t>
\t\t>
\t>
`;

  const parsed = parseAdl(adl14);
  const ordinals = findOrdinals(parsed.archetype?.definition);
  assertEquals(ordinals.length, 2);

  const first = ordinals[0];
  assertEquals(first.list?.map((i) => i.value), [-5, 0, 1]);
  assertEquals(first.list?.map((i) => i.symbol?.code_string), [
    "at0002",
    "at0003",
    "12345",
  ]);
  assertEquals(first.list?.map((i) => i.symbol?.terminology_id?.value), [
    "local",
    "local",
    "SNOMED-CT",
  ]);
  const assumed = first.assumed_value as unknown as
    | openehr_am.ORDINAL
    | undefined;
  assertEquals(assumed?.value, 0);
  assertEquals(assumed?.symbol?.code_string, "at0003");

  // Mixed siblings under ELEMENT[at0004].value: C_ORDINAL + DV_TEXT.
  const items = (parsed.archetype?.definition?.attributes?.[0] as {
    children?: openehr_am.C_COMPLEX_OBJECT[];
  })?.children ?? [];
  const mixedChildren = (items[1]?.attributes?.[0] as {
    children?: openehr_am.C_OBJECT[];
  })?.children ?? [];
  assertEquals(mixedChildren.length, 2);
  assertInstanceOf(mixedChildren[0], openehr_am.C_ORDINAL);
  assertEquals(mixedChildren[1].rm_type_name, "DV_TEXT");

  // Round-trip preserves assumed value.
  const adl2 = new ADL2Serializer().serialize(parsed.archetype!);
  assertStringIncludes(adl2, "{|0|; 0}");
  const reparsed = parseAdl(adl2);
  const reparsedAssumed = findOrdinals(reparsed.archetype?.definition)[0]
    ?.assumed_value as unknown as openehr_am.ORDINAL | undefined;
  assertEquals(reparsedAssumed?.value, 0);
});

Deno.test("#381: id-coded mode maps ordinal symbol codes in sync with terminology keys", () => {
  const parsed = parseAdl(REPRO_ADL14, { adl2CodingSystem: "id-coded" });
  assertEquals(parsed.archetype?.definition?.node_id, "id1");

  const ord = findOrdinals(parsed.archetype?.definition)[0];
  assert(ord);
  assertEquals(ord.list?.map((i) => i.value), [0, 1]);
  assertEquals(ord.list?.map((i) => i.symbol?.code_string), ["at6", "at7"]);

  const termEn = (parsed.archetype?.ontology as {
    term_definitions?: Record<string, Record<string, { text?: string }>>;
  })?.term_definitions?.en ?? {};
  assertEquals(termEn.at6?.text, "None");
  assertEquals(termEn.at7?.text, "Mild");
  assertEquals(termEn.id5?.text, "Strength");
});

Deno.test("#381: ADL2 source with [value, symbol] tuple passes through convertAdl14ToAdl2 untouched", () => {
  const adl2 = `archetype (adl_version=2.0.5)
\topenEHR-EHR-ELEMENT.adl2_ordinal.v1.0.0

language
\toriginal_language = <[ISO_639-1::en]>

definition
\tELEMENT[id1] matches {
\t\tvalue matches {
\t\t\tDV_ORDINAL matches {
\t\t\t\t[value, symbol] matches {
\t\t\t\t\t[{0}, {[at2]}],
\t\t\t\t\t[{1}, {[at3]}]
\t\t\t\t}
\t\t\t}
\t\t}
\t}

terminology
\tterm_definitions = <
\t\t["en"] = <
\t\t\t["id1"] = <text = <"Root">>
\t\t\t["at2"] = <text = <"No">>
\t\t\t["at3"] = <text = <"Yes">>
\t\t>
\t>
`;
  const conv = convertAdl14ToAdl2(adl2);
  assertEquals(conv.converted, false);
  assertEquals(conv.adl2Text, adl2);
});
