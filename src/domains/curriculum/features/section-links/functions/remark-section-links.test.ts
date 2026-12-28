import type { Paragraph, Root } from 'mdast';
import { describe, expect, it } from 'vitest';
import {
  remarkSectionLinks,
  type SectionLinkTarget,
  type SectionRefNode,
} from './remark-section-links';

const sections = new Map<string, SectionLinkTarget>([
  [
    '2.5',
    {
      chapterId: '02-attention',
      slug: 'scaled-and-multi-head-attention',
      number: '2.5',
      title: '为什么要除以 √dₖ，以及为什么要用多个头？',
    },
  ],
  [
    '5.4',
    {
      chapterId: '05-pretraining',
      slug: 'compute-and-flops',
      number: '5.4',
      title: '算力账单',
    },
  ],
]);

function runOnParagraph(text: string): Paragraph {
  const tree: Root = {
    type: 'root',
    children: [{ type: 'paragraph', children: [{ type: 'text', value: text }] }],
  };
  const transform = remarkSectionLinks({
    sections,
    hrefFor: (chapterId, slug) => `/llmlearn/learn/${chapterId}/${slug}/`,
  });
  transform(tree);
  const first = tree.children[0];
  if (first === undefined || first.type !== 'paragraph') {
    throw new Error('预期根节点包含段落');
  }
  return first;
}

describe('remarkSectionLinks', () => {
  it('把带或不带“第”的已存在小节引用都转成带子路径的站内链接', () => {
    const p = runOnParagraph('回想第 2.5 节和 5.4 节算过的结论。');
    expect(p.children).toHaveLength(5);
    const link1 = p.children[1];
    const link2 = p.children[3];
    expect(link1?.type).toBe('sectionRef');
    expect(link2?.type).toBe('sectionRef');
    if (link1?.type === 'sectionRef') {
      const ref: SectionRefNode = link1;
      expect(ref.data.hProperties['href']).toBe(
        '/llmlearn/learn/02-attention/scaled-and-multi-head-attention/',
      );
      expect(ref.data.hProperties['className']).toBe('section-ref');
      expect(ref.children[0]?.value).toBe('第 2.5 节');
    }
    if (link2?.type === 'sectionRef') {
      expect(link2.data.hProperties['href']).toBe(
        '/llmlearn/learn/05-pretraining/compute-and-flops/',
      );
      expect(link2.children[0]?.value).toBe('5.4 节');
    }
  });

  it('未成稿的规划小节保持纯文本，不生成死链', () => {
    const p = runOnParagraph('这一话题将在第 11.2 节深入展开。');
    expect(p.children).toHaveLength(1);
    expect(p.children[0]?.type).toBe('text');
  });

  it('不破坏标题里的文字，也不嵌套已有链接', () => {
    const tree: Root = {
      type: 'root',
      children: [
        { type: 'heading', depth: 2, children: [{ type: 'text', value: '回顾第 2.5 节' }] },
        {
          type: 'paragraph',
          children: [
            {
              type: 'link',
              url: 'https://example.com',
              children: [{ type: 'text', value: '详见第 2.5 节' }],
            },
          ],
        },
      ],
    };
    remarkSectionLinks({ sections, hrefFor: (c, s) => `/learn/${c}/${s}/` })(tree);
    expect(tree.children[0]?.type).toBe('heading');
    if (tree.children[0]?.type === 'heading') {
      expect(tree.children[0].children[0]?.type).toBe('text');
    }
  });
});
