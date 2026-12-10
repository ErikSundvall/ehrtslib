/**
 * ADL2 sibling order markers (`before [code]` / `after [code]`) on child
 * objects in specialised archetypes: parse into C_OBJECT.sibling_order,
 * survive cloning, and round-trip through ADL2Serializer.
 */

import { assert, assertEquals, assertStringIncludes } from "@std/assert";
import type * as openehr_am from "../../../am/openehr_am.ts";
import { cloneComplexObject } from "../../../am/util/aom_clone.ts";
import { ADL2Serializer } from "../../../generation/adl2_serializer.ts";
import { parseAdl } from "../../../parser/mod.ts";
import { ADL2Tokenizer } from "../../../parser/adl2_tokenizer.ts";
import { CadlParser } from "../../../parser/cadl_parser.ts";

function parseComplex(cadl: string): openehr_am.C_COMPLEX_OBJECT {
  return new CadlParser(new ADL2Tokenizer(cadl).tokenize())
    .parseComplexObject() as openehr_am.C_COMPLEX_OBJECT;
}

// Shape taken from SPLASH CKM-mirror output (path attribute, at-codes).
const PATH_ATTRIBUTE_SOURCE = `ADDRESS[at0000.1] matches {
  /details[at0001]/items matches {
    after [at0011]
    ELEMENT[at0.2] occurrences matches {0..1} matches {
      value matches {
        DV_TEXT[at0.3]
      }
    }
    before [at0003]
    ELEMENT[at0.4]
    ELEMENT[at0.5]
  }
}`;

// Ordinary attribute, id-codes.
const ATTRIBUTE_SOURCE = `CLUSTER[id1.1] matches {
  items matches {
    before [id2]
    ELEMENT[id0.1]
  }
}`;

function childrenOf(root: openehr_am.C_COMPLEX_OBJECT): openehr_am.C_OBJECT[] {
  return root.attributes?.[0]?.children ?? [];
}

Deno.test("sibling order on children of a differential path attribute", () => {
  const [after, before, unordered] = childrenOf(parseComplex(PATH_ATTRIBUTE_SOURCE));
  assertEquals(after.node_id, "at0.2");
  assertEquals(after.sibling_order?.is_before, false);
  assertEquals(after.sibling_order?.sibling_node_id, "at0011");
  assertEquals(after.sibling_order?.is_after().value, true);
  assertEquals(after.occurrences?.upper, 1);

  assertEquals(before.node_id, "at0.4");
  assertEquals(before.sibling_order?.is_before, true);
  assertEquals(before.sibling_order?.sibling_node_id, "at0003");

  assertEquals(unordered.node_id, "at0.5");
  assertEquals(unordered.sibling_order, undefined);
});

Deno.test("sibling order on children of an ordinary attribute", () => {
  const [child] = childrenOf(parseComplex(ATTRIBUTE_SOURCE));
  assertEquals(child.node_id, "id0.1");
  assertEquals(child.sibling_order?.is_before, true);
  assertEquals(child.sibling_order?.sibling_node_id, "id2");
});

Deno.test("cloning keeps sibling order as a separate copy", () => {
  const root = parseComplex(PATH_ATTRIBUTE_SOURCE);
  const [original] = childrenOf(root);
  const [copy] = childrenOf(cloneComplexObject(root));
  assertEquals(copy.sibling_order?.sibling_node_id, "at0011");
  assertEquals(copy.sibling_order?.is_before, false);
  assert(copy.sibling_order !== original.sibling_order);
});

Deno.test("ADL2Serializer writes sibling order and it parses back", () => {
  const archetype = `archetype (adl_version=2.4.0; rm_release=1.1.0)
    openEHR-EHR-CLUSTER.order_test-child.v1.0.0

specialize
    openEHR-EHR-CLUSTER.order_test.v1.0.0

language
    original_language = <[ISO_639-1::en]>

definition
    ${PATH_ATTRIBUTE_SOURCE.replace("ADDRESS[at0000.1]", "CLUSTER[at0000.1]")}

terminology
    term_definitions = <
        ["en"] = <
            ["at0000.1"] = <text = <"Child"> description = <"Child">>
            ["at0.2"] = <text = <"A"> description = <"A">>
            ["at0.4"] = <text = <"B"> description = <"B">>
            ["at0.5"] = <text = <"C"> description = <"C">>
        >
    >
`;
  const parsed = parseAdl(archetype).archetype!;
  const text = new ADL2Serializer().serialize(parsed);
  assertStringIncludes(text, "after [at0011]");
  assertStringIncludes(text, "before [at0003]");

  const again = parseAdl(text).archetype!;
  const [after, before, unordered] = childrenOf(
    again.definition as openehr_am.C_COMPLEX_OBJECT,
  );
  assertEquals(after.sibling_order?.sibling_node_id, "at0011");
  assertEquals(after.sibling_order?.is_before, false);
  assertEquals(before.sibling_order?.sibling_node_id, "at0003");
  assertEquals(before.sibling_order?.is_before, true);
  assertEquals(unordered.sibling_order, undefined);
});
