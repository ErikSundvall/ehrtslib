/**
 * FLAT reader with `dialect: "ehrbase"`: Web Template ids as EHRbase builds
 * them, and INPUT and OUTPUT variants read as the EHRbase SDK reads them.
 * Expected values were checked against EHRbase openEHR SDK 2.19.0.
 */
import { assert, assertEquals, assertStringIncludes } from "@std/assert";
import { parseOptXml } from "../../../../parser/legacy/opt_xml_parser.ts";
import {
  buildWebTemplate,
  deserializeFromFlatWithIssues,
  ehrbaseWebTemplateId,
  type FlatPayload,
} from "../../../../serialization/simplified/mod.ts";
import {
  compactFlatIndexes,
  ehrbaseDurationValue,
} from "../../../../serialization/simplified/flat_ehrbase_dialect.ts";

type Rm = Record<string, any>;

const OPT = new URL("../../../opt14/ehrbase_blood_pressure_simple.de.v0.opt", import.meta.url);
const FIXTURES = new URL("../../../fixtures/flat_ehrbase/", import.meta.url);
const ROOT = "encounter_training_sample";
const OBS = `${ROOT}/blood_pressure_training_sample`;

async function setup() {
  const { operationalTemplate } = parseOptXml(await Deno.readTextFile(OPT));
  return {
    ehrbase: buildWebTemplate(operationalTemplate, { dialect: "ehrbase" }),
    plain: buildWebTemplate(operationalTemplate),
  };
}

async function fixture(name: string): Promise<FlatPayload> {
  return JSON.parse(await Deno.readTextFile(new URL(name, FIXTURES)));
}

function read(flat: FlatPayload, wt: unknown, dialect?: "ehrbase") {
  return deserializeFromFlatWithIssues(flat, wt as never, dialect ? { dialect } : {});
}

/** Every leaf as `path=value`, without uids. */
function leaves(obj: unknown, path = "", out: string[] = []): string[] {
  if (obj === null || typeof obj !== "object") {
    out.push(`${path}=${obj}`);
    return out;
  }
  for (const [k, v] of Object.entries(obj as Rm)) {
    if (k === "uid") continue;
    leaves(v, `${path}/${k}`, out);
  }
  return out;
}

function findElement(comp: Rm, nodeId: string): Rm | undefined {
  let hit: Rm | undefined;
  const walk = (o: unknown) => {
    if (hit || o === null || typeof o !== "object") return;
    const r = o as Rm;
    if (r._type === "ELEMENT" && r.archetype_node_id === nodeId) hit = r;
    else Object.values(r).forEach(walk);
  };
  walk(comp);
  return hit;
}

Deno.test("ehrbase dialect: Web Template root is the composition name, as EHRbase builds it", async () => {
  const { ehrbase, plain } = await setup();
  assertEquals(ehrbase.tree.id, ROOT);
  assert(plain.tree.id !== undefined);
});

Deno.test("ehrbaseWebTemplateId follows the EHRbase id rules", () => {
  assertEquals(ehrbaseWebTemplateId("Blood pressure"), "blood_pressure");
  assertEquals(ehrbaseWebTemplateId("Größe / Länge"), "größe_länge");
  assertEquals(ehrbaseWebTemplateId("SpO₂"), "spo");
  assertEquals(ehrbaseWebTemplateId("12 lead ECG"), "a12_lead_ecg");
});

Deno.test("ehrbase dialect: INPUT variant fills ctx defaults and matches a bare coded value", async () => {
  const { ehrbase } = await setup();
  const { composition, issues } = read(await fixture("blood_pressure.input.flat.json"), ehrbase, "ehrbase");
  const comp = composition as Rm;
  assertEquals(comp.context.start_time.value, "2024-01-02T10:00:00Z");
  assertEquals(comp.context.setting.defining_code.code_string, "238");
  const event = comp.content[0].data.events[0];
  assertEquals(event.time.value, "2024-01-02T10:00:00Z");
  assertEquals(findElement(comp, "at0004")?.value.magnitude, 120);
  // A bare value that names a list label gets that code.
  const position = findElement(comp, "at0008")?.value;
  assertEquals(position.value, "Lying");
  assertEquals(position.defining_code.code_string, "at1003");
  assertEquals(position.defining_code.terminology_id.value, "local");
  // A bare value that matches no code is dropped, with a warning.
  assertEquals(findElement(comp, "at1010"), undefined);
  const dropped = issues.find((i) => i.kind === "coded-text-mismatch" && i.path?.includes("at1010"));
  assert(dropped, "expected a warning for the unmatched coded value");
  assertStringIncludes(dropped.message, "ehrbase");
  assertEquals(issues.filter((i) => i.severity === "error"), []);
});

Deno.test("ehrbase dialect: OUTPUT variant reads to the same composition as the INPUT variant", async () => {
  const { ehrbase } = await setup();
  const input = read(await fixture("blood_pressure.input.flat.json"), ehrbase, "ehrbase");
  const output = read(await fixture("blood_pressure.output.flat.json"), ehrbase, "ehrbase");
  assertEquals(output.issues.filter((i) => i.severity === "error"), []);
  assertEquals(leaves(output.composition).sort(), leaves(input.composition).sort());
});

Deno.test("ehrbase dialect: sparse indexes are compacted, as EHRbase does", async () => {
  const { ehrbase } = await setup();
  const flat: FlatPayload = {
    "ctx/language": "en",
    "ctx/territory": "SE",
    "ctx/composer_name": "Test Composer",
    "ctx/time": "2024-01-02T10:00:00Z",
    [`${OBS}:3/systolic|magnitude`]: 120,
    [`${OBS}:3/systolic|unit`]: "mm[Hg]",
  };
  const comp = read(flat, ehrbase, "ehrbase").composition as Rm;
  assertEquals(comp.content.length, 1);
  assertEquals(
    compactFlatIndexes({ "a/b:4/c:2|x": 1, "a/b:4/c:7": 2, "a/b:9/c:5": 3, "ctx/id:3": 4 }),
    { "a/b:0/c:0|x": 1, "a/b:0/c:1": 2, "a/b:1/c:0": 3, "ctx/id:3": 4 },
  );
});

Deno.test("FLAT keys sent out of index order keep every repeat (both dialects)", async () => {
  const { ehrbase, plain } = await setup();
  for (const [wt, dialect] of [[plain, undefined], [ehrbase, "ehrbase"]] as const) {
    const obs = `${wt.tree.id}/blood_pressure_training_sample`;
    const flat: FlatPayload = {
      "ctx/language": "en",
      "ctx/territory": "SE",
      "ctx/composer_name": "Test Composer",
      "ctx/time": "2024-01-02T10:00:00Z",
      [`${obs}:1/systolic|magnitude`]: 130,
      [`${obs}:1/systolic|unit`]: "mm[Hg]",
      [`${obs}:0/systolic|magnitude`]: 120,
      [`${obs}:0/systolic|unit`]: "mm[Hg]",
    };
    const comp = read(flat, wt, dialect).composition as Rm;
    const values = comp.content.map((o: Rm) => findElement(o, "at0004")?.value.magnitude);
    assertEquals(values, [120, 130], `dialect ${dialect ?? "ehrtslib"}`);
  }
});

Deno.test("ehrbaseDurationValue composes DV_DURATION parts", () => {
  assertEquals(ehrbaseDurationValue({ day: 3 }), "P3D");
  assertEquals(ehrbaseDurationValue({ hour: 1, minute: 30 }), "PT1H30M");
  assertEquals(ehrbaseDurationValue({ year: 1, week: 2, day: 1 }), "P1Y15D");
});

const CTX = {
  "ctx/language": "en",
  "ctx/territory": "SE",
  "ctx/composer_name": "Test Composer",
  "ctx/time": "2024-01-02T10:00:00Z",
};

Deno.test("ehrbase dialect: ctx/participation_* fill the context and every entry", async () => {
  const { ehrbase, plain } = await setup();
  const flat: FlatPayload = {
    ...CTX,
    "ctx/id_namespace": "NS",
    "ctx/id_scheme": "SCHEME",
    "ctx/participation_name": "Dr. A",
    "ctx/participation_function": "requester",
    "ctx/participation_mode": "face-to-face communication",
    "ctx/participation_id": "199",
    "ctx/participation_name:1": "Nurse B",
    "ctx/participation_function:1": "performer",
    "ctx/participation_mode:1": "216",
    [`${OBS}/systolic|magnitude`]: 120,
    [`${OBS}/systolic|unit`]: "mm[Hg]",
  };
  const { composition, issues } = read(flat, ehrbase, "ehrbase");
  const comp = composition as Rm;
  assertEquals(issues.filter((i) => i.kind === "unknown-key"), []);
  for (const list of [comp.context.participations, comp.content[0].other_participations]) {
    assertEquals(list.length, 2);
    assertEquals(list[0].performer, {
      _type: "PARTY_IDENTIFIED",
      name: "Dr. A",
      external_ref: {
        _type: "PARTY_REF",
        type: "PARTY",
        namespace: "NS",
        id: { _type: "GENERIC_ID", value: "199", scheme: "SCHEME" },
      },
    });
    assertEquals(list[0].function.value, "requester");
    assertEquals(list[0].mode.defining_code.code_string, "216");
    assertEquals(list[0].mode.value, "face-to-face communication");
    assertEquals(list[1].performer.name, "Nurse B");
    assertEquals(list[1].mode.defining_code.code_string, "216");
  }
  // The default dialect is unchanged: the keys are ignored with a warning.
  const unchanged = read(flat, plain);
  assertEquals(unchanged.composition.context.participations, undefined);
  assert(unchanged.issues.some((i) => i.path === "ctx/participation_name"));
});

Deno.test("ehrbase dialect: ctx facility is a PARTY with the ctx id namespace and scheme", async () => {
  const { ehrbase, plain } = await setup();
  const flat: FlatPayload = {
    ...CTX,
    "ctx/id_namespace": "NS",
    "ctx/id_scheme": "SCHEME",
    "ctx/health_care_facility|name": "Hospital",
    "ctx/health_care_facility|id": "9091",
  };
  const facility = (read(flat, ehrbase, "ehrbase").composition as Rm).context.health_care_facility;
  assertEquals(facility.external_ref.type, "PARTY");
  assertEquals(facility.external_ref.namespace, "NS");
  assertEquals(facility.external_ref.id.scheme, "SCHEME");
  const other = (read(flat, plain).composition as Rm).context.health_care_facility;
  assertEquals(other.external_ref.type, "ORGANISATION");
});

Deno.test("ehrbase dialect: a name constrained to coded text is written as DV_CODED_TEXT", async () => {
  const { operationalTemplate } = parseOptXml(
    await Deno.readTextFile(new URL("../../../opt14/ips.v0.opt", import.meta.url)),
  );
  const pathOf = (node: any, id: string, prefix: string): string | undefined => {
    const here = prefix ? `${prefix}/${node.id}` : node.id;
    if (node.id === id) return here;
    for (const child of node.children ?? []) {
      const hit = pathOf(child, id, here);
      if (hit) return hit;
    }
    return undefined;
  };
  for (const dialect of ["ehrbase", undefined] as const) {
    const wt = buildWebTemplate(operationalTemplate, dialect ? { dialect } : {});
    const path = pathOf(wt.tree, "global_exclusion_of_adverse_reactions", "")!;
    const payload: FlatPayload = { ...CTX, [path]: "No known allergies" };
    const comp = read(payload, wt, dialect).composition as Rm;
    const element = findElement(comp, "at0002");
    assert(element, "element at0002");
    if (dialect) {
      assertEquals(element.name, {
        _type: "DV_CODED_TEXT",
        value: "Global exclusion of adverse reactions",
        defining_code: {
          _type: "CODE_PHRASE",
          terminology_id: { _type: "TERMINOLOGY_ID", value: "local" },
          code_string: "at0007",
        },
      });
    } else {
      assertEquals(element.name._type, "DV_TEXT");
    }
  }
});

Deno.test("ehrbase profile: Web Template root is the composition name; template id stays available", async () => {
  const { operationalTemplate } = parseOptXml(await Deno.readTextFile(OPT));
  assertEquals(buildWebTemplate(operationalTemplate, { cdrProfile: "ehrbase" }).tree.id, ROOT);
  assertEquals(
    buildWebTemplate(operationalTemplate, { cdrProfile: "ehrbase", treeRootId: "template" }).tree.id,
    "ehrbase_blood_pressure_simple.de.v0",
  );
});
