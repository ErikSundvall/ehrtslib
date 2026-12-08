# API changes before 1.0

Before 1.0, do not keep TypeScript aliases or duplicate classes so an older
ehrtslib import name still compiles. Remove the old name, update Demo
(`examples/demo-app`) and TAAAT (`examples/taaat-app`) in the same change, and
add a row here.

Loading published openEHR artefacts stays: ADL 1.4, OPT, OET, compositions,
BMM JSON/ODIN (`P_BMM_*` `_type` values), and archetype rules (BEOM).

`generated/` still lists official classic BMM class names. Those files are a
spec mirror. Do not import them, and do not copy a removed name back into
`base/`, `rm/`, `am/`, `lang/`, or `term/` just to match a stub.

Check these consumers when the public API changes:

- `examples/demo-app`
- `examples/taaat-app`

## Unreleased

- **ZipEHR.** `serialization/zipehr/shared.ts` (and `serialization/zipehr/mod.ts`) exports `stripInvalidXmlChars`, `escapeXmlText`, `escapeXmlAttr`, and `defaultPropertyType`, and `mod.ts` exports `UnsupportedZipehrXhtmlTypeError`. `prettyPrintXhtml` is lossless on text nodes ([#345](https://github.com/ErikSundvall/ehrtslib/issues/345), [#346](https://github.com/ErikSundvall/ehrtslib/issues/346)). `INSTRUCTION_DETAILS` maps to `ID` / `💬🔍` (`o-ind` in HTML5 short dialect), and XHTML serializes/deserializes `INSTRUCTION_DETAILS`, `LOCATABLE_REF`, `HIER_OBJECT_ID`, and foundation primitive attributes ([#347](https://github.com/ErikSundvall/ehrtslib/issues/347)).
- **Behaviour (`cdrProfile: "better"`).** `cdrProfile: "better"` sets `treeRootId: "name"` (was `"archetype"`), matching `better-care/web-template` (`WebTemplateIdBuilder.kt`, `AmTreeBuilder.kt`); pass `treeRootId: "template"` explicitly for template-id roots ([#348](https://github.com/ErikSundvall/ehrtslib/issues/348)).
- **Behaviour (OPT 1.4 XML parser).** `parseLegacyTemplateXml` disables tag-value coercion (`parseTagValue: false`), `textValue` accepts booleans, and `parseOptAnnotations` preserves empty items (`""`), keeping `true`/`false`/empty path annotations ([#349](https://github.com/ErikSundvall/ehrtslib/issues/349)).

- **Removed (pre-1.0).** `Html5SerializeOptions.webTemplate` and `operationalTemplate`; pass OPT/ADL2/WT or `{ operationalTemplate, webTemplate? }` via `template` instead. Optional `presentationByObject` remains for tests/tooling ([#322](https://github.com/ErikSundvall/ehrtslib/pull/322)).
- **Behaviour.** `cdrProfile` on `buildWebTemplate`, `serializeToFlat`, and `validateFlatPayload` (default `"ehrbase"`). Ferro: `cdrProfile: "ferroehr"` (default `flavor: output`; use `flavor: "input"` only when matching Ferro export shape — live Ferro POST not verified). Per-field options override the profile. `validateFlatPayload` ignores `_mapping:N` (and other RM attribute indices) in cardinality counting ([#316](https://github.com/ErikSundvall/ehrtslib/issues/316), [#317](https://github.com/ErikSundvall/ehrtslib/issues/317), [#318](https://github.com/ErikSundvall/ehrtslib/pull/318)).
- **Removed (pre-1.0).** FLAT reader and `validateFlatPayload` no longer accept the normalised `templateId` as an alternate root when `tree.id` differs ([#318](https://github.com/ErikSundvall/ehrtslib/pull/318)).
- **Behaviour.** Default Web Template profile is EHRbase-style (`treeRootId: "template"`, `renamedArchetypeRootId: "label"`, `elementNameId: "term"`). An ehrtslib-built Web Template keeps the normalised template id as `tree.id` and as the FLAT prefix, so name-constrained sibling FLAT keys round-trip ([#321](https://github.com/ErikSundvall/ehrtslib/pull/321)). `cdrProfile: "ferroehr"` or `treeRootId: "archetype"` selects the composition archetype concept.
- **Added.** `archetypeConceptFromHrid()` in `serialization/simplified/normalize.ts`.
- **Added.** `collectArchetypeAssertions`, `collectTemplateAssertionSources`, `validateArchetypeRules`, and related helpers in `validation/archetype_rules.ts` for archetype `rules` / `ARCHETYPE.invariants` (not RM class invariants). `InvariantEvaluator.validateInvariants` accepts omitted `invariants` and returns `[]` ([#308](https://github.com/ErikSundvall/ehrtslib/issues/308)).
- **Behaviour.** `TemplateValidator` accepts a boolean at `DV_BOOLEAN.value` with no value constraint, with `C_BOOLEAN`, or with a `C_STRING` pattern/list of `True`/`False`. A boolean on `DV_TEXT` is still `Expected string, got boolean` ([#314](https://github.com/ErikSundvall/ehrtslib/issues/314)).
- **Behaviour.** ADL2 `|>=PT0S|` on a duration parses as `Duration`, and OPT 1.4 export writes `C_DURATION`. Unquoted `True` / `False` parses as `C_BOOLEAN` and is exported as `true_valid` / `false_valid`. Duration range checks order ISO 8601 durations by nominal length (`P2W` is inside `|>=PT0S|`) ([#313](https://github.com/ErikSundvall/ehrtslib/issues/313)).
- **Behaviour.** `serializeToFlat` / `serializeToFlatJson` use `tree.id` as the FLAT root. `FlatSerializerOptions.locatableName` is `"path"` (default, write `/_name` when the name differs) or `"omit"`. `flatRootId` and `acceptedFlatRoots` are exported from `serialization/simplified/mod.ts` ([#312](https://github.com/ErikSundvall/ehrtslib/issues/312)).
- **Behaviour.** `RMSpecificationValidator.validate(instance)` delegates to `validateInstance`. `validate` with two or three arguments throws `TypeError`. The four-argument form (`value`, `rmTypeName`, `attributeName`, `path`) is unchanged ([#311](https://github.com/ErikSundvall/ehrtslib/issues/311)).
- **Behaviour.** `RMSpecificationValidator.validateInstance` fails `TERM_MAPPING.Match_valid` unless `match` is `>`, `=`, `<` or `?`. `~` is not a match code ([#310](https://github.com/ErikSundvall/ehrtslib/issues/310)).
- **Removed.** `CLINICAL_MARKDOWN_CONFIG`, `LOSSLESS_ASCIIDOC_CONFIG`. AsciiDoc serialization style `lossless` and demo preset id `clinical`. Use `COMPACT_MARKDOWN_CONFIG` / `COMPACT_ASCIIDOC_CONFIG` for human-readable output and `STRUCTURAL_ASCIIDOC_CONFIG` with `style: 'structural'` for round-trip. Added `WIKILINK_ASCIIDOC_CONFIG`.
- **Added.** `ARCHETYPE_ID`, `GENERIC_ID`, `TERMINOLOGY_ID`, `TEMPLATE_ID`, `UID_BASED_ID`, and subclasses accept optional init bags and terse strings in their constructors (same coercion as `applyRmInit`).
- **Changed.** `TypeScriptConstructorSerializer` defaults to nested init-object literals (`useNestedObjectLiterals`); undefined-attribute TODO comments include BMM multiplicity when `includeComments` is on.
- **Removed from default barrel.** `MarkdownSerializer`, `AsciidocSerializer`, and related config presets are no longer re-exported from `serialization/mod.ts`. Import `serialization/markdown/mod.ts` via `ehrtslib/serialization-markdown` or `serialization/asciidoc/mod.ts` via `ehrtslib/serialization-asciidoc` ([#284](https://github.com/ErikSundvall/ehrtslib/issues/284)).
- **Added.** `MarkdownDeserializer`, `AsciidocDeserializer`, `EMBEDDING_MARKDOWN_CONFIG`, `EMBEDDING_ASCIIDOC_CONFIG`. Archetype cross-reference URNs use `urn:openehr:aom:org.openehr::` (not `urn:openehr:am:`).
- **Contribution Builder.** `record-commit` carries `provisionalObjectUuid` together with `storedObjectUuid` when a server replaces the client-sent versioned-object uuid. `VersionDraftInfo.committed` exposes the same pair. A log that has only `storedObjectUuid` still replays. Inner node uids are left as sent ([#176](https://github.com/ErikSundvall/ehrtslib/issues/176)).
- **Contribution Builder.** `ContributionBuild.continueCommitted(template, draftId)` opens a modify draft whose `baseVersionUid` is the stored version uid from `record-commit`. The committed draft accepts no further operations ([#177](https://github.com/ErikSundvall/ehrtslib/issues/177)).
- **Behaviour.** `webTemplateToOpt` records a node's term on the nearest archetype id in its path, and does not let a `name/value` sibling replace that at-code. ACTION `ism_transition` and its children get attribute existence from the Web Template min/max. Node ids and those mins survive OPT → Web Template → OPT → Web Template ([#271](https://github.com/ErikSundvall/ehrtslib/issues/271)).
- **Behaviour.** An ELEMENT with no value constraint lists `UNCONSTRAINED_ELEMENT_VALUE_TYPES` (the 16 `<type>_value` children EHRbase and FerroEHR share) on its Web Template. `isUnconstrainedElement` is that expansion, or an ELEMENT with no children and no inputs. `interval_of_<t>_value` is still read. `webTemplateToOpt` does not turn the expansion into a value choice ([#267](https://github.com/ErikSundvall/ehrtslib/issues/267)).
- **Contribution Builder operations** (#171, #243, #173, #177, #176). New log operations `edit-text`, `move-instance`, `assign-uid`, `set-participation`, `set-lifecycle`, `migrate-template`, `import`, `discard`, `join-build`, `leave-build`, `set-role`, `resolve`. `set-value` and `edit-text` take optional `rev`. `CbOperationError.code` is `apply` when omitted. `prepareContribution` compacts text edits and adds data-entry participations; `memberId` is required once the build has members; a discarded draft cannot be committed. `ContributionBuild.rebase`, `trackValidation` / `validationState`, `CDR_INCOMPLETE_PROFILES`. `record-commit` may carry `storedObjectUuid`. No aliases for older names.
- **Automerge add-on** (#170). Import `addons/cb_automerge/mod.ts` or the `ehrtslib/contribution-builder-automerge` export. It is not re-exported from `mod.ts` or `contribution_builder/mod.ts`.

- **Behaviour.** `JsonCanonicalSerializer` option `onNonRmValue` (`"throw"` | `"coerce"` | `"pass"`, default `"throw"`). Canonical serialize throws on a non-RM attribute value unless the option is `"pass"` or `"coerce"`. Strict JSON deserialize (`strict: true`, `CANONICAL_JSON_DESERIALIZE_CONFIG`) rejects a missing `_type` on abstract declared slots (concrete declared types may omit `_type` per ITS-JSON), a primitive where an object type is declared, and unknown attributes. Derived `EVENT.offset` is accepted ([#219](https://github.com/ErikSundvall/ehrtslib/issues/219)).
- `buildRmValue` and `buildDvValue` accept an optional `DvValueBuildContext` (`node` or `codes`, plus `language`). When that context is present, a partial `DV_CODED_TEXT` is completed from the code list. Omitting it leaves the previous behaviour, including not inventing a code for a bare string ([#218](https://github.com/ErikSundvall/ehrtslib/issues/218)).
- **Behaviour.** Option `codedTextMismatch` (`"reject"` | `"keep"` | `"correct"`, default `"reject"`) on `DvValueBuildContext` and, through the `FlatDeserializeOptions` argument, on `deserializeFromFlat`, `deserializeFromFlatJson`, `deserializeFromFlatWithIssues`, `FlatDeserializer`, `StructuredDeserializer`, `deserializeFromStructured`, and `deserializeFromStructuredJson`. It covers `|code`, `|value`, and bare keys without an exact (case-sensitive) template match, code/value conflicts, and a `|code` sent with its rubric in another template language. A valid local `|code` with an unlisted `|value` is display text, not a mismatch, and is handled by the independent option `codedTextDisplayValue` (`"keep"` | `"keep-and-set-preferred-term"` | `"replace-with-rubric"`, default `"keep"`; `"replace-with-rubric"` is a not-recommended EHRbase compatibility mode) on the same APIs. `CodedTextDisplayValue` is exported from `serialization/simplified/mod.ts`. Errors throw `CodedTextMismatchError` from `deserializeFromFlat*`, `deserializeFromStructured*`, and `buildRmValue` / `buildDvValue` without an `issues` array; `FlatRmDefaultIssue.kind` is `"coded-text-mismatch"` on these issues. `CodedTextMismatch`, `CodedTextMismatchError`, and `FlatDeserializeOptions` are exported from `serialization/simplified/mod.ts` ([#231](https://github.com/ErikSundvall/ehrtslib/issues/231), [#235](https://github.com/ErikSundvall/ehrtslib/issues/235)).
- **Removed.** `codedValueMatch` and `CodedValueMatch`, with no alias. Use `codedTextMismatch` (`"case-insensitive"` → `"correct"`; `"exact"` → `"reject"` or `"keep"`) ([#235](https://github.com/ErikSundvall/ehrtslib/issues/235)).
- RM constructors take an optional init object. Unknown keys throw. Terse strings coerce for `CODE_PHRASE`, `DV_TEXT`, `DV_CODED_TEXT`, and abstract `DATA_VALUE` slots. Property assignment and `Object.assign` use the same coercion. Not a rename ([#216](https://github.com/ErikSundvall/ehrtslib/issues/216)).
- **`adl2CodingSystem`** (`"at-coded"` | `"id-coded"`, default `"at-coded"`) on `bindTemplate`, `upconvertOpt14ToAdl2`, `convertAdl14ToAdl2`, and `Opt2SerializeOptions`. `TemplateBinding.adl2CodingSystem` records the coding used. Template binding serialisation stays at `ehrtslib-cb-opt-json/1` (with `opt14-codes` and `adl2-coding` parameters) until 1.0; no backward-compat guarantees for stored bindings before then ([#181](https://github.com/ErikSundvall/ehrtslib/issues/181)).

## 0.7.0 (tag `v0.7`)

**Breaking — default import surface.** `mod.ts` no longer exports `contributionBuilder`. Use `mod_full.ts` (`ehrtslib/full` in `deno.json` exports) or `contribution_builder/mod.ts` (`ehrtslib/contribution-builder`) ([#201](https://github.com/ErikSundvall/ehrtslib/issues/201)). Release ships three runtime bundles: full (`mod_full.ts`), core (`mod.ts`), and contribution-only.

`TemplateValidator` optional-attribute descent ([#198](https://github.com/ErikSundvall/ehrtslib/issues/198)), derived `EVENT.offset` ([#200](https://github.com/ErikSundvall/ehrtslib/issues/200)), UCUM rate-unit fallback ([#199](https://github.com/ErikSundvall/ehrtslib/issues/199)), and ADL2 tuple export/validation follow-ups ([#196](https://github.com/ErikSundvall/ehrtslib/issues/196)).

## 0.6.0 (tag `v0.6.0`)

**Breaking — validator instance paths.** `TemplateValidator`, `DraftValidator`, and related validation results use RM-style paths without a slash before index brackets (`/content[0]/…`, not `/content/[0]/…`). Update downstream parsers, golden tests, or string compares that assumed the old shape ([#184](https://github.com/ErikSundvall/ehrtslib/pull/184)).

`TemplateValidator` UCUM messages are emitted once per `DV_QUANTITY` with those canonical instance paths; template-listed units that fail strict UCUM are warnings (`severity: "warning"`, `constraintType: "ucum"`), not errors. `RMSpecificationValidator.validateInstance` reports missing or empty `DV_TEXT.value` and `DV_CODED_TEXT.value` as `rm_invariant` errors ([#174](https://github.com/ErikSundvall/ehrtslib/issues/174)).

`contributionBuilder` phase 1 exports (`ContributionBuild`, `bindTemplate`, `DraftValidator`, `prepareContribution`, `ItsRestContributionAdapter`, `canonicalizeJson`, conflict helpers) ship on `mod.ts` ([#163](https://github.com/ErikSundvall/ehrtslib/issues/163)–[#167](https://github.com/ErikSundvall/ehrtslib/issues/167)). `EHRTSLIB_VERSION` in `version.ts` tracks `deno.json`.

cADL attribute tuples (`C_ATTRIBUTE_TUPLE`, quantity `[units, magnitude, precision]`, ordinals/scales) parse, flatten, and validate; OPT 1.4 export maps tuple rows to legacy `<list>` XML ([#183](https://github.com/ErikSundvall/ehrtslib/issues/183), [#195](https://github.com/ErikSundvall/ehrtslib/pull/195)).

`Opt14ExportResult` includes `componentCodeMaps` (ADL2 → ADL 1.4 per component archetype id). `TemplateBinding` may carry optional `opt14Export` (`templateId` + `componentCodeMaps`) for commit down-conversion; set it only via `bindTemplate({ opt14Export })` (caller-supplied from the CDR OPT export; not part of the binding hash; bind does not run `exportAdl2TemplateToOpt14`). Alternatively pass maps through per-draft `adl14` on commit or `Adl14DownconversionOptions` / `resolveAdl14DownconversionOptions`. `hasAdl14CdrExportContext` and `adl14DownconversionCdrWarnings` support the commit warning when ADL2-native bindings commit with default mapping only ([#178](https://github.com/ErikSundvall/ehrtslib/issues/178)).

`parser/mod.ts` exports `collectAdl14NodeAndValueCodes` and `opt14TerminologyKeyToAdl2` from `opt14_code_mapping.ts` ([#168](https://github.com/ErikSundvall/ehrtslib/issues/168)).

`buildWebTemplate` options are `languages` (primary language first) and `idLanguage` (`"primary"` or `"original"`, default `"primary"`) (issue #159). The input options `defaultLanguage` and `language` are removed. Omitting `languages` uses the template's `original_language` only. Output `defaultLanguage` is the primary language (the Web Template field). Output `languages` is the selected list, not every language on the OPT; `availableTemplateLanguages` still lists all of them. `original_language` on the operational template is unchanged. The demo passes `languages: [templateLanguage]` when a language is selected. `applyOperationalTemplateTermScopes(opt, language)` files inline OPT terms under the template's original language when that is known; `language` is only the inline-term language when the template has none.

`OPT2Serializer`, `filterOperationalTemplateLanguages`, and `opt2SizeMetrics` in `generation/mod.ts` export in-memory `OPERATIONAL_TEMPLATE` to ADL2 `operational_template` text (OPT2), with optional language filtering and separate `inlineTermLabels` enrichment (issue #130).

Flatten of a Better `.t.json` keeps a separate `archetype_term_definitions` bag per template id when several templates specialise one archetype (issue #110). `OPERATIONAL_TEMPLATE.template_id` carries that Better id. Web Template `templateId` and OPT XML `<template_id>` use it when set; `archetype_id` is unchanged. Applications that rebuilt those bags themselves (including [regionstockholm/intehrgrator](https://github.com/regionstockholm/intehrgrator)) can read the operational template directly.

## 0.5.1 (tag `v0.5.1`)

- Canonical-strict JSON deserialization of BASE types (for example `TERMINOLOGY_ID`) ([#132](https://github.com/ErikSundvall/ehrtslib/pull/132)): `registerOpenEhrModelTypes()` registers RM + BASE classes on `TypeRegistry` (filters non-type exports like `registerType`). JSON deserializers invoke it on `deserialize()`. `TypeRegistry.registerModule` accepts optional `{ typeNamePattern }`.

## 0.2.0 (tag `v0.2`)

- Removed `Iso8601_date.timezone()`. Timezone stays on `Iso8601_date_time` and `Iso8601_time`.

## 0.3.0 (tag `v0.3`)

Classic BMM 2 names that shipped on tag `v0.2` are removed from the hand-written API.

| Removed | Use instead |
| --- | --- |
| `BMM_CLASSIFIER`, `BMM_TYPE_ELEMENT`, `BMM_OPEN_TYPE`, `BMM_GENERIC_PARAMETER` (`lang/bmm/core/classic.ts`) | `BMM_TYPE` and `BMM_PARAMETER_TYPE` in `lang/bmm/core/entity.ts` |
| `BMM_SCHEMA_CORE` | `BMM_MODEL_METADATA` |
| `REFERENCE_MODEL_ACCESS` | `BMM_MODEL_ACCESS` |
| `SCHEMA_DESCRIPTOR` (`p_schema`, `schema`) | `BMM_SCHEMA_DESCRIPTOR` (`bmm_schema`, `bmm_model`) |

`P_BMM_GENERIC_PARAMETER`, `P_BMM_OPEN_TYPE`, and `P_BMM_SCHEMA_DESCRIPTOR` stay.
BMM files still name those classes in `_type`.
- **Behaviour.** Default `cdrProfile: "ehrbase"` now uses the composition name as the Web Template root (`treeRootId: "name"`), as EHRbase does; it was the template id (#321). Pass `treeRootId: "template"` for the old root. New `dialect: "ehrbase"` on `buildWebTemplate` and the FLAT deserializer reads EHRbase-style FLAT (see `docs/SIMPLIFIED_FORMATS.md`). The OPT 1.4 parser reads `C_CODE_REFERENCE` terminology from `referenceSetUri`, which changes the contribution-builder template hash of templates that use it.
