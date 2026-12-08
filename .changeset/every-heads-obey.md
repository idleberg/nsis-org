---
"@nsis/dent-cli": patch

---

- fail on files and glob patterns that match nothing.
- warn that --write is ignored when formatting stdin.
- drop color codes from logs written outside a terminal, such as a file or a pipe.
