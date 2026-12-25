import {
  computeLoadBalanceMetrics,
  simulateLoadBalanceTraining,
  type BalanceSimPoint,
  type BalanceStrategyKey,
  type LoadBalanceMetrics,
} from '../../../shared/math/moe';

export type LoadBalanceTab = 'capacity' | 'dynamics';

export const LOAD_BALANCE_TABS = [
  { key: 'capacity', label: '1. 辅助损失与容量因子丢词' },
  { key: 'dynamics', label: '2. 坍缩 vs. 辅助损失 vs. 动态偏置 bᵢ' },
] as const;

export function isLoadBalanceTab(key: string): key is LoadBalanceTab {
  return key === 'capacity' || key === 'dynamics';
}

export interface LoadPreset {
  readonly key: string;
  readonly label: string;
  readonly counts: readonly [number, number, number, number];
  readonly note: string;
}

export const LOAD_PRESETS: readonly LoadPreset[] = [
  {
    key: 'uniform',
    label: '完全均匀 [25, 25, 25, 25]',
    counts: [25, 25, 25, 25],
    note: '四个专家完全平分 100 个词元：归一化不均衡度达到理论下界 1.00，L_aux = α，CF = 1.0 也不丢词。',
  },
  {
    key: 'mild',
    label: '轻度偏斜 [40, 25, 20, 15]',
    counts: [40, 25, 20, 15],
    note: '真实预训练常见状态：专家 1 略微热门，CF = 1.0 时丢弃 15 个词元，CF = 1.50 可压至仅丢 2 个。',
  },
  {
    key: 'duopoly',
    label: '热门双雄 [48, 42, 6, 4]',
    counts: [48, 42, 6, 4],
    note: '两强垄断局面：后两个专家长期吃不饱，CF = 1.25（容量 32）时有 26% 词元被迫跳过专家层。',
  },
  {
    key: 'collapse',
    label: '严重坍缩 [88, 6, 4, 2]',
    counts: [88, 6, 4, 2],
    note: '典型路由坍缩：专家 1 吞下 88% 流量，归一化不均衡度达 2.91（忽略平滑尾部时为 3.12，理论上限 4.00），CF = 1.25 下 56% 词元被直接丢弃。',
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
  counts: readonly [number, number, number, number],
  alpha: number,
  capacityFactor: number,
): LoadBalanceMetrics {
  // 教学示意中取平均路由概率 P_i 与实际派发比例 f_i 近似一致（略有平滑以反映 softmax 尾部）
  const meanProbs = counts.map((c) => 0.9 * (c / 100) + 0.1 * 0.25);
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
  none: '无均衡约束下，专家 1 凭微小先发优势迅速滚雪球垄断超八成词元，其余专家几乎失能，语言模型最终损失也因有效容量萎缩而停在高位。',
  'aux-balanced':
    'Switch 经典适度辅助损失（α 调得恰当时）成功把最大负载压回 25% 附近，使四个专家充分参与训练，语言模型损失明显优于坍缩基线。',
  'aux-too-strong':
    '辅助损失系数 α 设得过大时，负载均衡梯度与主交叉熵剧烈拔河：虽然负载最快拉平到 25%，但路由器被迫把不匹配的词元乱送出去，最终主损失反被明显拉高。',
  'bias-free':
    'DeepSeek-V3 无辅助损失动态偏置策略：不向总损失塞入干扰梯度，仅在选 Top-K 时给过载专家降偏置 bᵢ、欠载专家升偏置 bᵢ（输出加权仍用原始亲和度），既稳住均衡又取得最低主损失。',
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
