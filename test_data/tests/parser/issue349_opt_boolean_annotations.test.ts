/**
 * #349: OPT 1.4 XML parser dropped path annotation items whose value is
 * `true`, `false`, or empty because fast-xml-parser coerced text values and
 * `textValue` ignored booleans.
 */

import { assertEquals, assertExists, assertStringIncludes } from "@std/assert";
import { parseOptXml } from "../../../parser/legacy/opt_xml_parser.ts";
import { textValue } from "../../../parser/legacy/xml_aom_mapper.ts";
import { parseOptViewConstraints } from "../../../generation/opt_view.ts";
import { flattenOptPathAnnotations } from "../../../generation/opt_l10n.ts";
import { OptXmlSerializer } from "../../../generation/opt_xml_serializer.ts";
import {
  buildWebTemplate,
  type WebTemplateNode,
} from "../../../serialization/simplified/mod.ts";

const PULSE_ANNOTATION_PATH =
  "[openEHR-EHR-COMPOSITION.encounter.v1]/content[openEHR-EHR-SECTION.adhoc.v1,'Vital signs']/items[openEHR-EHR-OBSERVATION.pulse.v2]";
const PULSE_AQL_PATH =
  "/content[openEHR-EHR-SECTION.adhoc.v1]/items[openEHR-EHR-OBSERVATION.pulse.v2]";

function findNodeByAqlPath(
  nodes: WebTemplateNode[] | undefined,
  aqlPath: string,
): WebTemplateNode | undefined {
  for (const n of nodes ?? []) {
    if (n.aqlPath === aqlPath) return n;
    const hit = findNodeByAqlPath(n.children, aqlPath);
    if (hit) return hit;
  }
  return undefined;
}

Deno.test("#349 textValue accepts boolean values directly", () => {
  assertEquals(textValue(true), "true");
  assertEquals(textValue(false), "false");
  assertEquals(textValue({ "#text": true, "@_id": "flag" }), "true");
  assertEquals(textValue({ "#text": false, "@_id": "flag" }), "false");
  assertEquals(textValue({ "#text": [false], "@_id": "flag" }), "false");
});

Deno.test("#349 parseOptXml preserves true, false, 0, empty, and yes annotation items", async () => {
  const baseXml = await Deno.readTextFile(
    new URL("../../opt14/simple-diagnose-and-vitals.opt", import.meta.url),
  );
  const injected = `    <annotations path="${PULSE_ANNOTATION_PATH}">
        <items id="ui.inline_with_parent">true</items>
        <items id="test.false">false</items>
        <items id="test.zero">0</items>
        <items id="test.empty"></items>
        <items id="test.yes">yes</items>
    </annotations>
</template>`;
  const xml = baseXml.replace("</template>", injected);

  const { operationalTemplate: opt } = parseOptXml(xml);
  const annMap = flattenOptPathAnnotations(opt);
  const pulseAnn = annMap[PULSE_ANNOTATION_PATH];
  assertExists(pulseAnn);
  assertEquals(pulseAnn["ui.section"], "vitals");
  assertEquals(pulseAnn["am.symbol_binding"], "pulse");
  assertEquals(pulseAnn["ui.inline_with_parent"], "true");
  assertEquals(pulseAnn["test.false"], "false");
  assertEquals(pulseAnn["test.zero"], "0");
  assertEquals(pulseAnn["test.empty"], "");
  assertEquals(pulseAnn["test.yes"], "yes");

  const wt = buildWebTemplate(opt);
  const pulseNode = findNodeByAqlPath(wt.tree.children, PULSE_AQL_PATH);
  assertExists(pulseNode);
  assertEquals(pulseNode.annotations, {
    "ui.section": "vitals",
    "am.symbol_binding": "pulse",
    "ui.inline_with_parent": "true",
    "test.false": "false",
    "test.zero": "0",
    "test.empty": "",
    "test.yes": "yes",
  });

  // Round-trip through OptXmlSerializer keeps boolean and empty items.
  const serialized = new OptXmlSerializer({ includeAnnotations: true }).serialize(
    opt,
  );
  assertStringIncludes(serialized, 'id="ui.inline_with_parent"');
  assertStringIncludes(serialized, ">true<");
  assertStringIncludes(serialized, 'id="test.false"');
  assertStringIncludes(serialized, ">false<");

  const reparsed = parseOptXml(serialized).operationalTemplate;
  const reparsedAnn = flattenOptPathAnnotations(reparsed)[PULSE_ANNOTATION_PATH];
  assertExists(reparsedAnn);
  assertEquals(reparsedAnn["ui.inline_with_parent"], "true");
  assertEquals(reparsedAnn["test.false"], "false");
  assertEquals(reparsedAnn["test.zero"], "0");
  assertEquals(reparsedAnn["test.empty"], "");
  assertEquals(reparsedAnn["test.yes"], "yes");
});

Deno.test("#349 parseOptViewConstraints handles string and boolean items", () => {
  const constraints = parseOptViewConstraints({
    view: {
      constraints: [
        {
          "@_path": "/content[openEHR-EHR-SECTION.x.v1]",
          items: [
            { "@_id": "pass_through", "#text": "true" },
            { "@_id": "VisibleInView", "#text": "false" },
          ],
        },
        {
          "@_path": "/content[openEHR-EHR-SECTION.y.v1]",
          items: [
            { "@_id": "pass_through", "#text": false },
          ],
        },
      ],
    },
  });
  assertEquals(constraints, [
    {
      path: "/content[openEHR-EHR-SECTION.x.v1]",
      passThrough: true,
      visibleInView: "false",
    },
    {
      path: "/content[openEHR-EHR-SECTION.y.v1]",
      passThrough: false,
    },
  ]);
});
