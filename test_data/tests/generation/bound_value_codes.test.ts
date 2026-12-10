/**
 * A local value code bound to openEHR terminology on an RM attribute that
 * requires openEHR terminology: `COMPOSITION.category` constrained to
 * `[at9000]`, with at9000 → openehr::433. Generated data carries the bound
 * code (openehr::433), and the template validator accepts it.
 */

import { assert, assertEquals } from "@std/assert";
import { flattenToOperationalTemplate } from "../../../am/util/flattening/template_flattener.ts";
import { RMInstanceGenerator } from "../../../generation/rm_instance_generator.ts";
import { parseAdl } from "../../../parser/mod.ts";
import { TemplateValidator } from "../../../validation/template_validator.ts";

const REPORT_DEMO = new URL(
  "../../adl2/template_export_123/openEHR-EHR-COMPOSITION.report_demo.v1.0.0.adls",
  import.meta.url,
);

async function reportDemoOpt(withoutBinding = false) {
  let text = await Deno.readTextFile(REPORT_DEMO);
  if (withoutBinding) {
    text = text.replace(/\tterm_bindings = <[\s\S]*?\n\t>\n/, "");
  }
  const archetype = parseAdl(text).archetype!;
  return flattenToOperationalTemplate(archetype, { resolve: () => undefined });
}

// deno-lint-ignore no-explicit-any
function categoryCode(instance: any): string {
  const code = instance.category.defining_code;
  return `${code.terminology_id.value}::${code.code_string}`;
}

function errorsOf(result: ReturnType<TemplateValidator["validate"]>): string[] {
  return result.errors.map((e) => `${e.path} ${e.message}`);
}

Deno.test("generator writes the bound openEHR code for COMPOSITION.category", async () => {
  const opt = await reportDemoOpt();
  const instance = new RMInstanceGenerator({ mode: "minimal" }).generate(opt);
  assertEquals(categoryCode(instance), "openehr::433");
  assertEquals(instance.category.value, "event");
  assertEquals(errorsOf(new TemplateValidator().validate(instance, opt)), []);
});

Deno.test("generator keeps the local code when it has no binding", async () => {
  const opt = await reportDemoOpt(true);
  const instance = new RMInstanceGenerator({ mode: "minimal" }).generate(opt);
  assertEquals(categoryCode(instance), "local::at9000");
});

Deno.test("template validator accepts only the code the local code is bound to", async () => {
  const opt = await reportDemoOpt();
  const instance = new RMInstanceGenerator({ mode: "minimal" }).generate(opt);

  instance.category.defining_code.code_string = "431";
  instance.category.value = "persistent";
  const errors = errorsOf(new TemplateValidator().validate(instance, opt));
  assert(
    errors.some((e) => e.includes('code_string "431" is not in C_CODE_PHRASE.code_list')),
    errors.join("\n"),
  );
});
