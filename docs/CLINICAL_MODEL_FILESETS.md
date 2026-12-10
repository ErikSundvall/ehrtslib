# Clinical model file sets

Library support for working with archetypes and templates from ZIP uploads, local folders, or **read-only** GitHub branches.

**Recommended demo / example source:** [Ehrlibs/openEHR-model-examples](https://github.com/Ehrlibs/openEHR-model-examples) (mirrors a CKM-style `/local` layout; includes the Accident report + vital signs theme pack). Larger mirrors such as [Region Stockholm CKM-mirror](https://github.com/regionstockholm/CKM-mirror-via-modellbibliotek) remain supported.

## Formats

| Extension | Kind | Notes |
|-----------|------|--------|
| `.adl` / `.adls` | archetype / template | ADL2 (ADL 1.4 converted on load) |
| `.opt` | opt_xml | Operational template XML |
| `.oet` | oet_xml | Ocean Template Editor XML |
| `.t.json` | template_json | Better **Archetype Designer** JSON (AOM `TEMPLATE` + overlays) |

`.t.json` is **not** ITS-REST Web Template JSON (that is produced from an operational template via `buildWebTemplate()`). Glossary: [CONTEXT.md](../CONTEXT.md).

### Snapshot vs differential overlays

Better Archetype Designer can store **TEMPLATE_OVERLAY** objects two ways:

| Overlay form | `differential` | `termDefinitions` | AD@git closure |
|--------------|----------------|-------------------|----------------|
| **Snapshot** | `false` | Full (tens of codes) | Node names resolve from the overlay itself. Overlay parent ADLs are unused for labels. The demo featured Accident report model is this form. |
| **Differential** | `true` | Empty / almost empty | Flatten specialises each overlay against `parentArchetypeId`. Closure **must** fetch those parent `.adl` files (e.g. `openEHR-EHR-EVALUATION.problem_diagnosis.v1`) or Web Template names fall back to at-codes (`at0002.1`). `simple-diagnose-and-vitals.t.json` is this form. |

`collectTemplateJsonExternalRefs` therefore enqueues overlay `parentArchetypeId` values (while still skipping inlined overlay ids such as `ovl-…`). ADL `parent_archetype_id` chains are followed after a parent file is fetched.

ADL2 templates (`.adls`, `.adlt`) carry their overlays in the same file, as `template_overlay` sections after the template, separated by a dashed line. `parseAdl` returns them as `overlays` (also set as `template.overlays`). `flattenToOperationalTemplate` resolves `use_archetype` references to those overlays before asking the resolver, and `ArchetypeRepository` registers them when it loads the template.

### Nested templates that share an archetype id

A slot may point at another `.t.json` by Better `templateId` (`C_ARCHETYPE_ROOT.archetypeRef` + `referenceType: "templateId"`), not by archetype id. Symptom templates such as `ChemoQ-fatigue` and `ChemoQ-weight` often specialise one cluster archetype and reuse `at0005.1` for different questions.

After `resolveOperational()` / `flattenToOperationalTemplate`:

- `archetype_term_definitions["ChemoQ-fatigue"]` and `["ChemoQ-weight"]` each hold that template's texts (including `sv` when the file has them)
- the use-site node `at0039.1` is named from the embedded concept (`Fatigue` / `Trötthet`), via `term_name_fallback_node_id`
- `operationalTemplate.template_id` is the root Better id (`ChemoForm-MBA.v8`), and that is what Web Template `templateId` and OPT XML `<template_id>` emit

TAAAT's outline resolves those slots through `ArchetypeRepository.resolve` (archetype id **or** template id) and labels each embedded tree from its own bag. The demo language menu drives both example-data names and Web Template node names.

## API

```typescript
import { ClinicalModelWorkspace, parseGitHubRepoSpec } from "./parser/mod.ts";

const ws = new ClinicalModelWorkspace();

// ZIP entries (same filter as GitHub)
ws.loadFromZipEntries([{ path: "local/foo.t.json", content: "..." }]);

// Read-only GitHub branch (whole tree under a path prefix)
await ws.loadFromGitHub(
  "Ehrlibs/openEHR-model-examples@main:local",
);

// Single `.t.json` URL — recursive dependencies (nested templates + archetypes)
await ws.loadFromGitHubTemplateUrl(
  "https://github.com/Ehrlibs/openEHR-model-examples/blob/main/local/theme-packs/sport-event-details/templates/Accident%20report%20including%20vital%20signs.t.json",
  {
    onProgress: (e) => console.log(e.phase, e.message),
  },
);

// Edit annotations then export (preserves Better `.t.json` structure)
ws.persistAnnotatedFile("local/Care unit v2.t.json");
const blob = ws.exportAnnotatedFile("local/Care unit v2.t.json");
const all = ws.exportEntries();
// After loadFromGitHubClinicalModelUrl(...), optional commit-back uses ws.getGitHubSource()

const opt = ws.resolveOperational().operationalTemplate;
```

### GitHub spec syntax

- `owner/repo@branch`
- `owner/repo@branch:pathPrefix` — only files under that folder
- Full URL: `https://github.com/owner/repo/tree/branch/...`

Uses the public GitHub API and `raw.githubusercontent.com` (no git binary).

## Demo app

On **Template (schema)**:

1. **Upload** — ZIP or individual files (includes `.t.json`)

On **Template from AD@git**:

1. Choose a curated example (Ehrlibs first) or paste a GitHub **blob** / **raw** `.t.json` URL
2. Click **Load** — progress log shows fetch/parse steps; file set opens on **Template (schema)**

On **TAAAT** (Template & Archetype Annotation Tool): choose **Local files** or **GitHub**. Local workflow downloads annotated `.adl` / `.t.json`. GitHub workflow loads a curated example (Ehrlibs Accident report, Simple diagnose and vitals, or Region Stockholm MDT) or any blob/raw URL, optionally signs in with a GitHub PAT, and can **Commit to GitHub** back to the same blob path.

Select the **generation root** radio on a template file to drive example / FLAT / Web Template output.

Instance preset **Accident report + vitals (Ehrlibs FLAT)** matches the Accident report Web Template root id `accident_report_including_vital_signs`. On load the demo fetches the published `.wt.json` into the simplified-schema workspace so FLAT → canonical conversion works. AD@git still defaults to the `.t.json` for **Generate example from Template** (dependency closure). For the richest operational template, also upload the theme-pack `.opt` from the same folder.
