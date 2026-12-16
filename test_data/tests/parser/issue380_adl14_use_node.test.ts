/**
 * #380: ADL 1.4 `use_node RM_TYPE /path` (without `[node_id]`) must parse in
 * `CadlParser.parseUseNode()` without breaking ADL2 `use_node TYPE[id] ...`.
 */

import {
  assertEquals,
  assertInstanceOf,
  assertStringIncludes,
} from "@std/assert";
import * as openehr_am from "../../../am/openehr_am.ts";
import { ADL2Serializer } from "../../../generation/adl2_serializer.ts";
import { parseAdl } from "../../../parser/mod.ts";

function findProxies(
  node: openehr_am.C_OBJECT | undefined,
): openehr_am.C_COMPLEX_OBJECT_PROXY[] {
  const out: openehr_am.C_COMPLEX_OBJECT_PROXY[] = [];
  const walk = (x: openehr_am.C_OBJECT | undefined) => {
    if (!x) return;
    if (x instanceof openehr_am.C_COMPLEX_OBJECT_PROXY) {
      out.push(x);
      return;
    }
    const attrs = (x as { attributes?: openehr_am.C_ATTRIBUTE[] }).attributes ??
      [];
    for (const a of attrs) {
      for (
        const c of (a as { children?: openehr_am.C_OBJECT[] }).children ?? []
      ) {
        walk(c);
      }
    }
  };
  walk(node);
  return out;
}

Deno.test("#380: ADL 1.4 use_node without [node_id] parses and round-trips", () => {
  const adl14 = `archetype (adl_version=1.4)
\topenEHR-EHR-OBSERVATION.repro_use_node.v1
concept
\t[at0000]
language
\toriginal_language = <[ISO_639-1::en]>
definition
\tOBSERVATION[at0000] matches {
\t\tdata matches {
\t\t\tHISTORY[at0001] matches {
\t\t\t\tevents cardinality matches {1..*; unordered} matches {
\t\t\t\t\tEVENT[at0002] occurrences matches {0..*} matches {
\t\t\t\t\t\tdata matches {
\t\t\t\t\t\t\tITEM_TREE[at0003] matches {*}
\t\t\t\t\t\t}
\t\t\t\t\t}
\t\t\t\t\tPOINT_EVENT[at0004] occurrences matches {0..1} matches {
\t\t\t\t\t\tdata matches {
\t\t\t\t\t\t\tuse_node ITEM_TREE /data[at0001]/events[at0002]/data[at0003]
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
\t\t\t\t["at0004"] = <text = <"Birth">>
\t\t\t>
\t\t>
\t>
`;

  const parsed = parseAdl(adl14);
  const proxies = findProxies(parsed.archetype?.definition);
  assertEquals(proxies.length, 1);
  assertInstanceOf(proxies[0], openehr_am.C_COMPLEX_OBJECT_PROXY);
  assertEquals(proxies[0].rm_type_name, "ITEM_TREE");
  assertEquals(proxies[0].node_id, undefined);
  assertEquals(
    proxies[0].target_path,
    "/data[at0001]/events[at0002]/data[at0003]",
  );

  const adl2 = new ADL2Serializer().serialize(parsed.archetype!);
  assertStringIncludes(
    adl2,
    "use_node ITEM_TREE /data[at0001]/events[at0002]/data[at0003]",
  );

  const reparsed = parseAdl(adl2);
  const reparsedProxies = findProxies(reparsed.archetype?.definition);
  assertEquals(reparsedProxies.length, 1);
  assertEquals(reparsedProxies[0].rm_type_name, "ITEM_TREE");
  assertEquals(reparsedProxies[0].node_id, undefined);
  assertEquals(
    reparsedProxies[0].target_path,
    "/data[at0001]/events[at0002]/data[at0003]",
  );
});

Deno.test("#380: ADL 1.4 use_node with occurrences and sibling termination", () => {
  const adl14 = `archetype (adl_version=1.4)
\topenEHR-EHR-CLUSTER.use_node_siblings.v1
concept
\t[at0000]
language
\toriginal_language = <[ISO_639-1::en]>
definition
\tCLUSTER[at0000] matches {
\t\titems cardinality matches {0..*; unordered} matches {
\t\t\tELEMENT[at0001] occurrences matches {0..1} matches {*}
\t\t\tuse_node ELEMENT occurrences matches {0..1} /items[at0001]
\t\t\tuse_node ELEMENT /items[at0001]
\t\t\tELEMENT[at0005] occurrences matches {0..1} matches {*}
\t\t}
\t}
ontology
\tterm_definitions = <
\t\t["en"] = <
\t\t\titems = <
\t\t\t\t["at0000"] = <text = <"Root">>
\t\t\t\t["at0001"] = <text = <"First">>
\t\t\t\t["at0005"] = <text = <"Last">>
\t\t\t>
\t\t>
\t>
`;

  const parsed = parseAdl(adl14);
  const itemsAttr = parsed.archetype?.definition?.attributes?.[0];
  const children = (itemsAttr as { children?: openehr_am.C_OBJECT[] })
    ?.children ?? [];
  assertEquals(children.length, 4);

  const [el1, proxy1, proxy2, el2] = children;
  assertEquals(el1.node_id, "at0001");
  assertInstanceOf(proxy1, openehr_am.C_COMPLEX_OBJECT_PROXY);
  assertEquals(proxy1.rm_type_name, "ELEMENT");
  assertEquals(proxy1.node_id, undefined);
  assertEquals(proxy1.occurrences?.lower, 0);
  assertEquals(proxy1.occurrences?.upper, 1);
  assertEquals(proxy1.target_path, "/items[at0001]");

  assertInstanceOf(proxy2, openehr_am.C_COMPLEX_OBJECT_PROXY);
  assertEquals(proxy2.rm_type_name, "ELEMENT");
  assertEquals(proxy2.node_id, undefined);
  assertEquals(proxy2.occurrences, undefined);
  assertEquals(proxy2.target_path, "/items[at0001]");

  assertEquals(el2.node_id, "at0005");
});

Deno.test("#380: ADL2 use_node with [id] and occurrences stays intact", () => {
  const adl2 = `archetype (adl_version=2.0.5)
\topenEHR-EHR-CLUSTER.adl2_use_node.v1.0.0

language
\toriginal_language = <[ISO_639-1::en]>

definition
\tCLUSTER[id1] matches {
\t\titems matches {
\t\t\tELEMENT[id2]
\t\t\tuse_node ELEMENT[id3] occurrences matches {0..1} /items[id2]
\t\t\tuse_node ELEMENT[id4] /items[id2]
\t\t}
\t}

terminology
\tterm_definitions = <
\t\t["en"] = <
\t\t\t["id1"] = <text = <"Cluster">>
\t\t\t["id2"] = <text = <"Item">>
\t\t\t["id3"] = <text = <"Ref 1">>
\t\t\t["id4"] = <text = <"Ref 2">>
\t\t>
\t>
`;

  const parsed = parseAdl(adl2);
  assertEquals(parsed.convertedFrom14, false);
  const proxies = findProxies(parsed.archetype?.definition);
  assertEquals(proxies.length, 2);
  assertEquals(proxies[0].node_id, "id3");
  assertEquals(proxies[0].occurrences?.lower, 0);
  assertEquals(proxies[0].occurrences?.upper, 1);
  assertEquals(proxies[0].target_path, "/items[id2]");
  assertEquals(proxies[1].node_id, "id4");
  assertEquals(proxies[1].target_path, "/items[id2]");
});
