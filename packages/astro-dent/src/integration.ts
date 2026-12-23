import { fileURLToPath } from 'node:url';
import { type ArdentOptions, createFormatter } from '@nsis/ardent-wasm';
import type { AstroIntegration } from 'astro';

export type DentIntegrationOptions = ArdentOptions & {
	/**
	 * Reports NSIS code blocks that are not in Dent style, instead of formatting them.
	 *
	 * @default false
	 */
	check?: boolean;

	/**
	 * Fails the build when an NSIS code block cannot be parsed, instead of logging a warning. With
	 * `check`, code blocks that are not in Dent style fail the build as well.
	 *
	 * @default false
	 */
	strict?: boolean;
};

// The parts of Sätteri's visitor API used below. Typed here so that the published declarations
// do not depend on `satteri`, which Astro does not expose to its users.
type CodeNode = {
	lang?: string | null;
	meta?: string | null;
	value: string;
};

type VisitorContext = {
	fileURL?: URL;
	setField: (node: CodeNode, key: 'value', value: string) => void;
};

const languages = ['nsis', 'nsi', 'nsh'];

/**
 * Formats or checks NSIS code blocks in Markdown and MDX when the site is built.
 *
 * @param options - The options for the integration and the formatter.
 * @throws {Error} If a formatter option is invalid.
 */
export default function dent(options: DentIntegrationOptions = {}): AstroIntegration {
	const { check = false, strict = false, ...formatterOptions } = options;
	const { format } = createFormatter(formatterOptions);

	/**
	 * Formats or checks a code block. Returns a message if there is a problem to report.
	 */
	function processBlock(node: CodeNode, context: VisitorContext): string | undefined {
		try {
			// A code block's value lacks the final newline that the formatter expects and returns.
			const formatted = format(`${node.value}\n`).replace(/\r?\n$/, '');

			if (!check) {
				context.setField(node, 'value', formatted);
			} else if (formatted !== node.value) {
				return `${describeBlock(node, context)} is not in Dent style`;
			}
		} catch (error) {
			const reason = error instanceof Error ? error.message : String(error);

			return `${describeBlock(node, context)} could not be formatted: ${reason}`;
		}
	}

	return {
		name: '@nsis/astro-dent',
		hooks: {
			'astro:config:setup': ({ command, config, logger }) => {
				const { processor } = config.markdown;

				if (processor.name !== 'satteri') {
					logger.warn(
						`NSIS code blocks are not formatted: the \`${processor.name}\` Markdown processor is not supported, only \`satteri\` is.`,
					);

					return;
				}

				const { mdastPlugins } = processor.options as { mdastPlugins: unknown[] };

				// The dev server does not start when a content collection fails to render. `astro sync`
				// has to throw, because the build reuses the entries it caches.
				const failOnProblem = strict && command !== 'dev';

				// Runs before syntax highlighting, which works on the HTML tree.
				mdastPlugins.push({
					name: '@nsis/astro-dent',
					// Not read by Sätteri. Astro clears its content cache when the serialized Markdown
					// config changes, so without this, cached pages would ignore changed options. The dev
					// server shares its cache with the build when `cacheDir` is set to `.astro`.
					dentOptions: { ...options, strict: failOnProblem },
					code(node: CodeNode, context: VisitorContext) {
						if (!languages.includes(node.lang?.toLowerCase() ?? '')) {
							return;
						}

						if (node.meta?.split(/\s+/).includes('dent=false')) {
							return;
						}

						const problem = processBlock(node, context);

						if (!problem) {
							return;
						}

						if (failOnProblem) {
							throw new Error(problem);
						}

						logger.warn(problem);
					},
				});
			},
		},
	};
}

function describeBlock(node: CodeNode, { fileURL }: VisitorContext): string {
	const file = fileURL ? fileURLToPath(fileURL) : 'unknown file';
	const [firstLine] = node.value.trimStart().split(/\r?\n/);

	return `The NSIS code block starting with \`${firstLine}\` in ${file}`;
}
