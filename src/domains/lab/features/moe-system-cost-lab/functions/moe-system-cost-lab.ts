import {
  computeEpNodeTraffic,
  computeInferenceBatchProfile,
  expectedActiveExpertFraction,
  moeModelByKey,
  type EpTrafficResult,
  type InferenceBatchProfile,
} from '../../../shared/math/moe';

export type SystemCostTab = 'inference' | 'ep-comm';

export const SYSTEM_COST_TABS = [
  { key: 'inference', label: '1. 推理并发批次与权重读取悖论' },
  { key: 'ep-comm', label: '2. 跨节点 EP All-to-All 与热点控制' },
] as const;

export function isSystemCostTab(key: string): key is SystemCostTab {
  return key === 'inference' || key === 'ep-comm';
}

export const SYSTEM_MODEL_OPTIONS = [
  { key: 'mixtral-8x7b', label: 'Mixtral 8×7B（8 选 2）' },
  { key: 'qwen3-235b-a22b', label: 'Qwen3-235B（128 选 8）' },
  { key: 'deepseek-v3', label: 'DeepSeek-V3（256 选 8）' },
  { key: 'minimax-m4', label: 'MiniMax-M4（384 选 4）' },
] as const;

export const PRECISION_OPTIONS = [
  { key: 'bf16', label: '全量 BF16（2 字节/参）' },
  { key: 'fp4-fp8', label: '路由 FP4 + 其余 FP8（MiniMax-M4 思路）' },
] as const;

export const BATCH_STEPS = [1, 2, 4, 8, 16, 32, 64, 128, 256] as const;

export const NODE_LIMIT_OPTIONS = [
  { key: '8', label: '无限制（最多跨 8 节点）' },
  { key: '4', label: 'M = 4（DeepSeek-V3 节点受限）' },
  { key: '2', label: 'M = 2（强局部限制）' },
] as const;

export const HOT_SKEW_OPTIONS = [
  { key: '1', label: '1.0×（理想均衡）' },
  { key: '2', label: '2.0×（中度热点）' },
  { key: '3', label: '3.0×（重度热点）' },
] as const;

export const ULTRA_EP_OPTIONS = [
  { key: 'off', label: '常规单副本 EP' },
  { key: 'on', label: 'UltraEP 热点动态双副本（MiniMax-M4 思路）' },
] as const;

export function batchFromSliderIndex(idx: number): number {
  const clamped = Math.max(0, Math.min(BATCH_STEPS.length - 1, Math.round(idx)));
  return BATCH_STEPS[clamped] ?? 1;
}

export function buildInferenceView(
  modelKey: string,
  batchSize: number,
  useMixedFp4Fp8: boolean,
): {
  readonly profile: InferenceBatchProfile;
  readonly curvePoints: readonly { readonly x: number; readonly y: number }[];
} {
  const spec = moeModelByKey(modelKey);
  const profile = computeInferenceBatchProfile(spec, batchSize, useMixedFp4Fp8);
  const sampleBatches = [1, 2, 4, 8, 12, 16, 24, 32, 48, 64, 96, 128, 192, 256];
  const curvePoints = sampleBatches.map((b) => ({
    x: b,
    y: expectedActiveExpertFraction(spec.routedExperts, spec.activeRouted, b),
  }));
  return { profile, curvePoints };
}

export function buildEpTrafficView(
  maxNodesPerToken: number,
  hotSkewRatio: number,
  ultraEpReplica: boolean,
): EpTrafficResult {
  // 基准采用 DeepSeek-V3 的 8 节点 × 8 卡（EP=64）、256 选 8 拓扑
  return computeEpNodeTraffic(8, 256, 8, maxNodesPerToken, hotSkewRatio, ultraEpReplica);
}
