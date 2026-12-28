import { expect, test, type Page } from '@playwright/test';
import { conceptPanelReady, hydrated } from './support/islands';

/**
 * 读者的主路径：读到不懂的术语 → 点开概念卡 → 顺着先修概念往回看 → 让 AI 换个方式讲。
 */
test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

const SECTION = '/learn/02-attention/math-warmup/';

test('点术语在侧栏打开概念卡，沿先修概念前进后能返回', async ({ page }) => {
  await page.goto(SECTION);
  await conceptPanelReady(page);
  await page.locator('.prose a.term', { hasText: '点积' }).first().click();

  const panel = page.getByRole('dialog', { name: '概念卡' });
  await expect(panel).toBeVisible();
  await expect(panel.getByRole('heading', { name: '点积' })).toBeVisible();
  await expect(panel).toContainText('方向越一致，点积越大');

  await panel.getByRole('link', { name: '向量', exact: true }).click();
  await expect(panel.getByRole('heading', { name: '向量' })).toBeVisible();

  await panel.getByRole('button', { name: '← 点积' }).click();
  await expect(panel.getByRole('heading', { name: '点积' })).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
});

test('从概念卡问 AI：提示词带着教材定义原文，并能复制', async ({ page }) => {
  await page.goto(SECTION);
  await conceptPanelReady(page);
  await page.locator('.prose a.term', { hasText: 'softmax' }).first().click();
  await page.getByRole('button', { name: '让 AI 换个方式讲' }).click();

  const dialog = page.getByRole('dialog', { name: '问 AI' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('textbox').fill('为什么要取指数？');
  await dialog.getByRole('combobox').selectOption('evaluation');

  const prompt = dialog.getByTestId('tutor-prompt');
  await expect(prompt).toContainText('我正在学习的概念：softmax');
  await expect(prompt).toContainText('它只关心分数之间的差距');
  await expect(prompt).toContainText('背景：做评测');

  await dialog.getByRole('button', { name: '复制提示词' }).click();
  await expect(dialog.getByRole('status')).toContainText('已复制');
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain('我的问题：为什么要取指数？');
});

test.describe('关闭 JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('术语仍是指向概念页的普通链接，点击即可跳转阅读', async ({ page }) => {
    await page.goto(SECTION);
    const term = page.locator('.prose a.term', { hasText: '点积' }).first();
    expect(await term.getAttribute('href')).toBe('/concepts/dot-product/');
    await term.click();
    await expect(page).toHaveURL(/\/concepts\/dot-product\/$/);
    await expect(page.getByRole('heading', { level: 2, name: '点积' })).toBeVisible();
    await expect(page.getByText('系统讲解')).toBeVisible();
  });
});

test('交互图：用方向键移动向量端点，点积读数随之更新', async ({ page }) => {
  await page.goto(SECTION);
  const handle = await hydrated(page.getByRole('button', { name: /向量 a 的端点/ }));
  await handle.focus();
  await page.keyboard.press('ArrowRight');
  // a 从 (3, 1) 变为 (3.5, 1)，b = (1, 2.5)：3.5 × 1 + 1 × 2.5 = 6
  await expect(page.locator('.lab-dot__result')).toHaveText('= 6.00');
});

test('查表实验：点第二个“苹果”，读数指出它和第一个取自嵌入矩阵的同一行', async ({ page }) => {
  await page.goto('/learn/02-attention/tokens-and-embeddings/');
  const tokens = page.getByRole('group', { name: '切分出的词元' });
  const second = await hydrated(tokens.getByRole('button', { name: /词元“苹果”/ }).nth(1));
  await second.click();
  const readout = page.locator('.lab-tok__readout');
  await expect(readout).toContainText('取出 E 的第 3 行');
  await expect(readout).toContainText('放进 X 的第 3、7 行');

  await page.getByRole('button', { name: '我吃了一个苹果' }).click();
  await expect(readout).toContainText('X 的形状：5 × 4');
});

test.describe('注意力的直觉', () => {
  const PAGE = '/learn/02-attention/attention-intuition/';

  test('上下文混合：换一句话，“苹果”被推进不同的一团', async ({ page }) => {
    await page.goto(PAGE);
    const contexts = page.getByRole('group', { name: '选择上下文' });
    const readout = page.locator('.lab-mix__readout');
    await expect(readout).toContainText('被推进了“水果”一团');
    await (await hydrated(contexts.getByRole('button', { name: '苹果发布了新手机' }))).click();
    await expect(readout).toContainText('被推进了“电子产品”一团');
    await contexts.getByRole('button', { name: '不看上下文' }).click();
    await expect(readout).toContainText('留在原处');
  });

  test('查询与键：换成 q·k 打分后，“吃”主要看“苹果”，打分不再对称', async ({ page }) => {
    await page.goto(PAGE);
    const readout = page.locator('.lab-qk__readout');
    await expect(readout).toContainText('打分是对称的');
    const modes = page.getByRole('group', { name: '打分方式' });
    await (await hydrated(modes.getByRole('button', { name: '用查询 q 和键 k 打分' }))).click();
    await expect(readout).toContainText('权重最大的是“苹果”，占 92.0%');
    await expect(readout).toContainText('不再对称');

    await page
      .getByRole('group', { name: '提问的词' })
      .getByRole('button', { name: '苹果' })
      .click();
    await expect(readout).toContainText('四个分数都一样');
  });

  test('软查找：改成硬查找后只取一个值；移动查询后换成另一个值', async ({ page }) => {
    await page.goto(PAGE);
    const readout = page.locator('.lab-soft__readout');
    const modes = page.getByRole('group', { name: '查找方式' });
    await (await hydrated(modes.getByRole('button', { name: /硬查找/ }))).click();
    await expect(readout).toContainText('(214, 39, 40)');

    // q 从 (1, 1) 左移两步到 (0, 1)，离 k₂ = (−0.5, 1.5) 最近
    const handle = page.getByRole('button', { name: /向量 q 的端点/ });
    await handle.focus();
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await expect(readout).toContainText('(242, 190, 30)');
  });
});

test.describe('缩放点积注意力与多头注意力', () => {
  const PAGE = '/learn/02-attention/scaled-and-multi-head-attention/';

  test('四步计算：切到 softmax 一步，“吃”这一行的权重和不缩放时对照', async ({ page }) => {
    await page.goto(PAGE);
    const readout = page.locator('.lab-steps__readout');
    await expect(readout).toContainText('得到 (0.00, 0.00, 1.00, 4.00)');
    const steps = page.getByRole('group', { name: '计算步骤' });
    await (await hydrated(steps.getByRole('button', { name: /按行 softmax/ }))).click();
    await expect(readout).toContainText('72.7%');
    await expect(readout).toContainText('如果不缩放，最大的权重会是 92.0%');
    await page
      .getByRole('group', { name: '看哪个词的那一行' })
      .getByRole('button', { name: '我', exact: true })
      .click();
    await expect(readout).toContainText('“我”这一行变成权重');
  });

  test('缩放：不缩放时标准差约 √dₖ，除以 √dₖ 后理论值回到 1', async ({ page }) => {
    await page.goto(PAGE);
    const note = page.locator('.lab-spread__note');
    const readout = page.locator('.lab-spread__readout');
    await expect(note).toContainText('理论值 √64 ≈ 8.00');
    const slider = page.getByRole('slider', { name: '维度 dₖ' });
    await (await hydrated(slider)).focus();
    await page.keyboard.press('End');
    await expect(readout).toContainText('dₖ = 512，不缩放');
    await expect(note).toContainText('理论值 √512 ≈ 22.6');
    await page
      .getByRole('group', { name: '点积要不要缩放' })
      .getByRole('button', { name: /除以/ })
      .click();
    await expect(readout).toContainText('dₖ = 512，除以 √dₖ');
    await expect(note).toContainText('理论值 1');
  });

  test('多头：两个头各盯一个词；拼成大头后只剩一组权重', async ({ page }) => {
    await page.goto(PAGE);
    const readout = page.locator('.lab-mh__readout');
    await expect(readout).toContainText('在头 1 里把 72.7% 的权重给了“苹果”');
    await expect(readout).toContainText('在头 2 里把 74.7% 的权重给了“我”');
    const modes = page.getByRole('group', { name: '怎么用这些参数' });
    await (await hydrated(modes.getByRole('button', { name: '拼成一个大头' }))).click();
    await expect(readout).toContainText('“我”和“苹果”各分到 39.3%');
    await page
      .getByRole('group', { name: '提问的词' })
      .getByRole('button', { name: '苹果' })
      .click();
    await expect(readout).toContainText('平均分给了每个词');
  });
});

test.describe('位置编码', () => {
  const PAGE = '/learn/02-attention/positional-encoding/';

  test('换词序：不加位置编码时输出只换行；加上后同一位置的词输出也变了', async ({ page }) => {
    await page.goto(PAGE);
    const readout = page.locator('.lab-order__readout');
    await expect(readout).toContainText('三个词在两句话里的输出一模一样');
    const mode = page.getByRole('group', { name: '位置编码' });
    await (await hydrated(mode.getByRole('button', { name: '加上位置编码' }))).click();
    await expect(readout).toContainText('“咬”在两句话里位置相同，输入一模一样，输出却也变了');
    await page
      .getByRole('group', { name: '句子 B 的词序' })
      .getByRole('button', { name: '咬人狗' })
      .click();
    await expect(readout).toContainText('三个词都换了位置');
  });

  test('指针：往后挪 k 步多转的角度只和 k 有关，和 pos 无关', async ({ page }) => {
    await page.goto(PAGE);
    const readout = page.locator('.lab-clock__readout');
    const angles = '3.000、0.300、0.030、0.003 弧度';
    await expect(readout).toContainText(`从位置 5 挪到 8，四根指针分别多转了 ${angles}`);
    await (await hydrated(page.getByRole('slider', { name: '位置 pos' }))).focus();
    await page.keyboard.press('End');
    await expect(readout).toContainText(`从位置 60 挪到 63，四根指针分别多转了 ${angles}`);
  });

  test('编码表：读数随选中的格子变化；减少动态效果时画布颜色也正确', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(PAGE);
    const readout = page.locator('.lab-pe-heat__readout');
    await expect(readout).toContainText('位置 10、第 0 维 = sin(10 × 1.00) = −0.544');
    await (await hydrated(page.getByRole('slider', { name: '维度' }))).focus();
    await page.keyboard.press('End');
    await expect(readout).toContainText('第 63 维 = cos(');
    await expect(readout).toContainText('这一维属于第 31 根指针');
    // 画布不能是一整块颜色：左边几列正负交替，应当有很多种颜色
    const colors = await page.locator('.lab-pe-heat canvas').evaluate((canvas) => {
      if (!(canvas instanceof HTMLCanvasElement)) return 0;
      const data = canvas.getContext('2d')?.getImageData(0, 0, canvas.width, canvas.height).data;
      const seen = new Set<string>();
      for (let i = 0; data !== undefined && i < data.length; i += 4) {
        seen.add(`${data[i]},${data[i + 1]},${data[i + 2]}`);
      }
      return seen.size;
    });
    expect(colors).toBeGreaterThan(30);
  });
});

test.describe('残差、层归一化与前馈网络', () => {
  const PAGE = '/learn/02-attention/residual-layernorm-ffn/';

  test('前馈网络：换词看被 ReLU 关掉的中间值；去掉 ReLU 后两层合成一个矩阵', async ({ page }) => {
    await page.goto(PAGE);
    const readout = page.locator('.lab-ffn__readout');
    await expect(readout).toContainText('“吃”的 6 个中间值里有 3 个是负数（h₂、h₃、h₄）');
    const words = page.getByRole('group', { name: '看哪个词' });
    await (await hydrated(words.getByRole('button', { name: '我' }))).click();
    await expect(readout).toContainText('“我”的 6 个中间值里有 2 个是负数（h₁、h₆）');
    await page
      .getByRole('group', { name: '中间的 ReLU' })
      .getByRole('button', { name: '去掉 ReLU' })
      .click();
    await expect(readout).toContainText('W₁ 和 W₂ 可以先乘起来');
    await expect(page.getByRole('table', { name: 'W₁W₂', exact: true })).toBeVisible();
  });

  test('ReLU 折线：单元越多，和正弦曲线相差越小', async ({ page }) => {
    await page.goto(PAGE);
    const readout = page.locator('.lab-folds__readout');
    await expect(readout).toContainText('4 个单元，折线有 4 段，和目标曲线最多相差 0.211');
    await (await hydrated(page.getByRole('slider', { name: 'ReLU 单元个数 k' }))).focus();
    for (let i = 0; i < 8; i++) await page.keyboard.press('ArrowRight');
    await expect(readout).toContainText('12 个单元，折线有 12 段，和目标曲线最多相差 0.033');
  });

  test('一摞层：直接替换会抹掉输入，残差连接原样保留，层归一化把长度固定在 √8', async ({
    page,
  }) => {
    await page.goto(PAGE);
    const readout = page.locator('.lab-stack__readout');
    await expect(readout).toContainText('经过 12 层，长度从 4.11 变成 1.2 × 10⁻⁶');
    await (await hydrated(page.getByRole('slider', { name: '每层改动的幅度' }))).focus();
    await page.keyboard.press('Home');
    await expect(readout).toContainText('输入整个被抹掉了');
    const modes = page.getByRole('group', { name: '每层怎样接' });
    await modes.getByRole('button', { name: '残差连接' }).click();
    await expect(readout).toContainText('每层原样输出');
    await modes.getByRole('button', { name: '残差 + 层归一化' }).click();
    await expect(readout).toContainText('长度一直是 2.83');
  });

  test('层归一化：整体放大、整体平移，归一化后的一行不变', async ({ page }) => {
    await page.goto(PAGE);
    const normalized = page.getByRole('table', { name: '(x − μ) ÷ σ', exact: true });
    const input = page.getByRole('table', { name: 'x', exact: true }).last();
    const before = await normalized.textContent();
    const inputBefore = await input.textContent();
    await (await hydrated(page.getByRole('slider', { name: '整体放大' }))).focus();
    await page.keyboard.press('End');
    await (await hydrated(page.getByRole('slider', { name: '整体平移' }))).focus();
    await page.keyboard.press('Home');
    await expect(input).not.toHaveText(inputBefore ?? '');
    await expect(normalized).toHaveText(before ?? '');
  });
});

test.describe('编码器、解码器与掩码', () => {
  const PAGE = '/learn/02-attention/encoder-decoder-and-masking/';
  const figure = (page: Page, title: string) => page.locator('figure', { hasText: title });

  test('解码器的自注意力：去掉掩码，“吃”这一行就看到了要预测的“苹果”', async ({ page }) => {
    await page.goto(PAGE);
    const fig = figure(page, '解码器的自注意力：加不加掩码');
    const readout = fig.locator('.lab-kinds__readout');
    await expect(readout).toContainText('吃 37.3%');
    // 5 × 5 的分数矩阵，右上三角 10 个格子被遮住
    await expect(fig.locator('[data-masked="true"]')).toHaveCount(10);
    await (await hydrated(fig.getByRole('button', { name: '不加掩码' }))).click();
    await expect(readout).toContainText('分到了 67.8% 的权重');
    await expect(fig.locator('[data-masked="true"]')).toHaveCount(0);
  });

  test('三种注意力：交叉注意力是 5 × 4，<s> 这一行主要看 I', async ({ page }) => {
    await page.goto(PAGE);
    const fig = figure(page, '注意力的三种用法');
    const readout = fig.locator('.lab-kinds__readout');
    await (await hydrated(fig.getByRole('button', { name: '交叉注意力' }))).click();
    await expect(fig.getByText('原文（编码器最后一层的输出）')).toBeVisible();
    await expect(readout).toContainText('接下来要写“苹果”');
    await fig
      .getByRole('group', { name: '看哪一行的查询' })
      .getByRole('button', { name: '<s>' })
      .click();
    await expect(readout).toContainText('I（84.6%）');
  });

  test('生成和训练：加了掩码各行相同，去掉掩码就对不上', async ({ page }) => {
    await page.goto(PAGE);
    const readout = page.locator('.lab-maskc__readout');
    await expect(readout).toContainText('一模一样');
    const fig = figure(page, '生成时只有前几个词，训练时整句都在');
    await (await hydrated(fig.getByRole('button', { name: '不加掩码' }))).click();
    await expect(readout).toContainText('全都和训练时不同');
    await page.getByRole('slider', { name: '生成到第几步' }).focus();
    await page.keyboard.press('End');
    await expect(readout).toContainText('两边恰好一样');
  });

  test('输出层：h 指向水果时“葡萄”概率最高，拖向右边换成“芯片”', async ({ page }) => {
    await page.goto(PAGE);
    const readout = page.locator('.lab-out__readout');
    await expect(readout).toContainText('分数最高的是“葡萄”');
    await expect(readout).toContainText('82.4%');
    await (await hydrated(page.getByRole('button', { name: /向量 h 的端点/ }))).focus();
    for (let i = 0; i < 16; i++) await page.keyboard.press('ArrowRight');
    await expect(readout).toContainText('分数最高的是“芯片”');
  });
});

test.describe('训练：损失、梯度下降与学习率', () => {
  const PAGE = '/learn/02-attention/training/';

  test('损失曲线：把“吃”的概率从 20% 提到 50%，平均损失从 0.68 降到 0.50', async ({ page }) => {
    await page.goto(PAGE);
    const readout = page.locator('.lab-loss__readout');
    await expect(readout).toContainText('−ln 0.20 = 1.61');
    await expect(readout).toContainText('平均 0.68');
    await (await hydrated(page.getByRole('slider', { name: '给“吃”的概率' }))).focus();
    for (let i = 0; i < 30; i++) await page.keyboard.press('ArrowRight');
    await expect(readout).toContainText('平均 0.50');
    await page.keyboard.press('End');
    await expect(readout).toContainText('损失为 0');
  });

  test('梯度下降：学习率调到 0.21 就发散，切到 Adam 两个方向一起走', async ({ page }) => {
    await page.goto(PAGE);
    const readout = page.locator('.lab-gd__readout');
    await expect(readout).toContainText('到了 (−3.11, 0.00)');
    await (await hydrated(page.getByRole('slider', { name: '学习率' }))).focus();
    for (let i = 0; i < 16; i++) await page.keyboard.press('ArrowRight');
    await expect(readout).toContainText('学习率太大');
    await page
      .getByRole('group', { name: '优化方法' })
      .getByRole('button', { name: 'Adam' })
      .click();
    await expect(readout).toContainText('每个参数大约挪 α');
  });

  test('学习率预热：峰值在第 4000 步，第 10 万步降到五分之一', async ({ page }) => {
    await page.goto(PAGE);
    const readout = page.locator('.lab-lr__readout');
    await expect(readout).toContainText('第 4000 步，学习率 6.99 × 10⁻⁴');
    await (await hydrated(page.getByRole('slider', { name: '看第几步' }))).focus();
    await page.keyboard.press('Home');
    await expect(readout).toContainText('还在预热');
    await page.getByRole('button', { name: '全部 10 万步' }).click();
    await page.getByRole('slider', { name: '看第几步' }).focus();
    await page.keyboard.press('End');
    await expect(readout).toContainText('第 100000 步，学习率 1.40 × 10⁻⁴');
  });

  test('标签平滑：ε = 0.1 时损失最低点在 91%，ε = 0 就回到不平滑', async ({ page }) => {
    await page.goto(PAGE);
    const readout = page.locator('.lab-ls__readout');
    await expect(readout).toContainText('91% 时损失最低，为 0.50');
    await (await hydrated(page.getByRole('slider', { name: '平滑的程度 ε' }))).focus();
    await page.keyboard.press('Home');
    await expect(readout).toContainText('ε = 0 就是不平滑');
  });
});

test.describe('论文的实验结果与消融', () => {
  const PAGE = '/learn/02-attention/results-and-ablations/';

  test('BLEU：漏一个词得 57.9；清空后自己拼出前一半，精确率全对，只被简短惩罚扣到 60.7', async ({
    page,
  }) => {
    await page.goto(PAGE);
    const readout = page.locator('.lab-bleu__readout');
    await expect(readout).toContainText('BLEU ≈ 57.9');
    const presets = page.getByRole('group', { name: '换一句译文' });
    await (await hydrated(presets.getByRole('button', { name: '一个词重复七遍' }))).click();
    await expect(page.getByRole('list', { name: '1 到 4 个词的片段各对上多少' })).toContainText(
      '2/7',
    );
    await page.getByRole('button', { name: '清空译文' }).click();
    await expect(readout).toContainText('译文是空的');
    const bank = page.getByRole('group', { name: '在译文末尾加一个词' });
    // 清空后焦点落到加词的第一个按钮，键盘用户不会被甩回页面开头
    await expect(bank.getByRole('button', { name: '在末尾加上 the', exact: true })).toBeFocused();
    for (const word of ['the', 'cat', 'is', 'on']) {
      await bank.getByRole('button', { name: `在末尾加上 ${word}`, exact: true }).click();
    }
    await expect(readout).toContainText('BLEU ≈ 60.7');
    await expect(presets.getByRole('button', { name: '只译了前四个词' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await page.getByRole('button', { name: '删掉第 4 个词 on' }).click();
    await expect(readout).toContainText('没有 4 个词的片段');
    // 删掉最后一个词后，焦点落到前一个词上
    await expect(page.getByRole('button', { name: '删掉第 3 个词 is' })).toBeFocused();
  });

  test('BLEU：译文最多 12 个词，满了再点不会加，并说明原因', async ({ page }) => {
    await page.goto(PAGE);
    const candidate = page.getByRole('group', { name: '机器译文' });
    const bank = page.getByRole('group', { name: '在译文末尾加一个词' });
    const the = await hydrated(bank.getByRole('button', { name: '在末尾加上 the', exact: true }));
    // 默认的译文有 5 个词，再加 7 个到 12 个
    for (let i = 0; i < 7; i++) await the.click();
    await expect(candidate.getByRole('button')).toHaveCount(12);
    await expect(page.locator('.lab-bleu__limit')).toContainText('最多 12 个词');
    await expect(the).toHaveAttribute('aria-disabled', 'true');
    // 满了的按钮标成 aria-disabled，Playwright 的 click 会一直等它变回可用；
    // 要测的正是键盘用户连按回车：词不再增加，焦点也留在按钮上
    await the.press('Enter');
    await expect(candidate.getByRole('button')).toHaveCount(12);
    await expect(the).toBeFocused();
  });

  test('翻译成绩：ConvS2S 集成的训练成本是 base 的 23 倍；换到英译法，MoE 是 big 的 5.2 倍', async ({
    page,
  }) => {
    await page.goto(PAGE);
    const readout = page.locator('.lab-results__readout');
    await expect(readout).toContainText('ConvS2S 集成：BLEU 26.36');
    await expect(readout).toContainText('Transformer base 的 23 倍');
    await expect(readout).toContainText('比 big 低 2.04');
    await (
      await hydrated(
        page.getByRole('group', { name: '语言对' }).getByRole('button', { name: '英译法' }),
      )
    ).click();
    await expect(readout).toContainText('BLEU 41.29');
    await expect(readout).toContainText('比 base 高 3.19');
    await page
      .getByRole('group', { name: '和哪个此前的模型比' })
      .getByRole('button', { name: 'MoE', exact: true })
      .click();
    await expect(readout).toContainText('big 的 5.2 倍');
  });

  test('三种层：n = 64、d = 512 时自注意力只有循环层的 1/8，n = 4096 时是 8 倍', async ({
    page,
  }) => {
    await page.goto(PAGE);
    const readout = page.locator('.lab-cx__readout');
    await expect(readout).toContainText('n/d = 1/8');
    await (await hydrated(page.getByRole('slider', { name: '句子长度' }))).focus();
    await page.keyboard.press('End');
    await expect(readout).toContainText('n/d = 8 倍');
    await expect(readout).toContainText('传 4095 次');
  });

  test('消融实验：A 组单头低 0.9 BLEU；D 组不用标签平滑，困惑度更低、BLEU 也更低', async ({
    page,
  }) => {
    await page.goto(PAGE);
    const readout = page.locator('.lab-abl__readout');
    await expect(readout).toContainText('单头比最好的设置低 0.9 BLEU');
    await (await hydrated(page.getByRole('button', { name: '(D) 正则化' }))).click();
    await expect(readout).toContainText('不用标签平滑：困惑度 4.67，BLEU 25.3');
  });
});

test.describe('三个家族', () => {
  const PAGE = '/learn/03-modern-architecture/three-families/';

  test('结构图：只用编码器时解码器整个变淡；只用解码器时编码器变淡，交叉注意力也去掉了', async ({
    page,
  }) => {
    await page.goto(PAGE);
    const figure = page.locator('.lab-tf-families');
    const readout = figure.locator('.lab-tf-families__readout');
    await expect(readout).toContainText('代表：T5');
    await expect(figure.locator('.lab-tf__part[data-faded]')).toHaveCount(0);
    const families = figure.getByRole('group', { name: '看哪一个家族的结构' });
    await (await hydrated(families.getByRole('button', { name: '只用编码器' }))).click();
    await expect(readout).toContainText('代表：BERT');
    // 解码器顶上的输出层、解码器本身、编码器通往交叉注意力的那条线，三部分一起变淡
    await expect(figure.locator('.lab-tf__part[data-faded]')).toHaveCount(3);
    await expect(figure.locator('svg')).toContainText('被遮住的词的概率');
    await families.getByRole('button', { name: '只用解码器' }).click();
    await expect(readout).toContainText('代表：GPT');
    await expect(figure.locator('.lab-tf__part[data-faded]')).toHaveCount(1);
    await expect(figure.locator('svg')).not.toContainText('交叉注意力');
  });

  test('掩码：前缀 0 是因果掩码；拖到 4 是前缀语言模型，Thank 这一行看得见右边；按“全部可见”就没有掩码', async ({
    page,
  }) => {
    await page.goto(PAGE);
    const readout = page.locator('.lab-maskp__readout');
    const seen = page.locator('.lab-maskp__cell[data-seen="true"]');
    await expect(readout).toContainText('看得见 Thank you for inviting me（5 个）');
    await expect(seen).toHaveCount(66);
    await (await hydrated(page.getByRole('slider', { name: '前缀长度' }))).focus();
    for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
    const kinds = page.getByRole('group', { name: '哪一种掩码' });
    await expect(kinds.getByRole('button', { name: '前缀语言模型' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(seen).toHaveCount(72);
    await page.getByRole('button', { name: '看第 1 行：Thank' }).click();
    await expect(readout).toContainText('看得见 Thank you for inviting（4 个）');
    await kinds.getByRole('button', { name: '全部可见（BERT）' }).click();
    await expect(seen).toHaveCount(121);
    await expect(readout).toContainText('整句 11 个词都看得见');
  });

  test('出题：GPT 11 道题；BERT 改成预测下一个词，10 道题看得见答案；T5 多遮一个词，解码器写 7 个词元', async ({
    page,
  }) => {
    await page.goto(PAGE);
    const tasks = page.locator('.lab-tasks');
    const readout = tasks.locator('.lab-tasks__readout');
    await expect(readout).toContainText('每个位置都出一道题，一共 11 道');
    await expect(readout).toContainText('它只看得见 <s> Thank you for inviting');
    const families = tasks.getByRole('group', { name: '看哪一个家族怎样出题' });
    await (await hydrated(families.getByRole('button', { name: 'BERT：只用编码器' }))).click();
    await expect(readout).toContainText('遮了 3 个词，就出 3 道题，占 11 个词的 27.3%');
    await tasks.getByRole('button', { name: '改成预测下一个词' }).click();
    await expect(readout).toContainText('11 道题里有 10 道看得见自己的答案');
    await expect(tasks.locator('.lab-tasks__piece[data-state="leak"]')).toHaveText('me');
    await tasks.getByRole('button', { name: '第 11 格：输入 week，要答 .' }).click();
    await expect(readout).toContainText('最后一题要答 “.”，它不在输入里');
    await expect(tasks.locator('.lab-tasks__piece[data-state="leak"]')).toHaveCount(0);
    await families.getByRole('button', { name: 'T5：编码器加解码器' }).click();
    await expect(readout).toContainText('编码器读 10 个词元。解码器写 6 个，就是 6 道题');
    await tasks.getByRole('button', { name: '遮住第 5 个词 me' }).click();
    await expect(readout).toContainText('编码器读 9 个词元。解码器写 7 个，就是 7 道题');
    await tasks.getByRole('button', { name: '解码器写的第 1 个词元：<X>' }).click();
    await expect(readout).toContainText('解码器先写记号 “<X>”');
  });
});

test.describe('为什么今天的大模型几乎都只用解码器', () => {
  const PAGE = '/learn/03-modern-architecture/why-decoder-only/';

  test('上下文学习：少样本列出 3 个例子、另有 97 个；零样本没有例子；130 亿参数做加法，单样本比少样本还高', async ({
    page,
  }) => {
    await page.goto(PAGE);
    const figure = page.locator('.lab-icl');
    const head = figure.locator('.lab-icl__prompt-head');
    const text = figure.locator('.lab-icl__text');
    const readout = figure.locator('.lab-icl__readout');
    await expect(head).toHaveText('提示：100 个例子');
    await expect(text).toContainText('……另有 97 个例子');
    await expect(readout).toContainText('例子从 0 个加到 100 个，正确率高了 58.9 个百分点');
    const shots = figure.getByRole('group', { name: '提示里放几个例子' });
    await (await hydrated(shots.getByRole('button', { name: '零样本' }))).click();
    await expect(head).toHaveText('提示：没有例子');
    await expect(text).not.toContainText('succession');
    await expect(text).toContainText('r e!c.i p r o.c a/l =');
    // 两位数加法没有任务说明，问句本身说明要做什么
    const tasks = figure.getByRole('group', { name: '选一项任务' });
    await tasks.getByRole('button', { name: '两位数加法' }).click();
    await expect(text).toContainText('Q: What is 98 plus 45?');
    await expect(figure.locator('.lab-icl__note')).toContainText('提示里只有问句');
    await shots.getByRole('button', { name: '单样本' }).click();
    await expect(head).toHaveText('提示：1 个例子');
    const slider = figure.getByRole('slider', { name: '模型大小' });
    await slider.focus();
    await page.keyboard.press('ArrowLeft');
    await expect(readout).toContainText('130 亿个参数');
    await expect(readout).toContainText('这里单样本比少样本还高');
    // 最小的模型去掉符号：三种提示都不到 1%
    await tasks.getByRole('button', { name: '去掉单词里的符号' }).click();
    await slider.focus();
    await page.keyboard.press('Home');
    await expect(readout).toContainText('1.25 亿个参数');
    await expect(readout).toContainText('三种提示都不到 1%');
  });

  test('零样本对照：只做预训练时只用解码器、预测下一个词最好；再做多任务微调，最好的换成编码器加解码器、猜遮住的片段', async ({
    page,
  }) => {
    await page.goto(PAGE);
    const figure = page.locator('.lab-zs');
    const best = figure.locator('td.lab-zs__cell[data-best]');
    // has 里的定位器相对每一行去找，所以只写格子本身的选择器
    const bestRow = figure
      .locator('tbody tr', { has: page.locator('td.lab-zs__cell[data-best]') })
      .locator('th');
    const readout = figure.locator('.lab-zs__readout');
    await expect(best).toHaveCount(1);
    await expect(best).toContainText('44.2');
    await expect(bestRow).toHaveText('只用解码器');
    await expect(figure.locator('.lab-zs__untested')).toHaveCount(3);
    const stages = figure.getByRole('group', { name: '考之前做到哪一步' });
    await (await hydrated(stages.getByRole('button', { name: '再做多任务微调' }))).click();
    await expect(best).toContainText('51.3');
    await expect(bestRow).toHaveText('编码器加解码器');
    await expect(readout).toContainText('编码器加解码器、猜遮住的片段最好，51.3 分');
    await expect(figure.locator('.lab-zs__untested')).toHaveCount(0);
    const benchmarks = figure.getByRole('group', { name: '用哪一套评测' });
    await benchmarks.getByRole('button', { name: 'T0-Eval' }).click();
    await expect(best).toContainText('60.6');
    await expect(readout).toContainText('随机猜是 41.7 分');
    await stages.getByRole('button', { name: '只做预训练' }).click();
    await expect(readout).toContainText('这一步这套评测分不出高下');
  });

  test('多轮对话：第 8 轮只用解码器取用前面 14 段，编码器加解码器全部重算，总量 8 份对 18 份；按单轮计算量配，第 1 轮打平', async ({
    page,
  }) => {
    await page.goto(PAGE);
    const figure = page.locator('.lab-chat');
    const readout = figure.locator('.lab-chat__readout');
    await expect(readout).toContainText('聊到第 6 轮');
    const slider = figure.getByRole('slider', { name: '聊到第几轮' });
    await (await hydrated(slider)).focus();
    await page.keyboard.press('End');
    await expect(readout).toContainText(
      '只用解码器一共算了 8 份，编码器加解码器算了 18 份，是它的 2.25 倍',
    );
    await expect(
      figure.getByRole('img', {
        name: '每一轮各段话的处理方式。第 8 轮新算 2 段，直接取用 14 段。',
      }),
    ).toBeVisible();
    await expect(
      figure.getByRole('img', { name: '每一轮各段话的处理方式。第 8 轮新算 2 段，重算 14 段。' }),
    ).toBeVisible();
    await expect(figure.locator('.lab-chat__row')).toHaveCount(16);
    const alignments = figure.getByRole('group', { name: '两种模型怎样配大小' });
    await alignments.getByRole('button', { name: '单轮计算量一样多' }).click();
    await expect(readout).toContainText('编码器加解码器算了 36 份，是它的 4.5 倍');
    await expect(figure.locator('.lab-chat__depth').nth(1)).toHaveText(
      '编码器 24 层 + 解码器 24 层',
    );
    await slider.focus();
    await page.keyboard.press('Home');
    await expect(readout).toContainText('两边正好一样多');
    await expect(figure.locator('.lab-chat__row')).toHaveCount(2);
  });
});

test.describe('旋转位置编码与长上下文', () => {
  const PAGE = '/learn/03-modern-architecture/rope-and-long-context/';

  test('点“旋转位置编码”打开概念卡', async ({ page }) => {
    await page.goto(PAGE);
    await conceptPanelReady(page);
    await page.locator('.prose a.term', { hasText: '旋转位置编码' }).first().click();
    const panel = page.getByRole('dialog', { name: '概念卡' });
    await expect(panel.getByRole('heading', { name: '旋转位置编码' })).toBeVisible();
    await expect(panel).toContainText('打分只看两个词隔了几步');
  });

  test('转查询和键：两个词一起往后挪，夹角和分数不变；加在输入上，分数拆成四项，跟着位置变', async ({
    page,
  }) => {
    await page.goto(PAGE);
    const figure = page.locator('.lab-rope');
    const readout = figure.locator('.lab-rope__readout');
    await expect(readout).toContainText('查询比键多转 1 弧度，夹角 20°，分数 4.69');
    const position = figure.getByRole('slider', { name: '“狗”的位置' });
    await (await hydrated(position)).focus();
    await page.keyboard.press('End');
    await expect(readout).toContainText('“狗”在第 16 位');
    await expect(readout).toContainText('夹角 20°，分数 4.69');
    const schemes = figure.getByRole('group', { name: '位置信息怎么放' });
    await schemes.getByRole('button', { name: '加在输入上（2.6 节）' }).click();
    await expect(readout).toContainText(
      '分数 1.50 = 4.00（词·词） − 1.53（“咬”·第 16 位） − 1.51（第 17 位·“狗”） + 0.54（位置·位置）',
    );
    await position.focus();
    await page.keyboard.press('Home');
    await expect(readout).toContainText('第 0 位的位置编码');
    await expect(readout).not.toContainText('分数 1.50');
    await schemes.getByRole('button', { name: '转查询和键（旋转位置编码）' }).click();
    const gap = figure.getByRole('slider', { name: '“咬”晚几步' });
    await gap.focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await expect(readout).toContainText('查询比键多转 3 弧度，夹角 135°，分数 −3.54');
    await expect(figure.locator('.lab-rope__angle')).toHaveText('135°');
  });

  test('远程衰减：底数 10000 隔 100 步剩 48%、隔 1000 步剩 16%；底数 500000 隔 1000 步还剩 49%', async ({
    page,
  }) => {
    await page.goto(PAGE);
    const figure = page.locator('.lab-decay');
    const readout = figure.locator('.lab-decay__readout');
    await expect(readout).toContainText('底数 10000，相隔 100 步：前 20 根指针已经转满一圈');
    await expect(readout).toContainText('分数是相隔 0 步时的 48%');
    const slider = figure.getByRole('slider', { name: '相隔几步' });
    await (await hydrated(slider)).focus();
    // 距离按 100、200、500、1000 递增
    for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight');
    await expect(readout).toContainText('分数是相隔 0 步时的 16%');
    await expect(
      figure.getByRole('img', { name: '64 根指针在相隔 1000 步时各自多转的角度' }),
    ).toBeVisible();
    const bases = figure.getByRole('group', { name: '底数' });
    await bases.getByRole('button', { name: '底数 500000（Llama 3）' }).click();
    await expect(readout).toContainText('底数 500000，相隔 1000 步');
    await expect(readout).toContainText('分数是相隔 0 步时的 49%');
    await bases.getByRole('button', { name: '底数 10000（RoFormer、LLaMA）' }).click();
    await slider.focus();
    await page.keyboard.press('End');
    await expect(readout).toContainText('相隔 30000 步');
    await expect(readout).toContainText('分数成了负数');
  });

  test('扩展上下文：不改时 23 根指针转到没见过的角度，调大底数还剩 22 根，位置插值和 YaRN 一根都没有；点表盘选指针', async ({
    page,
  }) => {
    await page.goto(PAGE);
    const figure = page.locator('.lab-ext');
    const readout = figure.locator('.lab-ext__readout');
    const pointer = figure.locator('.lab-ext__pointer');
    await expect(readout).toContainText('不改，读 8192 个词元：23 根指针要转到训练时没见过的角度');
    await expect(pointer).toContainText('第 50 根指针：转一圈要 8379 步');
    await expect(pointer).toContainText('其中 264° 训练时没见过');
    const methods = figure.getByRole('group', { name: '办法' });
    await (await hydrated(methods.getByRole('button', { name: '位置插值' }))).click();
    await expect(readout).toContainText(
      '没有指针转到训练时没见过的角度；最快的一根指针每步只转 0.250 弧度',
    );
    await methods.getByRole('button', { name: '调大底数' }).click();
    await expect(readout).toContainText('底数从 10000 调到 40890），读 8192 个词元：22 根指针');
    await expect(pointer).toContainText('其中 29° 训练时没见过');
    await methods.getByRole('button', { name: 'YaRN' }).click();
    await expect(readout).toContainText(
      'YaRN，读 8192 个词元：没有指针转到训练时没见过的角度；最快的一根指针每步仍转 1 弧度',
    );
    // 点最后一个表盘，选中转得最慢的第 63 根
    await figure.locator('.lab-dials__dial').nth(63).click();
    await expect(pointer).toContainText('第 63 根指针：转一圈要 54410 步');
    await expect(figure.getByRole('slider', { name: '选一根指针' })).toHaveValue('63');
    const targets = figure.getByRole('group', { name: '要读多长' });
    await targets.getByRole('button', { name: '32768（16 倍）' }).click();
    await expect(pointer).toContainText(
      '转速变成原来的 0.063，读到 32768 个词元要转到 14°，都在见过的范围里',
    );
    await methods.getByRole('button', { name: '不改' }).click();
    await expect(readout).toContainText('不改，读 32768 个词元：23 根指针');
    await expect(pointer).toContainText('要转到 217°，其中 203° 训练时没见过');
  });
});

test.describe('第 3 章 3.4 节：RMSNorm、前置归一化与 SwiGLU', () => {
  test('LayerNorm 与 RMSNorm 对照：拖动平移后只有 RMSNorm 变化', async ({ page }) => {
    await page.goto('/learn/03-modern-architecture/rmsnorm-prenorm-and-swiglu/');
    const presetGroup = page.getByRole('group', { name: '选一个输入向量' });
    const figure = page.locator('figure', { has: presetGroup });
    const readout = figure.locator('.lab-normcmp__readout');

    await hydrated(presetGroup.getByRole('button', { name: '正负都有' }));
    const shiftSlider = figure.getByRole('slider', { name: '整体平移' });
    await shiftSlider.fill('5');
    await expect(readout).toContainText('LayerNorm 的输出一动不动');
    await expect(readout).toContainText('RMSNorm 没有减平均值');
  });

  test('Post-LN 与 Pre-LN 切换：显示残差主干与末层补一次归一化', async ({ page }) => {
    await page.goto('/learn/03-modern-architecture/rmsnorm-prenorm-and-swiglu/');
    const modeGroup = page.getByRole('group', { name: '选择归一化位置' });
    const figure = page.locator('figure', { has: modeGroup });
    const readout = figure.locator('.lab-normpos__readout');

    await expect(readout).toContainText('Post-LN（12 层）');
    await (await hydrated(modeGroup.getByRole('button', { name: 'Pre-LN（现代接法）' }))).click();
    await expect(readout).toContainText('Pre-LN（12 层）');
    await expect(readout).toContainText('额外补一次归一化');
  });

  test('SwiGLU 门控实验：滑块实时更新门控乘法读数', async ({ page }) => {
    await page.goto('/learn/03-modern-architecture/rmsnorm-prenorm-and-swiglu/');
    const gateSlider = page.getByRole('slider', { name: '门控输入 x·w' });
    const figure = page.locator('figure', { has: gateSlider });
    const readout = figure.locator('.lab-swiglu__readout');

    await hydrated(gateSlider);
    await gateSlider.fill('2');
    await expect(readout).toContainText('门打开到');
  });
});

test.describe('第 3 章 3.5 节：GQA 与 KV 缓存', () => {
  test('KV 缓存显存对比：切换模型与并发数更新显存数值', async ({ page }) => {
    await page.goto('/learn/03-modern-architecture/gqa-and-kv-cache/');
    const models = page.getByRole('group', { name: '选一个 Llama 3 模型' });
    const figure = page.locator('figure', { has: models });
    const readout = figure.locator('.lab-kv__readout');

    await expect(readout).toContainText('Llama 3 70B');
    await expect(readout).toContainText('40.0 GiB');
    await (await hydrated(models.getByRole('button', { name: 'Llama 3 405B' }))).click();
    await expect(readout).toContainText('63.0 GiB');
    await expect(readout).toContainText('1008 GiB');
  });

  test('GQA 分组示意：在 MHA、GQA 与 MQA 之间切换，且 MHA 8 组 KV 框互不重叠', async ({ page }) => {
    await page.goto('/learn/03-modern-architecture/gqa-and-kv-cache/');
    const group = page.getByRole('group', { name: '选择注意力头共享方式' });
    const figure = page.locator('figure', { has: group });
    const readout = figure.locator('.lab-gqa__readout');

    await (await hydrated(group.getByRole('button', { name: 'MHA（8 组 KV）' }))).click();
    const boxes = await figure.locator('.lab-gqa__kvbox').evaluateAll((els) =>
      els.map((el) => {
        const rect = el.getBoundingClientRect();
        return { left: rect.left, right: rect.right };
      }),
    );
    expect(boxes).toHaveLength(8);
    for (let i = 1; i < boxes.length; i++) {
      const prev = boxes[i - 1];
      const curr = boxes[i];
      expect(prev !== undefined && curr !== undefined && curr.left > prev.right).toBe(true);
    }

    await group.getByRole('button', { name: 'MQA（1 组 KV）' }).click();
    await expect(readout).toContainText('全部 8 个查询头共用 1 组键和值');
  });
});

test.describe('第 3 章 3.6 节：参数都花在哪里', () => {
  test('真实模型参数账单：切换 1B 到 405B 精确显示总参数与占比', async ({ page }) => {
    await page.goto('/learn/03-modern-architecture/counting-parameters/');
    const models = page.getByRole('group', { name: '选一个真实模型' });
    const figure = page.locator('figure', { has: models });
    const readout = figure.locator('.lab-pbd__readout');

    await expect(readout).toContainText('8,030,261,248');
    await (await hydrated(models.getByRole('button', { name: 'Llama 3.2 1B' }))).click();
    await expect(readout).toContainText('1,235,814,400');
    await expect(readout).toContainText('21.3%');
    await models.getByRole('button', { name: 'Llama 3 405B' }).click();
    await expect(readout).toContainText('405,853,388,800');
    await expect(readout).toContainText('81.3%');
  });

  test('模型参数估算器：切换存储精度更新显存需求', async ({ page }) => {
    await page.goto('/learn/03-modern-architecture/counting-parameters/');
    const precisions = page.getByRole('group', { name: '权重存储精度' });
    const figure = page.locator('figure', { has: precisions });
    const readout = figure.locator('.lab-sizer__readout');

    await (await hydrated(precisions.getByRole('button', { name: 'INT4（0.5 字节）' }))).click();
    await expect(readout).toContainText('INT4（0.5 字节）');
  });
});

test.describe('第 4 章：预训练数据', () => {
  test('4.1 规模演变与语料构成：区分训练消费量与语料库存并切换对数标尺', async ({ page }) => {
    await page.goto('/learn/04-pretraining-data/data-sources/');
    const tabs = page.getByRole('group', { name: '选择查看视图' });
    const readout = page.locator('.lab-dst__readout');

    await expect(readout).toContainText('60 倍');
    await (
      await hydrated(page.getByRole('button', { name: '对数标尺（对照有效存量估算）' }))
    ).click();
    await expect(readout).toContainText('320T');
    await tabs.getByRole('button', { name: '真实语料构成拆解' }).click();
    await expect(readout).toContainText('Soldaini');
    await page.getByRole('button', { name: 'Llama 3（按能力域）' }).click();
    await expect(readout).toContainText('42%');
  });

  test('4.2 网页清洗：演练隐私脱敏、复杂排版抽取失误与黑名单审计', async ({ page }) => {
    await page.goto('/learn/04-pretraining-data/cleaning-and-filtering/');
    const modes = page.getByRole('group', { name: '切换清洗步骤' });
    const readout = page.locator('.lab-wcf__readout');

    await (await hydrated(modes.getByRole('button', { name: '4. + 隐私脱敏' }))).click();
    await expect(readout).toContainText('<EMAIL>');
    await page.getByRole('button', { name: '复杂排版页（抽取失误例）' }).click();
    await page.getByRole('button', { name: '3. 正文抽取（Trafilatura）' }).click();
    await expect(readout).toContainText('误删');
    await page.getByRole('button', { name: '黑名单删除审计' }).click();
    await expect(readout).toContainText('42.0%');
  });

  test('4.3 去重：杰卡德联动 LSH 漏检、MinHash 收敛实验与 LSH 经验阈值', async ({ page }) => {
    await page.goto('/learn/04-pretraining-data/deduplication/');
    const formula = page.locator('.lab-jac__formula');
    await expect(formula).toContainText('2 / 6 = 0.33');

    const minhashTabs = page.getByRole('group', { name: '切换 MinHash 演示模式' });
    await (
      await hydrated(minhashTabs.getByRole('button', { name: '2. 多次随机排列收敛' }))
    ).click();
    await expect(page.locator('.lab-mhd__readout')).toContainText('次随机排列');

    const lshPresets = page.getByRole('group', { name: '选择 LSH 参数预设' });
    const lshReadout = page.locator('.lab-lsh__readout');
    await expect(lshReadout).toContainText('经验阈值');
    await lshPresets.getByRole('button', { name: '更宽松（20 带 × 5 行）' }).click();
    await expect(lshReadout).toContainText('20 条带 × 5 行');
  });

  test('4.4 质量过滤：10 条重叠样本展示精确率、召回率与误杀漏网', async ({ page }) => {
    await page.goto('/learn/04-pretraining-data/quality-filtering/');
    const strategies = page.getByRole('group', { name: '选择质量过滤方式' });
    const readout = page.locator('.lab-qfp__readout');

    await expect(readout).toContainText('误杀 2 篇');
    await (await hydrated(strategies.getByRole('button', { name: '教育分类器打分' }))).click();
    await expect(readout).toContainText('精确率');
    await expect(readout).toContainText('事实错误的教材腔页');
  });

  test('4.5 分词器训练：BPE 合并、切分新词 lowest 与 Petrov 表 1 实测倍数', async ({ page }) => {
    await page.goto('/learn/04-pretraining-data/tokenizer-training/');
    const stepSlider = page.getByRole('slider', { name: '合并步数 k' });
    const readout = page.locator('.lab-bpe__readout');

    await (await hydrated(stepSlider)).fill('3');
    await expect(readout).toContainText('est</w>');
    await page.getByRole('button', { name: '2. 使用：切分新词与中文对照' }).click();
    await expect(readout).toContainText('lowest');
    await page.getByRole('button', { name: '3. 字节级：UTF-8 拆解' }).click();
    await expect(readout).toContainText('12 个 UTF-8 基础字节');
    await expect(page.locator('.lab-tfert__readout')).toContainText('15.05');
  });

  test('4.6 配比与重复训练：边际递减参考区间、全章小账单与 Llama 3 退火', async ({ page }) => {
    await page.goto('/learn/04-pretraining-data/data-mixing-and-curriculum/');
    const wikiSlider = page.getByRole('slider', { name: '维基百科权重' });
    const readout = page.locator('.lab-mae__readout');

    await (await hydrated(wikiSlider)).fill('8');
    await expect(readout).toContainText('4–16 轮');
    await page.getByRole('button', { name: '全章小账单（2,000 万词元）' }).click();
    await expect(readout).toContainText('1,000 万词元');
    await page.getByRole('button', { name: 'Llama 3 退火效果对照' }).click();
    await expect(readout).toContainText('+24.0%');
  });

  test('4.7 数据污染：同义改写盲区与置换检验假阳性/漏检情景', async ({ page }) => {
    await page.goto('/learn/04-pretraining-data/data-contamination/');
    const variants = page.getByRole('group', { name: '选择训练集泄露形态' });
    const verdict = page.locator('.lab-cont__verdict');

    await expect(verdict).toContainText('被 n-gram 去污拦下');
    await (await hydrated(variants.getByRole('button', { name: '换种说法改写' }))).click();
    await expect(verdict).toContainText('漏网');
    await page.getByRole('button', { name: '黑盒基础置换检验（Oren 2024）' }).click();
    await page.getByRole('button', { name: '假阳性：按题型排序' }).click();
    await expect(page.locator('.lab-cont__readout')).toContainText('假阳性警示');
  });

  test('4.8 合成数据与模型坍缩：同起点多组对照与累积缓解策略', async ({ page }) => {
    await page.goto('/learn/04-pretraining-data/synthetic-data/');
    const regimes = page.getByRole('group', { name: '选择合成数据迭代策略' });
    const readout = page.locator('.lab-mcs__readout');

    await expect(readout).toContainText('200 次独立试验统计');
    await (await hydrated(page.getByRole('button', { name: '对照样本 #3' }))).click();
    await expect(readout).toContainText('对照样本 #3');
    await regimes.getByRole('button', { name: '保留真实数据累积（Gerstgrasser 2024）' }).click();
    await expect(readout).toContainText('锚定作用');
  });

  test('4.10 数据效果验证：切换目标场景并开启双倍预算不公平对照', async ({ page }) => {
    await page.goto('/learn/04-pretraining-data/evaluating-data-impact/');
    const goals = page.getByRole('group', { name: '选择目标应用场景' });
    const readout = page.locator('.lab-dab__readout');

    await (await hydrated(goals.getByRole('button', { name: '中文日常与客服对话' }))).click();
    await expect(readout).toContainText('69%');
    await page.getByRole('button', { name: '混入双倍预算对照 E（200 亿词元）' }).click();
    await expect(readout).toContainText('方案 E');
  });

  test('4.11 序列打包与文档隔离掩码：切换掩码方案并验证跨文档隔离', async ({ page }) => {
    await page.goto('/learn/04-pretraining-data/packing-and-training-samples/');
    const modes = page.getByRole('group', { name: '选择文档打包与掩码方案' });
    const readout = page.locator('.lab-spm__readout');

    await expect(readout).toContainText('看得见 今天');
    await (await hydrated(modes.getByRole('button', { name: '直接拼接 + 普通因果掩码' }))).click();
    await expect(readout).toContainText('我、喜欢、苹果、<eos>、今天');
    await modes.getByRole('button', { name: '单独补齐 <pad>（不拼接）' }).click();
    await expect(page.locator('.lab-spm__meta')).toContainText('50%');
  });
});

test.describe('第 5 章：预训练', () => {
  test('5.1 预测即压缩：切换语境与预测器档位观察交叉熵与比特变化', async ({ page }) => {
    await page.goto('/learn/05-pretraining/next-token-prediction/');
    const tiers = page.getByRole('group', { name: '切换预测器能力档位' });
    const readout = page.locator('.lab-cpred__readout');

    await expect(page.locator('.lab-cpred__metrics')).toContainText('2.00 比特');
    await (await hydrated(tiers.getByRole('button', { name: '1. 均匀乱猜（未训练）' }))).click();
    await expect(page.locator('.lab-cpred__metrics')).toContainText('15.00 比特');
    await page.getByRole('button', { name: '算术与规则' }).click();
    await tiers.getByRole('button', { name: '3. 理解语境与规律' }).click();
    await expect(readout).toContainText('进位计算规律');
  });

  test('5.2 一条训练样本如何变成一次参数更新：验证 8 词元打包损失 2.83 困惑度与两词梯度下降', async ({
    page,
  }) => {
    await page.goto('/learn/05-pretraining/sample-to-update/');
    const kpis = page.locator('.lab-tsw__kpis');
    await expect(kpis).toContainText('6 / 8');
    await expect(kpis).toContainText('9.00 bits');
    await expect(kpis).toContainText('2.83');

    const tabs = page.getByRole('group', { name: '切换单样本训练步骤视图' });
    await (
      await hydrated(
        tabs.getByRole('button', { name: '2. 一次梯度下降如何抬高正确词概率', exact: true }),
      )
    ).click();
    await expect(kpis).toContainText('−0.75');
    await expect(kpis).toContainText('41.4%');
  });

  test('5.3 规模定律：拖动 IsoFLOP 参数量、验证固定模型持续下降与过训练视角', async ({ page }) => {
    await page.goto('/learn/05-pretraining/scaling-laws/');
    const readout = page.locator('.lab-scl__readout');

    await expect(readout).toContainText('模型过大、数据欠训练');
    const slider = page.getByRole('slider', { name: '模型参数量 N' });
    await (await hydrated(slider)).fill('10.86');
    await expect(readout).toContainText('谷底');
    await page.getByRole('button', { name: '2. 固定模型 N（持续增数据）' }).click();
    await expect(readout).toContainText('单调下降');
    await page.getByRole('button', { name: '3. 真实模型 D/N 演进' }).click();
    await expect(readout).toContainText('1,868');
  });

  test('5.4 算力账单：切换序列长度到 128K 观察注意力算力占比反超', async ({ page }) => {
    await page.goto('/learn/05-pretraining/compute-and-flops/');
    const readout = page.locator('.lab-cbc__readout');

    await expect(page.locator('.lab-cbc__kpis')).toContainText('10^25');
    await (await hydrated(page.getByRole('button', { name: '序列 128K' }))).click();
    await expect(readout).toContainText('131,072');
  });

  test('5.5 训练显存墙：切换推理与训练及激活重计算模式验证显存变化', async ({ page }) => {
    await page.goto('/learn/05-pretraining/training-memory-wall/');
    const summary = page.locator('.lab-tmem__summary');
    const workload = page.getByRole('group', { name: '切换推理或训练负载' });

    await expect(summary).toContainText('超出单张 80 GiB H100');
    await (
      await hydrated(workload.getByRole('button', { name: '纯推理（仅 BF16 权重）', exact: true }))
    ).click();
    await expect(summary).toContainText('可装入单张 80 GiB H100');
    await workload.getByRole('button', { name: '混合精度 AdamW 训练', exact: true }).click();
    await page.getByRole('button', { name: 'Llama 3.2 1B', exact: true }).click();
    await page.getByRole('button', { name: '全层激活检查点（+33% 算力）', exact: true }).click();
    await expect(summary).toContainText('可装入单张 80 GiB H100');
  });

  test('5.6 数据并行与 ZeRO：验证 4 卡集合通信手算与 8 卡 ZeRO-3 显存压降', async ({ page }) => {
    await page.goto('/learn/05-pretraining/data-parallel-and-zero/');
    const parReadout = page.locator('.lab-par__readout');
    await expect(parReadout).toContainText('[2, 4, 6, 8]');

    const commSteps = page.getByRole('group', { name: '选择集合通信步骤' });
    await (
      await hydrated(
        commSteps.getByRole('button', {
          name: '2. 四参数 Reduce-Scatter（ZeRO 前半步）',
          exact: true,
        }),
      )
    ).click();
    await expect(parReadout).toContainText('[5, 4, 2, 4]');

    const tabs = page.getByRole('group', { name: '切换分布式并行视图' });
    await tabs
      .getByRole('button', { name: '2. 数据并行与 ZeRO-1/2/3 显存拆解', exact: true })
      .click();
    await expect(parReadout).toContainText('119.7 GiB');
    const presets = page.getByRole('group', { name: '选择经典集群配置' });
    await presets.getByRole('button', { name: '8 卡跑 8B（ZeRO-3）', exact: true }).click();
    await expect(parReadout).toContainText('15.0 GiB');
  });

  test('5.7 模型并行与多维并行：验证张量并行 [5, 4]、16,384 卡 4D 预设与 1F1B 流水线气泡', async ({
    page,
  }) => {
    await page.goto('/learn/05-pretraining/model-and-4d-parallelism/');
    const parReadout = page.locator('.lab-par__readout');
    await (
      await hydrated(page.getByRole('button', { name: '4. 单次 All-Reduce', exact: true }))
    ).click();
    await expect(parReadout).toContainText('[5, 4]');

    const tabs = page.getByRole('group', { name: '切换分布式并行视图' });
    await tabs.getByRole('button', { name: '2. 4D 并行集群显存账单', exact: true }).click();
    const presets = page.getByRole('group', { name: '选择经典集群配置' });
    await presets
      .getByRole('button', { name: 'Llama 3 405B · 128K（16,384 卡）', exact: true })
      .click();
    await expect(page.locator('.lab-par__kpis')).toContainText('16,384');

    const pipeModes = page.getByRole('group', { name: '选择流水线并行调度策略' });
    const pipeKpis = page.locator('.lab-pipe__kpis');
    await expect(pipeKpis).toContainText('27.3%');
    await expect(pipeKpis).toContainText('8 个微批');
    await (
      await hydrated(pipeModes.getByRole('button', { name: '3. 1F1B（一前一后）', exact: true }))
    ).click();
    await expect(pipeKpis).toContainText('4 个微批');
    await pipeModes.getByRole('button', { name: '4. 交错 1F1B（v=2）', exact: true }).click();
    await expect(pipeKpis).toContainText('15.8%');
  });

  test('5.8 混合精度与稳定性：检查 FP16 上溢/次正规/归零、BF16 吞噬与万卡容错恢复', async ({
    page,
  }) => {
    await page.goto('/learn/05-pretraining/mixed-precision-and-stability/');
    const fplRows = page.locator('.lab-fpl__rows');
    await expect(fplRows).toContainText('上溢 ∞');
    await expect(fplRows).toContainText('70,144');

    const cases = page.getByRole('group', { name: '选择典型测试数值' });
    await (
      await hydrated(cases.getByRole('button', { name: '极小梯度 1e-8', exact: true }))
    ).click();
    await expect(fplRows).toContainText('下溢归零');

    const tabs = page.getByRole('group', { name: '切换混合精度实验视图' });
    await tabs.getByRole('button', { name: '2. 权重微调“吞噬”实验', exact: true }).click();
    await expect(page.locator('.lab-fpl__kpis')).toContainText('停滞');
    await tabs.getByRole('button', { name: '3. FP16 损失缩放安全窗口', exact: true }).click();
    await expect(page.locator('.lab-fpl__readout')).toContainText('命中 FP16 安全窗口');
    await page
      .getByRole('button', { name: '倍率过大 S = 32,768×（大梯度爆表）', exact: true })
      .click();
    await expect(page.locator('.lab-fpl__readout')).toContainText('65,504');

    const cfsPresets = page.getByRole('group', { name: '选择集群规模与运维预设' });
    const cfsKpis = page.locator('.lab-cfs__kpis');
    await expect(cfsKpis).toContainText('3.1 小时');
    await (
      await hydrated(
        cfsPresets.getByRole('button', { name: '万卡人工慢恢复（16,384 卡）', exact: true }),
      )
    ).click();
    await expect(cfsKpis).toContainText('45.6%');
  });

  test('5.9 优化与中期训练：验证 WSD 主干分叉、梯度裁剪几何与临界批次阶段对比', async ({
    page,
  }) => {
    await page.goto('/learn/05-pretraining/optimization-and-midtraining/');
    const lrcReadout = page.locator('.lab-lrc__readout');
    await expect(lrcReadout).toContainText('分叉结构');

    const optTabs = page.getByRole('group', { name: '切换优化调度实验视图' });
    await (
      await hydrated(
        optTabs.getByRole('button', { name: '2. 全局裁剪 vs. 逐分量截断', exact: true }),
      )
    ).click();
    await expect(page.locator('.lab-lrc__kpis')).toContainText('偏转 0.0°');
    await page.getByRole('button', { name: '偏斜尖峰 [1, 4]', exact: true }).click();
    await expect(page.locator('.lab-lrc__kpis')).toContainText('31.0°');
    await optTabs
      .getByRole('button', { name: '3. Adam+L2 vs. AdamW 衰减对比', exact: true })
      .click();
    await expect(page.locator('.lab-lrc__kpis')).toContainText('0.9900');
    await expect(page.locator('.lab-lrc__kpis')).toContainText('0.9990');

    const bntStages = page.getByRole('group', { name: '选择训练阶段（动态临界批次）' });
    const bntKpis = page.locator('.lab-bnt__kpis');
    await expect(bntKpis).toContainText('3.00×');
    await (
      await hydrated(
        bntStages.getByRole('button', { name: '3. 训练后期（B_crit = 16M）', exact: true }),
      )
    ).click();
    await expect(bntKpis).toContainText('噪声主导区');
  });

  test('5.10 长上下文扩展：对比顺序切分 7 倍因果失衡与 Zig-Zag 完美均衡', async ({ page }) => {
    await page.goto('/learn/05-pretraining/long-context-and-summary/');
    const cplKpis = page.locator('.lab-cpl__kpis');
    await expect(cplKpis).toContainText('7.0×');
    await expect(cplKpis).toContainText('42.9%');

    const modes = page.getByRole('group', { name: '选择长序列切分方式' });
    await (
      await hydrated(
        modes.getByRole('button', { name: '2. 首尾配对 Zig-Zag（均衡）', exact: true }),
      )
    ).click();
    await expect(cplKpis).toContainText('1.0×');
    await expect(cplKpis).toContainText('0.0%');

    await modes.getByRole('button', { name: '1. 顺序连续切分（严重失衡）', exact: true }).click();
    await page.getByRole('button', { name: 'CP=8 卡', exact: true }).click();
    await expect(cplKpis).toContainText('15.0×');
  });
});

test.describe('第 6 章：混合专家（MoE）', () => {
  test('6.1 从稠密到稀疏：切换 Mixtral、DeepSeek-V3 与 MiniMax-M4 解剖总参和激活参', async ({
    page,
  }) => {
    await page.goto('/learn/06-moe/dense-to-sparse-moe/');
    const kpis = page.locator('.lab-mpa__kpis');
    await expect(kpis).toContainText('46.70B');
    await expect(kpis).toContainText('12.88B');

    const models = page.getByRole('group', { name: '选择真实 MoE 模型' });
    await (
      await hydrated(models.getByRole('button', { name: 'DeepSeek-V3', exact: true }))
    ).click();
    await expect(kpis).toContainText('671.0B');
    await models.getByRole('button', { name: 'MiniMax-M4', exact: true }).click();
    await expect(kpis).toContainText('2.74T');
    await expect(kpis).toContainText('2.4%');
  });

  test('6.2 路由器打分、门控与梯度：验证完整残差合成与 Top-1 梯度陷阱', async ({ page }) => {
    await page.goto('/learn/06-moe/router-and-gating/');
    const status = page.locator('.lab-mrs__status');
    await expect(status).toContainText('路由梯度：畅通');
    await expect(status).toContainText('0.926');

    const topKGroup = page.getByRole('group', { name: '选择激活专家数量 Top-K' });
    await (
      await hydrated(topKGroup.getByRole('button', { name: 'Top-1（Switch）', exact: true }))
    ).click();
    await expect(status).toContainText('路由梯度：归零断裂');

    const modeGroup = page.getByRole('group', { name: '选择门控归一化方式' });
    await modeGroup
      .getByRole('button', { name: '全专家 Softmax 不重归一（Switch/OLMoE）', exact: true })
      .click();
    await expect(status).toContainText('路由梯度：畅通');

    // 验证陷阱二：对称相同专家在 Top-2 重归一模式下触发对称死锁
    await topKGroup.getByRole('button', { name: 'Top-2（Mixtral）', exact: true }).click();
    await modeGroup
      .getByRole('button', { name: 'Top-K 内重归一 Softmax（Mixtral/Qwen3）', exact: true })
      .click();
    await page.getByRole('button', { name: '对称相同专家（全输出 [2, 3]）', exact: true }).click();
    await expect(status).toContainText('路由梯度：归零断裂');
    await expect(status).toContainText('对称死锁');
  });

  test('6.3 一批词元如何经过 MoE 层：验证 [6,5,3,2] 分桶、容量=4 丢 3 份与两卡 EP 跨卡 7 份', async ({
    page,
  }) => {
    await page.goto('/learn/06-moe/batch-through-moe/');
    const kpis = page.locator('.lab-mbf__kpis');
    await expect(kpis).toContainText('[6, 5, 3, 2]');

    const cap = page.getByRole('group', { name: '切换专家容量上限' });
    await (
      await hydrated(cap.getByRole('button', { name: '静态容量上限 = 4（观察丢词）', exact: true }))
    ).click();
    await expect(kpis).toContainText('3 / 16 份');

    await cap.getByRole('button', { name: '无丢词（动态分组）', exact: true }).click();
    const gpus = page.getByRole('group', { name: '切换单卡与两卡专家并行' });
    await gpus
      .getByRole('button', { name: '两卡 EP（卡 0 管 E1/E2 · 卡 1 管 E3/E4）', exact: true })
      .click();
    await expect(kpis).toContainText('7 份往返');
  });

  test('6.4 负载均衡：验证 f≠P 反例 0.885 < 1.00、坍缩丢词与机制示意曲线', async ({ page }) => {
    await page.goto('/learn/06-moe/load-balancing-and-capacity/');
    const kpis = page.locator('.lab-lbl__kpis');
    await expect(kpis).toContainText('32 词元/专家');

    const presets = page.getByRole('group', { name: '选择专家负载分配场景' });
    await (
      await hydrated(
        presets.getByRole('button', { name: 'f ≠ P 反例（2 专家 4 词：0.885 < 1）', exact: true }),
      )
    ).click();
    await expect(kpis).toContainText('0.885');

    await presets.getByRole('button', { name: '严重坍缩 [88, 6, 4, 2]', exact: true }).click();
    await expect(kpis).toContainText('56%');

    const tabs = page.getByRole('group', { name: '切换负载均衡实验视图' });
    await tabs
      .getByRole('button', {
        name: '2. 坍缩 vs. 辅助损失 vs. 动态偏置 bᵢ（机理示意）',
        exact: true,
      })
      .click();
    await expect(page.locator('.lab-lbl__caveat')).toContainText('机制示意');

    const strategies = page.getByRole('group', { name: '选择负载均衡策略' });
    await strategies
      .getByRole('button', { name: '4. 无辅助损失动态偏置 bᵢ（DeepSeek-V3）', exact: true })
      .click();
    await expect(page.locator('.lab-lbl__readout')).toContainText('无辅助损失动态偏置');
  });

  test('6.5 细粒度专家与共享专家：切换切分倍数 m 与共享专家数验证组合空间变化', async ({
    page,
  }) => {
    await page.goto('/learn/06-moe/fine-grained-and-shared-experts/');
    const kpis = page.locator('.lab-fgc__kpis');
    await expect(kpis).toContainText('28 种');

    const splits = page.getByRole('group', { name: '选择细粒度切分倍数 m' });
    await (
      await hydrated(splits.getByRole('button', { name: 'm = 4（32 选 8）', exact: true }))
    ).click();
    await expect(kpis).toContainText('10^7 种');

    const shared = page.getByRole('group', { name: '选择常驻共享专家数量' });
    await shared.getByRole('button', { name: '1 共享（DeepSeek / MiniMax）', exact: true }).click();
    await expect(kpis).toContainText('1 共享 + 31 选 7');
  });

  test('6.6 系统账单：验证每输出词元权重读取下降、跨节点 M=4 与 UltraEP', async ({ page }) => {
    await page.goto('/learn/06-moe/memory-ep-and-inference/');
    const kpis = page.locator('.lab-msc__kpis');
    await expect(kpis).toContainText('3.1%');

    const models = page.getByRole('group', { name: '选择推理分析模型' });
    await (
      await hydrated(models.getByRole('button', { name: 'Mixtral 8×7B（8 选 2）', exact: true }))
    ).click();
    await expect(kpis).toContainText('24.0 GiB/词元');

    const slider = page.getByRole('slider', { name: '并发批次 B' });
    await slider.fill('4'); // B = 16
    await expect(kpis).toContainText('5.38 GiB/词元');

    const tabs = page.getByRole('group', { name: '切换 MoE 系统账单视图' });
    await tabs
      .getByRole('button', { name: '2. 跨节点 EP All-to-All 与热点控制', exact: true })
      .click();
    await expect(kpis).toContainText('最坏 4 远端');
    await expect(kpis).toContainText('3.63 / 8 节点');

    await page
      .getByRole('button', { name: 'UltraEP 热点动态双副本（MiniMax-M4 思路）', exact: true })
      .click();
    await expect(page.locator('.lab-msc__readout')).toContainText('热点动态双副本');
  });

  test('6.7 稳定性、稀疏升级与选型：验证单张 H100 标为物理不可行而非误导高分', async ({ page }) => {
    await page.goto('/learn/06-moe/stability-upcycling-and-summary/');
    const readout = page.locator('.lab-mtw__readout');
    await expect(readout).toContainText('细粒度高稀疏 MoE');

    const hw = page.getByRole('group', { name: '选择目标硬件显存规模' });
    await (
      await hydrated(hw.getByRole('button', { name: '单张 H100（80 GiB）', exact: true }))
    ).click();
    await expect(page.locator('.lab-mtw__cards')).toContainText('物理不可行 / 不建议');

    const regime = page.getByRole('group', { name: '选择训练与微调阶段' });
    await regime.getByRole('button', { name: '极小领域集垂直微调', exact: true }).click();
    await expect(readout).toContainText('优先选择稠密基座');
  });
});

test.describe('第 7 章：指令微调', () => {
  test('7.1 从续写机器到对话助手：切换基座/指令样例与损失掩码手算核对', async ({ page }) => {
    await page.goto('/learn/07-sft/base-to-instruct/');
    const cases = page.getByRole('group', { name: '选择测试指令类型' });
    await (await hydrated(cases.getByRole('button', { name: '格式约束', exact: true }))).click();
    await expect(page.locator('.lab-bvi__compare')).toContainText('"city": "成都"');

    const tabs = page.getByRole('group', { name: '切换基座与微调对照视图' });
    await tabs.getByRole('button', { name: '2. 损失掩码 vs. 全序列损失', exact: true }).click();
    const kpis = page.locator('.lab-bvi__kpis');
    await expect(kpis).toContainText('0.367 nats');

    const modes = page.getByRole('group', { name: '选择损失计算范围' });
    await modes
      .getByRole('button', { name: '全序列算损失（Instruction Modelling）', exact: true })
      .click();
    await expect(kpis).toContainText('1.121 nats');
    await expect(kpis).toContainText('89.1%');
  });

  test('7.2 对话模板与特殊词元：切换工具调用协议与漏算停机符故障模拟', async ({ page }) => {
    await page.goto('/learn/07-sft/chat-templates-and-masking/');
    const kpis = page.locator('.lab-cti__kpis');
    await expect(kpis).toContainText('4 / 16 段');

    const failures = page.getByRole('group', { name: '选择正常或模板故障场景' });
    await (
      await hydrated(failures.getByRole('button', { name: '故障 1：漏算停机符损失', exact: true }))
    ).click();
    await expect(kpis).toContainText('2 / 16 段');
    await expect(page.locator('.lab-cti__sim')).toContainText('自问自答');

    const styles = page.getByRole('group', { name: '选择对话模板协议' });
    await styles.getByRole('button', { name: '工具调用（Tool Calling）', exact: true }).click();
    await expect(page.locator('.lab-cti__stream')).toContainText('<tool_response>');
  });

  test('7.3 指令数据工程：切换五套真实配方并验证拒绝采样 pass@K 与模仿剪刀差', async ({ page }) => {
    await page.goto('/learn/07-sft/instruction-data-engineering/');
    await expect(page.locator('.lab-sdr__recipe-card')).toContainText('939,344 条样本');

    const recipes = page.getByRole('group', { name: '选择要拆解的 SFT 数据配方' });
    await (
      await hydrated(recipes.getByRole('button', { name: 'LIMA（Meta 等）', exact: true }))
    ).click();
    await expect(page.locator('.lab-sdr__recipe-card')).toContainText('1,000 条样本');

    const tabs = page.getByRole('group', { name: '切换指令数据实验视图' });
    await tabs
      .getByRole('button', { name: '2. 拒绝采样（Best-of-K）与模仿剪刀差', exact: true })
      .click();
    await expect(page.locator('.lab-sdr__kpis')).toContainText('97.2%');
  });

  test('7.4 LoRA 低秩适配：验证 4×4 双零初始化死锁与 GPT-3 175B 精确参数账单', async ({ page }) => {
    await page.goto('/learn/07-sft/lora-and-low-rank-math/');
    const kpis = page.locator('.lab-lrl__kpis');
    await expect(kpis).toContainText('畅通');

    const inits = page.getByRole('group', { name: '选择初始化与微调状态' });
    await (
      await hydrated(inits.getByRole('button', { name: '错误：A=0 且 B=0（死锁）', exact: true }))
    ).click();
    await expect(kpis).toContainText('归零死锁');

    const tabs = page.getByRole('group', { name: '切换 LoRA 实验视图' });
    await tabs
      .getByRole('button', { name: '2. 真实大模型参数与适配器体积账单', exact: true })
      .click();
    await expect(kpis).toContainText('41.94M');

    const models = page.getByRole('group', { name: '选择真实大模型规格' });
    await models.getByRole('button', { name: 'GPT-3 175B', exact: true }).click();
    const scopes = page.getByRole('group', { name: '选择 LoRA 挂载范围' });
    await scopes.getByRole('button', { name: '仅 Q / V（Hu 2021）', exact: true }).click();
    const ranks = page.getByRole('group', { name: '选择低秩维度 r' });
    await ranks.getByRole('button', { name: 'r = 4', exact: true }).click();
    await expect(kpis).toContainText('18.87M');
    await expect(kpis).toContainText('9,251×');
    await expect(kpis).toContainText('36.0 MiB');
    await expect(kpis).toContainText('325.2 GiB');
  });

  test('7.5 QLoRA 与微调工艺：验证 LLaMA 65B 在论文 r=64 下单张 48 GiB 水位线与 NF4 误差降幅', async ({
    page,
  }) => {
    await page.goto('/learn/07-sft/qlora-and-sft-training-craft/');
    await expect(page.locator('.lab-qml__cards')).toContainText('42.1 GiB');
    await expect(page.locator('.lab-qml__cards')).toContainText('单张 48 GiB 卡可装');
    await expect(page.locator('.lab-qml__readout')).toContainText('0.373 bit');

    const tabs = page.getByRole('group', { name: '切换 QLoRA 实验视图' });
    await (
      await hydrated(tabs.getByRole('button', { name: '2. NF4 正态分位 vs INT4', exact: true }))
    ).click();
    await expect(page.locator('.lab-qml__kpis')).toContainText('−28.1%');

    await tabs.getByRole('button', { name: '3. 为何分块？离群首富挤压', exact: true }).click();
    await expect(page.locator('.lab-qml__outlier-table')).toContainText('归零');
  });

  test('侧边栏本节概念快捷入口与正文跨节自动跳转', async ({ page }) => {
    // 宽屏（≥1380px）展示左侧固定目录与“本节概念（点开侧栏）”
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/learn/05-pretraining/training-memory-wall/');
    // 正文里的“第 3.6 节”等引用应自动生成可点击的站内跳转链接
    const secLink = page.locator('.prose a.section-ref').first();
    await expect(secLink).toBeVisible();
    expect(await secLink.getAttribute('href')).toMatch(/^\/learn\//);

    // 左侧固定导航栏的本节概念标签点击后应打开右侧概念卡抽屉
    await conceptPanelReady(page);
    const railConcept = page.locator('.rail-col .rail-concept').first();
    await expect(railConcept).toBeVisible();
    await railConcept.click();
    await expect(page.getByRole('dialog', { name: '概念卡' })).toBeVisible();
  });

  test('7.6 副作用与能力边界：验证拟合遗忘曲线与新知识注入优先推荐 RAG', async ({ page }) => {
    await page.goto('/learn/07-sft/forgetting-hallucination-and-limits/');
    const modes = page.getByRole('group', { name: '选择微调方式' });
    await (
      await hydrated(modes.getByRole('button', { name: '低秩 LoRA（如 r=8）', exact: true }))
    ).click();
    await expect(page.locator('.lab-stl__kpis')).toContainText('通用能力保留');

    const tabs = page.getByRole('group', { name: '切换微调副作用与选型视图' });
    await tabs.getByRole('button', { name: '2. 真实业务落地选型诊断台', exact: true }).click();
    await expect(page.locator('.lab-stl__readout')).toContainText('检索增强（RAG）');

    const goals = page.getByRole('group', { name: '选择核心业务目标' });
    await goals.getByRole('button', { name: '攻克复杂数学与多步推理', exact: true }).click();
    const budgets = page.getByRole('group', { name: '选择算力与数据条件' });
    await budgets
      .getByRole('button', { name: '大集群 + 可验证评测/奖励环境', exact: true })
      .click();
    await expect(page.locator('.lab-stl__readout')).toContainText('偏好/可验证 RL');
  });
});

test.describe('第 8 章：偏好对齐', () => {
  test('8.1 偏好数据与 HHH：切换两两比较与长度注水偏置显微镜', async ({ page }) => {
    await page.goto('/learn/08-alignment/preference-data-and-hhh/');
    const modes = page.getByRole('group', { name: '切换打分方式' });
    await (
      await hydrated(modes.getByRole('button', { name: '两两比较（胜 / 负）', exact: true }))
    ).click();
    await expect(page.locator('.lab-pref__note')).toContainText('A ≻ B ≻ C ≻ D');

    const tabs = page.getByRole('group', { name: '切换偏好数据实验视图' });
    await tabs.getByRole('button', { name: '长度注水偏置与真实数据集', exact: true }).click();
    await expect(page.locator('.lab-pref__bars')).toContainText('注水版反超');
    await expect(page.locator('.lab-pref__datasets')).toContainText('Tülu 3');
  });

  test('8.2 奖励模型：验证 Bradley-Terry 边际项与矛盾标注损失下限', async ({ page }) => {
    await page.goto('/learn/08-alignment/reward-models/');
    const margins = page.getByRole('group', { name: '选择 Llama 2 边际项 m' });
    await (
      await hydrated(margins.getByRole('button', { name: '明显更好（m = 1.0）', exact: true }))
    ).click();
    await expect(page.locator('.lab-rm__kpis')).toContainText('1.00');

    const tabs = page.getByRole('group', { name: '切换奖励模型实验视图' });
    await tabs.getByRole('button', { name: '迷你裁判步进与生成式 RM', exact: true }).click();
    await page.getByRole('button', { name: '连跑 5 步', exact: true }).click();
    await expect(page.locator('.lab-rm__note')).toContainText('0.693');
  });

  test('8.3 RLHF 与 PPO：验证全正分基线反转、PPO 裁切平顶与四模型显存账单', async ({ page }) => {
    await page.goto('/learn/08-alignment/rlhf-and-ppo/');
    const baseModes = page.getByRole('group', { name: '选择基线计算方式' });
    await (
      await hydrated(
        baseModes.getByRole('button', { name: 'RLOO 留一基线（去 Critic）', exact: true }),
      )
    ).click();
    await expect(page.locator('.lab-ppo__rows')).toContainText('↓ 压低概率');
    await expect(page.locator('.lab-ppo__kpis')).toContainText('已进平顶区');

    const tabs = page.getByRole('group', { name: '切换 RLHF 与 PPO 实验视图' });
    await tabs.getByRole('button', { name: '四模型显存账单与去 Critic 演进', exact: true }).click();
    const scales = page.getByRole('group', { name: '切换模型参数规模' });
    await scales.getByRole('button', { name: '70B 规模模型', exact: true }).click();
    await expect(page.locator('.lab-ppo__bills')).toContainText('2346.9 GiB');
    const rmModes = page.getByRole('group', { name: '切换奖励模型尺寸配置' });
    await rmModes
      .getByRole('button', { name: 'InstructGPT 式 6B RM + 6B Critic', exact: true })
      .click();
    await expect(page.locator('.lab-ppo__bills')).toContainText('1274.0 GiB');
  });

  test('8.4 DPO 与演进：验证似然偏移、Llama 3 补丁轨迹与长度归一化对比', async ({ page }) => {
    await page.goto('/learn/08-alignment/dpo-and-variants/');
    await expect(page.locator('.lab-dpo__note')).toContainText('似然偏移');
    const trajModes = page.getByRole('group', { name: '切换轨迹模拟策略' });
    await (
      await hydrated(
        trajModes.getByRole('button', { name: 'Llama 3 补丁（+0.2×NLL）', exact: true }),
      )
    ).click();
    await expect(page.locator('.lab-dpo__traj-meta')).toContainText('稳步托高');

    const tabs = page.getByRole('group', { name: '切换 DPO 实验视图' });
    await tabs
      .getByRole('button', { name: '求和 DPO vs. 长度归一化（Tülu 3 思路）', exact: true })
      .click();
    await expect(page.locator('.lab-dpo__cmp')).toContainText('啰嗦版凭长度反超');
    await expect(page.locator('.lab-dpo__cmp')).toContainText('精炼高质量版胜出');
  });

  test('8.5 奖励钻空子：验证 Goodhart KL 刹车与短期点赞迎合劫持榜首', async ({ page }) => {
    await page.goto('/learn/08-alignment/reward-hacking-and-sycophancy/');
    await (
      await hydrated(
        page.getByRole('button', { name: '叠加加倍 KL 刹车（观察停点左移）', exact: true }),
      )
    ).click();
    await expect(page.locator('.lab-hack__kpis')).toContainText('近似更早停在同一前沿左侧');

    const tabs = page.getByRole('group', { name: '切换奖励钻空子实验视图' });
    await tabs.getByRole('button', { name: '长度注水与阿谀奉承诊断沙盘', exact: true }).click();
    await expect(page.locator('.lab-hack__note')).toContainText('顺耳拍马屁错话');
  });

  test('8.6 安全对齐与现代配方：验证 Arditi 拒答正交抹除、反向注入与场景推荐', async ({ page }) => {
    await page.goto('/learn/08-alignment/safety-alignment-and-recipes/');
    await (
      await hydrated(
        page.getByRole('button', { name: '完全正交抹除 h − (h·r̂)r̂（λ = 1）', exact: true }),
      )
    ).click();
    await expect(page.locator('.lab-safe__kpis')).toContainText('3 / 3 条');

    await page.getByRole('button', { name: '强行注入 +1.2 r̂（过度拒答）', exact: true }).click();
    await expect(page.locator('.lab-safe__note')).toContainText('过度拒答发作');

    const tabs = page.getByRole('group', { name: '切换安全对齐实验视图' });
    await tabs.getByRole('button', { name: '安全—有用权衡与对齐路线诊断台', exact: true }).click();
    const scenarios = page.getByRole('group', { name: '选择团队业务场景与资源条件' });
    await scenarios.getByRole('button', { name: '只有点赞/点踩日志', exact: true }).click();
    await expect(page.locator('.lab-safe__recipe')).toContainText('KTO');
  });
});
