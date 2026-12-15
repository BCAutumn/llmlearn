import { describe, expect, it } from 'vitest';
import {
  BASE_TRAINING_STEPS,
  learningRate,
  learningRateWithoutWarmup,
  peakLearningRate,
} from './lr-schedule';

// 正文和图里的学习率以 10⁻⁴ 为单位
const e4 = (value: number) => Number((value * 1e4).toFixed(2));

describe('论文的学习率公式（正文引用的数）', () => {
  it('峰值在第 4000 步，约 6.99 × 10⁻⁴', () => {
    expect(e4(peakLearningRate())).toBe(6.99);
    expect(learningRate(4000)).toBeCloseTo(peakLearningRate(), 15);
    expect(learningRate(3999)).toBeLessThan(learningRate(4000));
    expect(learningRate(4001)).toBeLessThan(learningRate(4000));
  });

  it('预热阶段线性增加：第 1000 步是峰值的四分之一，约 1.75 × 10⁻⁴', () => {
    expect(e4(learningRate(1000))).toBe(1.75);
    expect(learningRate(1000) / peakLearningRate()).toBeCloseTo(0.25, 12);
  });

  it('之后步数变成 4 倍，学习率减半：第 16000 步约 3.49 × 10⁻⁴', () => {
    expect(e4(learningRate(16000))).toBe(3.49);
    expect(learningRate(16000) / learningRate(4000)).toBeCloseTo(0.5, 12);
  });

  it('训练结束的第 100000 步约 1.40 × 10⁻⁴，是峰值的五分之一', () => {
    expect(e4(learningRate(100000))).toBe(1.4);
    expect(learningRate(100000) / peakLearningRate()).toBeCloseTo(0.2, 12);
  });

  it('不预热的话，第 1 步就是 0.044，约为峰值的 63 倍（√4000 倍）', () => {
    expect(Number(learningRateWithoutWarmup(1).toFixed(3))).toBe(0.044);
    expect(Math.round(learningRateWithoutWarmup(1) / peakLearningRate())).toBe(63);
    expect(learningRateWithoutWarmup(1) / peakLearningRate()).toBeCloseTo(Math.sqrt(4000), 9);
  });

  it('预热结束后，两条曲线重合', () => {
    expect(learningRate(50000)).toBeCloseTo(learningRateWithoutWarmup(50000), 15);
  });

  it('big 模型 d_model = 1024，整条曲线乘以 1/√2，峰值约 4.94 × 10⁻⁴', () => {
    expect(e4(peakLearningRate(1024))).toBe(4.94);
    expect(learningRate(20000, 1024) / learningRate(20000)).toBeCloseTo(Math.SQRT1_2, 12);
  });

  it('预热 1000 步时峰值约 13.98 × 10⁻⁴，纵轴画到 15 就够', () => {
    expect(e4(peakLearningRate(512, 1000))).toBe(13.98);
  });

  it('base 模型 10 万步、每批约 25000 个译文词元：一共约 25 亿次预测', () => {
    expect(BASE_TRAINING_STEPS * 25_000).toBe(2.5e9);
  });

  it('第 0 步没有定义', () => {
    expect(() => learningRate(0)).toThrow();
  });
});
