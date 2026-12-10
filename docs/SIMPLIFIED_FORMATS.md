# Simplified openEHR Formats (Phase 7a / 7b)

Library support for **Web Template**, **FLAT**, and **STRUCTURED** simplified composition formats as defined in the openEHR ITS-REST simplified formats specification.

**Related:** `openehr://guides/specs/its-rest-simplified_formats`, `openehr://guides/simplified_formats/rules`

## Module

`serialization/simplified/` exports:

| Export | Purpose |
|--------|---------|
| `buildWebTemplate(opt, options)` | Build Web Template JSON. `languages[0]` is the primary language (labels and, by default, node ids). `idLanguage` is `"primary"` (default) or `"original"`. **`cdrProfile`**: `"ehrbase"` (default), `"ferroehr"`, or `"better"` sets WT node-id conventions; per-field options override. Evidence and unverified notes: `serialization/simplified/cdr_profiles.ts` ([#316](https://github.com/ErikSundvall/ehrtslib/issues/316)) |
| `parseWebTemplate(json)` | Parse Web Template JSON (EHRBase/Better dialects) |
| `isWebTemplateJson(value)` | Detect Web Template JSON documents |
| `webTemplateToOpt(wt)` | Reconstruct approximate `OPERATIONAL_TEMPLATE` from Web Template |
| `serializeToFlat(instance, wt, options)` | RM instance → FLAT key/value map. `cdrProfile` sets `flavor` (`output` default / EHRbase; `input` for Ferro) and `locatableName` (`path` vs `omit` for FerroEHR) |
| `serializeToFlatJson(instance, wt, options)` | Same, JSON string |
| `deserializeFromFlat(flat, wt, options)` | FLAT → RM instance (plain object with `_type`); throws on error issues |
| `deserializeFromFlatJson(json, wt, options)` | Same, from JSON string |
| `deserializeFromFlatWithIssues(flat, wt, options)` | FLAT → RM instance plus issues, does not throw |
| `serializeToStructured(instance, wt, { flavor })` | RM instance → STRUCTURED nested object |
| `serializeToStructuredJson(instance, wt, options)` | Same, JSON string |
| `deserializeFromStructured(structured, wt, options)` | STRUCTURED → RM instance |
| `deserializeFromStructuredWithIssues(structured, wt, options)` | STRUCTURED → RM instance plus issues |
| `structuredToFlat(structured, wt)` / `flatToStructured(flat)` | STRUCTURED ↔ FLAT (shared path) |
| `validateFlatPayload(flat, wt)` | Validate FLAT keys against the template, and report what the FLAT reader rejects (coded-text, element-value and unknown-key errors), so a payload `deserializeFromFlat` throws on is not valid. Unknown keys are errors unless `strictUnknownKeys: false` (#266) |
| `toTypedRm(plain)` | Plain `_type` tree → typed RM class instances |

Re-exported from `serialization/mod.ts`.

## Workflow

```
OPT / ADL template  →  buildWebTemplate()  →  Web Template JSON
                              ↓
Web Template JSON  →  webTemplateToOpt()  →  OPERATIONAL_TEMPLATE (approx.)
                              ↓
RM instance  ←→  serializeToFlat / deserializeFromFlat
              ←→  serializeToStructured / deserializeFromStructured
              ←→  toTypedRm() for typed RM classes
```

1. Parse template input to an `OPERATIONAL_TEMPLATE` (`parseTemplateInput`, `getOperationalTemplateFromInput`).
2. Build Web Template: `const wt = buildWebTemplate(template)` — or fetch the target CDR's Web Template (`Accept: application/openehr.wt+json`) when posting FLAT to that CDR; its node ids match what the server accepts.
3. Generate or load RM instance (canonical JSON, generator, etc.).
4. Serialize: `serializeToFlatJson(instance, wt, { cdrProfile: "ferroehr" })` (or EHRbase/Better defaults) or `serializeToStructuredJson(instance, wt)`.
5. Deserialize: `deserializeFromFlatJson(flatJson, wt)` or `deserializeFromStructuredJson(structuredJson, wt)`.

### Canonical round-trip

```
RM instance → JsonCanonicalSerializer → JSON
     → JsonCanonicalDeserializer → RM
     → serializeToFlat → deserializeFromFlat → RM
     → JsonCanonicalSerializer → JSON
```

The output flavour round-trips every RM-mandatory attribute: the Web Template has a node for each of them (see [Input and output flavours](#input-and-output-flavours)). RM attributes without a node or `_` path (see [Limitations](#limitations)) are not preserved.

Background: [research note on FLAT/STRUCTURED input and output flavours and `ctx` defaults (2026-10)](research/flat-input-output-ctx-2026-10.md).

## CDR profiles (`cdrProfile`)

Pass the same `cdrProfile` to `buildWebTemplate`, `serializeToFlat` / `serializeToFlatJson`, and `validateFlatPayload` when targeting one CDR. Default is **`ehrbase`**. Individual options override the bundle.

| Profile | Web Template conventions (evidence) | FLAT conventions (evidence) |
|---------|-------------------------------------|-----------------------------|
| `ferroehr` | Archetype `tree.id`; omit SECTION `name` nodes; archetype concept ids on renamed roots; first name-constraint term for ELEMENT ids — from `test_data/fixtures/ferroehr/ferro-flat/wt.json` ([#316](https://github.com/ErikSundvall/ehrtslib/issues/316)) | Default `flavor: output`, `locatableName: omit` (`/_name` rejected by Ferro 5.5.0, #312). Ferro **export** fixtures are input-shaped (`ctx/`); **unverified** which flavour Ferro accepts on live POST — pass `flavor: "input"` to match exports. |
| `ehrbase` | Root is the composition name (`treeRootId: "name"`), as EHRbase builds it; SECTION `name` nodes omitted; EHRbase SDK `OPTParser.buildId` / term-name slugs (`label`, `term`) — [openEHR_SDK `OPTParser.java`](https://github.com/ehrbase/openEHR_SDK/blob/develop/generator/src/main/java/org/ehrbase/openehr/sdk/generator/commons/shareddefinition/OPTParser.java); SECTION dv_text vs Ferro: **unverified** in SDK | `flavor: output`, `locatableName: path` — ITS-REST examples and ehrtslib EHRbase fixtures |
| `better` | Root is the composition name (`treeRootId: "name"`), matching `better-care/web-template` (`WebTemplateIdBuilder.kt`, `AmTreeBuilder.kt`) and Better compatibility fixtures (`adverse_reaction_list`, `laboratory_report`, `vital_signs_pathfinder_demo`). Pass `treeRootId: "template"` for template-id roots. | Same as `ehrbase` (INPUT/OUTPUT map to input/output per spec) |

Full field lists: `serialization/simplified/cdr_profiles.ts`.

## FLAT format

- Keys are fully qualified from the Web Template root node id (`tree.id`). With default `cdrProfile: "ehrbase"`, `tree.id` is the composition name (`encounter_training_sample/`), as EHRbase builds it; it was the template id before. `treeRootId: "template"` sets `tree.id` to the normalised template id, `"archetype"` to the archetype concept (`encounter/`, the `ferroehr` profile). Keys must use that root; the template id is not accepted when it differs from `tree.id`. RM attributes such as `language`, `composer` or `context/start_time` have their own paths. In the input flavour, composition metadata uses the `ctx/` prefix instead (`ctx/language`, `ctx/territory`, `ctx/composer_name`, …). Bare `ctx/setting` may be an openEHR setting **code** or rubric (ITS-REST simplified formats); the input serializer prefers the code when present.
- HISTORY and a single EVENT with max 1 have no path segment (spec "Level Removal").
- Repeating nodes use zero-based `:n` indices (`blood_pressure:0/any_event:0/...`).
- Typed attributes use pipe suffixes on the key (`|magnitude`, `|unit`, `|code`, `|value`, `|terminology`).
- A DV_CODED_TEXT where the template constrains DV_TEXT (an RM subtype) keeps its DV_CODED_TEXT fields: `|code` or `|terminology` select DV_CODED_TEXT on input. A DV_TEXT node has no code list or terminology to complete from, so `|code`, `|terminology` and `|value` (or the bare value) are all required and nothing is defaulted; `local` is accepted only with a code the Web Template shows for that archetype (node ids and `local` value-list codes; the Web Template does not carry the whole archetype terminology). Otherwise it is a `coded-text-mismatch` issue: an error, or a warning with `codedTextMismatch: "keep"` or `"correct"`.
- An ELEMENT whose value may have one of several types has one Web Template child per type, `<type>_value` at `<element>/value` (`…/choice/quantity_value|magnitude`, `…/choice/count_value`), as EHRbase and Better build it. The DV_CODED_TEXT/DV_TEXT pair is not split: it stays one node (whether to split or merge it is an open spec question).
- An ELEMENT without a value constraint takes any data value. Its Web Template lists the 16 `<type>_value` children EHRbase and FerroEHR both list (`text_value`, `coded_text_value`, `multimedia_value`, `parsable_value`, `boolean_value`, `identifier_value`, `uri_value`, `ehr_uri_value`, `duration_value`, `quantity_value`, `count_value`, `proportion_value`, `date_time_value`, `time_value`, `ordinal_value`, `date_value`), each at `<element>/value` with min 0. `state_value` and `scale_value` are not listed: the spec has no FLAT form for DV_STATE or DV_SCALE, EHRbase advertises `state_value` and its reader rejects it, and FerroEHR lists `scale_value` instead. A DV_INTERVAL<T> is not listed and is still read as `interval_of_<t>_value` (`…/any/interval_of_quantity_value/lower|magnitude`), as Better and FerroEHR write it; `interval_value` does not say what the interval is of and is not read. `webTemplateToOpt` turns the 16 children back into an ELEMENT with no value constraint. A bare key on such an ELEMENT is an `unknown-key` issue ([#267](https://github.com/ErikSundvall/ehrtslib/issues/267)).
- An ELEMENT holds one value. Two `<type>_value` keys on one ELEMENT instance (`…/labresult/text_value` and `…/labresult/quantity_value|magnitude`) are an `element-value` error and neither is read; `deserializeFromFlat` throws `FlatElementValueError` ([#263](https://github.com/ErikSundvall/ehrtslib/issues/263)). `…/<element>/_value` on such an ELEMENT says nothing about the type and is the same error ([#264](https://github.com/ErikSundvall/ehrtslib/issues/264)).
- A value and `_null_flavour`/`_null_reason` on one ELEMENT instance break the RM invariant `Inv_null_flavour_indicated` and are an `element-value` error; the null flavour is not read. `_null_flavour` alone on a choice ELEMENT is read. A DV_CODED_TEXT read without a code (plain text as the bare value of a coded node, such as the merged {DV_CODED_TEXT, DV_TEXT} pair) is a `coded-text-mismatch` error, a warning under `codedTextMismatch: "keep"`; plain text goes in `|other` ([#265](https://github.com/ErikSundvall/ehrtslib/issues/265)).

Example (from openEHR curated example `openehr://examples/flat/vital_signs_blood_pressure`):

```json
{
  "ctx/language": "en",
  "ctx/territory": "US",
  "vital_signs/blood_pressure:0/any_event:0/systolic|magnitude": 128,
  "vital_signs/blood_pressure:0/any_event:0/systolic|unit": "mm[Hg]"
}
```

## STRUCTURED format

- Top-level `ctx` object (not prefixed keys), input flavour only.
- Template root id as nested object key.
- Built from FLAT with the spec's "Flat to Structured" rule, so it carries the same values in both flavours.
- Arrays at every data-bearing node, even cardinality 1.
- Pipe-prefixed keys inside leaf objects (`{"|magnitude": 128, "|unit": "mm[Hg]"}`).

## Input and output flavours

openEHR platforms use two forms of FLAT and STRUCTURED. Better calls them `INPUT` and `OUTPUT` (web template examples, `exampleFilter`), and the openEHR REST API has `example?type=input|output`. ehrtslib supports both, so it can serve as a front end for, and a converter between, platforms that expect either form.

| | `output` (default) | `input` |
|---|---|---|
| Composition language, territory, composer, context time and setting | at their own paths | `ctx/` keys |
| Entry language and encoding, subject, event and action times | at their own paths | left out when equal to the default |
| Lossless | yes | yes, with the same defaults on input |
| Typical use | storage, comparison, conversion | forms and hand-written payloads |

The serializers take `flavor`. The deserializers accept both flavours, also mixed, with this fill order for every value: **explicit path → `ctx/` → template or RM default.**

Deserializer options (FLAT and STRUCTURED, next to `codedTextMismatch` and `codedTextDisplayValue`):

- `contextDefaults`: `"apply"` (default) fills missing RM-mandatory values: LOCATABLE names and `archetype_details`, composition language (Web Template default), category (when the template fixes it), `context/start_time` (`ctx/time`, else the clock), `context/setting` (238 "other care"), entry `language` (composition language), `encoding` (UTF-8), `subject` (PARTY_SELF), `HISTORY.origin`, `EVENT.time`, `ACTION.time`, `ACTIVITY.action_archetype_id` (template pattern, else `/.*/`). The EVENT_CONTEXT follows the category (see "Event context" below). `"none"` fills nothing and reports each missing value. Missing values that have no default (territory, composer, instruction narrative, an action state) are always reported. Issues have `kind: "missing-mandatory"`.
- `clock`: function returning the current time as ISO 8601, used for times that are neither in the payload nor in `ctx/`. Default `() => new Date().toISOString()`. `null` reports such times instead. Inject it for reproducible results.
- `unknownKeys`: `"error"` (default) | `"warning"` | `"ignore"` for keys that match no Web Template node (`kind: "unknown-key"`). `deserializeFromFlat` and `deserializeFromStructured` throw `UnknownFlatKeyError` on such errors. Unknown `ctx/` fields are warnings.

Event context: decided by category, as Better does. `ctx/` keys never create a context by themselves; they only fill one that exists.

- Event (433), episodic (451) or any other non-persistent composition: gets an EVENT_CONTEXT on reading, with `ctx/time` (else the clock) and setting 238 when missing. So an event composition without context gains one on the way back, in both flavours. With `contextDefaults: "none"` the context is created only when `ctx/` context keys are given; otherwise its absence is a `missing-mandatory` warning.
- Persistent composition (431): gets a context only from `context/…` paths (an optional EVENT_CONTEXT is allowed since RM 1.0.4); `ctx/` keys then fill it. Without such paths, `ctx/time`, `ctx/setting` and other context keys are ignored with a `context-rule` warning.

Composer PARTY_SELF (ehrtslib convention, pending SEC clarification): the spec expresses it only as `ctx/composer_self: true`, which the output flavour cannot use. Output writes `<root>/composer|_type: "PARTY_SELF"` (plus `|id`, `|id_scheme`, `|id_namespace` when there is an `external_ref`). The input flavour writes `ctx/composer_self`. Reading accepts both, and `|_type` (`PARTY_SELF`, `PARTY_IDENTIFIED`, `PARTY_RELATED`) at any PARTY_PROXY path. This follows the spec's `subject|_type` (FEEDER_AUDIT_DETAILS) and the form EHRbase uses internally for `ctx/composer_self`; Better writes nothing for a bare PARTY_SELF composer.

Times: `HISTORY.origin` comes from its path, else `ctx/history_origin`, else the earliest event time, else `ctx/time`, else the clock. An `EVENT.time` without a value gets `HISTORY.origin`. The spec has two rules for the origin (earliest event time, and `ctx/time`); ehrtslib uses the event time when events have times.

The first path segment is the Web Template `tree.id` (some CDR exports also match a normalised tree **name** on read; not the separate `templateId` field when that differs from `tree.id`).

Why options: platforms differ. Some fill defaults from the server clock, some reject what is missing, some keep `ctx/` keys in their output. The defaults suit a converter: lossless output, complete RM on input, and no key dropped without an issue. See the [research note](research/flat-input-output-ctx-2026-10.md).

## EHRbase dialect (`dialect: "ehrbase"`)

FLAT written by EHRbase, or by tools built on its SDK, differs from ehrtslib's own FLAT in ids and in how some values are read. Pass `dialect: "ehrbase"` to both `buildWebTemplate` and the FLAT deserializer to read it as EHRbase does. The default (`"ehrtslib"`) is unchanged.

```ts
const wt = buildWebTemplate(opt, { dialect: "ehrbase" });
const { composition, issues } = deserializeFromFlatWithIssues(flat, wt, { dialect: "ehrbase" });
```

Both variants are read:

- INPUT, what a client posts: `ctx/` keys, `:0` left out, bare values (`".../position": "Lying"`).
- OUTPUT, what EHRbase returns: every index and RM attribute written out (`.../position|code`, `|value`, `|terminology`, `language|code`, `composer|name`, and so on).

The dialect does this:

| Topic | EHRbase dialect |
|---|---|
| Web Template ids | Root is the composition name (`encounter_training_sample`), not the archetype concept. Ids follow EHRbase's rules: characters other than letters, digits, `.`, `_` and `-` are dropped (`SpO₂` → `spo`), and a leading digit gets an `a` prefix. Repeated ids get `2`, `3`, … (`comment2`), and interval choices are named `interval<dv_quantity>_value`. |
| Coded text | Sent `|code`, `|value` and `|terminology` are kept, even when they are not in the list (`codedTextMismatch: "keep"`). A bare value is read as a listed code, then as a listed label. If it is neither, it is dropped with a warning. |
| `ctx/` defaults | Also `activity_timing` (`R1`), `instruction_narrative` (`<none>`) and an ACTION state of 532 "completed" when not sent. |
| `ctx/participation_*` | `participation_name`, `_function`, `_mode` (code or rubric), `_id`, `_id_namespace`, `_id_scheme`, with `:n` for several. Each becomes a PARTICIPATION on the EVENT_CONTEXT and on every entry that has none. Ids without namespace or scheme take `ctx/id_namespace` and `ctx/id_scheme`. A performer with a name or id is a PARTY_IDENTIFIED, else PARTY_SELF. |
| `ctx/health_care_facility` | `external_ref` is a PARTY (ehrtslib: ORGANISATION) and takes `ctx/id_namespace` and `ctx/id_scheme`. |
| Coded name | A node whose template constrains `name` to one coded text (`name/defining_code`) gets its name written as a DV_CODED_TEXT with that code. |
| Indexes | Gaps are closed up: `any_event:6` sent alone is the first event. |
| Collapsed EVENT | `.../width`, `.../math_function` and `.../offset` on a node whose single EVENT has no FLAT segment. `offset` is computed and skipped. An INTERVAL_EVENT without `math_function` gets 640 "actual". |
| DV_DURATION | `|year`, `|month`, `|week`, `|day`, `|hour`, `|minute` and `|second` become one ISO 8601 duration. |
| DV_PROPORTION | Only `|numerator`, `|denominator`, `|type` and `|precision` are read. A bare value, which is the derived magnitude, is ignored. |

Where ehrtslib still differs from EHRbase, on purpose:

- Missing ACTION and EVENT times come from the context start time (`ctx/time`), so the same input always gives the same composition. EHRbase uses the server clock (`now()`).
- `|minute` and `|second` durations are read as minutes and seconds. EHRbase SDK 2.19.0 reads both as hours.
- A coded value that is dropped leaves no empty ELEMENT behind (EHRbase keeps an empty ELEMENT).

`serializeToFlat` writes ids from the Web Template it is given, so a `dialect: "ehrbase"` Web Template gives EHRbase ids. It does not yet copy EHRbase's OUTPUT layout exactly.

## Coded text input (`DV_CODED_TEXT`)

FLAT → RM completes a partial `DV_CODED_TEXT` from the Web Template code list (`|code` alone fills `value`, `|value` alone fills `defining_code`). Input that does not fit the code list exactly is handled by two independent options. Both are on `deserializeFromFlat`, `deserializeFromFlatJson`, `deserializeFromFlatWithIssues`, `FlatDeserializer`, the STRUCTURED deserializers, and `DvValueBuildContext` (`buildRmValue` / `buildDvValue`).

### Why these are options

openEHR platforms handle such input differently, and the Simplified Formats specification does not settle every case. ehrtslib can serve as a front end for different platforms and as a converter between them, so it lets the caller choose the behaviour instead of building one platform's choices into the library. Pick the modes that match the platform you send to, or the stricter defaults when testing producers.

Behaviour observed in October 2026 (it may change between versions; see #231 and #235):

| Input | EHRbase 2.36.0 | FerroEHR 5.4.2 | Better web-template 3.2.9 |
|---|---|---|---|
| `\|value` / bare key with no exact match | rejected | rejected | stored as sent |
| valid `\|code` with a `\|value` that is no listed term | `value` overwritten with the rubric | `value` kept | `value` kept |

### `codedTextMismatch`: input without an exact match

`"reject"` (default) | `"keep"` | `"correct"`. This applies to a `|code`, `|value`, or bare key with no exact (case-sensitive) match, to a code/value conflict (`|value` is the term of a different code), and to a `|code` sent with its rubric in another template language.

| Mode | Case-only mismatch | No match | Conflict | Other-language rubric |
|---|---|---|---|---|
| `"reject"` | error | error | error | error |
| `"keep"` | kept + warning | kept + warning | both kept + warning | kept + warning |
| `"correct"` | normalised + warning | error | `value` := rubric of `\|code` + warning | translated + warning |

`deserializeFromFlatWithIssues` returns errors as issues (`kind: "coded-text-mismatch"`). `deserializeFromFlat`, the STRUCTURED deserializers, and `buildRmValue` / `buildDvValue` without an `issues` array throw `CodedTextMismatchError`.

### `codedTextDisplayValue`: display text next to a valid code

A valid local `|code` whose `|value` matches no listed term is not a mismatch. The value is display text, i.e. what the user saw. `code_string` and `preferred_term` must correspond, but `value` may differ.

- `"keep"` (default): `value` is kept as sent, and `defining_code.preferred_term` is set only from `|preferred_term`.
- `"keep-and-set-preferred-term"`: `value` is kept, and `preferred_term` is set to the template rubric in the composition language unless `|preferred_term` is sent. This also applies to a `|value` that `codedTextMismatch: "keep"` keeps next to a valid `|code`.
- `"replace-with-rubric"`: **not recommended.** This compatibility mode is for platforms that overwrite `value`: it replaces `value` with the template rubric and warns with the value that was sent. The original display text is lost.

openEHR instruction-state values (`ISM_TRANSITION.current_state` / `careflow_step` in terminology `openehr`) must match the rubric. They follow `codedTextMismatch`, not this option.

## Demo app features related to simplified formats

### Template → simplified output

On the **Template (schema)** input tab, enable **FLAT**, **STRUCTURED**, or **Web Template** output checkboxes. The converter builds a Web Template from the operational template, generates an example RM instance, and emits the selected simplified formats.

### OPT XML export (L10n)

Enable **OPT XML** in the output checkboxes. Options on that tab:

- **Include annotations** — emit path `<annotations>` already on the OPT
- **Emit L10n annotations** — synthesize Better/AD `L10n.{lang}` keys from Web Template `localizedNames` (workaround for multilingual renamed repetitions; see Discourse #2760)

### FLAT / STRUCTURED → RM input

On the **Instance** input tab, choose **FLAT (simplified)** or **STRUCTURED (simplified)** as the input format. Paste or upload JSON in that format; the converter deserializes to an RM instance and can emit canonical JSON, XML, YAML, etc.

**Template schema is required** for FLAT/STRUCTURED input (and for simplified output from instance mode). When no schema is loaded, the demo shows a **Web Template schema** upload section and highlights it if conversion fails for that reason. You can supply:

- Operational template: `.opt`, `.oet`, `.adl`, `.adls`, `.zip`, `.t.json`
- Web Template JSON (standalone `.json` with `templateId` and `tree`)
- A template already loaded on the **Template** input tab (shared with the Simplified output tab)

Upload multiple `.adl`/`.opt`/`.oet` files or a ZIP: the demo shows a **scrollable tab bar** per file. The **radio** on a tab marks the **generation root** (drives example/stub output); clicking the tab name switches the editor buffer. The full file set stays in `ClinicalModelWorkspace` (backed by `TemplateWorkspace`) for ADL2 flattening.

**Auto detect** (the default input format) recognises simplified JSON: `ctx/` keys, `|` attributes, or only path keys with primitive values → FLAT; a top-level `ctx` object, or one root object with `|` attributes → STRUCTURED. This also covers output-flavour payloads without `ctx/`.

The deserializer panel shows the FLAT/STRUCTURED options when such input is detected: **Coded text mismatch**, **Coded text display value**, **RM defaults** (`contextDefaults`) and **Unknown keys**. Presets set them; **Custom…** unlocks them. Errors that stop the conversion (`CodedTextMismatchError`, `UnknownFlatKeyError`) list each path. Warnings and notes are listed above the output. The Simplified output tab has a **Flavour** select (output or input).

## RM attributes (`_` prefix)

A path segment `_<attr>` addresses an RM attribute of the object at that path (spec "RM Attributes prefix"). ehrtslib uses it for every RM attribute that has no other FLAT path. The attribute and its type come from the BMM, so any attribute works, not only the ones the spec lists:

- Multi-valued attributes are singular with `:i`: `_link:0`, `_participation:0`, `_other_participation:0`, `_mapping:0`, `_feeder_audit/originating_system_item_id:0`. `other_reference_ranges` keeps its plural (`_other_reference_ranges:0`), as in the spec. `workflow_id` is `_work_flow_id`.
- Nested attributes are plain sub-paths: `_feeder_audit/originating_system_audit|system_id`, `dv_quantity/_normal_range/lower|magnitude`.
- A value is written in the spec's FLAT form for its type: the DV field maps, and the "RM Mappings" tables for LINK (a coded meaning as `|meaning|code`, `|meaning|terminology`, `|meaning|value`, as in the spec's "RM Attributes prefix" example), PARTICIPATION (`|function|mode|name|id|id_scheme|id_namespace`, `/relationship`), FEEDER_AUDIT, FEEDER_AUDIT_DETAILS, OBJECT_REF (`|id|namespace|type|id_scheme`), INSTRUCTION_DETAILS, ISM_TRANSITION, TERM_MAPPING, REFERENCE_RANGE, DV_INTERVAL (`/lower`, `/upper`, `|lower_unbounded` and `|upper_unbounded` only when true, `|lower_included` and `|upper_included` only when false) and INTERVAL_EVENT (`/width`, `/math_function`, `|sample_count`). Anything else is `/_attr` again, down to primitives.
- RM → FLAT writes every set attribute that no template node, collapsed level or form covers, so RM → FLAT → RM is lossless. `archetype_node_id` and `archetype_details` come from the template and are not written. A LOCATABLE `name` is written as the path segment `/_name` (the DV_TEXT value on that bare key) only when it differs from the template name. It is not a pipe suffix: `|_name` is not a field of the value. FerroEHR 5.5.0 rejects `/_name` (`unknown attribute suffix |_name`) and stores the template name; pass `locatableName: "omit"` when posting there. The default stays `"path"` so a round-trip keeps a renamed node.
- Abstract node types take the subtype the attributes need: an EVENT with `/width` or `|sample_count` is an INTERVAL_EVENT, a PARTY_PROXY with `/relationship` a PARTY_RELATED.
- `EVENT.offset` is computed (time − `HISTORY.origin`). It is not written; `_offset` on input is ignored with a warning.
- ehrtslib conventions for values the spec has no form for: `|_type` when the RM type is not the one the attribute type or the keys imply, and `|raw` (canonical JSON) as a last resort.
- Attributes that are not RM attributes of the object, or that the template already covers (such as OBSERVATION `data`: there is no `…/data/any_event` path), are `unknown-key` issues with the `unknownKeys` severity.
- So is a field key that sets nothing: a suffix the type has no FLAT form for, or a bare key on a type without a primitive `value`. The spec has no FLAT form for DV_SCALE, DV_STATE or DV_PARAGRAPH, so `|code`/`|ordinal` on DV_SCALE and a bare key on DV_STATE or DV_PARAGRAPH are reported; use `_value`, `_symbol|code`, `_is_terminal`, `_items:0` and so on.

Reading also accepts an attribute name without `_` when no template node has that id (the spec examples write `expiry_time`), and `|scheme` or `|id_scheme` on OBJECT_REF.

`ACTIVITY.action_archetype_id` defaults to the template's pattern, delimited as `/pattern/` (for example `/openEHR-EHR-ACTION\.minimal\.v1/`), and to `/.*/` when the template has none. The Web Template node carries the pattern in `inputs[0].validation.pattern` and the default in `inputs[0].defaultValue`.

## Limitations

- Web Template tree follows the spec's level removal (ITEM_STRUCTURE, HISTORY, and a single EVENT with max 1), as Better and EHRbase do. Node **names** use scoped term lookup (`term_archetype_scope` + `archetype_term_definitions`), matching `RMInstanceGenerator`. Scope keys are archetype ids and, for nested Better templates, template ids, so two templates that share an archetype id keep distinct question text. `templateId` on the Web Template is `OPERATIONAL_TEMPLATE.template_id` when flatten copied a Better template id, otherwise the archetype id. The demo **language** control is passed as `languages: [templateLanguage]` (the primary language). Node ids follow that language. Omitting it uses the template's original language only. OPT path annotations `L10n.{lang}` are promoted into `localizedNames` (Better/AD workaround for multilingual renamed repetitions — see `docs/ADL_SUPPORT.md`). The reconstructed OPT from `webTemplateToOpt()` still has a flat `ontology.term_definitions` map that last-wins on colliding at-codes — prefer names on the Web Template nodes, `archetype_term_definitions`, or the emitted `L10n.*` annotations.
- `webTemplateToOpt()` reconstructs an approximate operational template from a derived Web Template. Leaf **unit lists**, **coded `code_list`**, **assumed_value defaults**, and **magnitude/precision ranges** (`inputs[].validation`) are copied when present (OPT parse + WT builder: #73, #75–#77). A `name/value` path predicate becomes a `name` constraint on its own object, so name-constrained siblings stay apart (#256), and it does not replace the shared at-code's term, so the other sibling keeps its id (#271). Terms are stored on the nearest archetype id in the path, including a fallback name, and an ACTION `ism_transition` (and `current_state`) keeps the Web Template min as attribute existence. Invariants and other AOM facets that the Web Template never carried remain dropped. Sufficient for structural round-trip, instance generation, and FLAT/STRUCTURED (de)serialization.
- Example instances from `RMInstanceGenerator` may omit primitive values on optional DV types; FLAT/STRUCTURED leaf keys appear only when RM values are populated.
- Deserialization returns plain RM object trees by default; use `toTypedRm()` (or `JsonCanonicalDeserializer`) for typed class instances.
- Attributes of collapsed levels (HISTORY `duration`/`period`/`summary`, ITEM_TREE and other ITEM_STRUCTURE attributes) have no FLAT path: the spec removes those levels. DV_PROPORTION output does not write the computed bare magnitude the spec mentions; `|numerator`, `|denominator` and `|type` carry the value.
- The RM types and names of collapsed objects (HISTORY, a single EVENT, ITEM_TREE/ITEM_LIST/…) come from `tree.collapsed`, an ehrtslib addition to the Web Template. Web Templates from other tools do not have it; then FLAT → RM uses HISTORY, POINT_EVENT (INTERVAL_EVENT when the template has `width`), ITEM_TREE, and generic names.
- DV field maps follow `docs/vendor/simplified_formats.md` (ITS-REST); bare-path keys for single-field types (`DV_TEXT`, `DV_DATE_TIME`, …) and `|suffix` for multi-field types.

## Tests

EHRbase dialect: `test_data/tests/serialization/simplified/flat_ehrbase_dialect.test.ts`, with INPUT and OUTPUT fixtures in `test_data/fixtures/flat_ehrbase/`.

```bash
deno test test_data/tests/serialization/simplified/ examples/demo-app/src/converter.template.test.ts --allow-read --no-check
```
