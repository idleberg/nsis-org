---
"@nsis/dent": minor
---

join `|` only in the flag lists of `MessageBox`, `SetFileAttributes` and `CreateShortcut`. Everywhere else it is kept as written, so formatting no longer changes the result of `!if 0 || 1` or breaks `!insertmacro M a | b`
