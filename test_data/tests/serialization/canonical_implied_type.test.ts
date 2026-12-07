/**
 * JsonCanonicalDeserializer: omitted `_type`.
 *
 * ITS-JSON requires `_type` only where the RM attribute's declared type is
 * abstract. Where it is concrete, an object without `_type` is exactly that
 * type (also when the type has subtypes, e.g. DV_TEXT / DV_CODED_TEXT).
 *
 * The corpus test reads public compositions from openFHIR and
 * FHIRconnect-mapping-lib (test_data/fixtures/openehr_canonical_corpus).
 */
import {
  assert,
  assertEquals,
  assertThrows,
} from "@std/assert";
import {
  CANONICAL_JSON_DESERIALIZE_CONFIG,
  JsonCanonicalDeserializer,
  JsonCanonicalSerializer,
  JsonConfigurableDeserializer,
} from "../../../serialization/json/mod.ts";
import { DeserializationError } from "../../../serialization/common/errors.ts";
import { TypeRegistry } from "../../../serialization/common/type_registry.ts";

/** RM type name of an instance (CODE_PHRASE etc. exist in more than one module). */
const typeOf = (o: unknown) => TypeRegistry.getTypeNameFromInstance(o as object);

const deserialize = (json: unknown) =>
  new JsonCanonicalDeserializer().deserialize<any>(JSON.stringify(json));

Deno.test("canonical: omitted _type on a concrete slot is that slot's type", () => {
  const c = deserialize({
    _type: "COMPOSITION",
    archetype_node_id: "openEHR-EHR-COMPOSITION.report.v1",
    name: { value: "Report" },
    archetype_details: {
      archetype_id: { value: "openEHR-EHR-COMPOSITION.report.v1" },
      template_id: { value: "t1" },
      rm_version: "1.0.4",
    },
    language: { terminology_id: { value: "ISO_639-1" }, code_string: "en" },
  });
  assertEquals(typeOf(c), "COMPOSITION");
  assertEquals(typeOf(c.archetype_details), "ARCHETYPED");
  assertEquals(typeOf(c.archetype_details.archetype_id), "ARCHETYPE_ID");
  assertEquals(typeOf(c.archetype_details.template_id), "TEMPLATE_ID");
  assertEquals(typeOf(c.language), "CODE_PHRASE");
  assertEquals(typeOf(c.language.terminology_id), "TERMINOLOGY_ID");
});

Deno.test("canonical: a concrete slot with subtypes is not guessed from shape", () => {
  // COMPOSITION.name is DV_TEXT (DV_CODED_TEXT is a subtype): no _type means DV_TEXT
  const plain = deserialize({
    _type: "COMPOSITION",
    archetype_node_id: "x",
    name: { value: "Report" },
  });
  assertEquals(typeOf(plain.name), "DV_TEXT");

  const coded = deserialize({
    _type: "COMPOSITION",
    archetype_node_id: "x",
    name: {
      _type: "DV_CODED_TEXT",
      value: "Report",
      defining_code: {
        terminology_id: { value: "local" },
        code_string: "r",
      },
    },
  });
  assertEquals(typeOf(coded.name), "DV_CODED_TEXT");
});

Deno.test("canonical: implied type applies to list items", () => {
  const c = deserialize({
    _type: "COMPOSITION",
    archetype_node_id: "x",
    links: [{ meaning: { value: "a" }, type: { value: "b" } }],
  });
  assertEquals(c.links.length, 1);
  assertEquals(typeOf(c.links[0]), "LINK");
  assertEquals(typeOf(c.links[0].meaning), "DV_TEXT");
});

Deno.test("canonical: omitted _type on an abstract slot is an error naming the attribute", () => {
  // COMPOSITION.composer is PARTY_PROXY (abstract)
  const e = assertThrows(
    () =>
      deserialize({
        _type: "COMPOSITION",
        archetype_node_id: "x",
        composer: { name: "Dr X" },
      }),
    DeserializationError,
  );
  assert(e.message.includes("composer"), e.message);
  assert(e.message.includes("PARTY_PROXY"), e.message);
  assert(e.message.includes("abstract"), e.message);
});

Deno.test("canonical: omitted _type on ELEMENT.value (DATA_VALUE, abstract) is an error", () => {
  assertThrows(
    () =>
      deserialize({
        _type: "ELEMENT",
        archetype_node_id: "at0001",
        name: { value: "n" },
        value: { magnitude: 1, units: "mm" },
      }),
    DeserializationError,
    "DATA_VALUE",
  );
});

Deno.test("canonical: the root object still needs _type", () => {
  assertThrows(
    () => deserialize({ value: "x" }),
    DeserializationError,
    "root object",
  );
});

Deno.test("canonical: unknown _type is still an error", () => {
  assertThrows(() => deserialize({ _type: "NOT_AN_RM_TYPE" }));
});

// ---------------------------------------------------------------------------
// Corpus
// ---------------------------------------------------------------------------

const CORPUS = new URL(
  "../../fixtures/openehr_canonical_corpus/",
  import.meta.url,
);

interface ManifestEntry {
  file: string;
  sources: { repo: string; commit: string; path: string }[];
}

/** Drop `_type` everywhere, so documents compare ignoring implied types. */
function withoutType(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(withoutType);
  if (v && typeof v === "object") {
    return Object.fromEntries(
      Object.entries(v as Record<string, unknown>)
        .filter(([k]) => k !== "_type")
        .map(([k, x]) => [k, withoutType(x)]),
    );
  }
  return v;
}

Deno.test("canonical corpus: all openFHIR / mapping-lib compositions deserialize and reserialize without loss", async () => {
  const manifest: ManifestEntry[] = JSON.parse(
    await Deno.readTextFile(new URL("manifest.json", CORPUS)),
  );
  // Exact counts: a change in either number must be deliberate.
  assertEquals(manifest.length, 155);
  assertEquals(manifest.reduce((n, m) => n + m.sources.length, 0), 176);

  const deserializer = new JsonCanonicalDeserializer();
  const serializer = new JsonCanonicalSerializer();
  let deserialized = 0;
  for (const entry of manifest) {
    const text = await Deno.readTextFile(
      new URL(`files/${entry.file}`, CORPUS),
    );
    const composition = deserializer.deserialize<any>(text);
    assertEquals(typeOf(composition), "COMPOSITION", entry.file);
    assertEquals(typeOf(composition.archetype_details), "ARCHETYPED", entry.file);
    deserialized++;

    const back = JSON.parse(serializer.serialize(composition));
    assertEquals(
      withoutType(back),
      withoutType(JSON.parse(text)),
      `${entry.file}: reserialized document differs from the input`,
    );
  }
  assertEquals(deserialized, 155);
});

Deno.test("configurable strict deserializer (CANONICAL_JSON_DESERIALIZE_CONFIG) reads the whole corpus too", async () => {
  const manifest: ManifestEntry[] = JSON.parse(
    await Deno.readTextFile(new URL("manifest.json", CORPUS)),
  );
  const deserializer = new JsonConfigurableDeserializer(
    CANONICAL_JSON_DESERIALIZE_CONFIG,
  );
  let n = 0;
  for (const entry of manifest) {
    const text = await Deno.readTextFile(new URL(`files/${entry.file}`, CORPUS));
    assertEquals(typeOf(deserializer.deserialize<any>(text)), "COMPOSITION");
    n++;
  }
  assertEquals(n, 155);
});
