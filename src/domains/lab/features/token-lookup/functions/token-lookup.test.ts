import { describe, expect, it } from 'vitest';
import { TOY_DIMENSION, TOY_SENTENCES, TOY_VOCABULARY } from '../definitions/toy-vocabulary';
import { lookUp, positionsOf } from './token-lookup';

describe('查表实验的玩具数据', () => {
  it('每个例句的每个词元都在词表里，向量维度一致', () => {
    for (const sentence of TOY_SENTENCES) {
      expect(sentence.tokens.join('')).toBe(sentence.text);
      expect(() => lookUp(sentence.tokens, TOY_VOCABULARY)).not.toThrow();
    }
    for (const entry of TOY_VOCABULARY) expect(entry.vector).toHaveLength(TOY_DIMENSION);
  });

  it('词表里没有重复的词元，否则同一个词元会有两个编号', () => {
    const tokens = TOY_VOCABULARY.map((entry) => entry.token);
    expect(new Set(tokens).size).toBe(tokens.length);
  });
});

describe('查表', () => {
  it('正文：第一句里的两个“苹果”在 X 的第 3 行和第 7 行，两行逐位相同', () => {
    const first = TOY_SENTENCES[0];
    if (first === undefined) throw new Error('缺少例句');
    const { ids, rows } = lookUp(first.tokens, TOY_VOCABULARY);
    expect(rows).toHaveLength(7);
    expect(positionsOf(ids, 3)).toEqual([3, 7]);
    expect(rows[2]).toEqual(rows[6]);
  });

  it('不在词表里的词元会报错', () => {
    expect(() => lookUp(['香蕉'], TOY_VOCABULARY)).toThrow('香蕉');
  });
});

describe('正文里关于论文的算术', () => {
  it('嵌入矩阵约 37000 × 512 ≈ 1900 万个数，约占基础模型 6500 万参数的 29%', () => {
    const entries = 37000 * 512;
    expect(entries).toBe(18_944_000);
    expect(Math.round((entries / 65_000_000) * 100)).toBe(29);
  });

  it('√512 ≈ 22.6', () => {
    expect(Number(Math.sqrt(512).toFixed(1))).toBe(22.6);
  });
});
