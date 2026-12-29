import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Command } from 'commander';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { logger } from '../log.ts';
import { formatCommand } from './format.ts';
import * as shared from './shared.ts';

const UNFORMATTED = 'Section "demo"\n  DetailPrint "x"\nSectionEnd\n';
const FORMATTED = 'Section "demo"\n\tDetailPrint "x"\nSectionEnd\n';
// The string is never closed, so this cannot be parsed.
const UNPARSEABLE = 'Section "demo"\n\tDetailPrint "x\nSectionEnd\n';

function buildRoot() {
	// The scripts above have LF line endings, while the default of `--eol` depends on the platform.
	const cmd = formatCommand().setOptionValue('eol', 'lf');

	return new Command('dent').exitOverride().option('-D, --debug', '', false).addCommand(cmd);
}

describe('formatCommand shape', () => {
	it('is named "format" with the expected description', () => {
		const cmd = formatCommand();
		expect(cmd.name()).toBe('format');
		expect(cmd.description().toLowerCase()).toContain('format');
	});

	it('exposes formatting options plus --write', () => {
		const longs = formatCommand().options.map((opt) => opt.long);
		expect(longs).toEqual(expect.arrayContaining(['--eol', '--indent-size', '--use-spaces', '--no-trim', '--write']));
	});
});

describe('format action', () => {
	let dir: string;

	beforeEach(async () => {
		dir = await mkdtemp(join(tmpdir(), 'dent-format-'));
		vi.spyOn(logger, 'start').mockImplementation(() => undefined);
		vi.spyOn(logger, 'info').mockImplementation(() => undefined);
		vi.spyOn(logger, 'success').mockImplementation(() => undefined);
		vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
		vi.spyOn(logger, 'error').mockImplementation(() => undefined);
		vi.spyOn(logger, 'debug').mockImplementation(() => undefined);
	});

	afterEach(async () => {
		await rm(dir, { recursive: true, force: true });
		vi.restoreAllMocks();
	});

	it('writes the formatted contents to stdout when --write is omitted', async () => {
		const file = join(dir, 'a.nsi');
		await writeFile(file, UNFORMATTED);

		const stdout = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
		await buildRoot().parseAsync(['format', file], { from: 'user' });

		expect(stdout).toHaveBeenCalled();
		const written = stdout.mock.calls.map((call) => call[0]).join('');
		expect(written).toBe(FORMATTED);

		const onDisk = await readFile(file, 'utf8');
		expect(onDisk).toBe(UNFORMATTED);
	});

	it('writes the formatted contents to disk with --write', async () => {
		const file = join(dir, 'a.nsi');
		await writeFile(file, UNFORMATTED);

		await buildRoot().parseAsync(['format', '--write', file], { from: 'user' });

		expect(await readFile(file, 'utf8')).toBe(FORMATTED);
	});

	it('skips writing when the file is already formatted (short-circuit via check)', async () => {
		const file = join(dir, 'a.nsi');
		await writeFile(file, FORMATTED);

		await buildRoot().parseAsync(['format', '--write', file], { from: 'user' });

		const messages = (logger.info as unknown as ReturnType<typeof vi.fn>).mock.calls.map((c: unknown[]) => c[0]);
		expect(messages.some((m) => typeof m === 'string' && m.includes('already formatted'))).toBe(true);
	});

	it('exits with code 2 when a file cannot be parsed', async () => {
		const file = join(dir, 'broken.nsi');
		await writeFile(file, UNPARSEABLE);

		const stdout = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);

		await buildRoot().parseAsync(['format', file], { from: 'user' });

		// Nothing reaches stdout for an unparseable file, so exiting 0 would look exactly
		// like formatting it to nothing.
		expect(stdout).not.toHaveBeenCalled();
		expect(process.exitCode).toBe(2);
	});

	it('exits with code 2 even when other files succeed', async () => {
		const good = join(dir, 'good.nsi');
		const bad = join(dir, 'broken.nsi');
		await writeFile(good, FORMATTED);
		await writeFile(bad, UNPARSEABLE);

		const stdout = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);

		await buildRoot().parseAsync(['format', good, bad], { from: 'user' });

		expect(stdout.mock.calls.map((call) => call[0]).join('')).toBe(FORMATTED);
		expect(process.exitCode).toBe(2);
	});

	it('reports a file it cannot write and formats the rest with --write', async () => {
		const readOnly = join(dir, 'a.nsi');
		const normal = join(dir, 'b.nsi');
		await writeFile(readOnly, UNFORMATTED);
		await writeFile(normal, UNFORMATTED);
		await chmod(readOnly, 0o444);

		await buildRoot().parseAsync(['format', '--write', readOnly, normal], { from: 'user' });

		expect(logger.error).toHaveBeenCalledTimes(1);
		const message = String(vi.mocked(logger.error).mock.calls[0]?.[0]);
		expect(message).toContain('a.nsi');
		// EACCES on Unix, EPERM on Windows
		expect(message).toMatch(/EACCES|EPERM/);
		expect(message).not.toContain('\n');

		expect(await readFile(readOnly, 'utf8')).toBe(UNFORMATTED);
		expect(await readFile(normal, 'utf8')).toBe(FORMATTED);
		expect(process.exitCode).toBe(2);
	});

	// Windows has no read permission that `chmod` could take away.
	it.skipIf(process.platform === 'win32').each([
		{ name: 'without --write', flags: [], printed: FORMATTED, onDisk: UNFORMATTED },
		{ name: 'with --write', flags: ['--write'], printed: '', onDisk: FORMATTED },
	])('reports a file it cannot read and formats the rest $name', async ({ flags, printed, onDisk }) => {
		const unreadable = join(dir, 'a.nsi');
		const normal = join(dir, 'b.nsi');
		await writeFile(unreadable, UNFORMATTED);
		await writeFile(normal, UNFORMATTED);
		await chmod(unreadable, 0o000);

		const stdout = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);

		await buildRoot().parseAsync(['format', ...flags, unreadable, normal], { from: 'user' });

		expect(logger.error).toHaveBeenCalledTimes(1);
		const message = String(vi.mocked(logger.error).mock.calls[0]?.[0]);
		expect(message).toMatch(/a\.nsi.*EACCES/);
		expect(message).not.toContain('\n');

		expect(stdout.mock.calls.map((call) => call[0]).join('')).toBe(printed);
		expect(await readFile(normal, 'utf8')).toBe(onDisk);
		expect(process.exitCode).toBe(2);
	});

	it.skipIf(process.platform === 'win32')(
		'reports a folder it cannot read and formats the rest with --write',
		async () => {
			const locked = join(dir, 'locked');
			const normal = join(dir, 'b.nsi');
			await mkdir(locked);
			await writeFile(normal, UNFORMATTED);
			await chmod(locked, 0o000);

			await buildRoot().parseAsync(['format', '--write', locked, normal], { from: 'user' });

			expect(logger.error).toHaveBeenCalledTimes(1);
			const message = String(vi.mocked(logger.error).mock.calls[0]?.[0]);
			expect(message).toMatch(/locked.*EACCES/);
			expect(message).not.toContain('\n');

			expect(await readFile(normal, 'utf8')).toBe(FORMATTED);
			expect(logger.info).toHaveBeenLastCalledWith(expect.stringContaining('Formatted 1 file, 1 failed.'));
			expect(process.exitCode).toBe(2);
		},
	);

	it('does not end in a success line when every file fails with --write', async () => {
		const file = join(dir, 'broken.nsi');
		await writeFile(file, UNPARSEABLE);

		await buildRoot().parseAsync(['format', '--write', file], { from: 'user' });

		expect(logger.success).not.toHaveBeenCalled();
		expect(logger.info).toHaveBeenCalledTimes(1);
		expect(logger.info).toHaveBeenCalledWith(
			expect.stringMatching(/^Completed in \d+ms\. Formatted 0 files, 1 failed\.$/),
		);
		expect(process.exitCode).toBe(2);
	});

	it('says that nothing was processed when every file is skipped with --write', async () => {
		const file = join(dir, 'readme.txt');
		await writeFile(file, 'hello');

		await buildRoot().parseAsync(['format', '--write', file], { from: 'user' });

		expect(logger.success).not.toHaveBeenCalled();
		expect(logger.info).toHaveBeenCalledTimes(1);
		expect(logger.info).toHaveBeenCalledWith(expect.stringMatching(/^Completed in \d+ms\. No files processed\.$/));
		expect(process.exitCode).toBeUndefined();
	});

	it.each([
		['already formatted', FORMATTED, '0 files'],
		['not formatted', UNFORMATTED, '1 file'],
	])('mentions the failure when one file is %s and another fails with --write', async (_, contents, formatted) => {
		const file = join(dir, 'a.nsi');
		const bad = join(dir, 'broken.nsi');
		await writeFile(file, contents);
		await writeFile(bad, UNPARSEABLE);

		await buildRoot().parseAsync(['format', '--write', file, bad], { from: 'user' });

		expect(logger.success).not.toHaveBeenCalled();
		expect(logger.info).toHaveBeenLastCalledWith(expect.stringContaining(`Formatted ${formatted}, 1 failed.`));
		expect(process.exitCode).toBe(2);
	});

	it.each([
		['one of two files', ['b.nsi'], '1 file'],
		['any file', [], '0 files'],
	])('counts only written files when it cannot write %s with --write', async (_, writable, formatted) => {
		const readOnly = join(dir, 'a.nsi');
		const files = [readOnly, ...writable.map((name) => join(dir, name))];
		await Promise.all(files.map((file) => writeFile(file, UNFORMATTED)));
		await chmod(readOnly, 0o444);

		await buildRoot().parseAsync(['format', '--write', ...files], { from: 'user' });

		expect(logger.success).not.toHaveBeenCalled();
		expect(logger.info).toHaveBeenLastCalledWith(expect.stringContaining(`Formatted ${formatted}, 1 failed.`));
		expect(process.exitCode).toBe(2);
	});

	it.each([
		['every file is formatted', [FORMATTED, FORMATTED], 'All 2 files already formatted.'],
		['some files are not formatted', [FORMATTED, UNFORMATTED], 'Formatted 1 of 2 files.'],
	])('ends in a success line when %s with --write', async (_, contents, summary) => {
		const files = contents.map((_, index) => join(dir, `${index}.nsi`));
		await Promise.all(files.map((file, index) => writeFile(file, contents[index] as string)));

		await buildRoot().parseAsync(['format', '--write', ...files], { from: 'user' });

		expect(logger.success).toHaveBeenCalledTimes(1);
		expect(logger.success).toHaveBeenCalledWith(expect.stringContaining(summary));
	});

	it('exits with code 2 when a pattern matches nothing', async () => {
		const exit = vi
			.spyOn(process, 'exit')
			.mockImplementation((() => undefined) as (code?: string | number | null) => never);

		await buildRoot().parseAsync(['format', join(dir, '*.nope')], { from: 'user' });

		expect(exit).toHaveBeenCalledWith(2);
	});

	it.each([
		{ args: ['--use-spaces', '--indent-size', '0'], option: '--indent-size' },
		{ args: ['--indent-size', 'abc'], option: '--indent-size' },
		{ args: ['--print-width', '-5'], option: '--print-width' },
		{ args: ['--use-spaces', '--indent-size', '4.5'], option: '--indent-size' },
		{ args: ['--indent-size', '4abc'], option: '--indent-size' },
		{ args: ['--print-width', '80abc'], option: '--print-width' },
		{ args: ['--print-width', '-0.5'], option: '--print-width' },
		{ args: ['--print-width', '1e3'], option: '--print-width' },
		{ args: ['--print-width='], option: '--print-width' },
	])('exits with code 1 and changes no file for $args', async ({ args, option }) => {
		const file = join(dir, 'a.nsi');
		await writeFile(file, UNFORMATTED);
		vi.spyOn(process, 'exit').mockImplementation((code) => {
			throw new Error(`exit ${code}`);
		});

		const run = buildRoot().parseAsync(['format', '--write', ...args, file], { from: 'user' });
		await expect(run).rejects.toThrow('exit 1');

		expect(logger.warn).not.toHaveBeenCalled();
		expect(logger.error).toHaveBeenCalledTimes(1);
		const message = String(vi.mocked(logger.error).mock.calls[0]?.[0]);
		expect(message).toContain(`"${option}"`);
		expect(message).not.toContain('\n');

		expect(await readFile(file, 'utf8')).toBe(UNFORMATTED);
	});

	it('does not wrap long lines with --print-width 0', async () => {
		const file = join(dir, 'a.nsi');
		const longLine = `File ${Array.from({ length: 20 }, (_, index) => `"file-${index}.txt"`).join(' ')}\n`;
		await writeFile(file, longLine);

		await buildRoot().parseAsync(['format', '--write', '--print-width', '0', file], { from: 'user' });
		expect(await readFile(file, 'utf8')).toBe(longLine);

		await buildRoot().parseAsync(['format', '--write', file], { from: 'user' });
		expect(await readFile(file, 'utf8')).toContain('\\\n');
	});

	it('only warns about --indent-size 0 without --use-spaces', async () => {
		const file = join(dir, 'a.nsi');
		await writeFile(file, UNFORMATTED);

		await buildRoot().parseAsync(['format', '--write', '--indent-size', '0', file], { from: 'user' });

		expect(logger.warn).toHaveBeenCalledTimes(1);
		expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining('indent-size'));
		expect(logger.error).not.toHaveBeenCalled();
		expect(await readFile(file, 'utf8')).toBe(FORMATTED);
	});
});

describe('format stdin', () => {
	beforeEach(() => {
		vi.spyOn(logger, 'start').mockImplementation(() => undefined);
		vi.spyOn(logger, 'info').mockImplementation(() => undefined);
		vi.spyOn(logger, 'success').mockImplementation(() => undefined);
		vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
		vi.spyOn(logger, 'error').mockImplementation(() => undefined);
		vi.spyOn(logger, 'debug').mockImplementation(() => undefined);
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('formats stdin content to stdout when no files are given', async () => {
		vi.spyOn(shared, 'hasStdin').mockReturnValue(true);
		vi.spyOn(shared, 'readStdin').mockResolvedValue(UNFORMATTED);
		const stdout = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);

		await buildRoot().parseAsync(['format'], { from: 'user' });

		const written = stdout.mock.calls.map((call) => call[0]).join('');
		expect(written).toBe(FORMATTED);
	});

	it('warns that --write is ignored with stdin and still prints to stdout', async () => {
		vi.spyOn(shared, 'hasStdin').mockReturnValue(true);
		vi.spyOn(shared, 'readStdin').mockResolvedValue(UNFORMATTED);
		const stdout = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);

		await buildRoot().parseAsync(['format', '--write'], { from: 'user' });

		expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining('--write'));
		const written = stdout.mock.calls.map((call) => call[0]).join('');
		expect(written).toBe(FORMATTED);
	});

	it('passes through already-formatted stdin unchanged', async () => {
		vi.spyOn(shared, 'hasStdin').mockReturnValue(true);
		vi.spyOn(shared, 'readStdin').mockResolvedValue(FORMATTED);
		const stdout = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);

		await buildRoot().parseAsync(['format'], { from: 'user' });

		const written = stdout.mock.calls.map((call) => call[0]).join('');
		expect(written).toBe(FORMATTED);
	});

	it('exits with code 2 when stdin cannot be parsed', async () => {
		vi.spyOn(shared, 'hasStdin').mockReturnValue(true);
		vi.spyOn(shared, 'readStdin').mockResolvedValue(UNPARSEABLE);
		const stdout = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);

		await buildRoot().parseAsync(['format'], { from: 'user' });

		expect(logger.error).toHaveBeenCalledTimes(1);
		expect(logger.error).toHaveBeenCalledWith(expect.stringMatching(/^Parse error at line 2/));
		expect(stdout).not.toHaveBeenCalled();
		expect(process.exitCode).toBe(2);
	});

	it('exits with code 1 for an invalid option value', async () => {
		vi.spyOn(shared, 'hasStdin').mockReturnValue(true);
		vi.spyOn(shared, 'readStdin').mockResolvedValue(UNFORMATTED);
		const stdout = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
		vi.spyOn(process, 'exit').mockImplementation((code) => {
			throw new Error(`exit ${code}`);
		});

		const run = buildRoot().parseAsync(['format', '--indent-size', 'abc'], { from: 'user' });
		await expect(run).rejects.toThrow('exit 1');

		expect(logger.error).toHaveBeenCalledTimes(1);
		expect(logger.error).toHaveBeenCalledWith(expect.stringContaining('"--indent-size"'));
		expect(stdout).not.toHaveBeenCalled();
	});
});
