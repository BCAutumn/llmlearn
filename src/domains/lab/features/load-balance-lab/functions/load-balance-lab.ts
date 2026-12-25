import {
  computeLoadBalanceMetrics,
  simulateLoadBalanceTraining,
  type BalanceSimPoint,
  type BalanceStrategyKey,
  type LoadBalanceMetrics,
} from '../../../shared/math/moe';

export type LoadBalanceTab = 'capacity' | 'dynamics';

export const LOAD_BALANCE_TABS = [
  { key: 'capacity', label: '1. 辅助损失、fᵢ vs Pᵢ 反例与容量丢词' },
  { key: 'dynamics', label: '2. 坍缩 vs. 辅助损失 vs. 动态偏置 bᵢ（机理示意）' },
] as const;

export function isLoadBalanceTab(key: string): key is LoadBalanceTab {
  return key === 'capacity' || key === 'dynamics';
}

export interface LoadPreset {
  readonly key: string;
  readonly label: string;
  readonly counts: readonly number[];
  /** 若提供显式平均路由概率 P_i，则独立于 f_i 传入（用于演示 f ≠ P 反例）；否则按 0.9 f_i + 0.1/E 近似。 */
  readonly explicitMeanProbs?: readonly number[];
  readonly note: string;
}

export const LOAD_PRESETS: readonly LoadPreset[] = [
  {
    key: 'uniform',
    label: '完全均匀 [25, 25, 25, 25]',
    counts: [25, 25, 25, 25],
    note: '四个专家完全平分 100 个词元：fᵢ = Pᵢ = 0.25，E·ΣfᵢPᵢ 恰好等于完全均匀参考值 1.00，L_aux = α，CF = 1.0 也不丢词。',
  },
  {
    key: 'mild',
    label: '轻度偏斜 [40, 25, 20, 15]',
    counts: [40, 25, 20, 15],
    note: '常见偏斜状态：专家 1 略微热门，CF = 1.25（容量 32）时丢弃 8 个词元，CF = 1.50（容量 38）时压至丢 2 个。',
  },
  {
    key: 'collapse',
    label: '严重坍缩 [88, 6, 4, 2]',
    counts: [88, 6, 4, 2],
    note: '典型路由坍缩：专家 1 吞下 88% 流量，含平滑尾部时 E·ΣfᵢPᵢ 达 2.91（上限 4.00），CF = 1.25 下 56% 词元被直接丢弃。',
  },
  {
    key: 'mismatch-counterexample',
    label: 'f ≠ P 反例（2 专家 4 词：0.885 < 1）',
    counts: [3, 1],
    explicitMeanProbs: [0.385, 0.615],
    note: '手算反例：2 专家 4 词元 Top-1，前 3 词概率 [0.51, 0.49]→A、第 4 词 [0.01, 0.99]→B，得 f = [0.75, 0.25] 而 P = [0.385, 0.615]，于是 E·ΣfᵢPᵢ = 2×(0.75×0.385 + 0.25×0.615) = 0.885 < 1.00。可见负载并不均匀，1.00 只是 f = P 均匀时的参考值而非严格数学下界。',
  },
] as const;

export const ALPHA_OPTIONS = [
  { key: '0.001', label: 'α = 0.001' },
  { key: '0.01', label: 'α = 0.01（Switch 经典）' },
  { key: '0.1', label: 'α = 0.1' },
] as const;

export const STRATEGY_OPTIONS = [
  { key: 'none', label: '1. 无均衡（马太坍缩）' },
  { key: 'aux-balanced', label: '2. 适度辅助损失' },
  { key: 'aux-too-strong', label: '3. 过强辅助损失' },
  { key: 'bias-free', label: '4. 无辅助损失动态偏置 bᵢ（DeepSeek-V3）' },
] as const;

export function isBalanceStrategy(key: string): key is BalanceStrategyKey {
  return (
    key === 'none' || key === 'aux-balanced' || key === 'aux-too-strong' || key === 'bias-free'
  );
}

/** 调整专家 1 的词元数（25..97），将其余词元按近似递减比例分摊给专家 2–4，保持总批次 T = 100。 */
export function buildCountsFromExpert0(
  expert0Tokens: number,
): readonly [number, number, number, number] {
  const c0 = Math.max(25, Math.min(97, Math.round(expert0Tokens)));
  const rem = 100 - c0;
  const c1 = Math.round(rem * 0.45);
  const c2 = Math.round(rem * 0.33);
  const c3 = Math.max(0, rem - c1 - c2);
  return [c0, c1, c2, c3];
}

export function evaluateCapacityScenario(
  counts: readonly number[],
  alpha: number,
  capacityFactor: number,
  explicitMeanProbs?: readonly number[],
): LoadBalanceMetrics {
  const total = counts.reduce((a, b) => a + b, 0);
  const e = counts.length;
  // 若传入显式平均路由概率 P_i（如 f ≠ P 反例），直接使用；否则按近似对齐 f_i 加 10% 均匀尾部估算
  const meanProbs =
    explicitMeanProbs && explicitMeanProbs.length === e
      ? explicitMeanProbs
      : counts.map((c) => 0.9 * (total > 0 ? c / total : 1 / e) + 0.1 * (1 / e));
  return computeLoadBalanceMetrics(counts, meanProbs, alpha, capacityFactor);
}

export interface StrategySummary {
  readonly key: BalanceStrategyKey;
  readonly points: readonly BalanceSimPoint[];
  readonly finalMaxLoad: number;
  readonly finalLmLoss: number;
  readonly verdict: string;
}

const STRATEGY_VERDICTS: Readonly<Record<BalanceStrategyKey, string>> = {
  none: '机理示意：无均衡约束下，专家 1 凭微小先发优势通过马太效应垄断多数词元，其余专家利用率大幅萎缩。',
  'aux-balanced':
    '机理示意：适度辅助损失（α 调得合适时）可将最大负载拉回 25% 附近，在控制坍缩与轻微梯度干扰之间取得平衡。',
  'aux-too-strong':
    '机理示意：若辅助损失系数 α 过大，负载均衡梯度会与主交叉熵剧烈拔河——负载最快拉平，但路由器被迫做出偏离语义的派发。',
  'bias-free':
    '机理示意：DeepSeek-V3 无辅助损失动态偏置在选 Top-K 时微调 bᵢ、输出加权仍用原亲和度，设计目的是减少辅助梯度对主目标的直接干扰（实际收益仍取决于规模与任务，不能仅凭简化仿真下绝对结论）。',
};

export function runStrategyComparison(active: BalanceStrategyKey): {
  readonly activeSummary: StrategySummary;
  readonly allFinal: readonly StrategySummary[];
} {
  const keys: readonly BalanceStrategyKey[] = [
    'none',
    'aux-balanced',
    'aux-too-strong',
    'bias-free',
  ];
  const allFinal = keys.map((key): StrategySummary => {
    const points = simulateLoadBalanceTraining(key, 50);
    const last = points[points.length - 1];
    return {
      key,
      points,
      finalMaxLoad: last ? last.maxLoad : 0.25,
      finalLmLoss: last ? last.lmLoss : 2.5,
      verdict: STRATEGY_VERDICTS[key],
    };
  });
  const activeSummary = allFinal.find((s) => s.key === active) ?? allFinal[0];
  if (!activeSummary) throw new Error('Strategy list cannot be empty');
  return { activeSummary, allFinal };
}
