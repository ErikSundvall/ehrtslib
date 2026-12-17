# Formal verification and Z3 constraint solving in ehrtslib

**Status:** Design plan (no implementation code yet).  
**Related consumers:** [regionstockholm/intehrgrator#41](https://github.com/regionstockholm/intehrgrator/issues/41), `erik-sundvalls-bots/fhirconnect-ts`, **Demo** (`examples/demo-app/`), **TAAAT** (`examples/taaat-app/`), and **Contribution Builder** (`contribution_builder/`).  
**Solver runtime:** [regionstockholm/z3-wasm-singlethread v0.1.0](https://github.com/regionstockholm/z3-wasm-singlethread/releases/tag/v0.1.0) (single-threaded WASM build of Z3 5.3.2; runs in Deno/Node and plain browser Web Workers without COOP/COEP headers, so it works on GitHub Pages).

---

## Why ehrtslib needs formal verification (and why it belongs here)

Today ehrtslib performs **instance-level validation** (`TemplateValidator`, `RMSpecificationValidator`, `validateArchetypeRules`) and **heuristic instance generation** (`RMInstanceGenerator`). It can answer *"does this concrete composition satisfy OPT T?"* — it cannot answer:

1. **Template / archetype satisfiability:** Can *any* valid RM instance satisfy a flattened template (`OPERATIONAL_TEMPLATE`), its `C_ATTRIBUTE_TUPLE` constraints, its BEOM `rules` (`ARCHETYPE.invariants`), and `BMM_INVARIANTS`?
2. **Dead branches & contradictory specializations:** Did an overlay, template specialization (`specialize.ts` / `template_flattener.ts`), or rule make an optional child or choice alternative (`DV_TEXT` vs `DV_CODED_TEXT`) unreachable?
3. **Template subsumption / safe evolution (`T_new ⊑ T_old`):** Is every composition valid under an updated template `T_new` also valid under `T_old` (or what concrete counterexample RM instance breaks backward compatibility)?
4. **Constraint-satisfying synthetic examples:** `RMInstanceGenerator` picks independent defaults (`1.0`, `"2026-01-01"`, first code) that can violate `ARCHETYPE.invariants` (e.g., `systolic > diastolic`, NEWS2/Apgar sums, `Interval` bounds) or `C_ATTRIBUTE_TUPLE` couplings.
5. **Single authoritative openEHR-to-SMT compiler for downstream tools:** Both **intEHRgrator** (openEHR targets) and **fhirconnect-ts** (bidirectional `openEHR ⇄ FHIR` mappings) need OPT, BEOM rule, and RM invariant constraints compiled into SMT-LIB2. Putting that compiler in ehrtslib avoids duplicating AOM/OPT constraint extraction across downstream apps.

---

## Packaging & dependency policy (zero core bloat)

Per [#333](https://github.com/ErikSundvall/ehrtslib/issues/333) and [ADR 0016](../adr/0016-optional-serializer-subpaths-simplified-and-zipehr.md):

- **Never bundle Z3 into `mod.ts`, `ehrtslib.min.js`, or `ehrtslib-core.min.js`.** `z3-built.wasm` is 21.9 MB (6.1 MB gzipped).
- **Split compilation from solving:**
  - `ehrtslib/verification-smt` (pure TypeScript, zero WASM dependency): compiles AOM/OPT definition trees, `C_ATTRIBUTE_TUPLE`s, BEOM `rules`, and `BMM_INVARIANTS` into **pure SMT-LIB2 text** plus a structured **symbol/path table** mapping SMT symbols back to AOM/RM paths and human-readable labels.
  - A tiny **`SmtSolver` port** (`evalSmtlib2(smt2: string): Promise<string>`, `version()`, `cancel?()`) with adapters for:
    - **Browser / GitHub Pages (Demo, TAAAT):** lazy dynamic `import()` of `regionstockholm/z3-wasm-singlethread` `v0.1.0` (`browser.mjs` → `createZ3Worker()`). Runs in a plain Web Worker with `crossOriginIsolated === false` (no COOP/COEP headers, no `coi-serviceworker`).
    - **Deno / Node CLI & tests:** `index.mjs` `init()` running the exact same pinned `z3-built.wasm` (SHA-256 `228258f7523f47b9d50486736a98f3902b7851478056f646a1602b6341453f84`), verified against `SHA256SUMS` / SLSA provenance.

Using the exact same pinned WASM binary across browser, Deno, CI, and downstream apps ensures verification verdicts and counterexamples are reproducible everywhere.

---

## Architecture: four pillars

```text
OPERATIONAL_TEMPLATE / ARCHETYPE + BMM_INVARIANTS
        │
        ▼
  Constraint IR  (bounded node tree + primitive domains + tuples + typed BEOM/BMM AST)
        │
        ├──► Pure SMT-LIB2 Emitter  (ehrtslib/verification-smt; zero WASM)
        │         ├──► Export for downstream tools (intEHRgrator, fhirconnect-ts)
        │         └──► SmtSolver (z3-wasm-singlethread v0.1.0)
        │                   ├──► Pillar 2: Satisfiability, Unsat Cores, Dead Branches, Subsumption
        │                   └──► Pillar 3: Model Parser → Validated RM Instance Synthesis
        │
        └──► Shared Typed AST (future cleanup for InvariantEvaluator & evaluateBmmExpression)
```

### Pillar 1 — AOM / OPT + Rules + BMM Invariants → SMT-LIB2 Compiler

Compiles `OPERATIONAL_TEMPLATE` / `ARCHETYPE` (reusing ehrtslib's parsed AOM2 model and `termScopeOf` / `archetype_term_definitions`) into SMT-LIB2 assertions parameterized by a **verification scope** (bounded multiplicity, selected attribute depth):

| openEHR construct | SMT-LIB2 encoding |
|---|---|
| `C_COMPLEX_OBJECT` / `C_ATTRIBUTE` (`existence`, `occurrences`, `cardinality`) | Boolean presence vars `present_<id>` + bounded instance slots `k = 0..K-1` with prefix symmetry-breaking (`present_k => present_{k-1}`) and cardinality sum `min <= (+ ...) <= max`. |
| `C_PRIMITIVE_OBJECT` (`C_INTEGER`, `C_REAL`, `C_BOOLEAN`, `C_STRING`) | `Int` / `Real` / `Bool` / `String` sorts with range inequalities, finite `list` disjunctions, and `true_valid` / `false_valid`. Regex `C_STRING` patterns compile via SMT-LIB `str.in_re` when regular-expression-safe (else flagged as over-approximated). |
| `C_TERMINOLOGY_CODE` / `C_CODE_PHRASE` | Finite string-enum membership `(or (= code "at0004") ...)` over `code_list` (keeping `term_archetype_scope` distinct); open `referenceSetUri` (`acNNNN` without expansion) modeled as constrained `String` + explicit provenance assumption (`terminology-open`). |
| `C_DV_QUANTITY` / `C_DV_ORDINAL` / `C_DV_SCALE` | Coupled record/variables: `C_DV_QUANTITY.list` as `(or (and (= unit "mm[Hg]") (>= mag 0.0) (< mag 1000.0)) ...)` — handles `C_ATTRIBUTE_TUPLE` `[units, magnitude, precision]` natively without Cartesian explosion. `C_DV_ORDINAL` encodes exact `(value, symbol_code)` implications. |
| `C_TEMPORAL` (`C_DATE`, `C_TIME`, `C_DATE_TIME`, `C_DURATION`) | Numeric epoch/seconds or component integers `(year, month, day)` + `matchesAdlTemporalPattern` structural flags when partial-date invariants apply (`Iso8601_date.Partial_validity`). |
| `ARCHETYPE.invariants` (BEOM `rules`) | Typed AST lowering for `for_all` / `there_exists` (unrolled over bounded slot count `K`), `implies`, `and`, `or`, `xor`, `not`, `exists`, numeric arithmetic/comparisons (`+`, `-`, `*`, `/`, `=`, `/=`, `<`, `<=`, `>`, `>=`), `member_of`, and `$var` bindings. |
| Core `BMM_INVARIANTS` & `RM_CONSTRAINTS` | Encodes high-value invariants currently checked only at runtime (`RM_CONSTRAINTS` in `rm_specification_validator.ts` and key `BMM_INVARIANTS`): `Interval.Limits_consistent` (`lower <= upper`), `Lower_included_valid` / `Upper_included_valid`, `DV_PROPORTION.Valid_denominator` (`denominator != 0.0`) + type constraints, `DV_TEXT.value != ""`, `TERM_MAPPING.Match_valid`, `COMPOSITION.category`, `EVENT_CONTEXT.setting`, `INTERVAL_EVENT.math_function`, `DV_ORDERED.normal_status`. |

**Unification opportunity with runtime validation:** As documented in [VALIDATION_LIMITATIONS.md](../VALIDATION_LIMITATIONS.md), `bmm_invariant_eval.ts` returns `UNSUPPORTED` (silent skip) for expressions outside its subset, and `invariant_evaluator.ts` relies on regex string splitting. Defining a single clean typed BEOM/BMM AST feeds both runtime evaluation and SMT-LIB2 emission.

### Pillar 2 — Design-Time Archetype & Template Verification

No concrete RM instance is required. Queries use `:named` top-level assertions so Z3 can return minimal explanations:

1. **Template & Specialization Satisfiability (`checkTemplateSatisfiability`):**
   - Assert structural existence from root `/` plus all leaf/tuple/BEOM/BMM constraints.
   - `sat` → template is consistent (with a concrete witness).
   - `unsat` → contradiction! Run `(get-unsat-core)` in a follow-up pass to pinpoint the conflicting archetype path(s), tuple row(s), or BEOM `rules` tag(s).
2. **Dead Branch & Choice Reachability (`findUnreachableConstraints`):**
   - For each optional node (`occurrences.min == 0`) or choice alternative (`C_OBJECT` siblings), check satisfiability of `present_<node>` conjoined with the template theory.
   - `unsat` proves that node or choice (e.g., an inherited `DV_CODED_TEXT` branch or excluded `CLUSTER`) can never appear in any valid instance.
   - Note: check specialization (`specialize.ts`) deltas right after flattening (`template_flattener.ts`) to catch unintended lockouts early.
3. **Template Subsumption & Upgrade Compatibility (`checkTemplateSubsumption(tOld, tNew)`):**
   - Query: `∃ instance : valid(tNew, instance) ∧ ¬valid(tOld, instance)` (within bounded multiplicity `K`).
   - `unsat` (within bound `K` and encoded subset) → `tNew` strictly narrows or preserves `tOld` (safe upgrade for CDRs and Contribution Builder `migrate-template`).
   - `sat` → Z3 emits a concrete RM instance that `tNew` accepts and `tOld` rejects (replayable through `TemplateValidator` against `tOld` to confirm the exact diagnostic).

### Pillar 3 — Z3-Guided RM Instance & Counterexample Synthesis

`RMInstanceGenerator` currently walks the OPT greedily. Under complex `ARCHETYPE.invariants` (e.g., score totals, blood-pressure `systolic > diastolic`, temporal ordering `end >= start`, `C_ATTRIBUTE_TUPLE` dependencies), greedy generation emits invalid instances.

- **Constraint-guided mode (`generateWithZ3` / `synthesizeCounterexample`):**
  1. Emit the OPT SMT theory (+ optional user/caller constraints, e.g., from `intehrgrator` or `fhirconnect-ts`).
  2. Solve with Z3 (`(check-sat)` → if `sat`, `(get-value (...))` for declared path variables).
  3. Materialize the SMT model into a canonical JSON RM object using `termScopeOf` labels, default `LOCATABLE` names, and RM structural scaffolding (`RMInstanceGenerator` helpers).
  4. **Mandatory replay gate:** Run `TemplateValidator.validate(instance, opt)` + `RMSpecificationValidator.validateInstance` + `validateArchetypeRules`. Never treat an SMT `sat` witness as valid unless ehrtslib's own validators confirm it (guards against any encoder bug or unencoded regex/UCUM rule).

### Pillar 4 — Browser Apps (Demo & TAAAT) and Contribution Builder

- **Demo (`examples/demo-app/`) & TAAAT (`examples/taaat-app/`):** Both deploy statically to GitHub Pages (no COOP/COEP). Lazy-load `z3-wasm-singlethread` on button click ("Verify Template Consistency", "Find Dead Branches", "Generate Rule-Valid Sample") in a Web Worker (`createZ3Worker()`), cached separately from the core app.
- **Contribution Builder (`contribution_builder/`):** Use template subsumption (`T_new ⊑ T_old`) during `migrate-template` to warn authors when a template upgrade widens constraints in a way older queries/consumers do not expect.

---

## Solver protocol & numerical semantics (important design constraints)

1. **Single-shot `evalSmtlib2` batching:** `regionstockholm/z3-wasm-singlethread`'s C wrapper (`z3w.cc`) creates and destroys a fresh `Z3_context` per `evalSmtlib2(text)` call.
   - To avoid re-parsing a large OPT preamble for dozens of dead-branch queries, emit **one batched SMT-LIB2 script** using `(push 1) ... (check-sat) (pop 1)` separated by `(echo "::query:<id>")`.
   - Use a **two-pass protocol**: Pass 1 runs `(check-sat)` for all queries cleanly (avoiding `(error "model is not available")` lines); Pass 2 runs `(get-value ...)` only for `sat` queries needing witnesses, and `(set-option :produce-unsat-cores true)` + `(get-unsat-core)` only for `unsat` queries needing conflict explanation.
2. **Real vs IEEE-754 binary64 & Int:**
   - Default numeric sort for `C_REAL`/`DV_QUANTITY.magnitude` is SMT `Real` (fast linear/nonlinear arithmetic); `C_INTEGER`/`DV_COUNT.magnitude` uses `Int`.
   - Add explicit safe-integer / IEEE-754 binary64 bounds where JSON interoperability matters (`±(2^53 - 1)`, see `intehrgrator/docs/numeric-formats.md`).
   - Record every simplification (finite bound `K`, unexpanded `ac` codes, omitted UCUM semantics, `Real` vs `Float64`) in a structured **assumptions manifest** returned alongside every verdict so callers never overclaim `unsat` as an unbounded proof.
3. **Deterministic limits:** Always pass both a deterministic resource limit `(set-option :rlimit <N>)` (confirming exact behavior in `z3-wasm-singlethread v0.1.0` first) and a UI safety `(set-option :timeout <ms>)`, and treat `unknown` as inconclusive (never as `unsat`).

---

## Phased delivery plan

| Phase | Deliverable | Exit criteria |
|---|---|---|
| **E0 — AST & IR alignment** | Typed BEOM/BMM constraint IR + extract normalized OPT constraint graph (`occurrences`, `cardinality`, `C_ATTRIBUTE_TUPLE`, `C_DV_QUANTITY`, `C_TERMINOLOGY_CODE`, `rules`, `BMM_INVARIANTS`). | Pure TS unit tests on `test_data/opt14` and `test_data/archie-tests`; zero WASM yet. |
| **E1 — Pure SMT emitter + Template consistency** | `ehrtslib/verification-smt` subpath (`mod.ts` unchanged) emitting `.smt2` + symbol map + `SmtSolver` port (`z3-wasm-singlethread v0.1.0`); `checkTemplateSatisfiability` + dead-branch detection + unsat-core reporting. | Synthetic contradictory OPT + real CKM fixtures pass in Deno; `ehrtslib-core.min.js` byte size unchanged. |
| **E2 — Z3-guided RM instance & counterexample synthesis** | SMT-LIB2 model parser + materializer bridging `RMInstanceGenerator`; mandatory `TemplateValidator` + `validateArchetypeRules` replay check. | Synthesizes valid instances for templates with `rules` (`blood_pressure.v2`, NEWS2/Apgar, tuples) where greedy generation fails. |
| **E3 — Subsumption & browser UI** | `checkTemplateSubsumption(tOld, tNew)` + lazy-loaded Z3 panel in Demo / TAAAT (Playwright test on plain static HTTP without COOP/COEP). | Browser check runs on GitHub Pages-style static server (`crossOriginIsolated === false`). |

---

## Open questions

1. **Package boundary:** Ship as an export subpath (`ehrtslib/verification-smt` in `deno.json` + separate bundle) or an `addons/` module like `addons/cb_automerge/`? (Prefer `ehrtslib/verification-smt` pure-TS emitter + optional `z3-wasm-singlethread` runner adapter so downstream apps can supply their own pinned worker.)
2. **Regex `C_STRING` patterns:** Which ADL/OPT regex features (`str.in_re`) translate safely to Z3's regex theory vs requiring uninterpreted fallback + replay filtering?
3. **Deterministic `:rlimit` validation:** Confirm exact `:rlimit` option behavior and cross-platform determinism in `regionstockholm/z3-wasm-singlethread v0.1.0` before freezing evidence manifests.
4. **UCUM unit compatibility:** Should unit-equivalence checks (e.g., `mm[Hg]` vs `kPa` in `DV_QUANTITY` / FHIR `Quantity`) be encoded via a finite unit-conversion table in `ehrtslib`, or left to `UcumService` post-validation?
