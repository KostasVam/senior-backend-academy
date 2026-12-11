/**
 * Part 6.1: tests against a local Supabase stack (`npx supabase start`). Never run against a
 * production project: the setup refuses any URL that is not on localhost.
 */
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    environment: 'node',
    include: ['tests/cloud/**/*.test.ts'],
    globalSetup: ['./tests/cloud/globalSetup.ts'],
    testTimeout: 30_000,
    fileParallelism: false,
  },
})
