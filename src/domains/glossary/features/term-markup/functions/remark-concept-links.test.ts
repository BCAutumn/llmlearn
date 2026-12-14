import { compile } from '@mdx-js/mdx';
import remarkMath from 'remark-math';
import { describe, expect, it } from 'vitest';
import { CONCEPT_REFS_FRONTMATTER_KEY, remarkConceptLinks } from './remark-concept-links';

// 用真实的 MDX 编译管线验证概念链接：作者写的 [[id]] 必须变成可用的链接，
// 而代码和公式里的方括号绝不能被误改。
const concepts = new Map([
  ['dot-product', { name: '点积' }],
  ['softmax', { name: 'softmax' }],
]);

async function compileMdx(source: string) {
  const file = await compile(
    { value: source, data: { astro: { frontmatter: {} } } },
    {
      remarkPlugins: [
        remarkMath,
        [remarkConceptLinks, { concepts, hrefFor: (id: string) => `/base/concepts/${id}/` }],
      ],
      jsx: true,
    },
  );
  return { code: String(file), frontmatter: file.data.astro?.frontmatter };
}

describe('正文概念链接 [[id]]', () => {
  it('默认显示概念中文名，竖线后的文字作为自定义显示文字', async () => {
    const { code } = await compileMdx('两个向量的[[dot-product]]，以及[[softmax|软最大]]。');
    expect(code).toContain('href="/base/concepts/dot-product/"');
    expect(code).toContain('data-concept="dot-product"');
    expect(code).toContain('{"点积"}');
    expect(code).toContain('软最大');
  });

  it('行内代码和公式里的方括号保持原样', async () => {
    const { code } = await compileMdx('代码 `[[softmax]]`，矩阵 $[[1, 2], [3, 4]]$。');
    expect(code).not.toContain('data-concept');
    expect(code).toContain('[[softmax]]');
  });

  it('把本页引用到的概念写进 frontmatter，供页面只打包需要的概念卡', async () => {
    const { frontmatter } = await compileMdx(
      '[[softmax]] 和 [[dot-product]]，再提一次 [[softmax]]。',
    );
    expect(frontmatter?.[CONCEPT_REFS_FRONTMATTER_KEY]).toEqual(['softmax', 'dot-product']);
  });

  it('引用不存在的概念时编译失败，并指出是哪个 id', async () => {
    await expect(compileMdx('这里写错了 [[dot-prodcut]]。')).rejects.toThrow(
      /未知概念 "dot-prodcut"/,
    );
  });
});
