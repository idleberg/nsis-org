#!/usr/bin/env node

import { handleCLI } from './cli.ts';

// The reader may stop early, e.g. `dent check --diff script.nsi | head`. That is not an error, and the
// exit code still tells how the run went.
for (const stream of [process.stdout, process.stderr]) {
	stream.on('error', (error: NodeJS.ErrnoException) => {
		if (error.code !== 'EPIPE') throw error;
	});
}

await handleCLI();
