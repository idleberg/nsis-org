# @nsis/dent

> An opinionated code formatter for NSIS scripts

![License](https://img.shields.io/npm/l/%40nsis%2Fdent?style=for-the-badge)
[![Version](https://img.shields.io/npm/v/@nsis/dent?style=for-the-badge)](https://www.npmjs.org/package/@nsis/dent)
[![Build](https://img.shields.io/github/actions/workflow/status/idleberg/nsis-org/ci.yml?style=for-the-badge)](https://github.com/idleberg/nsis-org/actions)

Dent formats NSIS scripts, conforming the [dent-spec](https://github.com/idleberg/nsis-org/tree/main/packages/dent-spec).

## Installation

`npm install @nsis/dent`

## Usage

```ts
import { createFormatter } from "@nsis/dent";

const { format } = createFormatter(/* user options */);

format(`
	# Look ma, no indentation
	Name "Demo"
	Section
	Nop
	SectionEnd
`);
```

Output of the script above:

```nsis
# Look ma, no indentation
Name "Demo"

Section
	Nop
SectionEnd
```

### API

#### `format(fileContents)`

Formats the given NSIS code and returns the result as a string.

#### `check(fileContents)`

Returns `null` if the file is already formatted, otherwise the formatted string.

### Options

#### `options.commentStyle`

Type: `"hash" | "semi"`  
Default: *none*

NSIS accepts both `#` and `;` for single-line comments. By default every comment keeps the marker it was written with. Set this option to unify them — `"hash"` rewrites `; comment` to `# comment`, `"semi"` does the reverse. Block comments (`/* … */`) are never touched.

#### `options.endOfLine`

Type: `"crlf" | "lf"`  
Default: *none*

By default the line ending is detected from the input: `"lf"` if it contains at least one LF and no CRLF, otherwise `"crlf"`. See [§4 of the specification](https://github.com/idleberg/nsis-org/blob/main/packages/dent-spec/SPEC.md#4-end-of-line).

#### `options.indentSize`

Type: `number`  
Default: `2`

#### `options.trimEmptyLines`

Type: `boolean`  
Default: `true`

#### `options.printWidth`

Type: `number`  
Default: `120`

Set this option to `0` to disable wrapping.

#### `options.singleQuote`

Type: `boolean`  
Default: `false`

#### `options.useTabs`

Type: `boolean`  
Default: `true`

:white_check_mark: [Why defaulting to tabs is good for accessibility](https://github.com/prettier/prettier/issues/7475#issuecomment-668544890)

## Related

- [dent-cli](https://www.npmjs.com/package/@nsis/dent-cli)
- [dent-desktop](https://github.com/idleberg/dent-desktop/)
- [ardent](https://crates.io/crates/ardent)

## License

This work is licensed under [The MIT License](LICENSE).
