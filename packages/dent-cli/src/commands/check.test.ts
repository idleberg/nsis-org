import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Command } from 'commander';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { logger } from '../log.ts';
import { checkCommand } from './check.ts';
import * as shared from './shared.ts';

// Built from a char code so the escape sequence stays out of the regex literal.
const ANSI = new RegExp(`${String.fromCharCode(27)}\\[\\d+m`, 'g');

function diffOutput(): string {
	const [first] = vi.mocked(logger.log).mock.calls[0] as [string];

	return first.replace(ANSI, '');
}

const UNFORMATTED = 'Section "demo"\n  DetailPrint "x"\nSectionEnd\n';
const FORMATTED = 'Section "demo"\n\tDetailPrint "x"\nSectionEnd\n';
// The string is never closed, so this cannot be parsed.
const UNPARSEABLE = 'Section "demo"\n\tDetailPrint "x\nSectionEnd\n';

function buildRoot() {
	// The scripts above have LF line endings, while the default of `--eol` depends on the platform.
	const cmd = checkCommand().setOptionValue('eol', 'lf');

	return new Command('dent').exitOverride().option('-D, --debug', '', false).addCommand(cmd);
}

describe('checkCommand shape', () => {
	it('is named "check" with the expected description', () => {
		const cmd = checkCommand();
		expect(cmd.name()).toBe('check');
		expect(cmd.description().toLowerCase()).toContain('check');
	});

	it('exposes formatting options plus --write', () => {
		const longs = checkCommand().options.map((opt) => opt.long);
		expect(longs).toEqual(expect.arrayContaining(['--eol', '--indent-size', '--use-spaces', '--no-trim', '--write']));
	});

	it('exposes the --diff option', () => {
		const longs = checkCommand().options.map((opt) => opt.long);
		expect(longs).toContain('--diff');
	});
});

describe('check action', () => {
	let dir: string;

	beforeEach(async () => {
		dir = await mkdtemp(join(tmpdir(), 'dent-check-'));
		vi.spyOn(logger, 'start').mockImplementation(() => undefined);
		vi.spyOn(logger, 'info').mockImplementation(() => undefined);
		vi.spyOn(logger, 'success').mockImplementation(() => undefined);
		vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
		vi.spyOn(logger, 'error').mockImplementation(() => undefined);
		vi.spyOn(logger, 'debug').mockImplementation(() => undefined);
		vi.spyOn(logger, 'log').mockImplementation(() => undefined);
	});

	afterEach(async () => {
		await rm(dir, { recursive: true, force: true });
		vi.restoreAllMocks();
	});

	it('exits 0 for an already-formatted file', async () => {
		const file = join(dir, 'clean.nsi');
		await writeFile(file, FORMATTED);

		await buildRoot().parseAsync(['check', file], { from: 'user' });

		expect(process.exitCode).toBeUndefined();
	});

	it('exits 1 on drift without --write', async () => {
		const file = join(dir, 'dirty.nsi');
		await writeFile(file, UNFORMATTED);

		await buildRoot().parseAsync(['check', file], { from: 'user' });

		expect(process.exitCode).toBe(1);
		expect(await readFile(file, 'utf8')).toBe(UNFORMATTED);
	});

	it('writes fixes and still exits 1 on drift with --write', async () => {
		const file = join(dir, 'dirty.nsi');
		await writeFile(file, UNFORMATTED);

		await buildRoot().parseAsync(['check', '--write', file], { from: 'user' });

		expect(process.exitCode).toBe(1);
		expect(await readFile(file, 'utf8')).toBe(FORMATTED);
	});

	it('exits 2 when a file cannot be parsed', async () => {
		const file = join(dir, 'broken.nsi');
		await writeFile(file, UNPARSEABLE);

		await buildRoot().parseAsync(['check', file], { from: 'user' });

		expect(process.exitCode).toBe(2);
	});

	it('reports an error over formatting issues', async () => {
		const dirty = join(dir, 'dirty.nsi');
		const bad = join(dir, 'broken.nsi');
		await writeFile(dirty, UNFORMATTED);
		await writeFile(bad, UNPARSEABLE);

		await buildRoot().parseAsync(['check', dirty, bad], { from: 'user' });

		// The unparseable file was never checked at all, so it outranks "has issues".
		expect(process.exitCode).toBe(2);
	});

	it('reports a file it cannot write and fixes the rest with --write', async () => {
		const readOnly = join(dir, 'a.nsi');
		const normal = join(dir, 'b.nsi');
		await writeFile(readOnly, UNFORMATTED);
		await writeFile(normal, UNFORMATTED);
		await chmod(readOnly, 0o444);

		await buildRoot().parseAsync(['check', '--write', readOnly, normal], { from: 'user' });

		expect(logger.error).toHaveBeenCalledTimes(1);
		const message = String(vi.mocked(logger.error).mock.calls[0]?.[0]);
		expect(message).toContain('a.nsi');
		// EACCES on Unix, EPERM on Windows
		expect(message).toMatch(/EACCES|EPERM/);
		expect(message).not.toContain('\n');

		expect(await readFile(readOnly, 'utf8')).toBe(UNFORMATTED);
		expect(await readFile(normal, 'utf8')).toBe(FORMATTED);
		// Both files have formatting issues, but the failed write outranks them.
		expect(process.exitCode).toBe(2);
	});

	// Windows has no read permission that `chmod` could take away.
	it.skipIf(process.platform === 'win32')('reports a file it cannot read and checks the rest', async () => {
		const unreadable = join(dir, 'a.nsi');
		const normal = join(dir, 'b.nsi');
		await writeFile(unreadable, UNFORMATTED);
		await writeFile(normal, UNFORMATTED);
		await chmod(unreadable, 0o000);

		await buildRoot().parseAsync(['check', unreadable, normal], { from: 'user' });

		expect(logger.error).toHaveBeenCalledTimes(1);
		const message = String(vi.mocked(logger.error).mock.calls[0]?.[0]);
		expect(message).toContain('a.nsi');
		expect(message).toContain('EACCES');
		expect(message).not.toContain('\n');

		expect(logger.warn).toHaveBeenCalledTimes(1);
		expect(logger.warn).toHaveBeenCalledWith(expect.stringMatching(/b\.nsi.* has issues/));
		// The other file has formatting issues, but the failed read outranks them.
		expect(process.exitCode).toBe(2);
	});

	it.skipIf(process.platform === 'win32')('reports a file in a folder it cannot enter', async () => {
		const locked = join(dir, 'locked');
		await mkdir(locked);
		await writeFile(join(locked, 'a.nsi'), FORMATTED);
		// The folder can be listed, but nothing in it can be opened.
		await chmod(locked, 0o444);

		await buildRoot().parseAsync(['check', locked], { from: 'user' });
		await chmod(locked, 0o755);

		expect(logger.error).toHaveBeenCalledTimes(1);
		expect(logger.error).toHaveBeenCalledWith(expect.stringMatching(/a\.nsi.*EACCES/));
		expect(process.exitCode).toBe(2);
	});

	it.skipIf(process.platform === 'win32')('reports a folder it cannot read and checks the rest', async () => {
		const locked = join(dir, 'locked');
		const normal = join(dir, 'b.nsi');
		await mkdir(locked);
		await writeFile(normal, UNFORMATTED);
		await chmod(locked, 0o000);

		await buildRoot().parseAsync(['check', locked, normal], { from: 'user' });

		expect(logger.error).toHaveBeenCalledTimes(1);
		const message = String(vi.mocked(logger.error).mock.calls[0]?.[0]);
		expect(message).toMatch(/locked.*EACCES/);
		expect(message).not.toContain('\n');

		expect(logger.warn).toHaveBeenCalledTimes(1);
		expect(logger.warn).toHaveBeenCalledWith(expect.stringMatching(/b\.nsi.* has issues/));
		expect(logger.info).toHaveBeenLastCalledWith(
			expect.stringContaining('Found formatting issues in 1 file, 1 failed.'),
		);
		expect(process.exitCode).toBe(2);
	});

	it.skipIf(process.platform === 'win32').each([
		['a folder', ''],
		['a file in a folder', 'a.nsi'],
		['a pattern in a folder', '*.nsi'],
	])('gives the reason when the only input is %s it cannot read', async (_, name) => {
		const locked = join(dir, 'locked');
		await mkdir(locked);
		await writeFile(join(locked, 'a.nsi'), FORMATTED);
		await chmod(locked, 0o000);

		await buildRoot().parseAsync(['check', join(locked, name)], { from: 'user' });
		await chmod(locked, 0o755);

		expect(logger.error).toHaveBeenCalledTimes(1);
		const message = String(vi.mocked(logger.error).mock.calls[0]?.[0]);
		expect(message).toContain(join(locked, name));
		expect(message).toContain('EACCES');
		expect(message).not.toContain('\n');

		expect(logger.info).toHaveBeenLastCalledWith(
			expect.stringContaining('Found formatting issues in 0 files, 1 failed.'),
		);
		expect(process.exitCode).toBe(2);
	});

	it.each([
		['its parent folder', ''],
		['a pattern', '*.nsi'],
	])('reports a folder named like a script, picked up by %s', async (_, pattern) => {
		await mkdir(join(dir, 'a.nsi'));
		await writeFile(join(dir, 'b.nsi'), UNFORMATTED);

		await buildRoot().parseAsync(['check', join(dir, pattern)], { from: 'user' });

		expect(logger.error).toHaveBeenCalledTimes(1);
		const message = String(vi.mocked(logger.error).mock.calls[0]?.[0]);
		expect(message).toMatch(/a\.nsi.*EISDIR/);
		expect(message).not.toContain('\n');

		expect(logger.warn).toHaveBeenCalledTimes(1);
		expect(logger.warn).toHaveBeenCalledWith(expect.stringMatching(/b\.nsi.* has issues/));
		expect(process.exitCode).toBe(2);
	});

	it('does not end in a success line when every file fails', async () => {
		const file = join(dir, 'broken.nsi');
		await writeFile(file, UNPARSEABLE);

		await buildRoot().parseAsync(['check', file], { from: 'user' });

		expect(logger.success).not.toHaveBeenCalled();
		expect(logger.info).toHaveBeenCalledTimes(1);
		expect(logger.info).toHaveBeenCalledWith(
			expect.stringMatching(/^Completed in \d+ms\. Found formatting issues in 0 files, 1 failed\.$/),
		);
		expect(process.exitCode).toBe(2);
	});

	it('says that nothing was processed when every file is skipped', async () => {
		const file = join(dir, 'readme.txt');
		await writeFile(file, 'hello');

		await buildRoot().parseAsync(['check', file], { from: 'user' });

		expect(logger.success).not.toHaveBeenCalled();
		expect(logger.info).toHaveBeenCalledTimes(1);
		expect(logger.info).toHaveBeenCalledWith(expect.stringMatching(/^Completed in \d+ms\. No files processed\.$/));
		expect(process.exitCode).toBeUndefined();
	});

	it.each([
		['already formatted', FORMATTED, '0 files'],
		['not formatted', UNFORMATTED, '1 file'],
	])('mentions the failure when one file is %s and another fails', async (_, contents, issues) => {
		const file = join(dir, 'a.nsi');
		const bad = join(dir, 'broken.nsi');
		await writeFile(file, contents);
		await writeFile(bad, UNPARSEABLE);

		await buildRoot().parseAsync(['check', file, bad], { from: 'user' });

		expect(logger.success).not.toHaveBeenCalled();
		expect(logger.info).toHaveBeenLastCalledWith(
			expect.stringContaining(`Found formatting issues in ${issues}, 1 failed.`),
		);
		expect(process.exitCode).toBe(2);
	});

	it('counts a file with issues that it cannot write with --write', async () => {
		const file = join(dir, 'a.nsi');
		await writeFile(file, UNFORMATTED);
		await chmod(file, 0o444);

		await buildRoot().parseAsync(['check', '--write', file], { from: 'user' });

		expect(logger.success).not.toHaveBeenCalled();
		expect(logger.info).toHaveBeenLastCalledWith(
			expect.stringContaining('Found formatting issues in 1 file, 1 failed.'),
		);
		expect(process.exitCode).toBe(2);
	});

	it.each([
		['every file is formatted', [FORMATTED, FORMATTED], 'All 2 files formatted correctly.'],
		['some files have issues', [FORMATTED, UNFORMATTED], 'Found formatting issues in 1 of 2 files.'],
	])('ends in a success line when %s', async (_, contents, summary) => {
		const files = contents.map((_, index) => join(dir, `${index}.nsi`));
		await Promise.all(files.map((file, index) => writeFile(file, contents[index] as string)));

		await buildRoot().parseAsync(['check', ...files], { from: 'user' });

		expect(logger.success).toHaveBeenCalledTimes(1);
		expect(logger.success).toHaveBeenCalledWith(expect.stringContaining(summary));
	});

	it('prints a unified diff with --diff', async () => {
		const file = join(dir, 'dirty.nsi');
		await writeFile(file, UNFORMATTED);

		await buildRoot().parseAsync(['check', '--diff', file], { from: 'user' });

		expect(logger.log).toHaveBeenCalledTimes(1);
		const output = diffOutput();
		expect(output).toContain('--- a/');
		expect(output).toContain('+++ b/');
		expect(output).toContain('@@ -1,3 +1,3 @@');
		expect(output).toContain('-  DetailPrint "x"');
		expect(output).toContain('+\tDetailPrint "x"');
	});

	it('prints no diff for an already-formatted file', async () => {
		const file = join(dir, 'clean.nsi');
		await writeFile(file, FORMATTED);

		await buildRoot().parseAsync(['check', '--diff', file], { from: 'user' });

		expect(logger.log).not.toHaveBeenCalled();
	});

	it('still writes fixes when --diff is combined with --write', async () => {
		const file = join(dir, 'dirty.nsi');
		await writeFile(file, UNFORMATTED);

		await buildRoot().parseAsync(['check', '--diff', '--write', file], { from: 'user' });

		expect(logger.log).toHaveBeenCalledTimes(1);
		expect(await readFile(file, 'utf8')).toBe(FORMATTED);
		expect(process.exitCode).toBe(1);
	});

	it('suppresses the diff with --silent', async () => {
		const file = join(dir, 'dirty.nsi');
		await writeFile(file, UNFORMATTED);

		await buildRoot().parseAsync(['check', '--diff', '--silent', file], { from: 'user' });

		expect(logger.log).not.toHaveBeenCalled();
	});

	it('exits 2 when a named file does not exist, even when others pass', async () => {
		const file = join(dir, 'clean.nsi');
		const typo = join(dir, 'typo.nsi');
		await writeFile(file, FORMATTED);

		await buildRoot().parseAsync(['check', file, typo], { from: 'user' });

		expect(logger.error).toHaveBeenCalledWith(expect.stringContaining('typo.nsi'));
		expect(process.exitCode).toBe(2);
	});

	it('exits 2 when a pattern matches nothing, even when others pass', async () => {
		const file = join(dir, 'clean.nsi');
		await writeFile(file, FORMATTED);

		await buildRoot().parseAsync(['check', file, join(dir, '*.nsh')], { from: 'user' });

		expect(logger.error).toHaveBeenCalledWith(expect.stringContaining('*.nsh'));
		expect(process.exitCode).toBe(2);
	});

	it('checks a file with brackets in its name', async () => {
		const file = join(dir, 'My [App].nsi');
		await writeFile(file, UNFORMATTED);

		await buildRoot().parseAsync(['check', file], { from: 'user' });

		expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining('has issues'));
		expect(process.exitCode).toBe(1);
	});

	it('checks a folder with brackets in its name', async () => {
		const folder = join(dir, 'My [App]');
		await mkdir(folder);
		await writeFile(join(folder, 'x.nsi'), UNFORMATTED);

		await buildRoot().parseAsync(['check', folder], { from: 'user' });

		expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining('has issues'));
		expect(process.exitCode).toBe(1);
	});

	it('exits 2 when no input files match', async () => {
		const exit = vi
			.spyOn(process, 'exit')
			.mockImplementation((() => undefined) as (code?: string | number | null) => never);

		await buildRoot().parseAsync(['check', join(dir, '*.nope')], { from: 'user' });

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
	])('exits 1 and changes no file for $args', async ({ args, option }) => {
		const file = join(dir, 'dirty.nsi');
		await writeFile(file, UNFORMATTED);
		vi.spyOn(process, 'exit').mockImplementation((code) => {
			throw new Error(`exit ${code}`);
		});

		const run = buildRoot().parseAsync(['check', '--write', ...args, file], { from: 'user' });
		await expect(run).rejects.toThrow('exit 1');

		expect(logger.warn).not.toHaveBeenCalled();
		expect(logger.error).toHaveBeenCalledTimes(1);
		const message = String(vi.mocked(logger.error).mock.calls[0]?.[0]);
		expect(message).toContain(`"${option}"`);
		expect(message).not.toContain('\n');

		expect(await readFile(file, 'utf8')).toBe(UNFORMATTED);
	});
});

describe('check stdin', () => {
	beforeEach(() => {
		vi.spyOn(logger, 'start').mockImplementation(() => undefined);
		vi.spyOn(logger, 'info').mockImplementation(() => undefined);
		vi.spyOn(logger, 'success').mockImplementation(() => undefined);
		vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
		vi.spyOn(logger, 'error').mockImplementation(() => undefined);
		vi.spyOn(logger, 'debug').mockImplementation(() => undefined);
		vi.spyOn(logger, 'log').mockImplementation(() => undefined);
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('exits 0 and logs "already formatted" for clean stdin', async () => {
		vi.spyOn(shared, 'hasStdin').mockReturnValue(true);
		vi.spyOn(shared, 'readStdin').mockResolvedValue(FORMATTED);

		await buildRoot().parseAsync(['check'], { from: 'user' });

		expect(process.exitCode).toBeUndefined();
		expect(logger.start).toHaveBeenCalledWith('Checking standard input...');
		expect(logger.info).toHaveBeenCalledWith(expect.stringContaining('already formatted'));
		expect(logger.success).toHaveBeenCalledWith(expect.stringContaining('Completed in'));
	});

	it('exits 1 and logs "has issues" on drift from stdin', async () => {
		vi.spyOn(shared, 'hasStdin').mockReturnValue(true);
		vi.spyOn(shared, 'readStdin').mockResolvedValue(UNFORMATTED);

		await buildRoot().parseAsync(['check'], { from: 'user' });

		expect(process.exitCode).toBe(1);
		expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining('has issues'));
		expect(logger.success).toHaveBeenCalledWith(expect.stringContaining('Completed in'));
	});

	it('prints a headerless diff from stdin with --diff', async () => {
		vi.spyOn(shared, 'hasStdin').mockReturnValue(true);
		vi.spyOn(shared, 'readStdin').mockResolvedValue(UNFORMATTED);

		await buildRoot().parseAsync(['check', '--diff'], { from: 'user' });

		expect(logger.log).toHaveBeenCalledTimes(1);
		const output = diffOutput();
		expect(output).not.toContain('--- a/');
		expect(output).not.toContain('+++ b/');
		expect(output).toContain('@@ -1,3 +1,3 @@');
		expect(output).toContain('-  DetailPrint "x"');
		expect(output).toContain('+\tDetailPrint "x"');
	});

	it('suppresses the stdin diff with --silent', async () => {
		vi.spyOn(shared, 'hasStdin').mockReturnValue(true);
		vi.spyOn(shared, 'readStdin').mockResolvedValue(UNFORMATTED);

		await buildRoot().parseAsync(['check', '--diff', '--silent'], { from: 'user' });

		expect(logger.log).not.toHaveBeenCalled();
	});

	it('warns that --write is ignored with stdin', async () => {
		vi.spyOn(shared, 'hasStdin').mockReturnValue(true);
		vi.spyOn(shared, 'readStdin').mockResolvedValue(FORMATTED);

		await buildRoot().parseAsync(['check', '--write'], { from: 'user' });

		expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining('--write'));
	});

	it('exits 2 when stdin cannot be parsed', async () => {
		vi.spyOn(shared, 'hasStdin').mockReturnValue(true);
		vi.spyOn(shared, 'readStdin').mockResolvedValue(UNPARSEABLE);

		await buildRoot().parseAsync(['check'], { from: 'user' });

		expect(logger.error).toHaveBeenCalledTimes(1);
		expect(logger.error).toHaveBeenCalledWith(expect.stringMatching(/^Parse error at line 2/));
		expect(logger.warn).not.toHaveBeenCalled();
		expect(logger.success).not.toHaveBeenCalled();
		expect(process.exitCode).toBe(2);
	});

	it('exits 1 for an invalid option value', async () => {
		vi.spyOn(shared, 'hasStdin').mockReturnValue(true);
		vi.spyOn(shared, 'readStdin').mockResolvedValue(UNFORMATTED);
		vi.spyOn(process, 'exit').mockImplementation((code) => {
			throw new Error(`exit ${code}`);
		});

		const run = buildRoot().parseAsync(['check', '--print-width', '-5'], { from: 'user' });
		await expect(run).rejects.toThrow('exit 1');

		expect(logger.error).toHaveBeenCalledTimes(1);
		expect(logger.error).toHaveBeenCalledWith(expect.stringContaining('"--print-width"'));
		expect(logger.start).not.toHaveBeenCalled();
	});
});
