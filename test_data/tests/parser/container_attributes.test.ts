/**
 * ADL2 container attributes without `cardinality`: the RM decides whether an
 * attribute is multiple (`ITEM_TREE.items`), so the parser builds a
 * C_MULTIPLE_ATTRIBUTE and generated data carries a list.
 */

import { assert, assertEquals, assertInstanceOf } from "@std/assert";
import * as openehr_am from "../../../am/openehr_am.ts";
import { flattenToOperationalTemplate } from "../../../am/util/flattening/template_flattener.ts";
import { ADL2Serializer } from "../../../generation/adl2_serializer.ts";
import { RMInstanceGenerator } from "../../../generation/rm_instance_generator.ts";
import { ADL2Tokenizer } from "../../../parser/adl2_tokenizer.ts";
import { CadlParser } from "../../../parser/cadl_parser.ts";
import { parseAdl } from "../../../parser/mod.ts";
import { TemplateValidator } from "../../../validation/template_validator.ts";

function cadl(source: string): openehr_am.C_COMPLEX_OBJECT {
  return new CadlParser(new ADL2Tokenizer(source).tokenize())
    .parseComplexObject() as openehr_am.C_COMPLEX_OBJECT;
}

function attribute(obj: openehr_am.C_OBJECT, name: string) {
  return (obj as openehr_am.C_COMPLEX_OBJECT).attributes?.find((a) =>
    a.rm_attribute_name === name
  );
}

const TREE = `ITEM_TREE[id4] matches {
  items existence matches {0..1} matches {
    ELEMENT[id5] occurrences matches {1} matches {
      value matches {
        DV_TEXT[id6]
      }
    }
  }
}`;

Deno.test("an RM container attribute without cardinality parses as C_MULTIPLE_ATTRIBUTE", () => {
  const tree = cadl(TREE);
  const items = attribute(tree, "items")!;
  assertInstanceOf(items, openehr_am.C_MULTIPLE_ATTRIBUTE);
  assertEquals(items.cardinality, undefined);
  assertEquals(items.existence?.upper, 1);
  assertEquals(items.children?.map((c) => c.node_id), ["id5"]);
  // ELEMENT.value is single-valued in the RM.
  const value = attribute(items.children![0], "value")!;
  assertInstanceOf(value, openehr_am.C_SINGLE_ATTRIBUTE);
});

Deno.test("serialising does not invent a cardinality clause", () => {
  // deno-lint-ignore no-explicit-any
  const text = (new ADL2Serializer() as any).serializeCObject(cadl(TREE), 0) as string;
  assert(!text.includes("cardinality"), text);
});

Deno.test("data generated from an archetype without cardinality clauses holds lists", () => {
  const archetype = parseAdl(
    Deno.readTextFileSync(
      new URL(
        "../../adl2/ckm_mirror_252/openEHR-EHR-OBSERVATION.faeces.v1.0.0.adls",
        import.meta.url,
      ),
    ),
  ).archetype!;
  const opt = flattenToOperationalTemplate(archetype, { resolve: () => undefined });
  const instance = new RMInstanceGenerator({ mode: "maximal" }).generate(opt);
  const items = instance.data.events[0].data.items;
  assert(Array.isArray(items), JSON.stringify(items).slice(0, 200));
  const listErrors = new TemplateValidator().validate(instance, opt).errors
    .filter((e) => e.message.includes("must be a List"));
  assertEquals(listErrors, []);
});
