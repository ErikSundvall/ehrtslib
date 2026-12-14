# Task: support the ADL2 `{}.default` syntax (default data)

**Status:** on hold, waiting for community review of the proposal (decided 2026-12-14). Don't start the PR until the user says the syntax is settled.

## Background

Splash-WB writes default data into ADL2 templates with this form, which is a new proposal for representing default values in ADL2:

```
/items[at0001]/value matches {
    DV_TEXT[at9000] matches {}.default matches {
        value matches {"Acetabular component"}
    }
}
```

So the form is `TYPE[code] matches {<constraint>}.default matches {<default data>}`. The first block is the ordinary constraint, empty in every corpus example. The `.default matches {…}` block gives an instance of `TYPE` as attribute/value pairs.

ehrtslib's cADL parser fails at the `.` after the first `}`, with `cADL parse error … Unexpected token: .`.

## Corpus evidence (SPLASH CKM-mirror ADL2, `~/openEHR/splash-ckm/adl2`)

These are the only 7 of the 726 files that still fail to parse (apart from `tympanogram_226hz`, `t_promis_29` and `language.v1.1.2`, which fail for other reasons). They have 26 occurrences in all:

| Template | Occurrences |
|---|---|
| `COMPOSITION.t_ear_revision_hip_arthroplasty_report` | 10 |
| `COMPOSITION.t_ear_primary_hip_arthroplasty_report` | 5 |
| `COMPOSITION.t_heart_failure_clinic_first_visit_summary` | 5 |
| `COMPOSITION.t_slovenia_res_revision_hip_arthroplasty_report` | 3 |
| `COMPOSITION.t_slovenia_res_primary_hip_arthroplasty_report` | 1 |
| `COMPOSITION.t_molecular_pathology_report` | 1 |
| `COMPOSITION.t_openehr_confirmed_covid_19_infection_report_v0` | 1 |

The variants are `DV_TEXT[..]` (23) and `DV_CODED_TEXT[..]` (3). Every default body seen is `value matches {"…"}`. All 7 templates also have `template_overlay` sections, which are supported since #365.

## Open questions (settle with the user / the proposal before coding)

1. **AOM representation.** AOM2 `C_DEFINED_OBJECT` has `assumed_value: Any [0..1]` (`am/aom2/constraint_model.ts`), and the AOM2 spec also lists `default_value`. Which attribute carries this data, and as what? An RM instance (`DV_TEXT` with `value`)? Or the parsed attribute/constraint tree?
2. **Grammar scope.** Can the default block hold nested objects (for example `defining_code` of a `DV_CODED_TEXT`), several attributes, or lists? Can the constraint block be non-empty?
3. **Semantics in flattening.** Is a default inherited by specialised children and overridden by them? Does it survive into the OPT?
4. **Downstream use.** Should `RMInstanceGenerator` use the default when generating data? Should the OPT 1.4 export map it to `default_value` / `assumed_value` in XML? Should the Web Template emit `defaultValue`?

## Implementation sketch (once settled)

1. **Parser** (`parser/cadl_parser.ts`, `parseComplexObjectBody`): after the closing `}` of a `matches` block, accept `.` `default` `matches` `{ … }`. Parse the body with the existing attribute parser into a default-value structure, and store it per question 1. Check that the tokenizer emits `.` and `default` as separate tokens here.
2. **Serializer** (`generation/adl2_serializer.ts`): write `}.default matches {…}` back, so the round trip stays clean.
3. **Clone/flatten** (`am/util/aom_clone.ts`, `am/util/flattening/specialize.ts`): copy the default, and let a redefinition override it.
4. **Consumers** (optional, per question 4): the generator, the OPT 1.4 export, the Web Template.
5. **Tests:** `test_data/tests/parser/default_value.test.ts`. Use a parse + round-trip fixture modelled on the corpus examples, and check that the 7 corpus templates parse (expected corpus result: 723 of 726).

## Process

- Follow the PR workflow: create an issue on ErikSundvall/ehrtslib first, use a `feat/adl2-default-values` branch from up-to-date upstream `main`, put `Fixes #N` in the PR body, and add a CHANGELOG line under Unreleased.
- Corpus probes to recreate: the parse/round-trip probe and the template flatten probe, both of which ran over `~/openEHR/splash-ckm/adl2`.
