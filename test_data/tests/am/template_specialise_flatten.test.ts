/**
 * Flattening an ADL2 source template merges its `specialize` parent, as for
 * any specialised archetype: t_faeces_252 specialises report_demo.
 */

import { assert, assertEquals } from "@std/assert";
import * as openehr_am from "../../../am/openehr_am.ts";
import {
  type ArchetypeResolver,
  flattenToOperationalTemplate,
} from "../../../am/util/flattening/template_flattener.ts";
import { parseAdl } from "../../../parser/mod.ts";

const ADL2 = new URL("../../adl2/", import.meta.url);

function load(rel: string) {
  const result = parseAdl(Deno.readTextFileSync(new URL(rel, ADL2)));
  return (result.template ?? result.archetype)!;
}

function fixtures() {
  const demo = load(
    "template_export_123/openEHR-EHR-COMPOSITION.report_demo.v1.0.0.adls",
  );
  const faeces = load("ckm_mirror_252/openEHR-EHR-OBSERVATION.faeces.v1.0.0.adls");
  const template = load(
    "ckm_mirror_252/openEHR-EHR-COMPOSITION.t_faeces_252.v1.0.0.adls",
  );
  const major = (id: string) => id.replace(/\.v(\d+)\..*$/, ".v$1");
  const byId = new Map<string, openehr_am.ARCHETYPE>();
  for (const a of [demo, faeces]) byId.set(major(a.archetype_id!.value!), a);
  const resolver: ArchetypeResolver = {
    resolve: (id: string) => byId.get(major(id)),
  };
  return { demo, template, resolver };
}

function attribute(obj: openehr_am.C_OBJECT | undefined, name: string) {
  return (obj as openehr_am.C_COMPLEX_OBJECT | undefined)?.attributes?.find((a) =>
    a.rm_attribute_name === name
  );
}

type Bindings = Record<string, Record<string, string>>;

Deno.test("template flattening merges the specialise parent's definition", () => {
  const { template, resolver } = fixtures();
  assert(template instanceof openehr_am.TEMPLATE);
  const opt = flattenToOperationalTemplate(template, resolver);
  const root = opt.definition!;

  assertEquals(root.rm_type_name, "COMPOSITION");
  assertEquals(root.node_id, "id1.1");
  // `category` is only in the parent, report_demo.
  const category = attribute(root, "category")?.children?.[0];
  assertEquals(category?.rm_type_name, "DV_CODED_TEXT");

  // The template's id2.1 faeces root redefines the parent's id2 slot.
  const content = attribute(root, "content")?.children ?? [];
  assertEquals(content.map((c) => c.node_id), ["id2.1"]);
  assert(!content.some((c) => c instanceof openehr_am.ARCHETYPE_SLOT));
  assert(attribute(content[0], "data"), "faeces archetype content is inlined");
});

Deno.test("template OPT carries the parent's term bindings", () => {
  const { template, resolver } = fixtures();
  const opt = flattenToOperationalTemplate(template, resolver);
  const root = (opt.ontology as { term_bindings?: Bindings }).term_bindings;
  assertEquals(root?.openehr?.at9000, "http://openehr.org/id/433");
  const scoped = (opt as { archetype_term_bindings?: Record<string, Bindings> })
    .archetype_term_bindings;
  assertEquals(
    scoped?.["openEHR-EHR-COMPOSITION.t_faeces_252.v1.0.0"]?.openehr?.at9000,
    "http://openehr.org/id/433",
  );
});

Deno.test("template flattening does not write merged terminology into the source", () => {
  const { template, resolver } = fixtures();
  const own = template.ontology as {
    term_definitions?: Record<string, Record<string, unknown>>;
    term_bindings?: Bindings;
  };
  const ownBindings = JSON.stringify(own.term_bindings);
  const ownCodes = Object.keys(own.term_definitions?.en ?? {}).sort();

  flattenToOperationalTemplate(template, resolver);

  assertEquals(JSON.stringify(own.term_bindings), ownBindings);
  assertEquals(Object.keys(own.term_definitions?.en ?? {}).sort(), ownCodes);
});

Deno.test("a template whose parent cannot be resolved keeps its own definition", () => {
  const { template } = fixtures();
  const opt = flattenToOperationalTemplate(template, { resolve: () => undefined });
  assertEquals(opt.definition?.node_id, "id1.1");
  assertEquals(attribute(opt.definition, "category"), undefined);
});
