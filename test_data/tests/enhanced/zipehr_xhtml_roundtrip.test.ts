import {
  assert,
  assertEquals,
  assertExists,
  assertStringIncludes,
} from "https://deno.land/std@0.220.0/assert/mod.ts";
import {
  convertObjectEhrtslib,
  detectInputFormat,
  ensureLetterCodeMapLoaded,
  escapeTitleValue,
  escapeXmlAttr,
  escapeXmlText,
  expandZipehrToCanonical,
  formatLocatableTitle,
  loadLetterCodeMap,
  parseLocatableTitle,
  serializeCanonicalToHtml5,
  serializeCanonicalToXhtml,
  serializeToJZipehr,
  serializeToXZipehr,
  serializeToYZipehr,
  serializeZipehrPlainToXhtml,
  stripInvalidXmlChars,
  unescapeTitleValue,
  wrapFhirNarrative,
  zipehrHtml5ToCanonical,
  zipehrTextToCanonical,
  zipehrXhtmlToCanonical,
} from "../../../serialization/zipehr/mod.ts";

const BODY_WEIGHT_FIXTURE: Record<string, unknown> = {
  "_type": "OBSERVATION",
  "name": { "_type": "DV_TEXT", "value": "Body weight" },
  "archetype_node_id": "openEHR-EHR-OBSERVATION.body_weight.v2",
  "archetype_details": {
    "_type": "ARCHETYPED",
    "archetype_id": {
      "_type": "ARCHETYPE_ID",
      "value": "openEHR-EHR-OBSERVATION.body_weight.v2",
    },
  },
  "data": {
    "_type": "HISTORY",
    "events": [
      {
        "_type": "POINT_EVENT",
        "archetype_node_id": "at0003",
        "data": {
          "_type": "ITEM_TREE",
          "archetype_node_id": "at0001",
          "items": [
            {
              "_type": "ELEMENT",
              "name": { "_type": "DV_TEXT", "value": "Weight" },
              "archetype_node_id": "at0004",
              "value": {
                "_type": "DV_QUANTITY",
                "magnitude": 85,
                "units": "kg",
              },
            },
          ],
        },
        "state": {
          "_type": "ITEM_TREE",
          "archetype_node_id": "at0008",
          "items": [
            {
              "_type": "ELEMENT",
              "name": { "_type": "DV_TEXT", "value": "State of dress" },
              "archetype_node_id": "at0009",
              "value": {
                "_type": "DV_CODED_TEXT",
                "value": "Fully clothed, without shoes",
                "defining_code": {
                  "_type": "CODE_PHRASE",
                  "terminology_id": {
                    "_type": "TERMINOLOGY_ID",
                    "value": "local",
                  },
                  "code_string": "at0028",
                },
              },
            },
          ],
        },
      },
    ],
  },
};

const CHEMO_FIXTURE: Record<string, unknown> = {
  "_type": "COMPOSITION",
  "name": { "_type": "DV_TEXT", "value": "ChemoForm-MBA.v7" },
  "archetype_details": {
    "_type": "ARCHETYPED",
    "archetype_id": {
      "_type": "ARCHETYPE_ID",
      "value": "openEHR-EHR-COMPOSITION.self_reported_data.v1",
    },
    "template_id": {
      "_type": "TEMPLATE_ID",
      "value": "ChemoForm-MBA.v7",
    },
    "rm_version": "1.1.0",
  },
  "archetype_node_id": "openEHR-EHR-COMPOSITION.self_reported_data.v1",
  "context": {
    "_type": "EVENT_CONTEXT",
    "other_context": {
      "_type": "ITEM_TREE",
      "name": { "_type": "DV_TEXT", "value": "Item tree" },
      "archetype_node_id": "at0003",
      "items": [
        {
          "_type": "CLUSTER",
          "name": { "_type": "DV_TEXT", "value": "Vårdenhet" },
          "archetype_details": {
            "_type": "ARCHETYPED",
            "archetype_id": {
              "_type": "ARCHETYPE_ID",
              "value": "openEHR-EHR-CLUSTER.organisation.v1",
            },
            "rm_version": "1.1.0",
          },
          "archetype_node_id": "openEHR-EHR-CLUSTER.organisation.v1",
          "items": [
            {
              "_type": "ELEMENT",
              "name": { "_type": "DV_TEXT", "value": "Namn" },
              "archetype_node_id": "at0001",
              "value": {
                "_type": "DV_TEXT",
                "value": "Brandbergens vårdcentral",
              },
            },
          ],
        },
      ],
    },
  },
};

function normalizeWhitespace(text: string): string {
  return text.replace(/>\s+</g, "><").trim();
}

function assertNoEmojiInClassAttributes(xhtml: string): void {
  const classMatches = xhtml.match(/class="[^"]*"/g) ?? [];
  for (const attr of classMatches) {
    assert(
      !/[^\x00-\x7F]/u.test(attr),
      `Emoji or non-ASCII found in class attribute: ${attr}`,
    );
  }
}

function assertFhirSafe(xhtml: string): void {
  assert(!/<script\b/i.test(xhtml));
  assert(!/<link\b/i.test(xhtml));
  assert(!/<iframe\b/i.test(xhtml));
  assert(!/\bon\w+\s*=/i.test(xhtml));
  assert(xhtml.includes('xmlns="http://www.w3.org/1999/xhtml"'));
}

Deno.test("zipehr xhtml: title grammar escapes and parses semicolons", () => {
  const value = "note; with; semicolons";
  const title = formatLocatableTitle({ ar: value });
  assert(title.startsWith("ar: "));
  const parsed = parseLocatableTitle(title);
  assertEquals(parsed.ar, value);
  assertEquals(unescapeTitleValue(escapeTitleValue(value)), value);
});

Deno.test("zipehr xhtml: body weight observation round-trip", async () => {
  const xhtml = await serializeToXZipehr(BODY_WEIGHT_FIXTURE);
  assertFhirSafe(xhtml);
  assertNoEmojiInClassAttributes(xhtml);
  assert(xhtml.includes('class="OB"'));
  assert(xhtml.includes('title="id: openEHR-EHR-OBSERVATION.body_weight.v2; ar"'));
  assert(xhtml.includes("<h4>Body weight</h4>"));
  assert(xhtml.includes("<span>Weight</span>"));
  assert(xhtml.includes('class="q" title="85|kg|">85 kg</span>'));
  assert(
    xhtml.includes(
      'class="c" title="local::at0028|Fully clothed, without shoes|"',
    ),
  );

  const restored = await zipehrXhtmlToCanonical(xhtml) as Record<string, unknown>;
  const event = (
    (restored.data as Record<string, unknown>).events as Record<string, unknown>[]
  )[0];
  const weightEl = (
    ((event.data as Record<string, unknown>).items as Record<string, unknown>[])[0]
  );
  const dressEl = (
    ((event.state as Record<string, unknown>).items as Record<string, unknown>[])[0]
  );

  assertEquals((restored.name as { value: string }).value, "Body weight");
  assertEquals(
    (weightEl.value as { magnitude: number; units: string }).magnitude,
    85,
  );
  assertEquals(
    (weightEl.value as { magnitude: number; units: string }).units,
    "kg",
  );
  assertEquals(
    (dressEl.value as { value: string }).value,
    "Fully clothed, without shoes",
  );
  assertEquals(
    ((dressEl.value as Record<string, unknown>).defining_code as {
      code_string: string;
    }).code_string,
    "at0028",
  );
});

Deno.test("zipehr xhtml: emoji title codes round-trip (class stays letter)", async () => {
  const xhtml = await serializeToXZipehr(BODY_WEIGHT_FIXTURE, {
    symbolVariant: "emoji",
  });
  assertFhirSafe(xhtml);
  assertNoEmojiInClassAttributes(xhtml);
  assert(xhtml.includes('class="OB"'));
  assert(xhtml.includes('class="E"'));
  assert(
    xhtml.includes(
      'title="🆔: openEHR-EHR-OBSERVATION.body_weight.v2; Ⓐ"',
    ),
  );
  assert(xhtml.includes('title="🆔: at0004"'));
  assert(!xhtml.includes('title="id:'));
  // Terminology shortcuts allowed in title attribute values.
  assert(
    xhtml.includes(
      'class="c" title="📍at0028|Fully clothed, without shoes|"',
    ),
  );
  assert(!xhtml.includes("local::at0028"));

  const restored = await zipehrXhtmlToCanonical(xhtml) as Record<string, unknown>;
  assertEquals((restored.name as { value: string }).value, "Body weight");
  assertEquals(
    restored.archetype_node_id,
    "openEHR-EHR-OBSERVATION.body_weight.v2",
  );
  const event = (
    (restored.data as Record<string, unknown>).events as Record<string, unknown>[]
  )[0];
  const dressEl = (
    ((event.state as Record<string, unknown>).items as Record<string, unknown>[])[0]
  );
  assertEquals(
    ((dressEl.value as Record<string, unknown>).defining_code as {
      code_string: string;
    }).code_string,
    "at0028",
  );
});

Deno.test("zipehr xhtml: composition territory in root title", async () => {
  const fixture: Record<string, unknown> = {
    ...CHEMO_FIXTURE,
    territory: {
      _type: "CODE_PHRASE",
      terminology_id: { _type: "TERMINOLOGY_ID", value: "ISO_3166-1" },
      code_string: "SE",
    },
  };
  const letter = await serializeCanonicalToXhtml(fixture);
  assert(letter.includes("territory: SE"));
  assert(!letter.includes('class="C territory"'));
  assert(!letter.includes("ISO_3166-1::SE"));

  const emoji = await serializeCanonicalToXhtml(fixture, {
    symbolVariant: "emoji",
  });
  assert(emoji.includes("🌐: SE"));
  assert(!emoji.includes("territory: SE"));

  const restored = await zipehrXhtmlToCanonical(emoji) as Record<string, unknown>;
  assertEquals(
    (restored.territory as { code_string: string }).code_string,
    "SE",
  );
  assertEquals(
    (restored.territory as {
      terminology_id: { value: string };
    }).terminology_id.value,
    "ISO_3166-1",
  );
});

Deno.test("zipehr xhtml: propertyMode attribute uses title prefix, not class", async () => {
  const fixture: Record<string, unknown> = {
    ...CHEMO_FIXTURE,
    uid: {
      _type: "OBJECT_VERSION_ID",
      value: "a1b2c3d4-e5f6-7890-abcd-ef1234567890::ehrbase.org::1",
    },
  };
  const xhtml = await serializeCanonicalToXhtml(fixture, {
    propertyMode: "attribute",
  });
  assert(xhtml.includes('title="uid — '));
  assert(xhtml.includes('title="context —'));
  assert(!/\bclass="[^"]*\s+\w+"/.test(xhtml));
});

Deno.test("zipehr xhtml: native lang round-trips COMPOSITION and ENTRY language", async () => {
  const fixture: Record<string, unknown> = {
    ...CHEMO_FIXTURE,
    language: {
      _type: "CODE_PHRASE",
      terminology_id: { _type: "TERMINOLOGY_ID", value: "ISO_639-1" },
      code_string: "sv",
    },
    content: [
      {
        ...BODY_WEIGHT_FIXTURE,
        language: {
          _type: "CODE_PHRASE",
          terminology_id: { _type: "TERMINOLOGY_ID", value: "ISO_639-1" },
          code_string: "en",
        },
      },
    ],
  };
  const xhtml = await serializeCanonicalToXhtml(fixture);
  assert(xhtml.includes('lang="sv"'));
  assert(xhtml.includes('class="CO"'));
  assert(xhtml.includes('class="OB"') && xhtml.includes('lang="en"'));
  assert(!xhtml.includes("ISO_639-1"));
  assert(!xhtml.includes("🗪"));

  const restored = await zipehrXhtmlToCanonical(xhtml) as Record<string, unknown>;
  assertEquals(
    (restored.language as { code_string: string }).code_string,
    "sv",
  );
  const obs = (restored.content as Record<string, unknown>[])[0];
  assertEquals((obs.language as { code_string: string }).code_string, "en");
});

Deno.test("zipehr xhtml: chemo composition title round-trip", async () => {
  const xhtml = await serializeToXZipehr(CHEMO_FIXTURE);
  assertFhirSafe(xhtml);
  assert(
    xhtml.includes(
      'title="id: openEHR-EHR-COMPOSITION.self_reported_data.v1; ar; te: ChemoForm-MBA.v7; rm: 1.1.0"',
    ),
  );
  assert(xhtml.includes("<h2>ChemoForm-MBA.v7</h2>"));

  const restored = await zipehrXhtmlToCanonical(xhtml) as Record<string, unknown>;
  assertEquals((restored.name as { value: string }).value, "ChemoForm-MBA.v7");
  assertEquals(
    (restored.archetype_details as { template_id: { value: string } })
      .template_id.value,
    "ChemoForm-MBA.v7",
  );
  assertEquals(
    (restored.archetype_details as { archetype_id: { value: string } })
      .archetype_id.value,
    "openEHR-EHR-COMPOSITION.self_reported_data.v1",
  );
  assertEquals(
    (restored.archetype_details as { rm_version: string }).rm_version,
    "1.1.0",
  );

  const cluster = (
    (
      (restored.context as Record<string, unknown>).other_context as Record<
        string,
        unknown
      >
    ).items as Record<string, unknown>[]
  )[0];
  assertEquals((cluster.name as { value: string }).value, "Vårdenhet");
  const element = (cluster.items as Record<string, unknown>[])[0];
  assertEquals(
    (element.value as { value: string }).value,
    "Brandbergens vårdcentral",
  );
});

Deno.test("zipehr xhtml: detectInputFormat identifies xhtml variant", async () => {
  const xhtml = await serializeToXZipehr(BODY_WEIGHT_FIXTURE);
  const detected = detectInputFormat(xhtml);
  assertEquals(detected, { kind: "zipehr", variant: "zipehr.xhtml" });
});

Deno.test("zipehr xhtml: cross-variant canonical → xhtml → yaml", async () => {
  const letterMap = await loadLetterCodeMap();
  const xhtml = await serializeCanonicalToXhtml(BODY_WEIGHT_FIXTURE);
  const fromXhtml = await zipehrXhtmlToCanonical(xhtml);
  const yamlObj = convertObjectEhrtslib(fromXhtml, letterMap);
  const fromYaml = expandZipehrToCanonical(yamlObj, letterMap) as Record<
    string,
    unknown
  >;

  assertEquals(
    ((fromYaml.data as Record<string, unknown>).events as Record<string, unknown>[])
      .length,
    1,
  );
  const yamlWeight = (
    (
      (
        (
          (fromYaml.data as Record<string, unknown>).events as Record<
            string,
            unknown
          >[]
        )[0].data as Record<string, unknown>
      ).items as Record<string, unknown>[]
    )[0]
  );
  assertExists(yamlWeight);
});

Deno.test("zipehr xhtml: ar omitted when archetype id equals visible name", async () => {
  const clusterOnly: Record<string, unknown> = {
    "_type": "CLUSTER",
    "name": { "_type": "DV_TEXT", "value": "openEHR-EHR-CLUSTER.organisation.v1" },
    "archetype_node_id": "openEHR-EHR-CLUSTER.organisation.v1",
    "archetype_details": {
      "_type": "ARCHETYPED",
      "archetype_id": {
        "_type": "ARCHETYPE_ID",
        "value": "openEHR-EHR-CLUSTER.organisation.v1",
      },
      "rm_version": "1.1.0",
    },
    "items": [],
  };
  const xhtml = await serializeCanonicalToXhtml(clusterOnly);
  assert(!xhtml.includes("ar: openEHR-EHR-CLUSTER.organisation.v1"));
  assert(xhtml.includes('id: openEHR-EHR-CLUSTER.organisation.v1'));
  assert(xhtml.includes('rm: 1.1.0'));
  // Name equals archetype id → no bare `ar` flag (restore from name via rm).
  assert(!/; ar(;|")/.test(xhtml) && !xhtml.includes('title="ar"'));
});

Deno.test("zipehr xhtml: composition uid (OBJECT_VERSION_ID) round-trip", async () => {
  const uidValue = "a1b2c3d4-e5f6-7890-abcd-ef1234567890::ehrbase.org::1";
  const withUid: Record<string, unknown> = {
    ...CHEMO_FIXTURE,
    uid: {
      "_type": "OBJECT_VERSION_ID",
      "value": uidValue,
    },
  };
  const xhtml = await serializeCanonicalToXhtml(withUid, {
    propertyMode: "attribute",
  });
  // Technical id: title only, empty element text (not clinician-visible).
  assert(xhtml.includes(`class="OV" title="uid — ${uidValue}"></span>`));
  assert(!xhtml.includes(`class="OV uid"`));
  assert(!xhtml.includes(`>${uidValue}</span>`));
  const restored = await zipehrXhtmlToCanonical(xhtml) as Record<string, unknown>;
  const uid = restored.uid as Record<string, unknown>;
  assertEquals(uid._type, "OBJECT_VERSION_ID");
  assertEquals(uid.value, uidValue);
});

Deno.test("zipehr xhtml: wrapFhirNarrative produces JSON-escapable div", async () => {
  const xhtml = await serializeToXZipehr(BODY_WEIGHT_FIXTURE);
  const narrative = wrapFhirNarrative(xhtml);
  assertEquals(narrative.status, "generated");
  const json = JSON.stringify(narrative);
  assert(json.includes('"div"'));
  const parsed = JSON.parse(json);
  assertEquals(parsed.div, xhtml);
});

Deno.test("zipehr xhtml: pretty-printed by default", async () => {
  const xhtml = await serializeToXZipehr(BODY_WEIGHT_FIXTURE);
  assert(xhtml.includes("\n"));
  assert(xhtml.includes('  <div class="OB"'));
});

Deno.test("zipehr xhtml: golden fragment shape (normalized)", async () => {
  const xhtml = normalizeWhitespace(await serializeToXZipehr(BODY_WEIGHT_FIXTURE));
  assert(xhtml.startsWith(
    '<div xmlns="http://www.w3.org/1999/xhtml" lang="en"><div class="OB" title="id: openEHR-EHR-OBSERVATION.body_weight.v2; ar"><h4>Body weight</h4>',
  ));
});

Deno.test("zipehr xhtml: abstract EVENT serializes as PE and round-trips (#210)", async () => {
  const fixture: Record<string, unknown> = {
    "_type": "COMPOSITION",
    "name": { "_type": "DV_TEXT", "value": "Note" },
    "archetype_node_id": "openEHR-EHR-COMPOSITION.encounter.v1",
    "content": [
      {
        "_type": "OBSERVATION",
        "name": { "_type": "DV_TEXT", "value": "Body weight" },
        "archetype_node_id": "openEHR-EHR-OBSERVATION.body_weight.v2",
        "data": {
          "_type": "HISTORY",
          "events": [
            {
              "_type": "EVENT",
              "archetype_node_id": "at0003",
              "time": {
                "_type": "DV_DATE_TIME",
                "value": "2024-03-15T14:30:00Z",
              },
              "data": {
                "_type": "ITEM_TREE",
                "archetype_node_id": "at0001",
                "items": [
                  {
                    "_type": "ELEMENT",
                    "name": { "_type": "DV_TEXT", "value": "Weight" },
                    "archetype_node_id": "at0004",
                    "value": {
                      "_type": "DV_QUANTITY",
                      "magnitude": 85,
                      "units": "kg",
                    },
                  },
                ],
              },
              "state": {
                "_type": "ITEM_TREE",
                "archetype_node_id": "at0008",
                "items": [
                  {
                    "_type": "ELEMENT",
                    "name": { "_type": "DV_TEXT", "value": "Comment" },
                    "archetype_node_id": "at0009",
                    "value": { "_type": "DV_TEXT", "value": "resting" },
                  },
                ],
              },
            },
          ],
        },
      },
    ],
  };

  const xhtml = await serializeCanonicalToXhtml(fixture);
  assertFhirSafe(xhtml);
  assert(!/<form\b/i.test(xhtml));
  assert(xhtml.includes('class="PE"'));
  assert(!xhtml.includes('class="EVENT"'));

  const restored = await zipehrXhtmlToCanonical(xhtml) as Record<string, unknown>;
  const observation = (restored.content as Record<string, unknown>[])[0];
  const event = (
    (observation.data as Record<string, unknown>).events as Record<string, unknown>[]
  )[0];
  const weight = (
    ((event.data as Record<string, unknown>).items as Record<string, unknown>[])[0]
  );
  const comment = (
    ((event.state as Record<string, unknown>).items as Record<string, unknown>[])[0]
  );

  assertEquals(event._type, "POINT_EVENT");
  assertEquals(event.name, undefined);
  assertEquals(
    (event.time as { value: string }).value,
    "2024-03-15T14:30:00Z",
  );
  assertEquals(
    (weight.value as { magnitude: number; units: string }).magnitude,
    85,
  );
  assertEquals(
    (weight.value as { magnitude: number; units: string }).units,
    "kg",
  );
  assertEquals((comment.value as { value: string }).value, "resting");
});

Deno.test("zipehr xhtml: abstract EVENT with interval fields uses IE (#210)", async () => {
  const fixture: Record<string, unknown> = {
    "_type": "COMPOSITION",
    "name": { "_type": "DV_TEXT", "value": "Note" },
    "archetype_node_id": "openEHR-EHR-COMPOSITION.encounter.v1",
    "content": [
      {
        "_type": "OBSERVATION",
        "name": { "_type": "DV_TEXT", "value": "Heart rate" },
        "archetype_node_id": "openEHR-EHR-OBSERVATION.pulse.v2",
        "data": {
          "_type": "HISTORY",
          "events": [
            {
              "_type": "EVENT",
              "archetype_node_id": "at0003",
              "time": {
                "_type": "DV_DATE_TIME",
                "value": "2024-03-15T15:00:00Z",
              },
              "width": { "_type": "DV_DURATION", "value": "PT1H" },
              "math_function": {
                "_type": "DV_CODED_TEXT",
                "value": "mean",
                "defining_code": {
                  "_type": "CODE_PHRASE",
                  "terminology_id": {
                    "_type": "TERMINOLOGY_ID",
                    "value": "openehr",
                  },
                  "code_string": "146",
                },
              },
              "data": {
                "_type": "ITEM_TREE",
                "archetype_node_id": "at0001",
                "items": [
                  {
                    "_type": "ELEMENT",
                    "name": { "_type": "DV_TEXT", "value": "Rate" },
                    "archetype_node_id": "at0004",
                    "value": {
                      "_type": "DV_QUANTITY",
                      "magnitude": 72,
                      "units": "/min",
                    },
                  },
                ],
              },
              "state": {
                "_type": "ITEM_TREE",
                "archetype_node_id": "at0008",
                "items": [
                  {
                    "_type": "ELEMENT",
                    "name": { "_type": "DV_TEXT", "value": "Position" },
                    "archetype_node_id": "at0009",
                    "value": { "_type": "DV_TEXT", "value": "sitting" },
                  },
                ],
              },
            },
          ],
        },
      },
    ],
  };

  const xhtml = await serializeCanonicalToXhtml(fixture);
  assertFhirSafe(xhtml);
  assert(!/<form\b/i.test(xhtml));
  assert(xhtml.includes('class="IE"'));
  assert(!xhtml.includes('class="PE"'));
  assert(!xhtml.includes('class="EVENT"'));

  const restored = await zipehrXhtmlToCanonical(xhtml) as Record<string, unknown>;
  const observation = (restored.content as Record<string, unknown>[])[0];
  const event = (
    (observation.data as Record<string, unknown>).events as Record<string, unknown>[]
  )[0];
  const rate = (
    ((event.data as Record<string, unknown>).items as Record<string, unknown>[])[0]
  );
  const position = (
    ((event.state as Record<string, unknown>).items as Record<string, unknown>[])[0]
  );

  assertEquals(event._type, "INTERVAL_EVENT");
  assertEquals(event.name, undefined);
  assertEquals(
    (event.time as { value: string }).value,
    "2024-03-15T15:00:00Z",
  );
  assertEquals((event.width as { value: string }).value, "PT1H");
  assertEquals((event.math_function as { value: string }).value, "mean");
  assertEquals(
    ((event.math_function as Record<string, unknown>).defining_code as {
      code_string: string;
    }).code_string,
    "146",
  );
  assertEquals(
    (rate.value as { magnitude: number; units: string }).magnitude,
    72,
  );
  assertEquals((position.value as { value: string }).value, "sitting");
});

Deno.test("zipehr xhtml: whitespace-only fragment rejected", async () => {
  let threw = false;
  try {
    await zipehrXhtmlToCanonical(
      '<div xmlns="http://www.w3.org/1999/xhtml" lang="en">   </div>',
    );
  } catch {
    threw = true;
  }
  assert(threw);
});

Deno.test("zipehr xhtml: prettyPrint preserves blank lines and padding in text nodes (#345)", async () => {
  const cases = [
    "line1\n\nline2",
    "  leading\n\n  trailing  ",
    "   ",
  ];
  for (const textVal of cases) {
    const fixture: Record<string, unknown> = {
      _type: "COMPOSITION",
      name: { _type: "DV_TEXT", value: "Note" },
      archetype_node_id: "openEHR-EHR-COMPOSITION.encounter.v1",
      content: [
        {
          _type: "EVALUATION",
          name: { _type: "DV_TEXT", value: "Summary" },
          archetype_node_id: "openEHR-EHR-EVALUATION.clinical_synopsis.v1",
          data: {
            _type: "ITEM_TREE",
            archetype_node_id: "at0001",
            items: [
              {
                _type: "ELEMENT",
                name: { _type: "DV_TEXT", value: "Synopsis" },
                archetype_node_id: "at0002",
                value: { _type: "DV_TEXT", value: textVal },
              },
            ],
          },
        },
      ],
    };

    for (const prettyPrint of [true, false]) {
      const xhtml = await serializeCanonicalToXhtml(fixture, { prettyPrint });
      assertStringIncludes(xhtml, `>${textVal}</span>`);
      const restored = await zipehrXhtmlToCanonical(xhtml) as Record<
        string,
        unknown
      >;
      const ev = (restored.content as Record<string, unknown>[])[0];
      const item = (
        (ev.data as Record<string, unknown>).items as Record<string, unknown>[]
      )[0];
      assertEquals((item.value as { value: string }).value, textVal);
    }
  }
});

Deno.test("zipehr escapers: strip XML 1.0 invalid control chars while preserving astral emoji (#346)", async () => {
  const dirty =
    "A\u0000B\u0001C\u0008D\u000BE\u000CF\u000EG\u001FH\uFFFEI\uFFFFJ\uD800K\t\n\rÅÄÖ🏥🌡️&<>\"";
  assertEquals(
    stripInvalidXmlChars(dirty),
    "ABCDEFGHIJK\t\n\rÅÄÖ🏥🌡️&<>\"",
  );
  assertEquals(
    escapeXmlText(dirty),
    "ABCDEFGHIJK\t\n\rÅÄÖ🏥🌡️&amp;&lt;&gt;\"",
  );
  assertEquals(
    escapeXmlAttr(dirty),
    "ABCDEFGHIJK\t\n\rÅÄÖ🏥🌡️&amp;&lt;&gt;&quot;",
  );

  const fixture: Record<string, unknown> = {
    _type: "COMPOSITION",
    name: { _type: "DV_TEXT", value: "Note\u0001 🏥" },
    archetype_node_id: "openEHR-EHR-COMPOSITION.encounter.v1\u0001",
    content: [
      {
        _type: "EVALUATION",
        name: { _type: "DV_TEXT", value: "Eval" },
        archetype_node_id: "openEHR-EHR-EVALUATION.clinical_synopsis.v1",
        data: {
          _type: "ITEM_TREE",
          archetype_node_id: "at0001",
          items: [
            {
              _type: "ELEMENT",
              name: { _type: "DV_TEXT", value: "Text" },
              archetype_node_id: "at0002",
              value: { _type: "DV_TEXT", value: "bad\u0001ctrl\u000Bok\t\n🏥" },
            },
          ],
        },
      },
    ],
  };

  const hasXml10InvalidControl = (text: string): boolean => {
    for (const ch of text) {
      const cp = ch.codePointAt(0) ?? 0;
      if (
        (cp < 0x20 && cp !== 0x09 && cp !== 0x0a && cp !== 0x0d) ||
        (cp >= 0xd800 && cp <= 0xdfff) ||
        cp === 0xfffe ||
        cp === 0xffff
      ) {
        return true;
      }
    }
    return false;
  };

  const xhtml = await serializeCanonicalToXhtml(fixture);
  assertEquals(hasXml10InvalidControl(xhtml), false);
  assertStringIncludes(xhtml, "Note 🏥");
  assertStringIncludes(xhtml, "badctrlok\t\n🏥");
  const fromXhtml = await zipehrXhtmlToCanonical(xhtml) as Record<
    string,
    unknown
  >;
  assertEquals((fromXhtml.name as { value: string }).value, "Note 🏥");

  for (const dialect of ["short", "full", "emoji"] as const) {
    const html = await serializeCanonicalToHtml5(fixture, {
      dialect,
      layout: "oneliner",
    });
    assertEquals(hasXml10InvalidControl(html), false);
    assertStringIncludes(html, "Note 🏥");
    const fromHtml = zipehrHtml5ToCanonical(html) as Record<string, unknown>;
    assertEquals((fromHtml.name as { value: string }).value, "Note 🏥");
  }
});

Deno.test("zipehr xhtml/html5/json/yaml: INSTRUCTION_DETAILS round-trip (#347)", async () => {
  const instrUid = "a1b2c3d4-0000-4000-8000-1234567890ab::ehrbase.org::1";
  const fixture: Record<string, unknown> = {
    _type: "COMPOSITION",
    name: { _type: "DV_TEXT", value: "Patient Summary" },
    archetype_node_id: "openEHR-EHR-COMPOSITION.health_summary.v1",
    composer: { _type: "PARTY_IDENTIFIED", name: "Dr. Alice" },
    content: [
      {
        _type: "ACTION",
        name: { _type: "DV_TEXT", value: "Medication action" },
        archetype_node_id: "openEHR-EHR-ACTION.medication.v1",
        time: { _type: "DV_DATE_TIME", value: "2024-03-15T10:00:00Z" },
        ism_transition: {
          _type: "ISM_TRANSITION",
          current_state: {
            _type: "DV_CODED_TEXT",
            value: "completed",
            defining_code: {
              _type: "CODE_PHRASE",
              terminology_id: { _type: "TERMINOLOGY_ID", value: "openehr" },
              code_string: "532",
            },
          },
        },
        instruction_details: {
          _type: "INSTRUCTION_DETAILS",
          instruction_id: {
            _type: "LOCATABLE_REF",
            id: { _type: "HIER_OBJECT_ID", value: instrUid },
            namespace: "local",
            type: "INSTRUCTION",
            path: "/content[openEHR-EHR-INSTRUCTION.medication_order.v3]",
          },
          activity_id: "activities[at0001]",
          wf_details: {
            _type: "ITEM_TREE",
            name: { _type: "DV_TEXT", value: "Workflow" },
            archetype_node_id: "at0001",
            items: [
              {
                _type: "ELEMENT",
                name: { _type: "DV_TEXT", value: "Step" },
                archetype_node_id: "at0002",
                value: { _type: "DV_TEXT", value: "dispense" },
              },
            ],
          },
        },
      },
      {
        _type: "EVALUATION",
        name: { _type: "DV_TEXT", value: "Identifiers" },
        archetype_node_id: "openEHR-EHR-EVALUATION.clinical_synopsis.v1",
        data: {
          _type: "ITEM_TREE",
          archetype_node_id: "at0001",
          items: [
            {
              _type: "ELEMENT",
              name: { _type: "DV_TEXT", value: "External ID" },
              archetype_node_id: "at0002",
              value: { _type: "DV_IDENTIFIER", id: "RX-42" },
            },
          ],
        },
      },
    ],
  };

  const assertInstructionDetails = (
    restored: Record<string, unknown>,
    opts?: { checkStringAttrs?: boolean },
  ) => {
    const action = (restored.content as Record<string, unknown>[])[0];
    assertEquals(action._type, "ACTION");
    const details = action.instruction_details as Record<string, unknown>;
    assertExists(details);
    assertEquals(details._type, "INSTRUCTION_DETAILS");
    const ref = details.instruction_id as Record<string, unknown>;
    assertExists(ref);
    assertEquals(ref._type, "LOCATABLE_REF");
    const refId = ref.id as Record<string, unknown>;
    assertEquals(refId._type, "HIER_OBJECT_ID");
    assertEquals(refId.value, instrUid);
    if (opts?.checkStringAttrs !== false) {
      assertEquals(ref.namespace, "local");
      assertEquals(ref.type, "INSTRUCTION");
      assertEquals(
        ref.path,
        "/content[openEHR-EHR-INSTRUCTION.medication_order.v3]",
      );
      assertEquals(details.activity_id, "activities[at0001]");
      assertEquals(
        (restored.composer as { name?: string })?.name,
        "Dr. Alice",
      );
    }
    const wf = details.wf_details as Record<string, unknown>;
    assertEquals(wf._type, "ITEM_TREE");
    const wfItem = (wf.items as Record<string, unknown>[])[0];
    assertEquals((wfItem.value as { value: string }).value, "dispense");
  };

  // XHTML (omit and attribute modes, lettercode and emoji title variants)
  for (const symbolVariant of ["lettercode", "emoji"] as const) {
    for (const propertyMode of ["omit", "attribute"] as const) {
      const xhtml = await serializeCanonicalToXhtml(fixture, {
        symbolVariant,
        propertyMode,
      });
      assertFhirSafe(xhtml);
      assertNoEmojiInClassAttributes(xhtml);
      assertStringIncludes(xhtml, 'class="ID"');
      assertStringIncludes(xhtml, 'class="LR"');
      assertStringIncludes(xhtml, 'class="HX"');
      const back = await zipehrXhtmlToCanonical(xhtml) as Record<
        string,
        unknown
      >;
      assertInstructionDetails(back);
    }
  }

  // Plain ZipEHR with literal RM type name `INSTRUCTION_DETAILS`
  await ensureLetterCodeMapLoaded();
  const plainXhtml = serializeZipehrPlainToXhtml({
    _: "COMPOSITION",
    composer: { _: "PI", name: "Dr. Bob" },
    content: [
      {
        _: "AN",
        instruction_details: {
          _: "INSTRUCTION_DETAILS",
          instruction_id: {
            _: "LOCATABLE_REF",
            id: { _: "HIER_OBJECT_ID", value: instrUid },
            namespace: "local",
            type: "INSTRUCTION",
          },
          activity_id: "activities[at0001]",
        },
      },
    ],
  });
  assertFhirSafe(plainXhtml);
  assertStringIncludes(plainXhtml, 'class="ID"');
  const plainBack = await zipehrXhtmlToCanonical(plainXhtml) as Record<
    string,
    unknown
  >;
  const plainAction = (plainBack.content as Record<string, unknown>[])[0];
  const plainDetails = plainAction.instruction_details as Record<
    string,
    unknown
  >;
  assertEquals(plainDetails._type, "INSTRUCTION_DETAILS");
  assertEquals(plainDetails.activity_id, "activities[at0001]");
  assertEquals(
    ((plainDetails.instruction_id as Record<string, unknown>).id as {
      _type: string;
      value: string;
    }),
    { _type: "HIER_OBJECT_ID", value: instrUid },
  );

  // HTML5 short / full / emoji (`o-ind` avoids colliding with DV_IDENTIFIER `o-id`)
  for (const dialect of ["short", "full", "emoji"] as const) {
    const html = await serializeCanonicalToHtml5(fixture, {
      dialect,
      layout: "oneliner",
    });
    if (dialect === "short") {
      assertStringIncludes(html, "<o-ind");
      assertStringIncludes(html, "<o-id");
    } else if (dialect === "full") {
      assertStringIncludes(html, "<o-instruction-details");
    } else {
      assertStringIncludes(html, "<o-💬🔍");
    }
    const back = zipehrHtml5ToCanonical(html) as Record<string, unknown>;
    assertInstructionDetails(back, { checkStringAttrs: false });
  }

  // zipehr.json and zipehr.yaml
  for (const text of [
    await serializeToJZipehr(fixture),
    await serializeToYZipehr(fixture),
  ]) {
    const back = await zipehrTextToCanonical(text) as Record<string, unknown>;
    assertInstructionDetails(back);
  }
});

