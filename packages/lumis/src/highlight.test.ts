import { createHighlighter } from '@lumis-sh/lumis';
import { htmlLinked } from '@lumis-sh/lumis/formatters';
import { describe, expect, it } from 'vitest';
import { nsis } from './index.ts';

describe('highlight', () => {
	it('should highlight NSIS source', async () => {
		const highlighter = await createHighlighter({ languages: [nsis] });
		const output = highlighter.highlight('; comment\nName "Example"\n', htmlLinked({ language: nsis }));

		expect(highlighter.languages).toContain('nsis');
		expect(output).toContain('<span class="l-comment">; comment</span>');
		expect(output).toContain('<span class="l-keyword">Name</span>');
		expect(output).toContain('l-string');
	});

	it('should highlight conditions after !else', async () => {
		const highlighter = await createHighlighter({ languages: [nsis] });
		const output = highlighter.highlight('!ifdef FOO\n!else ifdef BAR\n!endif\n', htmlLinked({ language: nsis }));

		expect(output).toContain(
			'<span class="l-keyword-directive">!else</span> <span class="l-keyword-directive">ifdef</span> BAR',
		);
	});

	it('should not highlight plain identifiers as constants', async () => {
		const highlighter = await createHighlighter({ languages: [nsis] });
		const output = highlighter.highlight('DetailPrint FOO\n', htmlLinked({ language: nsis }));

		expect(output).toContain('<span class="l-keyword">DetailPrint</span> FOO');
	});
});
