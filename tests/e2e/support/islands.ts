import { expect, type Locator } from '@playwright/test';

/**
 * 等待某个交互组件水合完成。client:visible 的组件滚动到可见后才加载脚本，
 * 在那之前点击不会有反应（真实读者几乎不会这么快，测试会）。
 * Astro 在水合完成后移除 astro-island 上的 ssr 属性。
 */
export async function hydrated(target: Locator): Promise<Locator> {
  await target.scrollIntoViewIfNeeded();
  const island = target.locator('xpath=ancestor-or-self::astro-island[1]');
  await expect(island).not.toHaveAttribute('ssr');
  return target;
}

/** 等待元素上的 CSS 过渡结束，再读取它的位置尺寸。 */
export async function settled(target: Locator): Promise<void> {
  await target.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
}
