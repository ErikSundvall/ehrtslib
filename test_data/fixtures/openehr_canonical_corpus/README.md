# openEHR canonical JSON compositions corpus

Real-world canonical-JSON compositions (RM 1.0.x / 1.1) used to check that
`JsonCanonicalDeserializer` reads documents that omit `_type` where the
ITS-JSON schema allows it.

- 155 distinct documents, copied byte-for-byte from public repositories
  (both Apache-2.0). `manifest.json` lists every origin (repository, commit,
  path); several documents occur at more than one path (176 paths in total).
- Sources: [openFHIR](https://github.com/openFHIR/openfhir) (`core` test
  resources) and [FHIRconnect-mapping-lib](https://github.com/SevKohler/FHIRconnect-mapping-lib)
  (project example compositions).
- File names are `<sha1 prefix>-<original name>`.
- These are test compositions published by those
  projects as example data.
