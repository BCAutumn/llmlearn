import { expect, test, type Locator } from '@playwright/test';
import { conceptPanelReady, hydrated, settled } from './support/islands';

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
  '/learn/03-modern-architecture/',
  '/learn/03-modern-architecture/three-families/',
  '/learn/03-modern-architecture/why-decoder-only/',
  '/learn/03-modern-architecture/rope-and-long-context/',
  '/learn/03-modern-architecture/rmsnorm-prenorm-and-swiglu/',
  '/learn/03-modern-architecture/gqa-and-kv-cache/',
  '/learn/03-modern-architecture/counting-parameters/',
  '/learn/04-pretraining-data/',
  '/learn/04-pretraining-data/data-sources/',
  '/learn/04-pretraining-data/cleaning-and-filtering/',
  '/learn/04-pretraining-data/deduplication/',
  '/learn/04-pretraining-data/quality-filtering/',
  '/learn/04-pretraining-data/data-mixing-and-curriculum/',
  '/learn/04-pretraining-data/tokenizer-training/',
  '/learn/04-pretraining-data/data-contamination/',
  '/learn/04-pretraining-data/synthetic-data/',
  '/learn/04-pretraining-data/governance-and-multilingual/',
  '/learn/04-pretraining-data/evaluating-data-impact/',
  '/learn/04-pretraining-data/packing-and-training-samples/',
  '/concepts/',
  '/concepts/softmax/',
  '/learn/05-pretraining/',
  '/learn/05-pretraining/next-token-prediction/',
  '/learn/05-pretraining/sample-to-update/',
  '/learn/05-pretraining/scaling-laws/',
  '/learn/05-pretraining/compute-and-flops/',
  '/learn/05-pretraining/training-memory-wall/',
  '/learn/05-pretraining/data-parallel-and-zero/',
  '/learn/05-pretraining/model-and-4d-parallelism/',
  '/learn/05-pretraining/mixed-precision-and-stability/',
  '/learn/05-pretraining/optimization-and-midtraining/',
  '/learn/05-pretraining/long-context-and-summary/',
  '/learn/06-moe/',
  '/learn/06-moe/dense-to-sparse-moe/',
  '/learn/06-moe/router-and-gating/',
  '/learn/06-moe/batch-through-moe/',
  '/learn/06-moe/load-balancing-and-capacity/',
  '/learn/06-moe/fine-grained-and-shared-experts/',
  '/learn/06-moe/memory-ep-and-inference/',
  '/learn/06-moe/stability-upcycling-and-summary/',
  '/learn/07-sft/',
  '/learn/07-sft/base-to-instruct/',
  '/learn/07-sft/chat-templates-and-masking/',
  '/learn/07-sft/instruction-data-engineering/',
  '/learn/07-sft/lora-and-low-rank-math/',
  '/learn/07-sft/qlora-and-sft-training-craft/',
  '/learn/07-sft/forgetting-hallucination-and-limits/',
];

// 360px 是最常见的安卓手机宽度，390px 是常见的 iPhone 宽度
for (const width of [360, 390, 768, 1024, 1280, 1440]) {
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

test('表格比正文栏宽时只在自己的框里左右滑动，整页不跟着横向滚动', async ({ page }) => {
  await page.goto('/learn/02-attention/positional-encoding/');
  // 2.6 的位置编码表有 9 列，是目前最宽的一张表
  const box = page.locator('.table-scroll').first();
  const hiddenWidth = () => box.evaluate((el) => el.scrollWidth - el.clientWidth);
  const pageOverflow = () =>
    page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

  // 360px 宽时正好放得下，不用滑动
  await page.setViewportSize({ width: 360, height: 800 });
  expect(await hiddenWidth()).toBeLessThanOrEqual(0);

  // 再窄就放不下了：表格在框里滑动，页面本身不横向滚动
  await page.setViewportSize({ width: 320, height: 800 });
  expect(await hiddenWidth()).toBeGreaterThan(0);
  expect(await pageOverflow()).toBeLessThanOrEqual(0);
});

test('所有请求都发往本站，且页面没有脚本错误', async ({ page, baseURL }) => {
  // 随着全书已写章节扩充至 50 余页，逐页等待 networkidle 的总耗时超过默认 30 秒，因此放宽本用例超时上限
  test.setTimeout(90_000);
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

/**
 * 散点图上点的名字：不互相压住，也不压住黑点（标了名字的点）。
 * 字框按字形估：基线以上 0.7 个字号、以下 0.1 个，宽度用浏览器量的字宽；
 * 黑点按看得见的墨点算（外圈 1px 是底色）。没标名字的灰点不算：放不下时名字可以压住一点灰点。
 */
async function labelCollisions(figure: Locator): Promise<string[]> {
  return figure.locator('svg.ds-lineplot').evaluate((svg) => {
    const labels = [...svg.querySelectorAll<SVGTextElement>('text.ds-lineplot__label')].map((t) => {
      const size = parseFloat(getComputedStyle(t).fontSize);
      const x = t.x.baseVal.getItem(0).value;
      const baseline = t.y.baseVal.getItem(0).value;
      const width = t.getComputedTextLength();
      const anchor = t.getAttribute('text-anchor');
      const left = anchor === 'end' ? x - width : anchor === 'middle' ? x - width / 2 : x;
      return {
        name: t.textContent,
        left,
        right: left + width,
        top: baseline - 0.7 * size,
        bottom: baseline + 0.1 * size,
      };
    });
    const dots = [
      ...svg.querySelectorAll<SVGCircleElement>(
        'circle.ds-lineplot__marker:not(.ds-lineplot__marker--muted)',
      ),
    ].map((c) => {
      const r = c.r.baseVal.value - 1;
      const x = c.cx.baseVal.value;
      const y = c.cy.baseVal.value;
      return {
        name: `(${Math.round(x)}, ${Math.round(y)})`,
        left: x - r,
        right: x + r,
        top: y - r,
        bottom: y + r,
      };
    });
    type Box = (typeof labels)[number];
    const overlap = (a: Box, b: Box) =>
      Math.min(a.right, b.right) > Math.max(a.left, b.left) &&
      Math.min(a.bottom, b.bottom) > Math.max(a.top, b.top);
    const found: string[] = [];
    labels.forEach((label, i) => {
      for (const other of labels.slice(i + 1))
        if (overlap(label, other)) found.push(`“${label.name}”和“${other.name}”重叠`);
      for (const dot of dots)
        if (overlap(label, dot)) found.push(`“${label.name}”压住了点 ${dot.name}`);
    });
    return found;
  });
}

for (const width of [390, 768, 1440]) {
  test(`宽度 ${width}px 时 2.10 两张散点图的名字不互相压住，也不压住黑点`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/learn/02-attention/results-and-ablations/');
    const found: string[] = [];

    const rivals = page.getByRole('group', { name: '和哪个此前的模型比' });
    const translation = page.locator('figure', { has: rivals });
    for (const pair of ['英译德', '英译法']) {
      const pairButton = translation.getByRole('button', { name: pair, exact: true });
      await (await hydrated(pairButton)).click();
      const buttons = rivals.getByRole('button');
      for (let k = 0; k < (await buttons.count()); k++) {
        await buttons.nth(k).click();
        const shown = `${pair} · ${await buttons.nth(k).textContent()}`;
        found.push(...(await labelCollisions(translation)).map((p) => `${shown}：${p}`));
      }
    }

    const groups = page.getByRole('group', { name: '看哪一组改动' });
    const ablations = page.locator('figure', { has: groups });
    const groupButtons = groups.getByRole('button');
    await hydrated(groupButtons.first());
    for (let k = 0; k < (await groupButtons.count()); k++) {
      await groupButtons.nth(k).click();
      const shown = `消融 · ${await groupButtons.nth(k).textContent()}`;
      found.push(...(await labelCollisions(ablations)).map((p) => `${shown}：${p}`));
    }

    expect(found).toEqual([]);
  });
}
