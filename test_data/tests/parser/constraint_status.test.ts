/**
 * ADL2 constraint strength on terminology codes: `preferred [ac1]` sets
 * C_TERMINOLOGY_CODE.constraint_status (required 0, extensible 1,
 * preferred 2, example 3) and is written back by ADL2Serializer.
 */

import { assert, assertEquals } from "@std/assert";
import { ADL2Tokenizer } from "../../../parser/adl2_tokenizer.ts";
import { ADL2Parser } from "../../../parser/adl2_parser.ts";
import { ADL2Serializer } from "../../../generation/adl2_serializer.ts";
import { OPT2Serializer } from "../../../generation/opt2_serializer.ts";
import * as openehr_am from "../../../am/openehr_am.ts";

function archetypeWith(definingCode: string): string {
  return `archetype (adl_version=2.4.0)
    openEHR-EHR-OBSERVATION.status_test.v1.0.0

language
    original_language = <[ISO_639-1::en]>

definition
    OBSERVATION[id1] matches {
        data matches {
            HISTORY[id2] matches {
                events matches {
                    EVENT[id3] matches {
                        data matches {
                            ITEM_TREE[id4] matches {
                                items matches {
                                    ELEMENT[id5] matches {
                                        value matches {
                                            DV_CODED_TEXT[id6] matches {
                                                defining_code matches {${definingCode}}
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

terminology
    term_definitions = <
        ["en"] = <
            ["id1"] = <text = <"Status test"> description = <"Status test">>
            ["id5"] = <text = <"Coded"> description = <"Coded">>
            ["ac1"] = <text = <"Values"> description = <"Values">>
        >
    >
`;
}

function parse(text: string): openehr_am.ARCHETYPE {
  const result = new ADL2Parser(new ADL2Tokenizer(text).tokenize()).parse();
  assertEquals(result.errors, []);
  return result.archetype!;
}

function findTermCode(node: unknown, seen = new Set<unknown>()): openehr_am.C_TERMINOLOGY_CODE | undefined {
  if (node instanceof openehr_am.C_TERMINOLOGY_CODE) return node;
  if (node === null || typeof node !== "object" || seen.has(node)) return undefined;
  seen.add(node);
  for (const value of Object.values(node as Record<string, unknown>)) {
    const found = findTermCode(value, seen);
    if (found) return found;
  }
  return undefined;
}

Deno.test("constraint_status - keyword before a value-set code", () => {
  const cases: [string, number][] = [["required", 0], ["extensible", 1], ["preferred", 2], ["example", 3]];
  for (const [word, value] of cases) {
    const code = findTermCode(parse(archetypeWith(`${word} [ac1]`)).definition);
    assert(code, word);
    assertEquals(code.constraint, "ac1");
    assertEquals(code.constraint_status?.value, value, word);
  }
});

Deno.test("constraint_status - absent when no keyword is written", () => {
  const code = findTermCode(parse(archetypeWith("[ac1]")).definition);
  assertEquals(code?.constraint, "ac1");
  assertEquals(code?.constraint_status, undefined);
});

Deno.test("constraint_status - round-trips through ADL2Serializer", () => {
  const adl = new ADL2Serializer().serialize(parse(archetypeWith("extensible [ac1]")));
  assert(/extensible \[ac1\]/.test(adl), adl);
  const code = findTermCode(parse(adl).definition);
  assertEquals(code?.constraint_status?.value, 1);
  const plain = new ADL2Serializer().serialize(parse(archetypeWith("[ac1]")));
  assert(!/(required|extensible|preferred|example) \[ac1\]/.test(plain), plain);
});

Deno.test("constraint_status - with an assumed value inside the brackets", () => {
  const code = findTermCode(parse(archetypeWith("preferred [ac1; at2]")).definition) as
    | (openehr_am.C_TERMINOLOGY_CODE & { assumed_value?: string; code_list?: string[] })
    | undefined;
  // As without a status keyword: the codes, with the last as assumed value.
  assertEquals(code?.code_list, ["ac1", "at2"]);
  assertEquals(code?.assumed_value, "at2");
  assertEquals(code?.constraint_status?.value, 2);
});

Deno.test("constraint_status - written by OPT2Serializer", () => {
  const text = archetypeWith("preferred [ac1]").replace(/^archetype /, "operational_template ");
  const result = new ADL2Parser(new ADL2Tokenizer(text).tokenize()).parse();
  assertEquals(result.errors, []);
  const opt = result.operationalTemplate!;
  assertEquals(findTermCode(opt.definition)?.constraint_status?.value, 2);
  const adl = new OPT2Serializer().serializeOperationalTemplate(opt);
  assert(/preferred \[ac1\]/.test(adl), adl);
  const reparsed = new ADL2Parser(new ADL2Tokenizer(adl).tokenize()).parse().operationalTemplate!;
  assertEquals(findTermCode(reparsed.definition)?.constraint_status?.value, 2);
});
