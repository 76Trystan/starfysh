---
'@sfysh/verifier': minor
---

New `stepsForDeviations(workflow, deviations)` names the extract steps behind the deviations `checkEnvelope` returns, in workflow order. An output is `{ [name]: value }`, where `name` is the step's `bind` or its id, so a deviation path reads `*.<name>...`; steps nested in a `guard` or a `loop` are included, and a path that names no extract step contributes nothing.
