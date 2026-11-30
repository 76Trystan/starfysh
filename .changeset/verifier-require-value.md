---
'@sfysh/verifier': minor
---

New interpreter option `requireValue`: a list of extract step ids that must read something. A listed step that reads `null` (a single value that matched nothing) or an empty list or table fails with `ExtractionError`, so `replay()` reports a failed run with a page snapshot, and triage classifies it as `extraction_failed`.

- Off by default. An empty read still passes, in the interpreter and in generated code, because some workflows read optional values on purpose.
- The error message names the step and whether it read no value or an empty list. It never quotes page content.
- For a caller that suspects a read has gone silent, for example because a passing run's outputs fell outside the known-good envelope, and wants a failure a healer can work from.
