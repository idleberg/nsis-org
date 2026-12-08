import { describe, expect, it, vi } from 'vitest';
import { colorAware } from './log.ts';

const COLORED = '\x1b[34mfile.nsi\x1b[39m';

function fakeStream(isTTY: boolean) {
	return { isTTY, write: vi.fn(() => true) } as unknown as NodeJS.WriteStream & { write: ReturnType<typeof vi.fn> };
}

describe('colorAware', () => {
	it('strips color codes when the stream is not a terminal', () => {
		const stream = fakeStream(false);

		colorAware(stream, {}).write(COLORED);

		expect(stream.write).toHaveBeenCalledWith('file.nsi');
	});

	it('keeps color codes in a terminal', () => {
		const stream = fakeStream(true);

		colorAware(stream, {}).write(COLORED);

		expect(stream.write).toHaveBeenCalledWith(COLORED);
	});

	it('strips color codes in a terminal when NO_COLOR is set', () => {
		const stream = fakeStream(true);

		colorAware(stream, { NO_COLOR: '1' }).write(COLORED);

		expect(stream.write).toHaveBeenCalledWith('file.nsi');
	});

	it('keeps color codes outside a terminal when FORCE_COLOR is set', () => {
		const stream = fakeStream(false);

		colorAware(stream, { FORCE_COLOR: '1' }).write(COLORED);

		expect(stream.write).toHaveBeenCalledWith(COLORED);
	});

	it('strips color codes outside a terminal when FORCE_COLOR is 0', () => {
		const stream = fakeStream(false);

		colorAware(stream, { FORCE_COLOR: '0' }).write(COLORED);

		expect(stream.write).toHaveBeenCalledWith('file.nsi');
	});
});
