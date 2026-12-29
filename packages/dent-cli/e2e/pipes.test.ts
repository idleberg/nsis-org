import { type ChildProcess, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, open, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const main = fileURLToPath(new URL('../src/main.ts', import.meta.url));

// A pipe holds a few hundred kilobytes at most. The long lines give every command more output than
// that, while the diff stays quick to compute.
const LINES = Array.from({ length: 500 }, (_, index) => `  DetailPrint "${index} ${'x'.repeat(1000)}"`);
const LARGE = ['Section "demo"', ...LINES, 'SectionEnd', ''].join('\n');
// The string is never closed, so this cannot be parsed.
const UNPARSEABLE = 'Section "demo"\n\tDetailPrint "x\nSectionEnd\n';

let dir: string;

beforeEach(async () => {
	dir = await mkdtemp(join(tmpdir(), 'dent-pipes-'));
	await writeFile(join(dir, 'large.nsi'), LARGE);
	await writeFile(join(dir, 'broken.nsi'), UNPARSEABLE);
});

afterEach(async () => {
	await rm(dir, { recursive: true, force: true });
});

/**
 * Runs the CLI in a process of its own, with the large script as standard input.
 */
async function run(args: string[], stdout: number | 'pipe', onStart?: (child: ChildProcess) => void) {
	const stdin = await open(join(dir, 'large.nsi'));
	const child = spawn(process.execPath, [main, ...args], { cwd: dir, stdio: [stdin.fd, stdout, 'pipe'] });
	onStart?.(child);

	const [code] = await once(child, 'close');
	await stdin.close();

	return code;
}

/**
 * Durations differ from run to run, so they don't count.
 */
function lengthOf(output: string): number {
	return output.replaceAll(/\d+ms/g, '').length;
}

async function runToFile(args: string[]) {
	const path = join(dir, 'output.txt');
	const file = await open(path, 'w');
	const code = await run(args, file.fd);
	await file.close();

	return { code, length: lengthOf(await readFile(path, 'utf8')) };
}

async function runToSlowPipe(args: string[]) {
	let output = '';

	const code = await run(args, 'pipe', ({ stdout }) => {
		stdout?.setEncoding('utf8').on('data', (chunk) => {
			output += chunk;
		});

		// Leaves the pipe full for a while, so that the CLI is done before its output has been read.
		stdout?.once('data', () => {
			stdout.pause();
			setTimeout(() => stdout.resume(), 300);
		});
	});

	return { code, length: lengthOf(output) };
}

async function runToClosedPipe(args: string[]) {
	let errors = '';

	const code = await run(args, 'pipe', ({ stdout, stderr }) => {
		stdout?.once('data', () => stdout.destroy());
		stderr?.setEncoding('utf8').on('data', (chunk) => {
			errors += chunk;
		});
	});

	return { code, errors };
}

describe.each([
	{ name: 'a diff', args: ['check', '--diff', 'large.nsi'], code: 1 },
	{ name: 'a diff from stdin', args: ['check', '--diff'], code: 1 },
	{ name: 'a script when another one fails', args: ['format', 'large.nsi', 'broken.nsi'], code: 2 },
])('printing $name', ({ args, code }) => {
	it('writes everything to a slow pipe', async () => {
		const [file, pipe] = await Promise.all([runToFile(args), runToSlowPipe(args)]);

		expect(file.code).toBe(code);
		expect(file.length).toBeGreaterThan(500_000);
		expect(pipe).toEqual(file);
	});

	it('keeps its exit code when the reader stops early', async () => {
		const pipe = await runToClosedPipe(args);

		expect(pipe.errors).not.toContain('EPIPE');
		expect(pipe.code).toBe(code);
	});
});

it('keeps its exit code when the reader of both output and errors stops early', async () => {
	const files = ['a.nsi', 'b.nsi', 'c.nsi'];
	await Promise.all(files.map((file) => writeFile(join(dir, file), LARGE)));

	// Like `2>&1 | head`: the messages about the later files have no reader anymore.
	const code = await run(['check', '--diff', ...files, 'broken.nsi'], 'pipe', ({ stdout, stderr }) => {
		stdout?.once('data', () => {
			stdout.destroy();
			stderr?.destroy();
		});
	});

	expect(code).toBe(2);
});
