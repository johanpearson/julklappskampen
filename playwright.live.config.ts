import { defineConfig, devices } from '@playwright/test';

/** Provspelar den publicerade sidan mot de riktiga publika servrarna. Alltid i provläge. */
export default defineConfig({
  testDir: 'tests/live',
  timeout: 100_000,
  workers: 1,
  retries: 1,
  reporter: 'list',
  use: { ...devices['Pixel 7'], baseURL: 'https://johanpearson.github.io/julklappskampen/' },
});
