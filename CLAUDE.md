# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

ehrtslib is a TypeScript library for openEHR (RM, AM, BASE, LANG, TERM models plus parsers, serializers, validators and generators), usable in browsers and on Deno/Node. It ships two browser apps built on it: the converter **Demo** (`examples/demo-app/`) and **TAAAT**, the Template and Archetype Annotation Tool (`examples/taaat-app/`).

**Read [AGENTS.md](AGENTS.md) as well.** It holds the process rules (CHANGELOG entries, PRD/task-list workflow, pre-1.0 API policy, issue-closing keywords) and runtime notes. The parts most likely to matter are repeated below. (AGENTS.md's note that the local environment is Windows with Scoop applies to some contributors; check the actual platform.)

## Commands

Deno 2.7+ is required (the ISO 8601 classes use the built-in `Temporal` global). Use Deno, not npm.

| Goal | Command |
|------|---------|
| Typecheck model modules (green, use as a gate) | `deno task check` |
| Typecheck everything from `mod.ts` (known red, ~100 errors in tooling layers: an inventory, not a gate) | `deno task check:all` |
| Library tests | `deno test test_data/tests/ --allow-read --allow-env --no-check` |
| One test file | `deno test --allow-read --no-check test_data/tests/parser/<file>.test.ts` |
| One test by name | add `--filter "<test name or /regex/>"` |
| Demo unit tests | `deno test --allow-read --no-check examples/demo-app/src/converter.template.test.ts` |
| Demo build / dev server | `deno task build:demo` (→ `docs/demo/`) / `deno task dev:demo` (→ http://127.0.0.1:8000) |
| TAAAT build / dev server | `deno task build:taaat` / `deno task dev:taaat` |
| Lint source only | `deno lint base rm am lang term parser serialization validation generation meta examples/demo-app/src test_data/tests scripts` |
| Release | `deno task release -- --package library\|demo\|taaat --version X.Y.Z` (see `docs/maintainers/releases.md`) |

- Always pass `--no-check` to tests: type-checking the test files reports hundreds of errors. `deno task test` passes `--no-check` and every permission, but first refreshes the ITS XML schemas over the network, so prefer the direct command above.
- Some full-suite tests fail for known reasons: some need net, run or write permissions the command above does not grant, and some AsciiDoc fixture tests fail. Compare the list of failing tests against `main` before assuming you caused a failure.
- Plain `deno lint` / `deno fmt --check` also scan the generated `docs/demo/bundle.js` and report thousands of issues. Use the source-only lint command above.
- `tsconfig.json` `include` decides which files get the repo's compiler options. A new top-level source directory must be added there, or it reports spurious `TS4114` errors.

## Architecture

**Hand-written vs generated.** `base/`, `rm/`, `am/`, `lang/` and `term/` are hand-written model implementations and the source of truth. `generated/` holds stubs emitted from the openEHR BMM schemas: never hand-edit or import from it, and never copy it over the hand-written modules. Updating to a new BMM version is described in `docs/maintainers/codegen-and-bmm.md`. Each model module has a header comment recording the BMM version it was synced with. Model components are split into files by BMM package, with `<component>/mod.ts` barrels.

**Public surface.** `mod.ts` re-exports each component and tooling layer as a *namespace* (`rm`, `am`, `parser`, `serialization`, …), because class names deliberately overlap between components (`CODE_PHRASE` exists in both BASE and RM). The root `openehr_*.ts` files are flat single-component re-exports for consumers. Inside library code, import the concrete module (`../rm/openehr_rm.ts` or a package file), never the root wrappers. `mod_full.ts` additionally includes the Contribution Builder (`contribution_builder/`). Extra entry points are listed in `deno.json` `exports`.

**Dual accessors.** Model classes expose openEHR primitive-typed attributes twice. `obj.name` gets and sets plain JS values (auto-wrapped). `obj.$name` gets and sets the BASE wrapper objects (`String`, `Integer`, …). Constructors accept terse forms, such as `"ISO_639-1::en"` for a CODE_PHRASE or `"openehr::433|event|"` for a DV_CODED_TEXT (`serialization/terse_format.ts`). See `docs/user/dual-accessors.md` and `docs/user/brief-property-styles.md`.

**Tooling layers:**
- `parser/` — ADL2, cADL, ODIN and rules parsers. `parser/legacy/` reads ADL 1.4, OET and OPT 1.4 XML. Also holds the ADL 1.4→2 converter and the `TemplateWorkspace` / `ClinicalModelWorkspace` file sets, which resolve references across archetypes, templates, OPTs and Better `.t.json` files (including loading from GitHub).
- `am/util/` — AOM flattening, cloning and path navigation.
- `serialization/` — JSON, YAML, XML, Markdown, AsciiDoc, TypeScript-constructor, zipEHR, and simplified formats (FLAT/STRUCTURED via a Web Template built by `buildWebTemplate()` from an operational template).
- `validation/` — archetype/template validators, RM spec validation, and BMM invariant evaluation.
- `generation/` — RM instance, ADL, OPT XML and TypeScript generators.
- `meta/` — BMM-backed RM attribute introspection (`attributesFor`, `subtypesOf`). `spec/` holds optional BMM documentation text and spec URLs; it is not on the `mod.ts` barrel.

**ADL2 coding systems.** One build supports both. Conversion and up-conversion paths (OPT 1.4 up-conversion, ADL 1.4 conversion, template binding) default to **at-coded** ADL 2.4. Pass `adl2CodingSystem: "id-coded"` for ADL 2.0–2.3 id-codes. The parser reads both.

**Tests and fixtures.** Tests live under `test_data/tests/` and import the library through ordinary relative paths (`../../../parser/mod.ts`). Fixtures are grouped by format (`adl14/`, `adl2/`, `opt14/`, `oet14/`, `tjson/`, `archie-tests/`, …). See `test_data/README.md`.

Domain vocabulary (path annotation, L10n annotation, definition tree, Web Template vs `.t.json`, …) is defined in `CONTEXT.md`. Use those terms.

## Rules

- **Pre-1.0 API changes:** don't keep aliases or duplicate classes for old import names. Remove the old name, update Demo and TAAAT in the same change, and record it in `docs/maintainers/api-changes.md`. Existing openEHR artefacts (ADL, OPT, OET, compositions, BMM JSON/ODIN, archetype rules) must keep loading.
- User-visible changes get a line under **Unreleased** in `CHANGELOG.md`.
- PRDs and task lists go in `tasks/`. To write them, follow the snarktank ai-dev-tasks instructions linked in AGENTS.md.
- Maintainer-only notes go in `docs/maintainers/`, not in the user-facing guides under `docs/`.
- **openEHR modelling work** (archetypes, templates, AQL, ADL, OPT, terminology): use the openEHR-assistant MCP tools first (`guide_search`/`guide_get`, CKM, `terminology_resolve`, `type_specification_get`), and never guess openEHR identifiers, paths or codes. Project skills for this are in `.cursor/skills/`.
- Prefer the original, latest documentation of libraries and specs (DeepWiki, Context7, specifications.openehr.org) over random search results.
