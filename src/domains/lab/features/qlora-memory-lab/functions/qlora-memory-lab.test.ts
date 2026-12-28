import { describe, expect, it } from 'vitest';
import {
  findNearestLevel,
  getNf4Benchmark,
  getQloraComparison,
  NF4_QUANT_LEVELS,
  simulateOutlierCrushing,
  UNIFORM_INT4_LEVELS,
} from './qlora-memory-lab';

describe('qlora-memory-lab 逻辑测试', () => {
  it('LLaMA 65B 在 QLoRA 论文真实配置 r=64（线性 NF4 + 嵌入 BF16 + 分页 8-bit 优化器）下稳入单张 48 GiB 卡', () => {
    const res16 = getQloraComparison('llama1-65b', 16);
    const res64 = getQloraComparison('llama1-65b', 64);
    expect(res16.full.totalGiB).toBeGreaterThan(950);
    expect(res16.lora.fits48GiB).toBe(false);
    expect(res16.qlora.fits48GiB).toBe(true);
    expect(res64.qlora.fits48GiB).toBe(true);
    expect(res64.qlora.unquantizedEmbedGiB).toBeGreaterThan(0.9);
    expect(res64.dqSavedGiB).toBeCloseTo(2.812, 2);
  });

  it('NF4 在 0 附近步距更密，对正态权重均方误差显著低于均匀 INT4', () => {
    const bench = getNf4Benchmark();
    expect(bench.mseReductionPct).toBeCloseTo(28.1, 1);
    const nearZero = 0.08;
    const nf4Snap = findNearestLevel(nearZero, NF4_QUANT_LEVELS);
    const int4Snap = findNearestLevel(nearZero, UNIFORM_INT4_LEVELS);
    expect(nf4Snap.absErr).toBeLessThan(int4Snap.absErr);
  });

  it('离群首富挤压实验：无离群值时两者相等，首富达到 10.0 时整矩阵误差暴涨约 9 倍且多数普通权重归零', () => {
    const calm = simulateOutlierCrushing(0.5);
    expect(calm.errorInflationRatio).toBeCloseTo(1, 5);
    expect(calm.blockUniqueBuckets).toBe(6);

    const extreme = simulateOutlierCrushing(10.0);
    expect(extreme.wholeCrushedToZero).toBeGreaterThanOrEqual(4);
    expect(extreme.blockUniqueBuckets).toBe(6);
    expect(extreme.errorInflationRatio).toBeGreaterThan(8);
  });
});
