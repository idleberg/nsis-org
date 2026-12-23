import { defineConfig } from 'tsdown';

export default defineConfig((options) => {
	const isProduction = options.watch !== true;

	return {
		target: 'node22',
		clean: isProduction,
		dts: isProduction,
		entry: ['src/integration.ts'],
		format: 'esm',
		minify: isProduction,
	};
});
