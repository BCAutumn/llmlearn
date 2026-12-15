import { describe, expect, it } from 'vitest';
import { INITIAL_H, nextWordScores, topWords, VOCABULARY } from './output-layer';

const pct = (ratio: number | undefined) => Math.round((ratio ?? Number.NaN) * 1000) / 10;

describe('输出层（正文引用的数）', () => {
  it('词表有 10 个词，概率加起来是 1', () => {
    expect(VOCABULARY.length).toBe(10);
    const total = nextWordScores(INITIAL_H).reduce((sum, w) => sum + w.probability, 0);
    expect(total).toBeCloseTo(1, 12);
  });

  it('初始的 h = (−1, −2)：“葡萄”得分 7.6 最高，概率 82.4%；“香蕉”第二', () => {
    const [first, second] = topWords(INITIAL_H, 2);
    expect(first?.word).toBe('葡萄');
    expect(Math.round((first?.score ?? 0) * 100) / 100).toBe(7.6);
    expect(pct(first?.probability)).toBe(82.4);
    expect(second?.word).toBe('香蕉');
  });

  it('方向不变、h 缩短一半，最高的概率降到 58.4%：h 越长，分布越尖', () => {
    expect(pct(topWords({ x: -0.5, y: -1 }, 1)[0]?.probability)).toBe(58.4);
  });

  it('h 停在“苹果”旁边 (0.25, −1)，得分最高的却是“芯片”：点积还看长度', () => {
    const [first] = topWords({ x: 0.25, y: -1 }, 1);
    expect(first?.word).toBe('芯片');
  });
});
