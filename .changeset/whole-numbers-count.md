---
"@nsis/dent-cli": patch
---

reject malformed values for `--indent-size` and `--print-width`, such as `4.5` or `80abc`, instead of dropping everything after the first digits
