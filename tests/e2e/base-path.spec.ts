import { expect, test } from '@playwright/test';
import { conceptPanelReady } from './support/islands';

/** 部署在子路径（例如 GitHub Pages 的 /llmlearn/）时，站内链接、样式、脚本和概念卡都要正常。 */
test('子路径部署：从首页进入小节，样式生效，概念链接带子路径并能打开卡片', async ({ page }) => {
  const notFound: string[] = [];
  page.on('response', (response) => {
    if (response.status() >= 400) notFound.push(`${response.status()} ${response.url()}`);
  });

  await page.goto('/llmlearn/');
  await page.getByRole('link', { name: /开始阅读/ }).click();
  await expect(page).toHaveURL(/\/llmlearn\/learn\/02-attention\/why-this-paper\/$/);

  // 设计令牌生效：正文字号来自 tokens.css
  const fontSize = await page.evaluate(() => getComputedStyle(document.body).fontSize);
  expect(fontSize).toBe('17px');

  const term = page.locator('.prose a.term').first();
  expect(await term.getAttribute('href')).toMatch(/^\/llmlearn\/concepts\//);
  await conceptPanelReady(page);
  await term.click();
  await expect(page.getByRole('dialog', { name: '概念卡' })).toBeVisible();

  await page.getByRole('link', { name: /下一节/ }).click();
  await expect(page).toHaveURL(/\/llmlearn\/learn\/02-attention\/math-warmup\/$/);

  // 跨节引用自动链接与左侧概念快捷入口也要正确带上子路径
  await page.goto('/llmlearn/learn/05-pretraining/training-memory-wall/');
  const secRef = page.locator('.prose a.section-ref').first();
  expect(await secRef.getAttribute('href')).toMatch(/^\/llmlearn\/learn\//);
  const railConcept = page.locator('.rail-concept').first();
  expect(await railConcept.getAttribute('href')).toMatch(/^\/llmlearn\/concepts\//);
  expect(notFound).toEqual([]);
});
