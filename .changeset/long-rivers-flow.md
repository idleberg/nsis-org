---
"@nsis/dent-cli": patch
---

- piped output is no longer cut off when `format` or `check` exit with an error code
- stop quietly when the reader of a pipe closes early, e.g. `dent format script.nsi | head`
