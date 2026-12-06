/**
 * EHRbase FLAT dialect for the FLAT reader (`dialect: "ehrbase"`).
 *
 * Behaviour follows the EHRbase openEHR SDK FLAT unmarshaller
 * (`FlatJsonUnmarshaller`, `DvCodedTextRMUnmarshaller`,
 * `DvDurationRMUnmarshaller`, `DefaultValues`), Apache-2.0, read as a
 * behavioural reference only. It accepts both FLAT variants EHRbase deals
 * with: the input variant clients send (shortcuts, `ctx/`, omitted defaults)
 * and the fully expanded output variant EHRbase returns.
 *
 * @see docs/SIMPLIFIED_FORMATS.md "EHRbase dialect"
 */

import {
  openEhrGroupCode,
  openEhrGroupRubric,
  PARTICIPATION_MODE_GROUP,
} from "../../term/openehr_group_rubrics.ts";
import type { FlatPayload, WebTemplateNode } from "./types.ts";

type RmObject = Record<string, unknown>;
type Primitive = string | number | boolean;

/**
 * `ctx/` values the SDK uses when a payload gives none (`DefaultValues`):
 * activity timing `R1`, instruction narrative `<none>` and action state
 * `completed`. Time, setting and language defaults already match ehrtslib's.
 */
const EHRBASE_CTX_DEFAULTS: Record<string, string> = {
  "ctx/activity_timing": "R1",
  "ctx/instruction_narrative": "<none>",
  "ctx/action_ism_transition_current_state": "532",
};

/** Payload with the SDK's `ctx/` fallbacks added where the payload has none. */
export function withEhrbaseCtxDefaults(flat: FlatPayload): FlatPayload {
  const keys = Object.keys(flat);
  const out: FlatPayload = { ...flat };
  for (const [ctxKey, value] of Object.entries(EHRBASE_CTX_DEFAULTS)) {
    if (!keys.some((k) => k === ctxKey || k.startsWith(`${ctxKey}|`))) out[ctxKey] = value;
  }
  return out;
}

/** Collapsed-EVENT attributes the SDK accepts on the OBSERVATION path. */
export const INTERVAL_EVENT_ATTRIBUTES: Record<string, string> = {
  width: "DV_DURATION",
  math_function: "DV_CODED_TEXT",
  sample_count: "INTEGER",
};

const DURATION_PARTS = ["year", "month", "week", "day", "hour", "minute", "second"] as const;

/**
 * DV_DURATION given as `|year`, `|month`, `|week`, `|day`, `|hour`,
 * `|minute`, `|second` → ISO 8601 bare value. Weeks fold into days, as the
 * SDK's `Period` does. Returns undefined when there are no such fields or a
 * bare value is present.
 */
export function ehrbaseDurationValue(fields: Record<string, Primitive>): string | undefined {
  if (fields[""] != null || fields.value != null) return undefined;
  if (!DURATION_PARTS.some((p) => fields[p] != null)) return undefined;
  const n = (p: string) => Number(fields[p] ?? 0) || 0;
  const days = n("day") + 7 * n("week");
  let date = "";
  if (n("year")) date += `${n("year")}Y`;
  if (n("month")) date += `${n("month")}M`;
  if (days) date += `${days}D`;
  let time = "";
  if (n("hour")) time += `${n("hour")}H`;
  if (n("minute")) time += `${n("minute")}M`;
  if (n("second")) time += `${n("second")}S`;
  if (!date && !time) return "PT0S";
  return `P${date}${time ? `T${time}` : ""}`;
}

/**
 * DV_CODED_TEXT as the SDK reads it: `|value`, `|code`, `|terminology` as
 * sent; a bare value is a listed code, else a listed label, else the code;
 * a missing terminology comes from the node; a listed code gets the
 * template label as value; a value without code gets the listed code whose
 * label it is. Nothing is rejected. A bare value that is neither a listed
 * code nor a listed label returns undefined: the SDK drops it. So does a
 * group with neither code nor value.
 */
export function ehrbaseCodedText(
  fields: Record<string, Primitive>,
  node: WebTemplateNode,
  language: string,
): RmObject | undefined {
  const str = (v: Primitive | undefined) => (v == null ? undefined : String(v));
  let value = str(fields.value);
  let code = str(fields.code);
  let terminology = str(fields.terminology);
  const bare = str(fields[""]);
  const input = node.inputs?.find((i) => i.suffix === "code") ??
    node.inputs?.find((i) => i.list?.length);
  const list = input?.list ?? [];
  const label = (item: { label?: string; localizedLabels?: Record<string, string> }) =>
    item.localizedLabels?.[language] ?? item.label;
  const fromList = (pick: (item: (typeof list)[number]) => boolean): boolean => {
    const item = list.find(pick);
    if (!item) return false;
    value = label(item) ?? value;
    code = item.value;
    return true;
  };
  if (code == null && value == null && bare != null) {
    // Neither a listed code nor a listed label: the SDK drops the value.
    if (!fromList((i) => i.value === bare) && !fromList((i) => label(i) === bare)) {
      return undefined;
    }
  } else if (code == null && bare != null) {
    code = bare;
  }
  // Only a terminology (EHRbase writes this for a dropped value): nothing to keep.
  if (code == null && value == null) return undefined;
  if (terminology == null && input?.terminology) terminology = input.terminology;
  // EVENT.math_function codes always come from openEHR's terminology.
  if (terminology == null && node.id === "math_function") terminology = "openehr";
  if (code != null) fromList((i) => i.value === code);
  else if (value != null) fromList((i) => label(i) === value);

  const out: RmObject = { _type: "DV_CODED_TEXT" };
  if (value != null) out.value = value;
  const definingCode: RmObject = { _type: "CODE_PHRASE" };
  if (terminology != null) {
    definingCode.terminology_id = { _type: "TERMINOLOGY_ID", value: terminology };
  }
  if (code != null) definingCode.code_string = code;
  out.defining_code = definingCode;
  if (fields.formatting != null) out.formatting = String(fields.formatting);
  return out;
}

/** SDK default for an INTERVAL_EVENT without `math_function`: openEHR 640 "actual". */
export function defaultMathFunction(): RmObject {
  return {
    _type: "DV_CODED_TEXT",
    value: "actual",
    defining_code: {
      _type: "CODE_PHRASE",
      terminology_id: { _type: "TERMINOLOGY_ID", value: "openehr" },
      code_string: "640",
    },
  };
}

/**
 * Renumber `:n` indexes so each repeated node counts 0, 1, 2, … in the
 * order of the sent indexes. The SDK reads `any_event:6` alone as one event;
 * without this the reader would build six empty events before it.
 */
export function compactFlatIndexes(flat: FlatPayload): FlatPayload {
  const seen = new Map<string, Set<number>>();
  const parsed = Object.keys(flat).map((key) => {
    const pipe = key.indexOf("|");
    const base = pipe === -1 ? key : key.slice(0, pipe);
    return { key, rest: pipe === -1 ? "" : key.slice(pipe), segs: base.split("/") };
  });
  for (const { segs } of parsed) {
    if (segs[0] === "ctx") continue;
    segs.forEach((seg, i) => {
      const m = /^(.*):(\d+)$/.exec(seg);
      if (!m) return;
      const group = `${segs.slice(0, i).join("/")}/${m[1]}`;
      let set = seen.get(group);
      if (!set) seen.set(group, set = new Set());
      set.add(Number(m[2]));
    });
  }
  const rank = new Map<string, Map<number, number>>();
  for (const [group, set] of seen) {
    rank.set(group, new Map([...set].sort((a, b) => a - b).map((n, i) => [n, i])));
  }
  const out: FlatPayload = {};
  for (const { key, rest, segs } of parsed) {
    if (segs[0] === "ctx") {
      out[key] = flat[key];
      continue;
    }
    const renamed = segs.map((seg, i) => {
      const m = /^(.*):(\d+)$/.exec(seg);
      if (!m) return seg;
      const n = rank.get(`${segs.slice(0, i).join("/")}/${m[1]}`)?.get(Number(m[2]));
      return `${m[1]}:${n ?? m[2]}`;
    });
    out[renamed.join("/") + rest] = flat[key];
  }
  return out;
}

const PARTICIPATION_CTX = /^ctx\/participation_(name|function|mode|id|id_namespace|id_scheme)(?::(\d+))?$/;

/**
 * `ctx/participation_*` as the SDK reads it (`DefaultValues.buildParticipation`):
 * `participation_name:0`, `_function`, `_mode`, `_id`, `_id_namespace`,
 * `_id_scheme` (defaulting to `ctx/id_namespace` and `ctx/id_scheme`), one PARTICIPATION per `:n` (no index = 0). A performer with a
 * name or an id is a PARTY_IDENTIFIED (an id becomes a PARTY `external_ref`),
 * else PARTY_SELF. `mode` is a participation-mode code or rubric. Returns the
 * participations in index order and the keys it did not understand.
 */
export function ehrbaseCtxParticipations(
  flat: FlatPayload,
): { participations: RmObject[]; unknown: string[] } {
  const byIndex = new Map<number, Record<string, string>>();
  const unknown: string[] = [];
  for (const [key, value] of Object.entries(flat)) {
    if (!key.startsWith("ctx/participation") || value == null) continue;
    const m = PARTICIPATION_CTX.exec(key);
    if (!m || typeof value === "object") {
      unknown.push(key);
      continue;
    }
    const index = m[2] ? Number(m[2]) : 0;
    const fields = byIndex.get(index) ?? {};
    fields[m[1]] = String(value);
    byIndex.set(index, fields);
  }
  // `ctx/id_namespace` and `ctx/id_scheme` fill the performer ids that lack them.
  const shared: Record<string, string> = {};
  for (const k of ["id_namespace", "id_scheme"]) {
    const v = flat[`ctx/${k}`];
    if (v != null && typeof v !== "object") shared[k] = String(v);
  }
  const participations = [...byIndex.entries()]
    .sort(([a], [b]) => a - b)
    .map(([, f]) => participation({ ...shared, ...f }, unknown));
  return { participations, unknown };
}

function participation(f: Record<string, string>, unknown: string[]): RmObject {
  const out: RmObject = { _type: "PARTICIPATION" };
  let performer: RmObject;
  if (f.name != null || f.id != null) {
    performer = { _type: "PARTY_IDENTIFIED" };
    if (f.name != null) performer.name = f.name;
    if (f.id != null) {
      const id: RmObject = { _type: "GENERIC_ID", value: f.id };
      if (f.id_scheme != null) id.scheme = f.id_scheme;
      const ref: RmObject = { _type: "PARTY_REF", type: "PARTY", id };
      if (f.id_namespace != null) ref.namespace = f.id_namespace;
      performer.external_ref = ref;
    }
  } else {
    performer = { _type: "PARTY_SELF" };
  }
  out.performer = performer;
  if (f.function != null) out.function = { _type: "DV_TEXT", value: f.function };
  if (f.mode != null) {
    const code = openEhrGroupRubric(PARTICIPATION_MODE_GROUP, f.mode) != null
      ? f.mode
      : openEhrGroupCode(PARTICIPATION_MODE_GROUP, f.mode);
    if (code == null) {
      unknown.push(`participation mode "${f.mode}"`);
    } else {
      out.mode = {
        _type: "DV_CODED_TEXT",
        value: openEhrGroupRubric(PARTICIPATION_MODE_GROUP, code),
        defining_code: {
          _type: "CODE_PHRASE",
          terminology_id: { _type: "TERMINOLOGY_ID", value: "openehr" },
          code_string: code,
        },
      };
    }
  }
  return out;
}

/**
 * Put the participations on the EVENT_CONTEXT and on every ENTRY that has
 * none, as the SDK does. Returns whether a context received them.
 */
export function applyCtxParticipations(comp: RmObject, participations: RmObject[]): void {
  if (!participations.length) return;
  const copy = () => JSON.parse(JSON.stringify(participations)) as RmObject[];
  const context = comp.context as RmObject | undefined;
  if (context && !(Array.isArray(context.participations) && context.participations.length)) {
    context.participations = copy();
  }
  const visit = (item: unknown): void => {
    if (!item || typeof item !== "object") return;
    const obj = item as RmObject;
    if (ENTRY_TYPES.has(String(obj._type))) {
      if (!(Array.isArray(obj.other_participations) && obj.other_participations.length)) {
        obj.other_participations = copy();
      }
      return;
    }
    if (Array.isArray(obj.items)) obj.items.forEach(visit);
  };
  if (Array.isArray(comp.content)) comp.content.forEach(visit);
}

const ENTRY_TYPES = new Set(["OBSERVATION", "EVALUATION", "INSTRUCTION", "ACTION", "ADMIN_ENTRY"]);

const ARCHETYPE_IN_PATH = /\[(openEHR-EHR-[^\]\s,]+)/g;

/** Archetype id of the last archetype root in an AQL path. */
function lastArchetypeId(aqlPath: string): string {
  let id = "";
  for (const m of aqlPath.matchAll(ARCHETYPE_IN_PATH)) id = m[1];
  return id;
}

/**
 * Template nodes whose `name` is constrained to one coded text
 * (`WebTemplateNode.nameCode`), keyed `archetype|node id|name`.
 */
export function codedNameIndex(
  root: WebTemplateNode,
): Map<string, { terminology: string; code: string }> {
  const index = new Map<string, { terminology: string; code: string }>();
  const visit = (node: WebTemplateNode): void => {
    if (node.nameCode && node.nodeId && node.aqlPath) {
      const names = [node.name, node.localizedName, ...Object.values(node.localizedNames ?? {})];
      for (const name of names) {
        if (name) index.set(`${lastArchetypeId(node.aqlPath)}|${node.nodeId}|${name}`, node.nameCode);
      }
    }
    node.children?.forEach(visit);
  };
  visit(root);
  return index;
}

/**
 * Write the name of each LOCATABLE whose template constrains the name to a
 * coded text as a DV_CODED_TEXT (value kept, code from the constraint).
 */
export function applyCodedNames(
  comp: RmObject,
  index: Map<string, { terminology: string; code: string }>,
): void {
  if (!index.size) return;
  const visit = (item: unknown, archetype: string): void => {
    if (!item || typeof item !== "object") return;
    if (Array.isArray(item)) return item.forEach((i) => visit(i, archetype));
    const obj = item as RmObject;
    const details = obj.archetype_details as { archetype_id?: { value?: string } } | undefined;
    const here = details?.archetype_id?.value ?? archetype;
    const name = obj.name as RmObject | undefined;
    if (name && name._type === "DV_TEXT" && typeof obj.archetype_node_id === "string") {
      const hit = index.get(`${here}|${obj.archetype_node_id}|${name.value}`);
      if (hit) {
        obj.name = {
          _type: "DV_CODED_TEXT",
          value: name.value,
          defining_code: {
            _type: "CODE_PHRASE",
            terminology_id: { _type: "TERMINOLOGY_ID", value: hit.terminology },
            code_string: hit.code,
          },
        };
      }
    }
    for (const [key, value] of Object.entries(obj)) {
      if (key !== "name" && value && typeof value === "object") visit(value, here);
    }
  };
  visit(comp, "");
}
