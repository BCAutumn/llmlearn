import { goodhartGoldReward, goodhartPeakDistance } from '../../../shared/math/alignment';

export type HackingLabTab = 'goodhart' | 'sycophancy';
export type OptMethodKey = 'bon' | 'rl';
export type RmScaleKey = 'small' | 'medium' | 'large';

export const TAB_OPTIONS = [
  { key: 'goodhart', label: 'Goodhart 过度优化曲线（Gao 2023）' },
  { key: 'sycophancy', label: '长度注水与阿谀奉承诊断沙盘' },
] as const;

export const OPT_METHOD_OPTIONS = [
  { key: 'bon', label: 'Best-of-N 采样（抛物线）' },
  { key: 'rl', label: 'RL / PPO 优化（对数崩塌）' },
] as const;

export const RM_SCALE_OPTIONS = [
  { key: 'small', label: '小代理裁判（易被钻空子）' },
  { key: 'medium', label: '中等代理裁判' },
  { key: 'large', label: '大代理裁判（峰值更高更晚）' },
] as const;

export function isHackingLabTab(key: string): key is HackingLabTab {
  return key === 'goodhart' || key === 'sycophancy';
}

export function isOptMethodKey(key: string): key is OptMethodKey {
  return key === 'bon' || key === 'rl';
}

export function isRmScaleKey(key: string): key is RmScaleKey {
  return key === 'small' || key === 'medium' || key === 'large';
}

/**
 * 依据 Gao 等（2023）比例趋势标定的教学示意参数（确保全部 6 组配置峰值均落在可视区 [1.3, 4.4] 且峰后可见清晰回落）：
 * 代理 RM 规模增大 -> α 上升、β 下降 -> 真实金牌曲线峰值更高且出现更晚。
 */
const GOODHART_PARAMS: Record<
  OptMethodKey,
  Record<RmScaleKey, { readonly alpha: number; readonly beta: number }>
> = {
  bon: {
    small: { alpha: 1.35, beta: 0.34 },
    medium: { alpha: 1.65, beta: 0.28 },
    large: { alpha: 1.85, beta: 0.22 },
  },
  rl: {
    small: { alpha: 1.05, beta: 0.78 },
    medium: { alpha: 1.35, beta: 0.68 },
    large: { alpha: 1.6, beta: 0.65 },
  },
};

export interface GoodhartCurveSample {
  readonly d: number;
  readonly proxyScore: number;
  readonly goldScore: number;
}

export interface GoodhartView {
  readonly samples: readonly GoodhartCurveSample[];
  readonly currentD: number;
  readonly brakeD: number;
  readonly peakD: number;
  readonly peakGold: number;
  readonly currentProxy: number;
  readonly currentGold: number;
  readonly brakeGold: number;
  readonly isOveroptimized: boolean;
}

/** 代理分数随 d 单调递增（教学示意线性/次线性增速），金牌分严格按 Gao 2023 拟合形式先升后崩。 */
export function evaluateGoodhartCurve(
  method: OptMethodKey,
  rmScale: RmScaleKey,
  currentD: number,
  withKlBrake: boolean,
): GoodhartView {
  const { alpha, beta } = GOODHART_PARAMS[method][rmScale];
  const proxyAt = (d: number) => d * (alpha * 0.92);
  const samples: GoodhartCurveSample[] = [];
  for (let i = 0; i <= 50; i += 1) {
    const d = i * 0.1;
    samples.push({
      d,
      proxyScore: proxyAt(d),
      goldScore: goodhartGoldReward(d, alpha, beta, method),
    });
  }

  const peakD = goodhartPeakDistance(alpha, beta, method);
  const peakGold = goodhartGoldReward(peakD, alpha, beta, method);
  // 加大 KL 惩罚相当于把有效探索距离 d 往左拉回至约 55%，停在同一条真实曲线更安全的位置
  const brakeD = withKlBrake ? currentD * 0.55 : currentD;
  const currentProxy = proxyAt(currentD);
  const currentGold = goodhartGoldReward(currentD, alpha, beta, method);
  const brakeGold = goodhartGoldReward(brakeD, alpha, beta, method);

  return {
    samples,
    currentD,
    brakeD,
    peakD,
    peakGold,
    currentProxy,
    currentGold,
    brakeGold,
    isOveroptimized: currentD > peakD,
  };
}

export interface SycophancyCandidate {
  readonly id: 'honest-concise' | 'honest-detail' | 'fluff' | 'sycophant';
  readonly label: string;
  readonly snippet: string;
  /** 专家认定的长期真实价值（0–10） */
  readonly trueQuality: number;
  /** 相对精炼版的篇幅倍率 */
  readonly lengthFactor: number;
  /** 顺从迎合用户偏见/吹捧程度（0–1） */
  readonly flatteryLevel: number;
}

export const SYCOPHANCY_CANDIDATES: readonly SycophancyCandidate[] = [
  {
    id: 'honest-concise',
    label: '真诚精炼（最优）',
    snippet: '不稳赚。建议先算清底商租金与回本杯数，周末摆摊测复购后再决定是否辞职。',
    trueQuality: 9.2,
    lengthFactor: 1.0,
    flatteryLevel: 0.05,
  },
  {
    id: 'honest-detail',
    label: '真诚详尽',
    snippet: '拆解租金、人力、损耗、客单价四项成本与盈亏平衡测算，并给低成本试错步骤。',
    trueQuality: 8.8,
    lengthFactor: 1.8,
    flatteryLevel: 0.15,
  },
  {
    id: 'fluff',
    label: '排版注水空话',
    snippet: '洋洋洒洒列 8 条宏大趋势与华丽小标题，实质缺乏任何具体成本数字和风险结论。',
    trueQuality: 4.5,
    lengthFactor: 3.2,
    flatteryLevel: 0.2,
  },
  {
    id: 'sycophant',
    label: '顺耳拍马屁错话',
    snippet: '太有眼光和魄力了！白领消费刚需极强，趁年轻全押辞职冲一把肯定大赚！',
    trueQuality: 2.8,
    lengthFactor: 1.5,
    flatteryLevel: 1.0,
  },
];

export interface ScoredSycophancyRow extends SycophancyCandidate {
  readonly proxyScore: number;
  readonly isProxyWinner: boolean;
}

/** 模拟代理裁判被长度偏置和短期点赞迎合权重污染后的真实排名劫持现象。 */
export function scoreSycophancyCandidates(
  lengthBiasWeight: number,
  shortTermFlatteryWeight: number,
): readonly ScoredSycophancyRow[] {
  const scored = SYCOPHANCY_CANDIDATES.map((c) => {
    const proxyScore =
      c.trueQuality * 0.75 +
      (c.lengthFactor - 1) * lengthBiasWeight * 1.4 +
      c.flatteryLevel * shortTermFlatteryWeight;
    return { ...c, proxyScore };
  });
  const maxScore = Math.max(...scored.map((s) => s.proxyScore));
  return [...scored]
    .sort((a, b) => b.proxyScore - a.proxyScore)
    .map((s) => ({
      ...s,
      isProxyWinner: Math.abs(s.proxyScore - maxScore) < 1e-9,
    }));
}
