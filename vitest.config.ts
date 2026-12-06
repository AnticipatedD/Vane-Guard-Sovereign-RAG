import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    // Isolate environment variables to prevent live network calls during tests
    env: {
      NODE_ENV: 'test',
      CI: 'true',
      ERROR_TRACKING_DSN: 'https://offline-dsn.local/12345',
      CLOUDFLARE_API_TOKEN: 'mock-cf-api-token',
      CLOUDFLARE_ACCOUNT_ID: 'mock-cf-account-id',
      CF_AIG_TOKEN: 'mock-cf-aig-token',
    },
    // Pattern targeting for unit and edge worker test files
    include: ['src/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}', 'worker/**/*.{test,spec}.{js,ts}'],
    exclude: ['node_modules', 'dist', '.astro', '.cloudflare'],

    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html', 'lcov'],
      reportsDirectory: './coverage',
      // Include source code explicitly so un-imported modules are measured (Item 03)
      include: ['src/**/*.{js,ts,jsx,tsx}', 'worker/**/*.{js,ts}'],
      exclude: [
        'src/**/*.{test,spec}.{js,ts,jsx,tsx}',
        'worker/**/*.{test,spec}.{js,ts}',
        'src/env.d.ts',
        '**/*.d.ts',
      ],
      // Strictly enforce 70% coverage gates across aggregate metrics (Item 03)
      thresholds: {
        statements: 70,
        branches: 70,
        functions: 70,
        lines: 70,
        // Enforce per-file minimum baseline to stop strong modules from masking weak ones
        perFile: true,
      },
    },
  },
});
