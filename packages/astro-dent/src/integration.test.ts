import { fileURLToPath } from 'node:url';
import { satteri } from '@astrojs/markdown-satteri';
import { describe, expect, it, vi } from 'vitest';
import dent, { type DentIntegrationOptions } from './integration.ts';

const fileURL = new URL('guide.md', import.meta.url);

/**
 * Runs the integration's setup hook the way Astro does, against Astro's own Markdown processor.
 */
function setup(options?: DentIntegrationOptions, processor = satteri(), command = 'build') {
	const warn = vi.fn();
	const hook = dent(options).hooks['astro:config:setup'];

	hook?.({
		command,
		config: { markdown: { processor } },
		logger: { warn },
	} as unknown as Parameters<typeof hook>[0]);

	return { processor, warn };
}

async function renderMarkdown(source: string, options?: DentIntegrationOptions, command?: string) {
	const { processor, warn } = setup(options, undefined, command);
	const renderer = await processor.createRenderer({ syntaxHighlight: false });
	const { code } = await renderer.render(source, { fileURL });

	return { html: code, warn };
}

describe('dent()', () => {
	it('formats an NSIS code block', async () => {
		const { html, warn } = await renderMarkdown('```nsis\nsection\nnop\nsectionend\n```\n');

		expect(html).toContain('>Section\n\tNop\nSectionEnd\n</code>');
		expect(warn).not.toHaveBeenCalled();
	});

	it.each(['nsi', 'nsh', 'NSIS'])('formats a block tagged %s', async (lang) => {
		const { html } = await renderMarkdown(`\`\`\`${lang}\nsection\nnop\nsectionend\n\`\`\`\n`);

		expect(html).toContain('>Section\n\tNop\nSectionEnd\n</code>');
	});

	it.each(['js', ''])('leaves a block tagged "%s" as written', async (lang) => {
		const { html } = await renderMarkdown(`\`\`\`${lang}\nsection\nnop\nsectionend\n\`\`\`\n`);

		expect(html).toContain('>section\nnop\nsectionend\n</code>');
	});

	it.each(['dent=false', 'title="setup.nsi" dent=false'])('leaves a block marked %s as written', async (meta) => {
		const { html, warn } = await renderMarkdown(`\`\`\`nsis ${meta}\nsection "broken\n\`\`\`\n`);

		expect(html).toContain('>section "broken\n</code>');
		expect(warn).not.toHaveBeenCalled();
	});

	it('keeps an unparseable block as written and warns once', async () => {
		const { html, warn } = await renderMarkdown(
			'```nsis\nsection "broken\n```\n\n```nsis\nsection\nnop\nsectionend\n```\n',
		);

		expect(html).toContain('>section "broken\n</code>');
		expect(html).toContain('>Section\n\tNop\nSectionEnd\n</code>');
		expect(warn).toHaveBeenCalledTimes(1);
		expect(warn).toHaveBeenCalledWith(expect.stringContaining(fileURLToPath(fileURL)));
		expect(warn).toHaveBeenCalledWith(expect.stringContaining('section "broken'));
	});

	it('throws for an unparseable block when strict', async () => {
		const result = renderMarkdown('```nsis\nsection "broken\n```\n', { strict: true });

		await expect(result).rejects.toThrow(fileURLToPath(fileURL));
		await expect(result).rejects.toThrow('section "broken');
	});

	it('does not throw for an unparseable block marked dent=false when strict', async () => {
		const { html } = await renderMarkdown('```nsis dent=false\nsection "broken\n```\n', { strict: true });

		expect(html).toContain('>section "broken\n</code>');
	});

	it('only warns in the dev server when strict', async () => {
		const { html, warn } = await renderMarkdown('```nsis\nsection "broken\n```\n', { strict: true }, 'dev');

		expect(html).toContain('>section "broken\n</code>');
		expect(warn).toHaveBeenCalledTimes(1);
	});

	it('does not let a strict build reuse content cached by the dev server', () => {
		// Astro clears its content cache when the serialized Markdown config changes.
		const serialize = (command: string) =>
			JSON.stringify(setup({ strict: true }, undefined, command).processor.options);

		expect(serialize('build')).not.toBe(serialize('dev'));
		expect(serialize('build')).toBe(serialize('sync'));
	});

	it('keeps an unformatted block as written and warns once when checking', async () => {
		const { html, warn } = await renderMarkdown(
			'```nsis\nsection\nnop\nsectionend\n```\n\n```nsis\nSection\n\tNop\nSectionEnd\n```\n',
			{ check: true },
		);

		expect(html).toContain('>section\nnop\nsectionend\n</code>');
		expect(html).toContain('>Section\n\tNop\nSectionEnd\n</code>');
		expect(warn).toHaveBeenCalledTimes(1);
		expect(warn).toHaveBeenCalledWith(expect.stringContaining(fileURLToPath(fileURL)));
		expect(warn).toHaveBeenCalledWith(expect.stringContaining('`section`'));
	});

	it('throws for an unformatted block when checking and strict', async () => {
		const result = renderMarkdown('```nsis\nsection\nnop\nsectionend\n```\n', { check: true, strict: true });

		await expect(result).rejects.toThrow(fileURLToPath(fileURL));
		await expect(result).rejects.toThrow('`section`');
	});

	it('only warns in the dev server when checking and strict', async () => {
		const { html, warn } = await renderMarkdown(
			'```nsis\nsection\nsectionend\n```\n',
			{ check: true, strict: true },
			'dev',
		);

		expect(html).toContain('>section\nsectionend\n</code>');
		expect(warn).toHaveBeenCalledTimes(1);
	});

	it('does not check a block marked dent=false', async () => {
		const { html, warn } = await renderMarkdown('```nsis dent=false\nsection\nsectionend\n```\n', {
			check: true,
			strict: true,
		});

		expect(html).toContain('>section\nsectionend\n</code>');
		expect(warn).not.toHaveBeenCalled();
	});

	it('keeps an unparseable block as written and warns once when checking', async () => {
		const { html, warn } = await renderMarkdown('```nsis\nsection "broken\n```\n', { check: true });

		expect(html).toContain('>section "broken\n</code>');
		expect(warn).toHaveBeenCalledTimes(1);
		expect(warn).toHaveBeenCalledWith(expect.stringContaining('Parse error'));
	});

	it('applies formatter options when checking', async () => {
		const source = '```nsis\nSection\n    Nop\nSectionEnd\n```\n';
		const spaces = await renderMarkdown(source, { check: true, useTabs: false, indentSize: 4 });
		const tabs = await renderMarkdown(source, { check: true });

		expect(spaces.warn).not.toHaveBeenCalled();
		expect(tabs.warn).toHaveBeenCalledTimes(1);
	});

	it('accepts a formatted block with Windows line endings when checking', async () => {
		const { warn } = await renderMarkdown('```nsis\r\nSection\r\n\tNop\r\nSectionEnd\r\n```\r\n', { check: true });

		expect(warn).not.toHaveBeenCalled();
	});

	it('warns once and changes nothing when the site uses another processor', () => {
		const options = { remarkPlugins: [] };
		const { warn } = setup({}, { ...satteri(), name: 'unified', options } as unknown as ReturnType<typeof satteri>);

		expect(options).toEqual({ remarkPlugins: [] });
		expect(warn).toHaveBeenCalledTimes(1);
		expect(warn).toHaveBeenCalledWith(expect.stringContaining('unified'));
	});

	it('formats a block nested in a list item', async () => {
		const { html } = await renderMarkdown('- item\n\n  ```nsis\n  section\n  nop\n  sectionend\n  ```\n');

		expect(html).toContain('>Section\n\tNop\nSectionEnd\n</code>');
	});

	it('leaves inline code as written', async () => {
		const { html } = await renderMarkdown('Use `sectionend` here.\n');

		expect(html).toContain('<code>sectionend</code>');
	});

	it('passes options to the formatter', async () => {
		const { html } = await renderMarkdown('```nsis\nsection\nnop\nsectionend\n```\n', {
			useTabs: false,
			indentSize: 4,
		});

		expect(html).toContain('>Section\n    Nop\nSectionEnd\n</code>');
	});

	it('keeps trailing blank lines when trimEmptyLines is disabled', async () => {
		const { html } = await renderMarkdown('```nsis\nsection\nsectionend\n\n\n```\n', { trimEmptyLines: false });

		expect(html).toContain('>Section\nSectionEnd\n\n\n</code>');
	});

	it('accepts trailing blank lines when checking with trimEmptyLines disabled', async () => {
		const { warn } = await renderMarkdown('```nsis\nSection\nSectionEnd\n\n\n```\n', {
			check: true,
			trimEmptyLines: false,
		});

		expect(warn).not.toHaveBeenCalled();
	});

	it('wraps a single-line block without adding Windows line endings', async () => {
		const { html } = await renderMarkdown('```nsis\nDetailPrint "first" "second"\n```\n', { printWidth: 20 });

		expect(html).toContain('\\\n');
		expect(html).not.toContain('\r');
	});

	it('formats a block in MDX', async () => {
		const { processor } = setup();
		const renderer = await processor.createMdxRenderer?.({ syntaxHighlight: false }, { optimize: false });
		const result = await renderer?.process(
			'<Note />\n\n```nsis\nsection\nnop\nsectionend\n```\n',
			fileURLToPath(new URL('guide.mdx', import.meta.url)),
			{},
		);

		expect(result?.code).toContain('Section\\n\tNop\\nSectionEnd');
	});
});
