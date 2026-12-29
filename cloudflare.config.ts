import { defineConfig, defineWorker } from 'cf/config';

export default defineConfig({
  worker: defineWorker({
    name: 'rift-table',
    entrypoint: './worker/index.ts',
    compatibilityDate: '2026-12-28',
    assets: {
      notFoundHandling: 'single-page-application',
      runWorkerFirst: ['/api/*'],
    },
  }),
});


