# @nsis/dent-cli

## 0.11.0

### Minor Changes

- 1aded12: require Node 22.12.0 or later. The CLI already crashed on startup with Node 20

### Patch Changes

- 1aded12: a folder that can't be read doesn't end the run, and a file inside it is reported with the real reason instead of "No file matches"
- 1aded12: - piped output is no longer cut off when `format` or `check` exit with an error code
  - stop quietly when the reader of a pipe closes early, e.g. `dent format script.nsi | head`
- 1aded12: test: set line endings explicitly, so the tests no longer depend on the platform default
- 7ff46be: keep going when a file cannot be read"
- f255569: a file that can't be written doesn't end the run
- 1aded12: reject malformed values for `--indent-size` and `--print-width`, such as `4.5` or `80abc`, instead of dropping everything after the first digits
- Updated dependencies [921b9f8]
  - @nsis/dent@0.18.0

## 0.10.7

### Patch Changes

- dad51dc: - fail on files and glob patterns that match nothing.
  - warn that --write is ignored when formatting stdin.
  - drop color codes from logs written outside a terminal, such as a file or a pipe.
- Updated dependencies [dad51dc]
  - @nsis/dent@0.17.1

## 0.10.6

### Patch Changes

- 0ecfbac: keep byte order mark when writing files
- Updated dependencies [0ecfbac]
- Updated dependencies [e7eba33]
- Updated dependencies [0ecfbac]
  - @nsis/dent@0.17.0

## 0.10.5

### Patch Changes

- Updated dependencies [271970b]
  - @nsis/dent@0.16.1

## 0.10.4

### Patch Changes

- 700ed2a: add commentStyle option
- Updated dependencies [700ed2a]
  - @nsis/dent@0.16.0

## 0.10.3

### Patch Changes

- Updated dependencies [3772875]
  - @nsis/dent@0.15.0

## 0.10.2

### Patch Changes

- Updated dependencies [29fec7f]
- Updated dependencies [4792830]
  - @nsis/dent@0.14.1

## 0.10.1

### Patch Changes

- a66b7ae: exit non-zero when a file cannot be read or parsed
- Updated dependencies [862c327]
- Updated dependencies [c91e1bb]
  - @nsis/dent@0.14.0

## 0.10.0

### Minor Changes

- 88f5a28: Add `-d, --diff` to the `check` command, printing a unified diff for each file with formatting issues

## 0.9.9

### Patch Changes

- 7ed4f68: fix typo in docs

## 0.9.8

### Patch Changes

- e5330f7: add `publishConfig`
- Updated dependencies [e5330f7]
  - @nsis/dent@0.13.1

## 0.9.7

### Patch Changes

- Updated dependencies [444b78b]
  - @nsis/dent@0.13.0

## 0.9.6

### Patch Changes

- 109bd51: chore: update dependencies

## 0.9.5

### Patch Changes

- b2eb9ca: add --silent flag

## 0.9.4

### Patch Changes

- a1f780e: resolve script files when passed a folder
- Updated dependencies [5ccc1e9]
  - @nsis/dent@0.12.3

## 0.9.3

### Patch Changes

- a703fa5: add summary in completion text
- b7bc5a1: unify CLI command execution loops
- Updated dependencies [3bf8db5]
  - @nsis/dent@0.12.2

## 0.9.2

### Patch Changes

- Updated dependencies [fcc32f4]
  - @nsis/dent@0.12.1

## 0.9.1

### Patch Changes

- c747c23: fix: retrigger release

## 0.9.0

### Minor Changes

- 0b4f621: feat: support quote normalization

### Patch Changes

- Updated dependencies [0b4f621]
  - @nsis/dent@0.12.0

## 0.8.5

### Patch Changes

- 206c514: fix: handle escaped single quotes and backticks
- Updated dependencies [206c514]
  - @nsis/dent@0.11.2

## 0.8.4

### Patch Changes

- Updated dependencies [e8e44b1]
  - @nsis/dent@0.11.1

## 0.8.3

### Patch Changes

- 2deb0be: indent wrapped lines
- Updated dependencies [4bc8eb1]
  - @nsis/dent@0.11.0
