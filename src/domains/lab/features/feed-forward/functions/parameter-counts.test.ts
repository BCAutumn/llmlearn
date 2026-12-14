import { describe, expect, it } from 'vitest';
import {
  attentionWeights,
  feedForwardBiases,
  feedForwardWeights,
  layerNormParameters,
} from './parameter-counts';

// 论文 base 模型：d_model = 512，d_ff = 2048（论文 §3.3）
const D = 512;
const D_FF = 2048;

describe('一层的参数个数', () => {
  it('注意力 1,048,576 个权重，前馈网络 2,097,152 个，正好两倍', () => {
    expect(attentionWeights(D)).toBe(1_048_576);
    expect(feedForwardWeights(D, D_FF)).toBe(2_097_152);
    expect(feedForwardWeights(D, D_FF)).toBe(2 * attentionWeights(D));
  });

  it('d_ff = 4d 时，前馈网络是 8d²，占两个子层权重的三分之二', () => {
    for (const d of [64, 512, 1024]) {
      expect(feedForwardWeights(d, 4 * d)).toBe(8 * d * d);
      const share =
        feedForwardWeights(d, 4 * d) / (feedForwardWeights(d, 4 * d) + attentionWeights(d));
      expect(share).toBeCloseTo(2 / 3, 12);
    }
  });

  it('偏置和层归一化参数只有几千个', () => {
    expect(feedForwardBiases(D, D_FF)).toBe(2560);
    expect(layerNormParameters(D)).toBe(2048);
    expect(feedForwardBiases(D, D_FF) + layerNormParameters(D)).toBeLessThan(10_000);
  });
});
