import { defineConfig } from 'tsup';

export default defineConfig({
  // `public` is a second entry on purpose. The barrel re-exports @forjio/sdk,
  // which is ESM-only — a CJS consumer that require()s the barrel dies on it,
  // even though PublicClient itself has zero dependencies. Bundling public.ts
  // separately gives the public API a dependency-free import in both formats.
  entry: ['src/index.ts', 'src/public.ts'],
  format: ['esm', 'cjs'],
  dts: true,
  sourcemap: true,
  clean: true,
  target: 'node20',
  platform: 'node',
});
