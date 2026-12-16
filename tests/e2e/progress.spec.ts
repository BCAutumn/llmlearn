import { expect, test } from '@playwright/test';
import { hydrated } from './support/islands';

/** 自测题与学习进度：答对全部测验即完成本节，刷新后进度仍在，首页线路图也会显示。 */
test('答对本节全部测验后小节完成，刷新后保留，首页显示已读', async ({ page }) => {
  await page.goto('/learn/02-attention/math-warmup/');

  const first = await hydrated(page.locator('[data-quiz-id="dot-product-arithmetic"]'));
  await first.getByRole('button', { name: '5' }).click();
  await expect(first.getByRole('status')).toContainText('再想想');
  await expect(first.getByRole('button', { name: '5' })).toBeDisabled();
  await first.getByRole('button', { name: '1', exact: true }).click();
  await expect(first.getByRole('status')).toContainText('答对了');

  const station = page.locator('.rail.sticky [data-station="02-attention/math-warmup"]');
  await expect(station).toHaveAttribute('data-completed', 'false');

  const second = await hydrated(page.locator('[data-quiz-id="softmax-shift"]'));
  await second.getByRole('button', { name: '完全不变' }).click();
  await expect(station).toHaveAttribute('data-completed', 'true');

  await page.reload();
  const restored = await hydrated(page.locator('[data-quiz-id="dot-product-arithmetic"]'));
  await expect(restored.getByRole('status')).toContainText('答对了');
  await expect(
    page.locator('.rail.sticky [data-station="02-attention/math-warmup"]'),
  ).toHaveAttribute('data-completed', 'true');

  await page.goto('/');
  await expect(page.getByText('已读 1 / 10 节')).toBeVisible();
});

test('小节可以手动标记已读，也可以取消', async ({ page }) => {
  await page.goto('/learn/02-attention/why-this-paper/');
  await page.getByRole('button', { name: '标记本节为已读' }).click();
  await expect(page.getByRole('button', { name: /本节已完成/ })).toBeVisible();
  await page.getByRole('button', { name: /本节已完成/ }).click();
  await expect(page.getByRole('button', { name: '标记本节为已读' })).toBeVisible();
});
