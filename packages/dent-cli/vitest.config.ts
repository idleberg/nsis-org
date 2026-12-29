import { defineConfig } from 'vitest/config';

export default defineConfig({
	test: {
		include: ['e2e/**/*.test.ts', 'src/**/*.test.ts'],
		setupFiles: ['./src/test-setup.ts'],
		silent: 'passed-only',
	},
});
