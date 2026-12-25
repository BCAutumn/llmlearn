import { describe, expect, it } from 'vitest';
import {
  chooseExactOrApprox,
  computeEpNodeTraffic,
  computeGranularityConfig,
  computeInferenceBatchProfile,
  computeLoadBalanceMetrics,
  computeMoeModelStats,
  computeRouterStep,
  expectedActiveExpertFraction,
  log10Choose,
  moeModelByKey,
  simulateLoadBalanceTraining,
} from './moe';

describe('第 6 章 MoE 共用数学库', () => {
  it('精确复现 5 款开源 MoE 模型的总参数量与激活参数量', () => {
    const mixtral = computeMoeModelStats(moeModelByKey('mixtral-8x7b'));
    expect(mixtral.totalParamsB).toBeCloseTo(46.7, 1);
    expect(mixtral.activeParamsB).toBeCloseTo(12.88, 1);
    expect(mixtral.routerParamsM).toBeCloseTo(1.05, 2);
    expect(mixtral.ffnSharePct).toBeCloseTo(96.6, 1);

    const olmoe = computeMoeModelStats(moeModelByKey('olmoe-1b-7b'));
    expect(olmoe.totalParamsB).toBeCloseTo(6.92, 2);
    expect(olmoe.activeParamsB).toBeCloseTo(1.28, 2);
    expect(olmoe.activeNoEmbB).toBeCloseTo(1.08, 2);

    const qwen30 = computeMoeModelStats(moeModelByKey('qwen3-30b-a3b'));
    expect(qwen30.totalParamsB).toBeCloseTo(30.53, 1);
    expect(qwen30.activeParamsB).toBeCloseTo(3.35, 1);

    const qwen235 = computeMoeModelStats(moeModelByKey('qwen3-235b-a22b'));
    expect(qwen235.totalParamsB).toBeCloseTo(235.09, 1);
    expect(qwen235.activeParamsB).toBeCloseTo(22.19, 1);

    const dsv3 = computeMoeModelStats(moeModelByKey('deepseek-v3'));
    expect(dsv3.totalParamsB).toBeCloseTo(671.03, 1);
    expect(dsv3.activeParamsB).toBeCloseTo(37.55, 1);
    expect(dsv3.ffnSharePct).toBeCloseTo(98.0, 1);

    const m4 = computeMoeModelStats(moeModelByKey('minimax-m4'));
    expect(m4.totalParamsB).toBe(2740);
    expect(m4.activeParamsB).toBe(66);
    expect(m4.routedFfnTotalB).toBeGreaterThan(2700);
    expect(m4.activeRatio).toBeCloseTo(66 / 2740, 4);
  });

  it('4 专家路由器手算打分、Top-K 与梯度通断检验', () => {
    // 输入 [1.0, 0.5] 时打分精确为 [1.60, 0.95, -0.50, 0.40]
    const top2 = computeRouterStep([1.0, 0.5], 2, 'softmax-topk', true);
    expect(top2.logits[0]).toBeCloseTo(1.6, 6);
    expect(top2.logits[1]).toBeCloseTo(0.95, 6);
    expect(top2.logits[2]).toBeCloseTo(-0.5, 6);
    expect(top2.logits[3]).toBeCloseTo(0.4, 6);
    expect(top2.selectedIndices).toEqual([0, 1]);
    expect((top2.gateWeights[0] ?? 0) + (top2.gateWeights[1] ?? 0)).toBeCloseTo(1.0, 6);
    expect(top2.hasRouterGradient).toBe(true);

    // Top-2 下 Switch/OLMoE 不二次归一与 Mixtral 重归一数值清晰不同（P0-8）
    const top2Switch = computeRouterStep([1.0, 0.5], 2, 'softmax-all', true);
    expect((top2Switch.gateWeights[0] ?? 0) + (top2Switch.gateWeights[1] ?? 0)).toBeLessThan(0.85);
    expect(top2Switch.gateWeights[0]).not.toBeCloseTo(top2.gateWeights[0] ?? 0, 2);
    expect(top2Switch.hasRouterGradient).toBe(true);

    // Top-1 若先截断再 softmax 恒等于 1.0，梯度断掉；先全专家 softmax 则保留 < 1 可导权重
    const top1Trap = computeRouterStep([1.0, 0.5], 1, 'softmax-topk', true);
    expect(top1Trap.gateWeights[0]).toBeCloseTo(1.0, 6);
    expect(top1Trap.hasRouterGradient).toBe(false);

    const top1Switch = computeRouterStep([1.0, 0.5], 1, 'softmax-all', true);
    expect(top1Switch.gateWeights[0]).toBeLessThan(1.0);
    expect(top1Switch.hasRouterGradient).toBe(true);

    // 关闭门控加权时路由梯度同样断开
    const hardGate = computeRouterStep([1.0, 0.5], 2, 'softmax-topk', false);
    expect(hardGate.hasRouterGradient).toBe(false);
  });

  it('Switch 负载均衡损失与容量因子丢词精确验证', () => {
    // 完全均匀：f_i = P_i = 0.25 => L_aux = α · 4 · (4 × 0.0625) = α
    const uniform = computeLoadBalanceMetrics(
      [25, 25, 25, 25],
      [0.25, 0.25, 0.25, 0.25],
      0.01,
      1.0,
    );
    expect(uniform.imbalanceIndex).toBeCloseTo(1.0, 6);
    expect(uniform.auxLoss).toBeCloseTo(0.01, 6);
    expect(uniform.totalDropped).toBe(0);

    // 完全坍缩到 1 个专家：L_aux = α · 4 = 0.04；CF=1.25 时容量=32，丢弃 68 词元
    const collapsed = computeLoadBalanceMetrics([100, 0, 0, 0], [1, 0, 0, 0], 0.01, 1.25);
    expect(collapsed.imbalanceIndex).toBeCloseTo(4.0, 6);
    expect(collapsed.auxLoss).toBeCloseTo(0.04, 6);
    expect(collapsed.expertCapacity).toBe(32);
    expect(collapsed.totalDropped).toBe(68);
    expect(collapsed.uniformRefAuxLoss).toBeCloseTo(0.01, 6);

    // f ≠ P 反例：2 专家 4 词元 Top-1，f = [0.75, 0.25], P = [0.385, 0.615] => 2*(0.75*0.385 + 0.25*0.615) = 0.885 < 1.00
    const counter = computeLoadBalanceMetrics([3, 1], [0.385, 0.615], 0.01, 1.0);
    expect(counter.imbalanceIndex).toBeCloseTo(0.885, 6);
    expect(counter.imbalanceIndex).toBeLessThan(1.0);
  });

  it('负载机理仿真清晰呈现无约束坍缩与均衡策略压低最大负载的差异', () => {
    const none = simulateLoadBalanceTraining('none');
    const balanced = simulateLoadBalanceTraining('aux-balanced');
    const biasFree = simulateLoadBalanceTraining('bias-free');
    const lastNone = none[none.length - 1];
    const lastBalanced = balanced[balanced.length - 1];
    const lastBias = biasFree[biasFree.length - 1];
    expect(lastNone).toBeDefined();
    expect(lastBalanced).toBeDefined();
    expect(lastBias).toBeDefined();
    if (!lastNone || !lastBalanced || !lastBias) return;

    expect(lastNone.maxLoad).toBeGreaterThan(0.7);
    expect(lastBalanced.maxLoad).toBeLessThan(0.4);
    expect(lastBias.maxLoad).toBeLessThan(0.32);
  });

  it('细粒度组合数与批次推理专家命中率准确', () => {
    expect(chooseExactOrApprox(8, 2)).toBe(28);
    expect(chooseExactOrApprox(16, 2)).toBe(120);
    expect(chooseExactOrApprox(64, 8)).toBe(4426165368);
    expect(log10Choose(256, 8)).toBeCloseTo(14.613, 2);

    // Mixtral E=8, K=2: B=1 -> 25%, B=16 -> ~99.0%
    expect(expectedActiveExpertFraction(8, 2, 1)).toBeCloseTo(0.25, 6);
    expect(expectedActiveExpertFraction(8, 2, 16)).toBeCloseTo(0.98998, 4);
    // DeepSeek-V3 E=256, K=8: B=128 -> ~98.3%
    expect(expectedActiveExpertFraction(256, 8, 128)).toBeCloseTo(0.9828, 3);
  });

  it('6.4 细粒度切分与共享专家组合计算精确', () => {
    const coarse = computeGranularityConfig(1, 0);
    expect(coarse.combinationsExact).toBe(28);
    expect(coarse.gainOverCoarse).toBeCloseTo(1, 5);

    const fine4 = computeGranularityConfig(4, 0);
    expect(fine4.routedTotal).toBe(32);
    expect(fine4.routedActive).toBe(8);
    expect(fine4.combinationsExact).toBe(10518300);

    const fine4Shared1 = computeGranularityConfig(4, 1);
    expect(fine4Shared1.routedTotal).toBe(31);
    expect(fine4Shared1.routedActive).toBe(7);
    expect(fine4Shared1.combinationsExact).toBe(2629575);
  });

  it('6.5 推理批次算术强度、显存二进制 TiB 与 DeepSeek-V3 节点受限 EP 精确回归（P0-1/2/6/7）', () => {
    const dsv3 = moeModelByKey('deepseek-v3');
    const b1 = computeInferenceBatchProfile(dsv3, 1, false);
    const b128 = computeInferenceBatchProfile(dsv3, 128, false);
    expect(b1.expectedRoutedHitRatio).toBeCloseTo(8 / 256, 4);
    expect(b128.expectedRoutedHitRatio).toBeGreaterThan(0.98);
    expect(b128.arithmeticIntensity).toBeCloseTo(7.29, 1);
    expect(b128.denseEquivIntensity).toBeCloseTo(128.0, 1);

    // 复核 Mixtral 8×7B 单步读取 vs 平均每输出词元读取（B=1: 23.99, B=16: 5.38, B=128: 0.68 GiB/词元）
    const mixtral = moeModelByKey('mixtral-8x7b');
    const mB1 = computeInferenceBatchProfile(mixtral, 1, false);
    const mB16 = computeInferenceBatchProfile(mixtral, 16, false);
    const mB128 = computeInferenceBatchProfile(mixtral, 128, false);
    expect(mB1.bytesReadGiB).toBeCloseTo(23.99, 1);
    expect(mB1.avgBytesReadPerTokenGiB).toBeCloseTo(23.99, 1);
    expect(mB16.bytesReadGiB).toBeCloseTo(86.15, 1);
    expect(mB16.avgBytesReadPerTokenGiB).toBeCloseTo(5.38, 1);
    expect(mB128.bytesReadGiB).toBeCloseTo(86.99, 1);
    expect(mB128.avgBytesReadPerTokenGiB).toBeCloseTo(0.68, 1);

    // 锁定 6.5 表全表精确二进制 GiB/TiB 与 FP4/FP8 数值（P0-2）
    const mixStats = computeMoeModelStats(moeModelByKey('mixtral-8x7b'));
    const q235Stats = computeMoeModelStats(moeModelByKey('qwen3-235b-a22b'));
    const dsv3Stats = computeMoeModelStats(dsv3);
    const m4Stats = computeMoeModelStats(moeModelByKey('minimax-m4'));
    expect(mixStats.mixedFp4Fp8GiB).toBeCloseTo(22.5, 1);
    expect(q235Stats.mixedFp4Fp8GiB).toBeCloseTo(113.2, 1);
    expect(dsv3Stats.bf16TotalGiB / 1024).toBeCloseTo(1.22, 2);
    expect(dsv3Stats.mixedFp4Fp8GiB).toBeCloseTo(320.4, 1);
    expect(m4Stats.bf16TotalGiB / 1024).toBeCloseTo(4.98, 2);
    expect(m4Stats.trainStaticTotalGiB / 1024).toBeCloseTo(39.87, 2);
    expect(m4Stats.mixedFp4Fp8GiB / 1024).toBeCloseTo(1.26, 2);

    // P0-7：MiniMax-M4 在 B=1 BF16 下算术强度必须严格遵守物理守恒上限 1.00 FLOPs/Byte
    const m4B1 = computeInferenceBatchProfile(moeModelByKey('minimax-m4'), 1, false);
    expect(m4B1.arithmeticIntensity).toBeCloseTo(1.0, 2);

    // P0-6：DeepSeek-V3 8 节点 256 选 8：无限制期望命中 5.29、最坏远端 7；M=4 精确超几何期望 3.63、最坏远端 4（降 42.9%）
    const m8 = computeEpNodeTraffic(8, 256, 8, 8, 2.5, false);
    expect(m8.expectedNodesHit).toBeCloseTo(5.29, 2);
    expect(m8.worstCaseRemoteNodes).toBe(7);

    const m4 = computeEpNodeTraffic(8, 256, 8, 4, 2.5, false);
    expect(m4.expectedNodesHit).toBeCloseTo(3.63, 2);
    expect(m4.worstCaseTargetNodes).toBe(4);
    expect(m4.worstCaseRemoteNodes).toBe(4);
    expect(m4.targetNodeReductionPct).toBeCloseTo(50.0, 1);
    expect(m4.crossNodeReductionPct).toBeCloseTo((3 / 7) * 100, 1);

    const m4Ultra = computeEpNodeTraffic(8, 256, 8, 4, 2.5, true);
    expect(m4Ultra.stragglerSlowdown).toBeLessThan(m4.stragglerSlowdown);
  });
});
