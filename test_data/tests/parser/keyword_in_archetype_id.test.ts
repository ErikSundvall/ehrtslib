/**
 * An archetype id whose concept name is an ADL section keyword
 * (`openEHR-EHR-CLUSTER.language.v1.1.2`) parses: a word directly after
 * `word.` is part of a dotted name, not a keyword.
 */

import { assertEquals, assertInstanceOf } from "@std/assert";
import * as openehr_am from "../../../am/openehr_am.ts";
import { ADL2Tokenizer, TokenType } from "../../../parser/adl2_tokenizer.ts";
import { parseAdl } from "../../../parser/mod.ts";

const TERMS = `terminology
    term_definitions = <
        ["en"] = <
            ["id1"] = <
                text = <"Language">
                description = <"Language">
            >
        >
    >
`;

Deno.test("an archetype id may use a section keyword as its concept", () => {
  for (const concept of ["language", "description", "definition", "terminology", "rules"]) {
    const result = parseAdl(`archetype (adl_version=2.0.6; rm_release=1.1.0)
    openEHR-EHR-CLUSTER.${concept}.v1.1.2

language
    original_language = <[ISO_639-1::en]>

definition
    CLUSTER[id1]

${TERMS}`);
    assertEquals(result.archetype?.archetype_id?.value, `openEHR-EHR-CLUSTER.${concept}.v1.1.2`);
    assertEquals(result.archetype?.definition?.rm_type_name, "CLUSTER");
    assertEquals(result.archetype?.original_language?.code_string, "en");
  }
});

Deno.test("specialize and use_archetype accept a keyword concept", () => {
  const result = parseAdl(`archetype (adl_version=2.0.6; rm_release=1.1.0)
    openEHR-EHR-CLUSTER.spoken.v1.0.0

specialize
    openEHR-EHR-CLUSTER.language.v1.1.2

language
    original_language = <[ISO_639-1::en]>

definition
    CLUSTER[id1.1] matches {
        items matches {
            use_archetype CLUSTER[id0.1, openEHR-EHR-CLUSTER.description.v1]
        }
    }

${TERMS}`);
  const archetype = result.archetype!;
  assertEquals(archetype.parent_archetype_id?.value, "openEHR-EHR-CLUSTER.language.v1.1.2");
  const root = (archetype.definition as openehr_am.C_COMPLEX_OBJECT)
    .attributes?.[0].children?.[0];
  assertInstanceOf(root, openehr_am.C_ARCHETYPE_ROOT);
  assertEquals(root.archetype_ref, "openEHR-EHR-CLUSTER.description.v1");
});

Deno.test("section keywords are still keywords at the start of a line", () => {
  const types = new ADL2Tokenizer(`openEHR-EHR-CLUSTER.language.v1
language
description`).tokenize().map((t) => t.type);
  assertEquals(types.filter((t) => t === TokenType.LANGUAGE).length, 1);
  assertEquals(types.filter((t) => t === TokenType.DESCRIPTION).length, 1);
});
