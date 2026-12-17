import {defineConfig} from 'cypress';

export default defineConfig({
  e2e: {
    baseUrl: 'http://localhost:3000',
    specPattern: 'cypress/e2e/**/*.cy.ts',
    supportFile: false,
    // Next.js compiles pages on first visit in dev mode.
    defaultCommandTimeout: 10000,
    video: false,
  },
});
