import { describe, expect, it } from 'vitest';
import { buildTutorPrompt } from './build-prompt';

const conceptTopic = {
  kind: 'concept',
  name: '点积',
  en: 'dot product',
  summary: '对应位置相乘再相加。',
  body: '对 $a$ 和 $b$，点积是 $a \\cdot b = a_1 b_1 + a_2 b_2$。',
} as const;

describe('问 AI 的提示词', () => {
  it('把教材定义原文交给 AI，并要求以它为准', () => {
    const prompt = buildTutorPrompt({
      bookTitle: '从零读懂大模型',
      topic: conceptTopic,
      question: '为什么点积能表示相似度？',
      profile: { background: 'evaluation' },
    });
    expect(prompt).toContain(conceptTopic.body);
    expect(prompt).toContain('请以此为准');
    expect(prompt).toContain('我的问题：为什么点积能表示相似度？');
    expect(prompt).toContain('背景：做评测');
    expect(prompt).toContain('不要写代码');
  });

  it('没有写问题时，请 AI 换个方式讲', () => {
    const prompt = buildTutorPrompt({
      bookTitle: '书',
      topic: conceptTopic,
      question: '   ',
      profile: { background: 'student' },
    });
    expect(prompt).toContain('请用另一种方式给我讲一遍。');
    expect(prompt).not.toContain('我的问题：');
  });

  it('问整个小节时带上章节位置和本节用到的概念', () => {
    const prompt = buildTutorPrompt({
      bookTitle: '书',
      topic: {
        kind: 'section',
        number: '2.2',
        title: '数学热身',
        lede: '三样东西。',
        chapterTitle: '第 2 章 精读论文',
        concepts: ['点积', 'softmax'],
      },
      question: '',
      profile: { background: 'data' },
    });
    expect(prompt).toContain('第 2 章 精读论文，第 2.2 节「数学热身」');
    expect(prompt).toContain('这一节用到的概念：点积、softmax');
  });
});
