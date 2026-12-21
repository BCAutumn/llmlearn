import { describe, expect, it } from 'vitest';
import { DEPTH_CURVE, describeNormPlacement, pointAtDepth } from './norm-placement';

describe('Post-LN 与 Pre-LN 顶层梯度随深度变化模拟', () => {
  it('Post-LN 顶层梯度不随深度明显缩小，末层残差长度恒为 √16 = 4', () => {
    const shallow = pointAtDepth(4);
    const deep = pointAtDepth(24);
    // 复现 Xiong 等（2020）定理 1：Post-LN 顶层梯度与层数基本无关
    expect(deep.postTopGrad).toBeGreaterThan(shallow.postTopGrad * 0.8);
    expect(deep.postTopGrad).toBeLessThan(shallow.postTopGrad * 1.2);
    expect(shallow.postResidualNorm).toBeCloseTo(4, 5);
    expect(deep.postResidualNorm).toBeCloseTo(4, 5);
  });

  it('Pre-LN 顶层梯度随深度按 ~1/√L 显著下降，末层残差流长度随深度增长', () => {
    const shallow = pointAtDepth(4);
    const deep = pointAtDepth(24);
    expect(deep.preTopGrad).toBeLessThan(shallow.preTopGrad * 0.65);
    expect(deep.preTopGrad).toBeLessThan(deep.postTopGrad * 0.5);
    expect(deep.preResidualNorm).toBeGreaterThan(shallow.preResidualNorm * 1.8);
  });

  it('曲线覆盖全部 12 档偶数深度且读数正确', () => {
    expect(DEPTH_CURVE.length).toBe(12);
    const p12 = pointAtDepth(12);
    expect(describeNormPlacement('post-ln', p12)).toContain('残差主干每层都被归一化截断');
    expect(describeNormPlacement('pre-ln', p12)).toContain('额外补一次归一化');
  });
});
