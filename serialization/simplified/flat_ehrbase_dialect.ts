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
