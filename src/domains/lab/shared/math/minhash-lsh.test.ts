import { describe, expect, it } from 'vitest';
import {
  compareTextJaccard,
  extractShingles,
  lshApproxThreshold,
  lshExactInflection,
  lshHitProbability,
  sampleLshCurve,
  simulateMinHashConvergence,
  tokenizeForShingles,
} from './minhash-lsh';

describe('minhash-lsh 数学函数', () => {
  it('手算小例子：两句相差一个词的 2-gram 杰卡德相似度应精确匹配', () => {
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

  it('FineWeb 配置（14×8）与极端配置（2×2）的经验阈值、精确拐点与命中概率精确', () => {
    expect(lshApproxThreshold(14, 8)).toBeCloseTo(0.719, 3);
    expect(lshExactInflection(14, 8)).toBeCloseTo(0.708, 3);
    expect(lshHitProbability(lshApproxThreshold(14, 8), 14, 8)).toBeCloseTo(0.6458, 3);

    expect(lshApproxThreshold(2, 2)).toBeCloseTo(0.707, 3);
    expect(lshExactInflection(2, 2)).toBeCloseTo(0.577, 3);
    expect(lshHitProbability(lshApproxThreshold(2, 2), 2, 2)).toBeCloseTo(0.75, 6);

    expect(lshHitProbability(0.8, 14, 8)).toBeCloseTo(0.9235, 3);
    expect(lshHitProbability(0.3, 14, 8)).toBeCloseTo(0.0009, 4);
    expect(lshHitProbability(0.6, 14, 8)).toBeCloseTo(0.2108, 3);
    expect(lshHitProbability(0, 14, 8)).toBe(0);
    expect(lshHitProbability(1, 14, 8)).toBe(1);
  });

  it('MinHash 随机排列估计在 1,000 次试验后收敛到真实杰卡德相似度 0.50', () => {
    const setA = ['苹果', '香蕉', '葡萄'];
    const setB = ['香蕉', '葡萄', '西瓜'];
    const trace = simulateMinHashConvergence(setA, setB, 1000, 20240403);
    expect(trace).toHaveLength(1000);
    const last = trace[trace.length - 1];
    expect(last !== undefined && Math.abs(last.estimate - 0.5) < 0.05).toBe(true);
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
