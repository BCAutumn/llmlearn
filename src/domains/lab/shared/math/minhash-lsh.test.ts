import { describe, expect, it } from 'vitest';
import {
  compareTextJaccard,
  extractShingles,
  lshHitProbability,
  lshInflectionThreshold,
  sampleLshCurve,
  tokenizeForShingles,
} from './minhash-lsh';

describe('minhash-lsh 数学函数', () => {
  it('手算小例子：两句相差一个词的 2-gram 杰卡德相似度应精确匹配', () => {
    // A: "the cat sat on mat" -> 4 个 2-gram: "the cat", "cat sat", "sat on", "on mat"
    // B: "the dog sat on mat" -> 4 个 2-gram: "the dog", "dog sat", "sat on", "on mat"
    // 交集 2 个，并集 6 个 -> 2/6 = 1/3
    const res = compareTextJaccard('The cat sat on mat.', 'The dog sat on mat.', 2);
    expect(res.intersectionSize).toBe(2);
    expect(res.unionSize).toBe(6);
    expect(res.similarity).toBeCloseTo(1 / 3, 6);
  });

  it('中文句子按单字提取 n-gram 正常工作', () => {
    const tokens = tokenizeForShingles('今天天气真好，我们去公园。');
    const shingles = extractShingles(tokens, 3);
    expect(shingles[0]).toBe('今天天');
    expect(shingles).toHaveLength(tokens.length - 2);
  });

  it('FineWeb 配置（14 bands × 8 rows = 112 哈希）的拐点与命中概率精确', () => {
    expect(lshInflectionThreshold(14, 8)).toBeCloseTo(0.719, 3);
    expect(lshHitProbability(0.8, 14, 8)).toBeCloseTo(0.9235, 3);
    expect(lshHitProbability(0.3, 14, 8)).toBeCloseTo(0.0009, 4);
    expect(lshHitProbability(0, 14, 8)).toBe(0);
    expect(lshHitProbability(1, 14, 8)).toBe(1);
  });

  it('sampleLshCurve 生成单调递增曲线', () => {
    const pts = sampleLshCurve(14, 8, 50);
    expect(pts).toHaveLength(51);
    for (let i = 1; i < pts.length; i++) {
      const prev = pts[i - 1];
      const curr = pts[i];
      expect(prev !== undefined && curr !== undefined && curr.y >= prev.y).toBe(true);
    }
  });
});
