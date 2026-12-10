/**
 * ADL2 `use_node` (C_COMPLEX_OBJECT_PROXY): occurrences before the target
 * path, and ADL2 serializer round trip.
 */

import { assertEquals, assertInstanceOf, assertStringIncludes } from "@std/assert";
import * as openehr_am from "../../../am/openehr_am.ts";
import { ADL2Serializer } from "../../../generation/adl2_serializer.ts";
import { ADL2Tokenizer } from "../../../parser/adl2_tokenizer.ts";
import { CadlParser } from "../../../parser/cadl_parser.ts";

function parseComplex(cadl: string): openehr_am.C_COMPLEX_OBJECT {
  return new CadlParser(new ADL2Tokenizer(cadl).tokenize())
    .parseComplexObject() as openehr_am.C_COMPLEX_OBJECT;
}

function proxies(root: openehr_am.C_COMPLEX_OBJECT): openehr_am.C_COMPLEX_OBJECT_PROXY[] {
  const children = root.attributes?.[0]?.children ?? [];
  return children.filter((c): c is openehr_am.C_COMPLEX_OBJECT_PROXY =>
    c instanceof openehr_am.C_COMPLEX_OBJECT_PROXY
  );
}

const SOURCE = `CLUSTER[id1] matches {
  items matches {
    ELEMENT[id2]
    use_node ELEMENT[id3] occurrences matches {0..1} /items[id2]
    use_node ELEMENT[id4] /items[id2]
  }
}`;

Deno.test("use_node accepts occurrences between node id and target path", () => {
  const [withOcc, withoutOcc] = proxies(parseComplex(SOURCE));
  assertInstanceOf(withOcc, openehr_am.C_COMPLEX_OBJECT_PROXY);
  assertEquals(withOcc.rm_type_name, "ELEMENT");
  assertEquals(withOcc.node_id, "id3");
  assertEquals(withOcc.target_path, "/items[id2]");
  assertEquals(withOcc.occurrences?.lower, 0);
  assertEquals(withOcc.occurrences?.upper, 1);
  assertEquals(withoutOcc.target_path, "/items[id2]");
  assertEquals(withoutOcc.occurrences, undefined);
});

Deno.test("ADL2Serializer writes use_node proxies and they parse back", () => {
  const serializer = new ADL2Serializer();
  // deno-lint-ignore no-explicit-any
  const text = (serializer as any).serializeCObject(parseComplex(SOURCE), 0) as string;
  assertStringIncludes(text, "use_node ELEMENT[id3] occurrences matches {0..1} /items[id2]");
  assertStringIncludes(text, "use_node ELEMENT[id4] /items[id2]");

  const [again] = proxies(parseComplex(text));
  assertEquals(again.node_id, "id3");
  assertEquals(again.target_path, "/items[id2]");
  assertEquals(again.occurrences?.upper, 1);
});
