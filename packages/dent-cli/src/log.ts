import { stripVTControlCharacters } from 'node:util';
import { createConsola } from 'consola';

/**
 * Returns `stream` as is when it may carry color codes, otherwise a stream that strips them.
 *
 * Consola and kleur pick colors from stdout alone, so `dent check x.nsi 2> log.txt` run from a
 * terminal would write escape codes into the log. Wrapping stderr lets it decide for itself:
 * colors only in a terminal, never with `NO_COLOR`, always with `FORCE_COLOR` (unless it is `0`).
 * Stdout needs no wrapper, since its colors already follow it.
 * @internal
 */
export function colorAware(stream: NodeJS.WriteStream, env: NodeJS.ProcessEnv = process.env): NodeJS.WriteStream {
	const forced = 'FORCE_COLOR' in env && env.FORCE_COLOR !== '0';
	const useColor = !('NO_COLOR' in env) && (forced || stream.isTTY === true);

	if (useColor) {
		return stream;
	}

	// Inherits everything else, e.g. `columns`, which consola reads for its layout.
	return Object.assign(Object.create(stream), {
		write: (data: string) => stream.write(stripVTControlCharacters(data)),
	});
}

/**
 * Styles logging messages with colored prefixes.
 * @internal
 */
export const logger = createConsola({
	level: 4,
	stderr: colorAware(process.stderr),
});
