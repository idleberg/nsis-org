# @nsis/lumis

> NSIS language support for the Lumis syntax highlighter.

![License](https://img.shields.io/npm/l/@nsis%2Flumis?style=for-the-badge)
[![Version](https://img.shields.io/npm/v/@nsis/lumis?style=for-the-badge)](https://www.npmjs.org/package/@nsis/lumis)
[![Build](https://img.shields.io/github/actions/workflow/status/idleberg/nsis-org/ci.yml?style=for-the-badge)](https://github.com/idleberg/nsis-org/actions)

**Latest version supported: NSIS v3.12**

[Demo Time](https://idleberg.github.io/nsis-org/lumis/) 🙌

## Installation

```bash
$ npm install @nsis/lumis
```

## Usage

```typescript
import { highlight } from "@lumis-sh/lumis";
import { htmlInline } from "@lumis-sh/lumis/formatters";
import { nsis } from "@nsis/lumis";

const html = await highlight(
  'Name "Example"\nOutFile "example.exe"',
  htmlInline({ language: nsis, theme: yourTheme }),
);
```

The parser and its highlight queries ship in [`@nsis/lumis-wasm`](../lumis-wasm#readme), which is installed as a dependency. Node reads them from `node_modules`, and in a browser your bundler ships them with your code. Nothing is downloaded from a CDN.

On Vite 7 and older, add `@nsis/lumis-wasm` to `optimizeDeps.exclude`.

> [!NOTE]
> Requires Lumis v0.9 or later.

## License

Released under [The MIT License](LICENSE).
