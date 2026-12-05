const outputDir = process.env.PLAYWRIGHT_OUTPUT_DIR;
const reportDir = process.env.PLAYWRIGHT_HTML_OUTPUT_DIR;
const baseURL = 'http://127.0.0.1:' + (process.env.FAUNA_TEST_PORT || '4173');

module.exports = {
  testDir: './tests/e2e',
  timeout: 90_000,
  globalSetup: './tests/serve.cjs',
  ...(outputDir && { outputDir }),
  reporter: [
    ['list'],
    ['html', { open: 'never', ...(reportDir && { outputFolder: reportDir }) }],
  ],
  use: {
    baseURL,
    channel: process.env.PLAYWRIGHT_CHANNEL,
    viewport: { width: 1440, height: 1024 },
    reducedMotion: 'reduce',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
};
