/**
 * A DV_QUANTITY constrained by separate attributes with a single unit
 * (`units matches {"cc3"}`) keeps that unit, also with an assumed value
 * (`units matches {"cc3"; "cc3"}`). A single precision value
 * (`precision matches {2}`) is kept as a point interval, and the ADL2
 * serializer writes the assumed values back.
 */

import { assertEquals, assertInstanceOf } from "@std/assert";
import * as openehr_am from "../../../am/openehr_am.ts";
import { ADL2Serializer } from "../../../generation/adl2_serializer.ts";
import { ADL2Tokenizer } from "../../../parser/adl2_tokenizer.ts";
import { CadlParser } from "../../../parser/cadl_parser.ts";

type Quantity = openehr_am.C_QUANTITY & {
  list?: openehr_am.C_QUANTITY_ITEM[];
  assumed_value?: { units?: string; magnitude?: number; precision?: number };
};

function quantity(units: string): Quantity {
  const source = `DV_QUANTITY[id1] matches {
    property matches {[at1]}
    magnitude matches {|0.5..5.0|; 0.5}
    units matches ${units}
    precision matches {2; 2}
  }`;
  const q = new CadlParser(new ADL2Tokenizer(source).tokenize())
    .parseComplexObject();
  assertInstanceOf(q, openehr_am.C_QUANTITY);
  return q as Quantity;
}

Deno.test("a single unit is kept", () => {
  const q = quantity(`{"cc3"}`);
  assertEquals(q.list?.map((i) => i.units), ["cc3"]);
  assertEquals(q.list?.[0].magnitude?.lower, 0.5);
  assertEquals(q.list?.[0].precision?.lower, 2);
  assertEquals(q.list?.[0].precision?.upper, 2);
  assertEquals(q.assumed_value, { magnitude: 0.5, precision: 2 });
});

Deno.test("a single unit with an assumed value parses", () => {
  const q = quantity(`{"cc3"; "cc3"}`);
  assertEquals(q.list?.map((i) => i.units), ["cc3"]);
  assertEquals(q.assumed_value, { magnitude: 0.5, units: "cc3", precision: 2 });
});

Deno.test("a unit list takes an assumed value", () => {
  const q = quantity(`{"mg", "kg"; "kg"}`);
  assertEquals(q.list?.map((i) => i.units), ["mg", "kg"]);
  assertEquals(q.assumed_value?.units, "kg");
});

Deno.test("a single-unit quantity round-trips through the ADL2 serializer", () => {
  const q = quantity(`{"cc3"; "cc3"}`);
  // deno-lint-ignore no-explicit-any
  const text = (new ADL2Serializer() as any).serializeCObject(q, 0) as string;
  const again = new CadlParser(new ADL2Tokenizer(text).tokenize())
    .parseComplexObject() as Quantity;
  assertEquals(again.list?.map((i) => i.units), ["cc3"]);
  assertEquals(again.list?.[0].precision?.upper, 2);
  assertEquals(again.assumed_value, { magnitude: 0.5, units: "cc3", precision: 2 });
});
