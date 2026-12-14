import { defineConfig } from 'vitest/config';

// 单元与集成测试只覆盖纯逻辑和内容完整性；页面行为由 tests/e2e 里的 Playwright 测试覆盖。
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts', 'tests/content/**/*.test.ts'],
    environment: 'node',
  },
});
