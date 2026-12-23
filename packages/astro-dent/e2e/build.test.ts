import { access, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'astro';
import { afterEach, beforeEach, expect, it } from 'vitest';
import dent, { type DentIntegrationOptions } from '../src/integration.ts';

const timeout = 60_000;

let tempDir: string;

beforeEach(async () => {
	tempDir = await mkdtemp(join(tmpdir(), 'astro-dent-'));
});

afterEach(async () => {
	await rm(tempDir, { recursive: true, force: true });
});

/**
 * Builds a fixture site and returns a function to read its pages. Builds in the same test share a cache.
 */
async function buildFixture(options?: DentIntegrationOptions, fixture = 'fixture') {
	const outDir = join(tempDir, 'dist');

	await build({
		root: fileURLToPath(new URL(fixture, import.meta.url)),
		configFile: false,
		outDir,
		cacheDir: join(tempDir, 'cache'),
		logLevel: 'silent',
		integrations: [dent(options)],
	});

	return async (page: string) => {
		const html = await readFile(join(outDir, page), 'utf8');

		// Syntax highlighting is left enabled, so the code is spread over many elements.
		return { html, text: html.replaceAll(/<[^>]+>/g, '').replaceAll('&quot;', '"') };
	};
}

/**
 * Expects the site with an unparseable block in a content collection to fail.
 */
async function expectBuildError(options: DentIntegrationOptions, message: RegExp) {
	await expect(buildFixture(options, 'fixture-unparseable')).rejects.toThrow(message);

	// Astro saves its content cache 500ms after a failed sync, without a way to await it.
	await setTimeout(1000);
}

it(
	'formats NSIS code blocks when Astro builds a site',
	async () => {
		const readPage = await buildFixture();
		const { html, text } = await readPage('index.html');

		expect(html).toContain('astro-code');
		expect(text).toContain('Section "Main"\n\tDetailPrint "formatted"\nSectionEnd');
		expect(text).toContain('section "Opted out"\nsectionend');
		expect(text).toContain('section "Unparseable');
	},
	timeout,
);

it(
	'applies changed options to content collections that Astro has cached',
	async () => {
		const readFirst = await buildFixture();
		const first = await readFirst('collection/index.html');

		expect(first.text).toContain('Section "Main"\n\tDetailPrint "formatted"\nSectionEnd');

		const readSecond = await buildFixture({ useTabs: false, indentSize: 4 });
		const second = await readSecond('collection/index.html');

		expect(second.text).toContain('Section "Main"\n    DetailPrint "formatted"\nSectionEnd');
	},
	timeout,
);

it(
	'fails the build for an unparseable block in a page when strict',
	async () => {
		const result = buildFixture({ strict: true });

		await expect(result).rejects.toThrow(/section "Unparseable.*index\.md.*Parse error/);
	},
	timeout,
);

it(
	'fails every build for an unparseable block in a content collection when strict',
	async () => {
		const message = /section "Unparseable.*broken\.md.*Parse error/;

		await expectBuildError({ strict: true }, message);
		await access(join(tempDir, 'cache/data-store.json'));
		await expectBuildError({ strict: true }, message);
	},
	timeout,
);

it(
	'fails the build for an unparseable block that Astro cached before strict was enabled',
	async () => {
		await buildFixture({}, 'fixture-unparseable');
		await expectBuildError({ strict: true }, /broken\.md/);
	},
	timeout,
);
