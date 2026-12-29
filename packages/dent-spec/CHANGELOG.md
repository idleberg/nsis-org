# @nsis/dent-spec

## 0.2.0

### Minor Changes

- 921b9f8: - `|` is joined only in the flag lists of `MessageBox`, `SetFileAttributes` and `CreateShortcut`, and must be printed as written everywhere else (§8.2)
  - add cases for pipes in flag lists, pipes as separate arguments, and wrapping after a separate pipe

## 0.1.1

### Patch Changes

- dad51dc: add a case for unknown keywords that start with a known one
- dad51dc: add case for a block comment after a label

## 0.1.0

### Minor Changes

- e7eba33: Add `@nsis/dent-spec`, the Dent Style Specification: the normative prose in `SPEC.md`, the data
  tables every implementation generates its lookups from, JSON Schemas for those tables and for a
  case's `options.toml`, and 29 byte-exact conformance cases.
  
  The specification is the authority on Dent style. Where an implementation disagrees with it, the
  implementation is wrong, and rule changes land here first.
- 0ecfbac: first release 🎉
