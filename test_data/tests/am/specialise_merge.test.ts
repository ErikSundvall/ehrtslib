/**
 * ADL2 specialisation merge (`specializeComplexObject`): root id, differential
 * paths, in-place redefinition versus cloning, exclusion, RM type refinement.
 */

import { assertEquals } from "@std/assert";
import type * as openehr_am from "../../../am/openehr_am.ts";
import { specializeComplexObject } from "../../../am/util/flattening/specialize.ts";
import { ADL2Tokenizer } from "../../../parser/adl2_tokenizer.ts";
import { CadlParser } from "../../../parser/cadl_parser.ts";

function cadl(source: string): openehr_am.C_COMPLEX_OBJECT {
  return new CadlParser(new ADL2Tokenizer(source).tokenize())
    .parseComplexObject() as openehr_am.C_COMPLEX_OBJECT;
}

function child(
  obj: openehr_am.C_OBJECT | undefined,
  attribute: string,
): openehr_am.C_OBJECT[] {
  return (obj as openehr_am.C_COMPLEX_OBJECT | undefined)?.attributes
    ?.find((a) => a.rm_attribute_name === attribute)?.children ?? [];
}

function ids(objects: openehr_am.C_OBJECT[]): (string | undefined)[] {
  return objects.map((o) => o.node_id);
}

function upper(obj: openehr_am.C_OBJECT): number | undefined {
  return (obj.occurrences as { upper?: number } | undefined)?.upper;
}

const PARENT = cadl(`OBSERVATION[id1] matches {
  data matches {
    HISTORY[id2] matches {
      events matches {
        EVENT[id3] matches {
          data matches {
            ITEM_TREE[id4] matches {
              items matches {
                ELEMENT[id5] occurrences matches {0..1} matches {
                  value matches { DV_TEXT[id51] }
                }
                ELEMENT[id6] matches {
                  value matches { DV_QUANTITY[id61] }
                }
                ELEMENT[id7] occurrences matches {0..1} matches {
                  value matches { DV_TEXT[id71] }
                }
              }
            }
          }
        }
      }
    }
  }
}`);

function items(flat: openehr_am.C_COMPLEX_OBJECT): openehr_am.C_OBJECT[] {
  const history = child(flat, "data")[0];
  const event = child(history, "events")[0];
  const tree = child(event, "data")[0];
  return child(tree, "items");
}

Deno.test("the root takes the child's node id", () => {
  const flat = specializeComplexObject(PARENT, cadl(`OBSERVATION[id1.1]`));
  assertEquals(flat.node_id, "id1.1");
  assertEquals(ids(items(flat)), ["id5", "id6", "id7"]);
});

Deno.test("a differential path attribute merges at the node the path reaches", () => {
  const flat = specializeComplexObject(
    PARENT,
    cadl(`OBSERVATION[id1.1] matches {
      /data[id2]/events[id3]/data[id4]/items matches {
        ELEMENT[id5] occurrences matches {1}
        ELEMENT[id0.8]
      }
    }`),
  );
  const list = items(flat);
  assertEquals(ids(list), ["id5", "id6", "id7", "id0.8"]);
  assertEquals((list[0].occurrences as { lower?: number }).lower, 1);
  // The inherited value constraint is kept, not replaced by an empty node.
  assertEquals(child(list[0], "value")[0]?.node_id, "id51");
  assertEquals(
    flat.attributes?.some((a) => a.rm_attribute_name?.startsWith("/")),
    false,
  );
});

Deno.test("a redefinition of a node with max occurrences 1 overlays it in place", () => {
  const flat = specializeComplexObject(
    PARENT,
    cadl(`OBSERVATION[id1.1] matches {
      /data[id2]/events[id3]/data[id4]/items matches {
        ELEMENT[id5.1]
        ELEMENT[id0.9]
      }
    }`),
  );
  const list = items(flat);
  assertEquals(ids(list), ["id5.1", "id6", "id7", "id0.9"]);
  assertEquals(child(list[0], "value")[0]?.node_id, "id51");
  assertEquals(upper(list[0]), 1);
});

Deno.test("redefinitions of a multiply-occurring node clone it; the parent node survives", () => {
  // id6 has no occurrences of its own; ITEM_TREE.items is an RM container.
  const flat = specializeComplexObject(
    PARENT,
    cadl(`OBSERVATION[id1.1] matches {
      /data[id2]/events[id3]/data[id4]/items matches {
        ELEMENT[id6.1] occurrences matches {0..1}
        ELEMENT[id6.2] occurrences matches {0..1}
      }
    }`),
  );
  const list = items(flat);
  assertEquals(ids(list), ["id5", "id6", "id6.1", "id6.2", "id7"]);
  assertEquals(child(list[2], "value")[0]?.node_id, "id61");
  assertEquals(child(list[3], "value")[0]?.node_id, "id61");
});

Deno.test("a sole redefinition with max occurrences 1 replaces even a multiply-occurring node", () => {
  const flat = specializeComplexObject(
    PARENT,
    cadl(`OBSERVATION[id1.1] matches {
      /data[id2]/events[id3]/data[id4]/items matches {
        ELEMENT[id6.1] occurrences matches {0..1}
      }
    }`),
  );
  assertEquals(ids(items(flat)), ["id5", "id6.1", "id7"]);
});

Deno.test("an exclusion after the redefinitions keeps the parent node, prohibited", () => {
  const flat = specializeComplexObject(
    PARENT,
    cadl(`OBSERVATION[id1.1] matches {
      /data[id2]/events[id3]/data[id4]/items matches {
        ELEMENT[id6.1] occurrences matches {0..1}
        ELEMENT[id6.2] occurrences matches {0..1}
        ELEMENT[id6] occurrences matches {0}
      }
    }`),
  );
  const list = items(flat);
  assertEquals(ids(list), ["id5", "id6", "id6.1", "id6.2", "id7"]);
  assertEquals(upper(list[1]), 0);
});

Deno.test("an id-less data value alternative refines the parent alternative of an ancestor type", () => {
  const parent = cadl(`ELEMENT[id1] matches {
    value matches {
      DV_TEXT
      DV_QUANTITY
    }
  }`);
  const flat = specializeComplexObject(
    parent,
    cadl(`ELEMENT[id1.1] matches {
      value matches {
        DV_CODED_TEXT
      }
    }`),
  );
  assertEquals(child(flat, "value").map((o) => o.rm_type_name), [
    "DV_CODED_TEXT",
    "DV_QUANTITY",
  ]);
});
