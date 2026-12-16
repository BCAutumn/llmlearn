import { expect, test } from '@playwright/test';
import { conceptPanelReady, settled } from './support/islands';

/** 版式与资源：手机上不出现横向滚动，所有资源都来自本站（不依赖境外字体或 CDN），页面没有脚本错误。 */
const PAGES = [
  '/',
  '/learn/02-attention/',
  '/learn/02-attention/math-warmup/',
  '/learn/02-attention/why-this-paper/',
  '/learn/02-attention/tokens-and-embeddings/',
  '/learn/02-attention/attention-intuition/',
  '/learn/02-attention/scaled-and-multi-head-attention/',
  '/learn/02-attention/positional-encoding/',
  '/learn/02-attention/residual-layernorm-ffn/',
  '/learn/02-attention/encoder-decoder-and-masking/',
  '/learn/02-attention/training/',
  '/learn/02-attention/results-and-ablations/',
  '/concepts/',
  '/concepts/softmax/',
  '/learn/05-pretraining/',
];

for (const width of [390, 768, 1024, 1280, 1440]) {
  test(`宽度 ${width}px 时所有页面都没有横向滚动`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    for (const path of PAGES) {
      await page.goto(path);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow, `${path} 横向溢出 ${overflow}px`).toBeLessThanOrEqual(0);
    }
  });
}

test('所有请求都发往本站，且页面没有脚本错误', async ({ page, baseURL }) => {
  const foreign: string[] = [];
  const errors: string[] = [];
  page.on('request', (request) => {
    if (!request.url().startsWith(baseURL ?? '') && !request.url().startsWith('data:'))
      foreign.push(request.url());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  for (const path of PAGES) await page.goto(path, { waitUntil: 'networkidle' });
  expect(foreign).toEqual([]);
  expect(errors).toEqual([]);
});

test('手机上概念卡从底部升起，完整显示在屏幕内，点遮罩可关闭', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/learn/02-attention/math-warmup/');
  await conceptPanelReady(page);
  await page.locator('.prose a.term', { hasText: '点积' }).first().click();
  const panel = page.getByRole('dialog', { name: '概念卡' });
  await expect(panel).toBeVisible();
  await settled(panel);
  const box = await panel.boundingBox();
  expect(box).not.toBeNull();
  expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(844 + 1);
  expect(box?.width).toBeCloseTo(390, 0);
  await page.mouse.click(195, 40);
  await expect(panel).toBeHidden();
});
