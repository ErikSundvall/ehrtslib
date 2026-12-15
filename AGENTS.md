# Instructions for AI programming agents

ehrtslib is a TypeScript library for openEHR (RM, AM, BASE, LANG, TERM models plus parsers, serializers, validators and generators), usable in browsers and on Deno/Node. It ships two browser apps built on it: the converter **Demo** (`examples/demo-app/`) and **TAAAT**, the Template and Archetype Annotation Tool (`examples/taaat-app/`).

## Cursor Cloud agents

Cloud agents use **this repo**, not your machine's `~/.cursor/` folder.

- **Skills**: Loaded from `.cursor/skills/` (openEHR, Context7, and synced personal workflows).
- **Rules**: `.cursor/rules/` (e.g. `openehr-context.mdc` for `*.adl` / `*.oet` / `*.opt`).
- **MCP**: Repo [`.cursor/mcp.json`](.cursor/mcp.json) documents servers for the local IDE; **cloud agents need the same servers enabled at [cursor.com/agents](https://cursor.com/agents)** (see [`docs/maintainers/cursor-cloud-setup.md`](docs/maintainers/cursor-cloud-setup.md)).
- **Runtime (Deno)**: Cloud VM installs Deno 2.x via [`.cursor/environment.json`](.cursor/environment.json) (`$HOME/.deno/bin`) on first use; cloud VMs should already have `deno` on `PATH` after the environment install step.

Before openEHR modeling tasks, use openehr-assistant MCP (`guide_search`, CKM, terminology) and skills under `.cursor/skills/`.

## Documentation guidance

- Always prefer reading and analyzing original documentation of latest version
  of libraries and projects (e.g. DeepWiki, Context7, `specifications.openehr.org`)
  rather than random search hits that may be of lower quality or based on
  outdated versions.
- It is good to offload some tasks to external MCP (Model Context Protocol).
  - If you are a local agent you already have a built-in way to access MCP
    servers, but you may need to ask the user to add certain MCP servers to
    your configuration (please do ask and feel free to recommend new MCPs).
- Deepwiki.com is a great source for outsourcing analysis of any project on
  GitHub. If possible, delegate your questions about the library to the DeepWiki
  MCP server. The DeepWiki MCP server offers three main tools:
  1. `read_wiki_structure` — list documentation topics for a GitHub repository
  2. `read_wiki_contents` — view documentation
  3. `ask_question` — get an AI-powered, context-grounded response
- Context7 with its MCP is another great source for querying documentation.
- **openEHR modelling work** (archetypes, templates, AQL, ADL, OPT, terminology):
  check that the `openehr-assistant` MCP from Cadasto is installed, use its
  tools first (`guide_search`/`guide_get`, CKM, `terminology_resolve`,
  `type_specification_get`) along with relevant skills/agents, and never guess
  openEHR identifiers, paths, or codes.

## Development process guidance

- PRs that change library user-visible behaviour add a line under **Unreleased** in
  [`CHANGELOG.md`](CHANGELOG.md). The release PR renames that section to the
  new version. See [`docs/maintainers/releases.md`](docs/maintainers/releases.md).
- Maintainer-only notes go in [`docs/maintainers/`](docs/maintainers/README.md),
  not in the user-facing guides under `docs/` (see [`CONTRIBUTING.md`](CONTRIBUTING.md)).
- `Fixes #n` closes an issue on merge the same way `Closes #n` does. GitHub's
  closing keywords are `close`/`closes`/`closed`, `fix`/`fixes`/`fixed`, and
  `resolve`/`resolves`/`resolved`
  ([linking a pull request to an issue](https://docs.github.com/en/issues/tracking-your-work-with-issues/using-issues/linking-a-pull-request-to-an-issue)).
  They are read only when the PR targets the default branch (`main`). A stacked
  PR whose base is another feature branch does not link or close the issue.
  After that PR is retargeted onto `main`, check the Development sidebar lists
  the issue before merging; edit the description if it does not.

## Library API before 1.0

Do not keep TypeScript aliases or duplicate classes so an older ehrtslib import
name still compiles. Remove the old name, update Demo and TAAAT in the same
change, and record it in
[`docs/maintainers/api-changes.md`](docs/maintainers/api-changes.md). Keep
loading existing openEHR artefacts (ADL, OPT, OET, compositions, BMM JSON/ODIN,
archetype rules).

## Development tooling and commands

- Prefer **Deno** over Node.js / npm. Deno is usually installed in the local
  environment, though remote agents may need to install Deno in their VM before
  using it.
- **Deno 2.7+ is required:** ISO 8601 date/time classes use the built-in
  `Temporal` global, which is stable with no `--unstable-temporal` flag from
  [Deno 2.7](https://deno.com/blog/v2.7). CI installs `denoland/setup-deno`
  `v2.x`, which tracks the latest 2.x and is newer than 2.7, so the workflows
  stay unpinned.

**Primary commands** (repo root, see [`deno.json`](deno.json)):

| Goal | Command |
|------|---------|
| Typecheck model modules (green; use as a gate) | `deno task check` |
| Typecheck everything reachable from `mod.ts` (known red, ~100 errors in tooling layers; inventory, not a gate) | `deno task check:all` |
| Library tests | `deno test test_data/tests/ --allow-read --allow-env --no-check` |
| One test file | `deno test --allow-read --no-check test_data/tests/parser/<file>.test.ts` |
| One test by name | add `--filter "<test name or /regex/>"` |
| Demo unit tests | `deno test --allow-read --no-check examples/demo-app/src/converter.template.test.ts` |
| Demo build / dev server | `deno task build:demo` (→ `docs/demo/`) / `deno task dev:demo` (→ `http://127.0.0.1:8000`) |
| TAAAT build / dev server | `deno task build:taaat` / `deno task dev:taaat` |
| Lint source only | `deno lint base rm am lang term parser serialization validation generation meta examples/demo-app/src test_data/tests scripts` |
| Pack library source, dev, and runtime bundles | `deno task pack:library` → `dist/library-release/` |
| Cut a library / demo / TAAAT release | `deno task release -- --package library\|demo\|taaat --version X.Y.Z` (see [`docs/maintainers/releases.md`](docs/maintainers/releases.md)) |

- **Tests and `deno task test`:** Always pass `--no-check` to tests: type-checking the test files reports hundreds of errors (see [`docs/ADL_SUPPORT.md`](docs/ADL_SUPPORT.md)). `deno task test` passes `--no-check` and every permission, but first refreshes the openEHR ITS-XML schemas over the network, so prefer the direct commands above locally.
- **Known full-suite failures:** Some full-suite tests fail for known reasons: some need `--allow-net`, `--allow-run`, or `--allow-write` permissions not granted above, and some AsciiDoc / Archie fixture tests fail. Compare the list of failing tests against `main` before assuming you caused a failure; `deno task check` and demo unit tests are reliable quick smoke checks.
- **`check` vs `check:all`:** `deno task check` covers the openEHR model modules and is green. `deno task check:all` additionally pulls in `parser/`, `serialization/`, `validation/` and `generation/`, which carry ~100 long-standing strictness errors; treat its output as a known-red inventory, not a gate.
- **`tsconfig.json` scope matters:** Deno 2.8 reads `tsconfig.json`, and its `include` list decides which files get the repo's compiler options rather than Deno's stricter defaults. Any new top-level source directory must be added there or it will report spurious `TS4114` override errors.
- **Lint/format:** Plain `deno fmt --check` and `deno lint` also scan generated `docs/demo/bundle.js` and report thousands of issues. Use the source-only lint command above.
- **No Docker/DB:** This repo is a library + static demos. CI ([`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml)) builds demo + TAAAT and wget-mirrors frozen `/demo-v*` / `/taaat-v*` subdirs so old webapp releases stay put. Cut releases with `deno task release` ([`docs/maintainers/releases.md`](docs/maintainers/releases.md)).

## Architecture

- **Hand-written vs generated:** `base/`, `rm/`, `am/`, `lang/` and `term/` are hand-written model implementations and the source of truth. `generated/` holds stubs emitted from the openEHR BMM schemas: never hand-edit or import from it, and never copy it over the hand-written modules. See [`docs/maintainers/hand-written-vs-generated.md`](docs/maintainers/hand-written-vs-generated.md) and [`docs/maintainers/codegen-and-bmm.md`](docs/maintainers/codegen-and-bmm.md). Each model module has a header comment recording the BMM version it was synced with. Model components are split into files by BMM package, with `<component>/mod.ts` barrels.
- **Public surface:** `mod.ts` re-exports each component and tooling layer as a *namespace* (`rm`, `am`, `parser`, `serialization`, …), because class names deliberately overlap between components (`CODE_PHRASE` exists in both BASE and RM). The root `openehr_*.ts` files are flat single-component re-exports for consumers. Inside library code, import the concrete module (`../rm/openehr_rm.ts` or a package file), never the root wrappers. `mod_full.ts` additionally includes the Contribution Builder (`contribution_builder/`). Extra entry points are listed in [`deno.json`](deno.json) `exports`.
- **Dual accessors:** Model classes expose openEHR primitive-typed attributes twice. `obj.name` gets and sets plain JS values (auto-wrapped). `obj.$name` gets and sets the BASE wrapper objects (`String`, `Integer`, …). Constructors accept terse forms, such as `"ISO_639-1::en"` for a `CODE_PHRASE` or `"openehr::433|event|"` for a `DV_CODED_TEXT` (`serialization/terse_format.ts`). See [`docs/user/dual-accessors.md`](docs/user/dual-accessors.md) and [`docs/user/brief-property-styles.md`](docs/user/brief-property-styles.md).
- **Tooling layers:**
  - `parser/` — ADL2, cADL, ODIN and rules parsers. `parser/legacy/` reads ADL 1.4, OET and OPT 1.4 XML. Also holds the ADL 1.4→2 converter and the `TemplateWorkspace` / `ClinicalModelWorkspace` file sets, which resolve references across archetypes, templates, OPTs and Better `.t.json` files (including loading from GitHub).
  - `am/util/` — AOM flattening, cloning and path navigation.
  - `serialization/` — JSON, YAML, XML, Markdown, AsciiDoc, TypeScript-constructor, zipEHR, and simplified formats (FLAT/STRUCTURED via a Web Template built by `buildWebTemplate()` from an operational template).
  - `validation/` — archetype/template validators, RM spec validation, and BMM invariant evaluation.
  - `generation/` — RM instance, ADL, OPT XML and TypeScript generators.
  - `meta/` — BMM-backed RM attribute introspection (`attributesFor`, `subtypesOf`). `spec/` holds optional BMM documentation text and spec URLs; it is not on the `mod.ts` barrel.
- **ADL2 coding systems:** One build supports both. Conversion and up-conversion paths (OPT 1.4 up-conversion, ADL 1.4 conversion, template binding) default to **at-coded** ADL 2.4. Pass `adl2CodingSystem: "id-coded"` for ADL 2.0–2.3 id-codes. The parser reads both.
- **Tests and fixtures:** Tests live under `test_data/tests/` and import the library through ordinary relative paths (`../../../parser/mod.ts` and so on). No symlinks or hardlinks under `test_data/` are needed any more — delete any left over from earlier checkouts. Fixtures are grouped by format (`adl14/`, `adl2/`, `opt14/`, `oet14/`, `tjson/`, `archie-tests/`, …). See [`test_data/README.md`](test_data/README.md).
- **Domain vocabulary:** Terms such as path annotation, L10n annotation, definition tree, and Web Template vs `.t.json` are defined in [`CONTEXT.md`](CONTEXT.md). Use those terms.
