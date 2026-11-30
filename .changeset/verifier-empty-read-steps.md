---
'@sfysh/verifier': minor
---

New `emptyReadSteps(workflow, outputs, deviations)` names the extract steps whose reads came back empty (`null`, or an empty list or table), when that explains every deviation `checkEnvelope` returned. These are the steps to pass as the interpreter's `requireValue` on a strict re-run, which turns a silent pass into a failure at the read, with a snapshot a healer can work from. It returns `undefined` when any deviation is something else, or names no step. `compile heal` now uses it in place of its own copy of the rule; its behaviour is unchanged.
