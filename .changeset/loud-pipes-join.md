---
"@nsis/dent-spec": minor
---

- `|` is joined only in the flag lists of `MessageBox`, `SetFileAttributes` and `CreateShortcut`, and must be printed as written everywhere else (§8.2)
- add cases for pipes in flag lists, pipes as separate arguments, and wrapping after a separate pipe
