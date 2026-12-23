# @nsis/astro-dent

> An Astro integration to format NSIS code blocks in Markdown and MDX

![License](https://img.shields.io/npm/l/%40nsis%2Fastro-dent?style=for-the-badge)
[![Version](https://img.shields.io/npm/v/@nsis/astro-dent?style=for-the-badge)](https://www.npmjs.org/package/@nsis/astro-dent)
[![Build](https://img.shields.io/github/actions/workflow/status/idleberg/nsis-org/ci.yml?style=for-the-badge)](https://github.com/idleberg/nsis-org/actions)

Formats the NSIS code blocks of your site in [Dent style](https://github.com/idleberg/nsis-org/tree/main/packages/dent-spec#readme) when it is built. Your Markdown files are not modified.

## Installation

`npm install -D @nsis/astro-dent`

Requires Astro 7.4 or later with its default Markdown processor, Sätteri. With any other processor, such as `unified()`, the integration logs a warning and does nothing.

## Usage

```js
// astro.config.mjs
import { defineConfig } from "astro/config";
import dent from "@nsis/astro-dent";

export default defineConfig({
	integrations: [dent(/* user options */)],
});
```

Code blocks tagged `nsis`, `nsi` or `nsh` are now formatted in `.md` and `.mdx` files. MDX requires the [`@astrojs/mdx`](https://docs.astro.build/en/guides/integrations-guide/mdx/) integration.

### Options

All options except [`check`](#check) and [`strict`](#strict) are passed to the formatter, see [`@nsis/ardent-wasm`](https://github.com/idleberg/nsis-org/tree/main/packages/ardent-wasm#options) for the full list.

```js
dent({
	useTabs: false,
	indentSize: 2,
});
```

Code is indented with tabs by default. Browsers display these eight columns wide, unless you set [`tab-size`](https://developer.mozilla.org/en-US/docs/Web/CSS/tab-size) in your stylesheet.

### Skipping a code block

Add `dent=false` after the language to keep a code block as written:

````md
```nsis dent=false
section
nop
sectionend
```
````

### Code that cannot be parsed

Code blocks that are not valid NSIS, for instance because they use `...` as a placeholder, are kept as written. A warning in Astro's log names the file and the code block.

#### `strict`

Set `strict` to fail the build instead. The error names the file and the code block.

```js
dent({
	strict: true,
});
```

This applies to `astro build` and `astro sync`, while `astro dev` still logs a warning. Code blocks marked `dent=false` are never parsed, so they cannot fail the build.

### Checking without formatting

#### `check`

Set `check` to show all code blocks as written. A warning in Astro's log names the file and the code block for each one that is not in Dent style. Formatter options apply to the comparison, and code blocks marked `dent=false` are skipped.

```js
dent({
	check: true,
});
```

Add `strict` to fail the build instead, both for code blocks that are not in Dent style and for those that cannot be parsed. As Astro caches content collections, a warning is only logged when an entry is rendered, not on every build. With `strict`, the build fails until the code block is fixed.

## License

This work is licensed under [The MIT License](LICENSE).
