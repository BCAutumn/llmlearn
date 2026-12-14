import { defineConfig, devices } from '@playwright/test';

/**
 * 端到端测试：在真实浏览器里走读者会走的路径。
 * 测试前先构建两份站点：根路径一份，子路径 /llmlearn/ 一份（模拟 GitHub Pages 这类部署）。
 */
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: process.env['CI'] !== undefined,
  reporter: 'list',
  use: { trace: 'retain-on-failure' },
  webServer: {
    command: 'pnpm build:e2e && node tests/e2e/support/static-server.mjs',
    url: 'http://localhost:4400/',
    reuseExistingServer: process.env['CI'] === undefined,
    timeout: 240_000,
  },
  projects: [
    {
      name: 'desktop',
      testIgnore: /base-path\.spec/,
      use: { ...devices['Desktop Chrome'], baseURL: 'http://localhost:4400' },
    },
    {
      name: 'base-path',
      testMatch: /base-path\.spec/,
      use: { ...devices['Desktop Chrome'], baseURL: 'http://localhost:4401' },
    },
  ],
});
