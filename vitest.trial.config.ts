import { defineConfig } from 'vitest/config';
export default defineConfig({ assetsInclude: ['**/*.glb'], test: { environment: 'node', include: ['packages/client/src/trial-flow.test.ts'] } });
