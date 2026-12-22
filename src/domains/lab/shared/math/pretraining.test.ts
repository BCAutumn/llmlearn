import { describe, expect, it } from 'vitest';
import {
  chinchillaLoss,
  chinchillaOptimalAllocation,
  crossEntropyNats,
  estimateDistributedStaticMemory,
  estimateTrainingCompute,
  estimateTrainingMemory,
  infoBits,
  matmulFlops,
  sequenceCompressionStats,
  simulatePipelineSchedule,
  verifyTensorParallelMlp,
} from './pretraining';

describe('pretraining 第 5 章共用数学函数', () => {
  it('5.1 交叉熵（nats）、信息比特（bits）与困惑度换算精确', () => {
    expect(crossEntropyNats(0.5)).toBeCloseTo(Math.LN2, 6);
    expect(infoBits(0.5)).toBeCloseTo(1, 6);
    expect(infoBits(0.25)).toBeCloseTo(2, 6);

    // 4 个位置都给正确答案 50% 概率：每位置 1 bit，平均损失 ln 2，困惑度精确等于 2
    const stats = sequenceCompressionStats([0.5, 0.5, 0.5, 0.5], 32_768);
    expect(stats.avgBitsPerToken).toBeCloseTo(1, 6);
    expect(stats.perplexity).toBeCloseTo(2, 6);
    expect(stats.compressionRatio).toBeCloseTo(1 / 15, 6);
  });

  it('5.2 Besiroglu（2024）Chinchilla 复现拟合在 5.76e23 FLOPs 下最优配比贴近 70B × 1.4T（~20 词元/参数）', () => {
    const opt = chinchillaOptimalAllocation(5.76e23);
    expect(opt.params / 1e9).toBeCloseTo(72.2, 1);
    expect(opt.tokens / 1e12).toBeCloseTo(1.33, 2);
    expect(opt.tokensPerParam).toBeCloseTo(18.4, 1);
    // 欠训练（280B × 300B）或过小模型（10B × 9.6T）在同一算力下损失均高于最优点
    const gopherLoss = chinchillaLoss(280e9, 5.76e23 / (6 * 280e9));
    const tinyLoss = chinchillaLoss(10e9, 5.76e23 / (6 * 10e9));
    expect(gopherLoss).toBeGreaterThan(opt.loss);
    expect(tinyLoss).toBeGreaterThan(opt.loss);
  });

  it('5.3 矩阵乘法 FLOPs 与 Llama 3 405B 算力/天数估算自洽', () => {
    // (2 × 3) · (3 × 2) = 2 × 2 × 3 × 2 = 24 FLOPs
    expect(matmulFlops(2, 3, 2)).toBe(24);

    // Llama 3 405B: 405.85B 参数、15.6T 词元、126 层、d=16384、S=8192、16384 张 H100、MFU=41%
    const res = estimateTrainingCompute({
      params: 405.85e9,
      tokens: 15.6e12,
      layers: 126,
      dModel: 16_384,
      seqLen: 8192,
      numGpus: 16_384,
      mfu: 0.41,
    });
    expect(res.projectionFlops).toBeCloseTo(3.799e25, -23);
    expect(res.attentionShare).toBeGreaterThan(0.05);
    expect(res.attentionShare).toBeLessThan(0.15);
    // 16384 H100 @ 41% MFU 跑 ~4.1e25 FLOPs 约 71 天（接近 Meta 真实数月训练量级）
    expect(res.wallClockDays).toBeGreaterThan(50);
    expect(res.wallClockDays).toBeLessThan(90);
  });

  it('5.4 Llama 3 8B 仅静态训练状态已达 ~120 GiB 撑爆 80 GiB 单卡，且全层检查点大幅压缩激活显存', () => {
    const noCkpt = estimateTrainingMemory({
      params: 8.03e9,
      layers: 32,
      dModel: 4096,
      queryHeads: 32,
      microBatch: 2,
      seqLen: 4096,
      checkpointMode: 'none',
    });
    const fullCkpt = estimateTrainingMemory({
      params: 8.03e9,
      layers: 32,
      dModel: 4096,
      queryHeads: 32,
      microBatch: 2,
      seqLen: 4096,
      checkpointMode: 'full',
    });

    // 8.03B × 16 bytes / 1024^3 ≈ 119.66 GiB
    expect(noCkpt.staticStateGiB).toBeCloseTo(119.66, 1);
    expect(noCkpt.weightsGiB).toBeCloseTo(14.96, 1);
    expect(noCkpt.optimizerGiB).toBeCloseTo(89.74, 1);
    expect(noCkpt.totalGiB).toBeGreaterThan(80);
    expect(fullCkpt.activationsGiB).toBeLessThan(noCkpt.activationsGiB / 10);
    expect(fullCkpt.recomputeOverheadPct).toBe(33);
  });

  it('5.5 ZeRO-1/2/3 与 4D 并行显存拆解、通信倍数及 TP 跨节点告警精确', () => {
    // Llama 3 8B（8.03B 参数）在 8 张卡上做数据并行
    const dp8 = estimateDistributedStaticMemory({
      params: 8.03e9,
      tp: 1,
      cp: 1,
      pp: 1,
      dp: 8,
      zeroStage: 0,
    });
    const z1 = estimateDistributedStaticMemory({
      params: 8.03e9,
      tp: 1,
      cp: 1,
      pp: 1,
      dp: 8,
      zeroStage: 1,
    });
    const z2 = estimateDistributedStaticMemory({
      params: 8.03e9,
      tp: 1,
      cp: 1,
      pp: 1,
      dp: 8,
      zeroStage: 2,
    });
    const z3 = estimateDistributedStaticMemory({
      params: 8.03e9,
      tp: 1,
      cp: 1,
      pp: 1,
      dp: 8,
      zeroStage: 3,
    });

    expect(dp8.totalStaticGiB).toBeCloseTo(119.66, 1);
    expect(z1.totalStaticGiB).toBeCloseTo(41.13, 1);
    expect(z2.totalStaticGiB).toBeCloseTo(28.04, 1);
    expect(z3.totalStaticGiB).toBeCloseTo(14.96, 1);
    expect(dp8.dpCommMultiplier).toBe(2);
    expect(z1.dpCommMultiplier).toBe(2);
    expect(z2.dpCommMultiplier).toBe(2);
    expect(z3.dpCommMultiplier).toBe(3);

    // Llama 3 405B 128K 配置（TP=8, CP=16, PP=16, DP=8 → 16,384 卡，FSDP）
    const llama405b128k = estimateDistributedStaticMemory({
      params: 405.85e9,
      tp: 8,
      cp: 16,
      pp: 16,
      dp: 8,
      zeroStage: 3,
    });
    expect(llama405b128k.totalGpus).toBe(16_384);
    expect(llama405b128k.totalStaticGiB).toBeCloseTo(5.91, 1);
    expect(llama405b128k.tpExceedsNode).toBe(false);

    const badTp = estimateDistributedStaticMemory({
      params: 405.85e9,
      tp: 16,
      cp: 1,
      pp: 8,
      dp: 8,
      zeroStage: 3,
    });
    expect(badTp.tpExceedsNode).toBe(true);
  });

  it('5.5 张量并行列切 + 行切手算结果与单卡全量计算严格一致', () => {
    const res = verifyTensorParallelMlp();
    expect(res.z1).toEqual([2, -2]);
    expect(res.z2).toEqual([-3, 3]);
    expect(res.h1).toEqual([2, 0]);
    expect(res.h2).toEqual([0, 3]);
    expect(res.y1Partial).toEqual([2, 4]);
    expect(res.y2Partial).toEqual([3, 0]);
    expect(res.tpOutput).toEqual([5, 4]);
    expect(res.singleGpuOutput).toEqual([5, 4]);
  });

  it('5.5 流水线并行模拟气泡率与 1F1B 峰值激活数精确符合 Narayanan 等（2021）公式', () => {
    const naive = simulatePipelineSchedule(4, 8, 'naive');
    expect(naive.bubbleFraction).toBeCloseTo(0.75, 4);

    const gpipe = simulatePipelineSchedule(4, 8, 'gpipe');
    expect(gpipe.bubbleFraction).toBeCloseTo(3 / 11, 4);
    expect(gpipe.peakStoredMicroBatches).toBe(8);

    const oneFOneB = simulatePipelineSchedule(4, 8, '1f1b');
    expect(oneFOneB.bubbleFraction).toBeCloseTo(3 / 11, 4);
    // 1F1B 与 GPipe 气泡率相同，但峰值暂存微批从 m=8 压到 p=4
    expect(oneFOneB.peakStoredMicroBatches).toBe(4);

    const interleaved = simulatePipelineSchedule(4, 8, 'interleaved');
    expect(interleaved.bubbleFraction).toBeCloseTo(3 / 19, 4);
    expect(interleaved.bubbleFraction).toBeCloseTo(interleaved.formulaBubbleFraction, 4);
    expect(interleaved.peakStoredMicroBatches).toBeLessThan(gpipe.peakStoredMicroBatches);
  });
});
