import { describe, expect, it } from 'vitest';
import { CONTEXT_CASES, evaluateCaseTier } from './compression-predictor';

describe('compression-predictor 预测与压缩阶梯验证', () => {
  it('在全部 4 类语境上，理解语境的模型比特代价与交叉熵均严格低于无语境词频与均匀乱猜', () => {
    for (const c of CONTEXT_CASES) {
      const u = evaluateCaseTier(c, 'uniform');
      const g = evaluateCaseTier(c, 'unigram');
      const ctx = evaluateCaseTier(c, 'context');
      expect(u.bits).toBeCloseTo(15, 4);
      expect(g.bits).toBeLessThan(u.bits);
      expect(ctx.bits).toBeLessThan(g.bits);
      expect(ctx.nats).toBeLessThan(g.nats);
    }
  });
});
