/**
 * Regression tests for #369: model class dispatch must not rely on
 * Function.prototype.name, so browser bundles built with
 * `deno bundle --platform=browser --minify` (without `--keep-names`)
 * work cleanly while still tree-shaking unused RM/AM classes.
 */
import { assert, assertEquals } from "@std/assert";
import { fromFileUrl, join } from "@std/path";
import * as base from "../../../base/mod.ts";
import * as rm from "../../../rm/mod.ts";
import * as am from "../../../am/mod.ts";
import { ownOpenEhrTypeName } from "../../../base/type_name.ts";

const repoRoot = fromFileUrl(new URL("../../..", import.meta.url));

Deno.test("#369: every exported base/rm/am model class declares own _typeName and subclasses do not inherit it", () => {
  for (const [label, ns] of [["base", base], ["rm", rm], ["am", am]] as const) {
    let checked = 0;
    for (const [name, value] of Object.entries(ns)) {
      if (typeof value === "function" && value.prototype && /^[A-Z]/.test(name)) {
        checked++;
        assertEquals(
          ownOpenEhrTypeName(value),
          name,
          `${label}.${name} missing matching static _typeName`,
        );
      }
    }
    assert(checked > 0, `${label} should export classes`);
  }

  // Untagged user subclass must not silently inherit its parent's _typeName tag.
  class CustomDvText extends rm.DV_TEXT {}
  assertEquals(ownOpenEhrTypeName(CustomDvText), undefined);
});

Deno.test("#369: minified browser bundle without --keep-names runs OPT, RM init, serialization, and validation", async () => {
  const tempDir = await Deno.makeTempDir({ prefix: "ehrtslib-369-bundle-" });
  try {
    const entryPath = join(tempDir, "entry.ts");
    const bundlePath = join(tempDir, "bundle.js");
    const treeShakeEntryPath = join(tempDir, "treeshake_entry.ts");
    const treeShakeBundlePath = join(tempDir, "treeshake.js");

    await Deno.writeTextFile(
      entryPath,
      [
        `export * from "${join(repoRoot, "mod.ts")}";`,
        `export { serializeOperationalTemplateToHtml5 } from "${
          join(repoRoot, "serialization/zipehr/opt_html5_serialize.ts")
        }";`,
        `export { instanceRmType } from "${join(repoRoot, "validation/rm_type.ts")}";`,
        `export { TypeRegistry } from "${join(repoRoot, "serialization/common/type_registry.ts")}";`,
      ].join("\n"),
    );

    await Deno.writeTextFile(
      treeShakeEntryPath,
      `export { DV_TEXT } from "${join(repoRoot, "rm/data_types/text.ts")}";\n`,
    );

    const runBundle = async (inPath: string, outPath: string) => {
      const cmd = new Deno.Command(Deno.execPath(), {
        args: [
          "bundle",
          "--config",
          join(repoRoot, "deno.json"),
          "--platform=browser",
          "--minify",
          "-o",
          outPath,
          inPath,
        ],
        cwd: repoRoot,
        stdout: "piped",
        stderr: "piped",
      });
      const out = await cmd.output();
      assertEquals(
        out.success,
        true,
        `deno bundle failed:\n${new TextDecoder().decode(out.stderr)}`,
      );
    };

    await runBundle(entryPath, bundlePath);
    await runBundle(treeShakeEntryPath, treeShakeBundlePath);

    // Verify tree-shaking: importing DV_TEXT alone must not retain COMPOSITION or OBSERVATION.
    const treeShaken = await Deno.readTextFile(treeShakeBundlePath);
    assert(treeShaken.includes("DV_TEXT"), "DV_TEXT should be present");
    assert(!treeShaken.includes('"COMPOSITION"'), "COMPOSITION should be tree-shaken out");
    assert(!treeShaken.includes('"OBSERVATION"'), "OBSERVATION should be tree-shaken out");

    const mod = await import(`file://${bundlePath}`);

    // Confirm deno bundle --minify actually mangled class names (no keep-names).
    assert(
      mod.rm.ARCHETYPED.name !== "ARCHETYPED" ||
        mod.am.C_COMPLEX_OBJECT.name !== "C_COMPLEX_OBJECT",
      `Expected mangled class names, got ARCHETYPED=${mod.rm.ARCHETYPED.name}, C_COMPLEX_OBJECT=${mod.am.C_COMPLEX_OBJECT.name}`,
    );

    // 1. OPT XML parse -> Web Template -> OPT XML serialize & HTML5 serialize
    const optXml = await Deno.readTextFile(
      join(repoRoot, "test_data/opt14/minimal_evaluation.opt"),
    );
    const parsedOpt = mod.parser.parseOptXml(optXml).operationalTemplate;
    assert(parsedOpt, "OPT should parse");
    const wt = mod.serialization.buildWebTemplate(parsedOpt);
    assert(wt.tree.children?.length, "Web Template should have children");

    const reserializedXml = new mod.generation.OptXmlSerializer().serialize(parsedOpt);
    assert(
      reserializedXml.includes('xsi:type="C_COMPLEX_OBJECT"') ||
        reserializedXml.includes('xsi:type="C_ARCHETYPE_ROOT"'),
      "OptXmlSerializer must emit unmangled xsi:type",
    );

    const html5 = mod.serializeOperationalTemplateToHtml5(parsedOpt, {
      dialect: "short",
    });
    assert(html5.includes("<a-opt") || html5.includes("a-"), "OPT HTML5 output expected");

    // 2. RM init coercion & terse strings on typed classes
    mod.TypeRegistry.clear();
    const comp = new mod.rm.COMPOSITION({
      archetype_node_id: "openEHR-EHR-COMPOSITION.encounter.v1",
      name: "Test encounter",
      archetype_details: new mod.rm.ARCHETYPED({
        archetype_id: "openEHR-EHR-COMPOSITION.encounter.v1",
        rm_version: "1.0.4",
      }),
      language: "ISO_639-1::en",
      territory: "ISO_3166-1::SE",
      category: "openehr::433|event|",
      composer: new mod.rm.PARTY_IDENTIFIED({ name: "Dr. Test" }),
    });
    assertEquals(comp.language?.code_string, "en");
    assertEquals(comp.category?.defining_code?.code_string, "433");

    // 3. Canonical JSON serialization WITHOUT calling registerOpenEhrModelTypes() first
    const canonicalJson = new mod.serialization.JsonCanonicalSerializer().serialize(comp);
    const parsedJson = JSON.parse(canonicalJson);
    assertEquals(parsedJson._type, "COMPOSITION");
    assertEquals(parsedJson.archetype_details._type, "ARCHETYPED");

    const roundTripped = new mod.serialization.JsonCanonicalDeserializer()
      .deserialize(canonicalJson);
    assertEquals(roundTripped.archetype_node_id, "openEHR-EHR-COMPOSITION.encounter.v1");

    // 4. Configurable JSON & YAML serializers with empty TypeRegistry
    mod.TypeRegistry.clear();
    const configurableJson = JSON.parse(
      new mod.serialization.JsonConfigurableSerializer({ alwaysIncludeType: true })
        .serialize(comp),
    );
    assertEquals(configurableJson._type, "COMPOSITION");
    assertEquals(configurableJson.archetype_details._type, "ARCHETYPED");

    const yamlText = new mod.serialization.YamlSerializer({
      includeType: true,
      useTypeInference: false,
    }).serialize(comp);
    assert(yamlText.includes("_type: COMPOSITION"), yamlText);
    assert(yamlText.includes("_type: ARCHETYPED"), yamlText);

    // 5. Validation & BASE helpers
    assertEquals(mod.instanceRmType(comp), "COMPOSITION");
    const rmSpecRes = new mod.validation.RMSpecificationValidator().validate(comp);
    assert(Array.isArray(rmSpecRes));
    const tvRes = new mod.validation.TemplateValidator().validate(comp, parsedOpt);
    assert(Array.isArray(tvRes.errors));
    assertEquals(
      new mod.base.String("x").type_of(new mod.rm.DV_TEXT("hello")).value,
      "DV_TEXT",
    );
  } finally {
    await Deno.remove(tempDir, { recursive: true });
  }
});
