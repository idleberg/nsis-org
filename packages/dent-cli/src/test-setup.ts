import { afterEach } from 'vitest';
import { logger } from './log.ts';

// silence consola during tests; spies on logger.* still record calls,
// but the reporter (which writes to stdout) is gated by `level`
logger.level = -999;

// The commands report failures through `process.exitCode`, which would become the exit code of the test run.
afterEach(() => {
	process.exitCode = undefined;
});
