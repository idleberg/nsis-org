import { glob, readdir, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import type { CommentStyle } from '@nsis/dent';
import type { Command } from 'commander';
import { blue } from 'kleur/colors';
import { logger } from '../log.ts';
import { fileExists } from '../utils.ts';
import { type FormattingOptions, rejectInvalidOptions, warnFormattingOptions } from './options.ts';

export type SharedOptions = FormattingOptions & { debug: boolean };

export type DentOptions = {
	commentStyle: CommentStyle | undefined;
	endOfLine: 'crlf' | 'lf';
	indentSize: number;
	printWidth: number;
	singleQuote: boolean;
	trimEmptyLines: boolean;
	useTabs: boolean;
};

export function hasStdin(): boolean {
	return !process.stdin.isTTY;
}

export async function readStdin(): Promise<string> {
	const chunks: Buffer[] = [];

	for await (const chunk of process.stdin) {
		chunks.push(chunk);
	}

	return Buffer.concat(chunks).toString();
}

export function prepareAction<T extends SharedOptions>(args: string[], command: Command): T {
	const options = command.optsWithGlobals() as T;

	if (!args.length && !hasStdin()) {
		command.help();
	}

	if (options.debug) {
		logger.debug('\nCLI parameters:', { args, options });
	}

	rejectInvalidOptions(options);
	warnFormattingOptions(options);

	return options;
}

export function dentOptionsFrom(options: FormattingOptions): DentOptions {
	return {
		// Commander turns a rejected value into an empty string, which is not a comment style —
		// treat it the same as omitting the flag and leave comments as they are.
		commentStyle: options.commentStyle || undefined,
		endOfLine: options.eol,
		indentSize: options.indentSize,
		printWidth: options.printWidth,
		singleQuote: options.singleQuote,
		trimEmptyLines: options.trim,
		useTabs: !options.useSpaces,
	};
}

// What `stat` reports for a path that doesn't exist. The last one is typical of a long `{a,b,…}` pattern.
const NOT_FOUND = ['ENOENT', 'ENOTDIR', 'ENAMETOOLONG'];

/**
 * Expands every pattern on the command line. A pattern that matches nothing is returned in
 * `unmatched`, so a renamed or misspelled script fails the run instead of being dropped. One that
 * cannot be read, e.g. a folder without permission to list it, is returned in `failed` with the
 * reason.
 */
export async function resolveFiles(
	patterns: string[],
): Promise<{ files: string[]; unmatched: string[]; failed: Map<string, unknown> }> {
	const files = new Set<string>();
	const unmatched: string[] = [];
	const failed = new Map<string, unknown>();

	for (const pattern of patterns) {
		let matches: string[];

		try {
			const statsOrError = await stat(pattern).catch((error: NodeJS.ErrnoException) => error);

			if (statsOrError instanceof Error) {
				matches = await Array.fromAsync(glob(pattern, { cwd: process.cwd() }));

				// `glob` skips what it cannot read, so only `stat` knows the reason.
				if (matches.length === 0 && !NOT_FOUND.includes(statsOrError.code ?? '')) throw statsOrError;
			} else if (statsOrError.isDirectory()) {
				const names = await readdir(pattern);
				matches = names
					.filter((name) => name.endsWith('.nsi') || name.endsWith('.nsh'))
					.map((name) => join(pattern, name));
			} else {
				// A path that exists is used as written: read as a glob, a name like `My [App].nsi`
				// would match nothing.
				matches = [pattern];
			}
		} catch (error) {
			failed.set(pattern, error);
			continue;
		}

		if (matches.length === 0) {
			unmatched.push(pattern);
		}

		for (const match of matches) {
			files.add(match);
		}
	}

	return { files: [...files], unmatched, failed };
}

const BOM = '\uFEFF';

/**
 * Wraps `check` so a leading byte order mark survives. Formatting strips the mark, yet makensis
 * reads it to pick the file's encoding, so a file that is written back must keep it.
 */
export function keepBom(check: (input: string) => string | null): (input: string) => string | null {
	return (input) => {
		if (!input.startsWith(BOM)) return check(input);
		const result = check(input.slice(BOM.length));
		return result === null ? null : BOM + result;
	};
}

export function formatParseError(error: unknown): string {
	if (error instanceof SyntaxError && 'location' in error) {
		const loc = (error as SyntaxError & { location: { start: { line: number; column: number } } }).location;
		return `Parse error at line ${loc.start.line}, column ${loc.start.column}: ${error.message}`;
	}
	return String(error);
}

export async function loadScript(file: string): Promise<string | null> {
	if (!file.endsWith('.nsi') && !file.endsWith('.nsh')) {
		logger.warn(`${blue(file)} is not an NSIS script, skipping.`);
		return null;
	}

	if ((await fileExists(file)) === false) {
		logger.warn(`${blue(file)} does not exist, skipping.`);
		return null;
	}

	return (await readFile(file)).toString();
}

/**
 * Runs `onFile` for every file that could be read and parsed. When reading, parsing or `onFile`
 * itself fails, e.g. on a file that cannot be written, `onError` gets the error and the run
 * continues. `onError` also gets every input that could not be read, e.g. a locked folder.
 *
 * Returns the number of files and inputs that failed alongside the duration. Failures have to surface in
 * the exit code: a file that cannot be parsed produces no output at all, so exiting 0 would be
 * indistinguishable from formatting it to nothing.
 */
export async function processFiles(
	patterns: string[],
	check: (input: string) => string | null,
	onFile: (file: string, result: string | null, rawContents: string, duration: number) => Promise<void> | void,
	onError: (file: string, error: unknown, duration: number) => void,
): Promise<{ duration: number; failures: number }> {
	const { files, unmatched, failed } = await resolveFiles(patterns);

	for (const pattern of unmatched) {
		logger.error(`No file matches ${blue(pattern)}.`);
	}

	for (const [pattern, error] of failed) {
		onError(pattern, error, 0);
	}

	if (files.length === 0 && failed.size === 0) {
		logger.error('No valid input files provided, exiting.');
		process.exit(2);
	}

	const outerStartTime = performance.now();
	let failures = unmatched.length + failed.size;

	for (const file of files) {
		const startTime = performance.now();

		try {
			const rawContents = await loadScript(file);
			if (rawContents === null) continue;

			const result = check(rawContents);
			await onFile(file, result, rawContents, Math.round(performance.now() - startTime));
		} catch (error) {
			failures++;
			onError(file, error, Math.round(performance.now() - startTime));
		}
	}

	return { duration: Math.round(performance.now() - outerStartTime), failures };
}
