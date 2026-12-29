import { platform } from 'node:os';
import type { CommentStyle } from '@nsis/dent';
import type { Command } from 'commander';
import { logger } from '../log.ts';

export const defaultLineEndings = platform() === 'win32' ? 'crlf' : 'lf';

export type FormattingOptions = {
	commentStyle?: CommentStyle;
	eol: 'crlf' | 'lf';
	indentSize: number;
	printWidth: number;
	singleQuote: boolean;
	useSpaces: boolean;
	trim: boolean;
};

/**
 * Unlike `Number.parseInt`, this doesn't drop what follows the first digits, and unlike `Number`, it
 * doesn't read an empty value as 0. `rejectInvalidOptions` reports the `NaN`.
 */
function parseInteger(value: string): number {
	return /^\d+$/.test(value) ? Number(value) : Number.NaN;
}

export function applyFormattingOptions(cmd: Command): Command {
	return (
		cmd
			.optionsGroup('Formatting Options')
			.option(
				'-c, --comment-style <"hash"|"semi">',
				'unify the marker used for single-line comments (block comments are unaffected)',
				(value) => {
					if (!['hash', 'semi'].includes(value)) {
						logger.warn('Invalid comment style provided, comments will be left as they are.');

						return undefined;
					}

					return value as CommentStyle;
				},
			)
			.option(
				'-e, --eol <"crlf"|"lf">',
				'control how line-breaks are represented',
				(value) => {
					if (!['crlf', 'lf'].includes(value)) {
						logger.warn(`Invalid EOL value provided, defaulting to "${defaultLineEndings}".`);

						return defaultLineEndings;
					}

					return value;
				},
				defaultLineEndings,
			)
			.option(
				'-i, --indent-size <number>',
				'number of units per indentation level (only with --use-spaces)',
				parseInteger,
				2,
			)
			.option(
				'-p, --print-width <number>',
				'maximum line width before wrapping with line continuations (0 to disable)',
				parseInteger,
				120,
			)
			.option('-q, --single-quote', 'prefer single quotes instead of double quotes', false)
			.option('-s, --use-spaces', 'indent with spaces instead of tabs', false)
			.option('-T, --no-trim', 'do not trim empty lines')

			// break out of the option group
			.optionsGroup('')
	);
}

/**
 * Ends the run when a number option is invalid. `createFormatter` rejects the same values, but its
 * error names the library's option instead of the one typed on the command line.
 */
export function rejectInvalidOptions(options: FormattingOptions): void {
	const { indentSize, printWidth, useSpaces } = options;

	if (!Number.isInteger(indentSize) || indentSize < (useSpaces ? 1 : 0)) {
		logger.error(`The "--indent-size" option expects a ${useSpaces ? 'positive' : 'non-negative'} integer.`);
		process.exit(1);
	}

	if (!Number.isInteger(printWidth) || printWidth < 0) {
		logger.error('The "--print-width" option expects a non-negative integer.');
		process.exit(1);
	}
}

export function warnFormattingOptions(options: FormattingOptions): void {
	if (options.indentSize !== 2 && options.useSpaces === false) {
		logger.warn(`The "indent-size" option is ignored when "use-spaces" is not set.`);
	}
}
