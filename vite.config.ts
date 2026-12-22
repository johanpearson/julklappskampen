import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: '/julklappskampen/',
  build: { target: ['es2020', 'safari14'], assetsInlineLimit: 0 },
  test: { include: ['tests/unit/**/*.test.ts'] },
});
