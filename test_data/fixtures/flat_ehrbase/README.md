# EHRbase-dialect FLAT fixtures

For `ehrbase_blood_pressure_simple.de.v0.opt` (in `test_data/opt14`).

- `blood_pressure.input.flat.json`: INPUT variant, the kind a client posts.
  It uses `ctx/` keys, leaves out `:0`, sends a bare coded value (`Lying`)
  and a value that matches no code.
- `blood_pressure.output.flat.json`: OUTPUT variant. It is what the EHRbase
  openEHR SDK 2.19.0 (Apache-2.0) `FlatJsonMarshaller` writes back for that input,
  with all indexes and RM attributes written out.
