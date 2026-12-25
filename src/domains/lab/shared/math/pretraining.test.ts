import { describe, expect, it } from 'vitest';
import {
  buildLrScheduleComparison,
  buildWsdBranchCurve,
  chinchillaLoss,
  chinchillaOptimalAllocation,
  compareGradientClipping,
  crossEntropyNats,
  estimateClusterReliability,
  estimateDistributedStaticMemory,
  estimateTrainingCompute,
  estimateTrainingMemory,
  evaluateBatchNoiseTradeoff,
  evaluateContextParallelBalance,
  infoBits,
  matmulFlops,
  quantizeFloatFormat,
  sequenceCompressionStats,
  simulatePipelineSchedule,
  simulateWeightSwamping,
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
    // 统一物理时间单位 t_f：交错 1F1B 实际比 1F1B 更快（28.5 t_f < 33 t_f）
    expect(oneFOneB.makespanPhysicalTf).toBeCloseTo(33, 4);
    expect(interleaved.makespanPhysicalTf).toBeCloseTo(28.5, 4);
  });

  it('5.6 浮点量化准确复现 FP16 上溢、FP8 E4M3 溢出与 BF16 微小更新吞噬', () => {
    // 1.002 在 BF16 下间距为 1/128 = 0.0078125，半刻度 0.0039 > 0.002 → 被吞噬回 1.0
    const bf16Small = quantizeFloatFormat(1.002, 'bf16');
    expect(bf16Small.quantized).toBe(1);

    // 70,000 超过 FP16 最大值 65,504 → 上溢 Infinity；BF16 正常表示 70,144
    const fp16High = quantizeFloatFormat(70_000, 'fp16');
    const bf16High = quantizeFloatFormat(70_000, 'bf16');
    expect(fp16High.status).toBe('overflow');
    expect(fp16High.quantized).toBe(Infinity);
    expect(bf16High.status).toBe('normal');
    expect(bf16High.quantized).toBe(70_144);

    // 500 超过 FP8 E4M3 最大值 448 → 无无穷大直接 NaN；E5M2 正常表示
    const e4m3Over = quantizeFloatFormat(500, 'fp8-e4m3');
    const e5m2Ok = quantizeFloatFormat(500, 'fp8-e5m2');
    expect(e4m3Over.status).toBe('overflow');
    expect(Number.isNaN(e4m3Over.quantized)).toBe(true);
    expect(e5m2Ok.status).toBe('normal');

    // 1e-6 在 FP8 E4M3 下溢归零，在 FP16 落入次正规区间，在 BF16 仍为正规数
    expect(quantizeFloatFormat(1e-6, 'fp8-e4m3').status).toBe('underflow');
    expect(quantizeFloatFormat(1e-6, 'fp16').status).toBe('subnormal');
    expect(quantizeFloatFormat(1e-6, 'bf16').status).toBe('normal');

    // IEEE 754 边界校验：FP16 对 65,510 就近舍入到 65,504（不误判溢出），65,520 才溢出；FP32 正确检测上下溢
    expect(quantizeFloatFormat(65_510, 'fp16').status).toBe('normal');
    expect(quantizeFloatFormat(65_510, 'fp16').quantized).toBe(65_504);
    expect(quantizeFloatFormat(65_520, 'fp16').status).toBe('overflow');
    expect(quantizeFloatFormat(1e39, 'fp32').status).toBe('overflow');
    expect(quantizeFloatFormat(1e-46, 'fp32').status).toBe('underflow');

    // 吞噬轨迹：从 1.5 跑 50 步保持在 [1.0, 1.5] 均匀刻度区间（1/128 = 0.0078125）
    const traj = simulateWeightSwamping(1.5, 0.002, 50);
    expect(traj.bf16Stalled).toBe(true);
    expect(traj.finalBf16).toBe(1.5);
    expect(traj.finalFp32).toBeCloseTo(1.4, 3);
    // 步长 0.005 > 0.00391 时，每步跳整格 1/128，50 步精确落于 1.5 - 50/128 = 1.109375
    const over = simulateWeightSwamping(1.5, 0.005, 50);
    expect(over.finalBf16).toBeCloseTo(1.5 - 50 / 128, 5);
  });

  it('5.6 16,384 卡集群按 Llama 3 实测故障率平均每 ~3.1 小时中断一次，快速自动恢复可保 >85% 有效时间', () => {
    const auto = estimateClusterReliability({
      numGpus: 16_384,
      checkpointIntervalMin: 20,
      recoveryTimeMin: 10,
    });
    expect(auto.expectedFaultsPerDay).toBeCloseTo(419 / 54, 2);
    expect(auto.mtbfHours).toBeCloseTo(3.09, 1);
    expect(auto.zeroFaultDayProb).toBeLessThan(0.001);
    expect(auto.effectiveShare).toBeGreaterThan(0.85);

    const manual = estimateClusterReliability({
      numGpus: 16_384,
      checkpointIntervalMin: 120,
      recoveryTimeMin: 90,
    });
    expect(manual.effectiveShare).toBeLessThan(0.5);
  });

  it('5.7 WSD 学习率无缝续训、全局梯度裁剪零方向畸变与临界批次权衡精确', () => {
    // 续训到 1.5 倍预算时：余弦在 1.0 处已跌到 0.1 谷底，WSD 仍在 1.0 高位巡航至 1.2 才退火
    const ext = buildLrScheduleComparison(1.5, 0.2);
    const atOne = ext.find((pt) => Math.abs(pt.progress - 1.0) < 0.02);
    expect(atOne?.cosine).toBeCloseTo(0.1, 1);
    expect(atOne?.wsd).toBeCloseTo(1.0, 2);

    // WSD 原 100% 存盘分叉：起点在 0.85（lr = 1.0），终点在 1.0（lr = 0.0）
    const origBranch = buildWsdBranchCurve(1.0, 0.15);
    expect(origBranch[0]?.progress).toBeCloseTo(0.85, 6);
    expect(origBranch[0]?.lr).toBeCloseTo(1.0, 6);
    expect(origBranch[origBranch.length - 1]?.progress).toBeCloseTo(1.0, 6);
    expect(origBranch[origBranch.length - 1]?.lr).toBeCloseTo(0.0, 6);

    // [3, 4] 模长 5，阈值 c = 1.0：全局裁剪得 [0.6, 0.8]（模长 1.0，方向零偏转），逐分量截断得 [1, 1]（偏转 ~8.13°）
    const clip = compareGradientClipping(3, 4, 1.0);
    expect(clip.rawNorm).toBeCloseTo(5, 6);
    expect(clip.globalClipped[0]).toBeCloseTo(0.6, 6);
    expect(clip.globalClipped[1]).toBeCloseTo(0.8, 6);
    expect(clip.elementClipped).toEqual([1, 1]);
    expect(clip.elementAngleErrorDeg).toBeCloseTo(8.13, 1);

    // 临界批次：B = B_crit 时步数与算力均为 2×；B = 8 B_crit 时步数仅缩到 1.125× 而算力飙到 9×
    const atKnee = evaluateBatchNoiseTradeoff(8, 8);
    expect(atKnee.stepRatio).toBeCloseTo(2, 6);
    expect(atKnee.computeRatio).toBeCloseTo(2, 6);
    expect(atKnee.regime).toBe('knee');

    const huge = evaluateBatchNoiseTradeoff(64, 8);
    expect(huge.stepRatio).toBeCloseTo(1.125, 4);
    expect(huge.computeRatio).toBeCloseTo(9, 4);
    expect(huge.regime).toBe('curvature');
  });

  it('5.8 上下文并行因果掩码：CP=4 顺序切分失衡 7 倍（0.5/1.5/2.5/3.5），Zig-Zag 精确 1.0× 均衡', () => {
    const contig = evaluateContextParallelBalance(4, 'contiguous');
    expect(contig.gpuLoads.map((g) => g.loadUnits)).toEqual([0.5, 1.5, 2.5, 3.5]);
    expect(contig.imbalanceRatio).toBeCloseTo(7, 6);
    expect(contig.idleWasteFraction).toBeCloseTo(1 - 2 / 3.5, 4);

    const zigzag = evaluateContextParallelBalance(4, 'zigzag');
    expect(zigzag.gpuLoads.map((g) => g.loadUnits)).toEqual([2, 2, 2, 2]);
    expect(zigzag.imbalanceRatio).toBeCloseTo(1, 6);
    expect(zigzag.idleWasteFraction).toBeCloseTo(0, 6);

    // CP=8 时顺序切分最慢卡是最快卡的 15 倍，Zig-Zag 依然严格 1.0×
    expect(evaluateContextParallelBalance(8, 'contiguous').imbalanceRatio).toBeCloseTo(15, 6);
    expect(evaluateContextParallelBalance(8, 'zigzag').imbalanceRatio).toBeCloseTo(1, 6);
  });
});
