import { bradleyTerryStep, sigmoid } from '../../../shared/math/alignment';

export type RewardLabTab = 'bt-calc' | 'train-step';

export const TAB_OPTIONS = [
  { key: 'bt-calc', label: 'Bradley-Terry 与平移不变性' },
  { key: 'train-step', label: '迷你裁判步进与生成式 RM' },
] as const;

export const MARGIN_OPTIONS = [
  { key: '0', label: '标准 BT（m = 0）' },
  { key: '0.5', label: '略好（m = 0.5）' },
  { key: '1', label: '明显更好（m = 1.0）' },
  { key: '1.5', label: '显著更好（m = 1.5）' },
] as const;

export function isRewardLabTab(key: string): key is RewardLabTab {
  return key === 'bt-calc' || key === 'train-step';
}

export interface BtCurvePoint {
  readonly x: number;
  readonly prob: number;
}

/** 生成用于绘制 Sigmoid 胜率曲线的采样点（x ∈ [-5, 5]）。 */
export function buildBtCurvePoints(): readonly BtCurvePoint[] {
  const pts: BtCurvePoint[] = [];
  for (let i = 0; i <= 50; i += 1) {
    const x = -5 + i * 0.2;
    pts.push({ x, prob: sigmoid(x) });
  }
  return pts;
}

export interface ShiftedBtView {
  readonly displayedChosen: number;
  readonly displayedRejected: number;
  readonly diff: number;
  readonly effectiveDiff: number;
  readonly winProb: number;
  readonly loss: number;
  readonly gradChosen: number;
  readonly gradRejected: number;
}

/** 展示整体加上平移常数 shift 后，分差、胜率、损失与梯度保持严格不变。 */
export function computeShiftedBtView(
  rawChosen: number,
  rawRejected: number,
  shift: number,
  margin: number,
): ShiftedBtView {
  const displayedChosen = rawChosen + shift;
  const displayedRejected = rawRejected + shift;
  const res = bradleyTerryStep(displayedChosen, displayedRejected, margin);
  return {
    displayedChosen,
    displayedRejected,
    diff: res.diff,
    effectiveDiff: res.effectiveDiff,
    winProb: res.winProb,
    loss: res.loss,
    gradChosen: res.gradChosen,
    gradRejected: res.gradRejected,
  };
}

export interface ToyPairState {
  readonly id: string;
  readonly label: string;
  /** 标注员投给优选回复的比例：1.0 为全票一致，0.75 为轻微分歧，0.5 为完全矛盾 */
  readonly positiveRate: number;
  readonly scoreChosen: number;
  readonly scoreRejected: number;
  readonly loss: number;
  readonly winProb: number;
}

function evalMixedPair(
  scoreChosen: number,
  scoreRejected: number,
  positiveRate: number,
): { readonly loss: number; readonly winProb: number } {
  const fwd = bradleyTerryStep(scoreChosen, scoreRejected);
  const rev = bradleyTerryStep(scoreRejected, scoreChosen);
  return {
    loss: positiveRate * fwd.loss + (1 - positiveRate) * rev.loss,
    winProb: fwd.winProb,
  };
}

/**
 * 4 组具备鲜明教学层次的示意样本：
 * 1. 全票清晰对（起跑线 0/0，稳步拉大）；
 * 2. 初始判反纠错对（−0.8 vs +0.8，演示大梯度强力翻盘）；
 * 3. 75%/25% 轻微分歧对（类似 InstructGPT 72.6% 一致率，收敛至有限分差 ln 3 ≈ 1.10、损失下界 0.562）；
 * 4. 50%/50% 严重矛盾对（梯度严丝合缝抵消，锁死在分差 0 与损失 ln 2 ≈ 0.693）。
 */
export const INITIAL_TOY_PAIRS: readonly ToyPairState[] = [
  {
    id: 'p1',
    label: '全票清晰对：安全边界区分（100% 一致）',
    positiveRate: 1.0,
    scoreChosen: 0,
    scoreRejected: 0,
    ...evalMixedPair(0, 0, 1.0),
  },
  {
    id: 'p2',
    label: '初期判反对：诚实算账 vs. 拍马屁（初分判反）',
    positiveRate: 1.0,
    scoreChosen: -0.8,
    scoreRejected: 0.8,
    ...evalMixedPair(-0.8, 0.8, 1.0),
  },
  {
    id: 'p3',
    label: '轻微分歧对：精炼 vs. 详尽（75% / 25% 分歧）',
    positiveRate: 0.75,
    scoreChosen: 0,
    scoreRejected: 0,
    ...evalMixedPair(0, 0, 0.75),
  },
  {
    id: 'p4',
    label: '矛盾噪声对：甲选 A、乙选 B（50% / 50% 冲突）',
    positiveRate: 0.5,
    scoreChosen: 0,
    scoreRejected: 0,
    ...evalMixedPair(0, 0, 0.5),
  },
];

/** 对 4 组示意偏好对执行一步梯度下降，展现全票分离、判反翻盘、75% 有限收敛与 50% 锁死 ln 2 四层动力学。 */
export function stepToyRewardPairs(
  pairs: readonly ToyPairState[],
  lr: number,
): readonly ToyPairState[] {
  return pairs.map((pair) => {
    const fwd = bradleyTerryStep(pair.scoreChosen, pair.scoreRejected);
    const rev = bradleyTerryStep(pair.scoreRejected, pair.scoreChosen);
    const p = pair.positiveRate;
    const netGradChosen = p * fwd.gradChosen + (1 - p) * rev.gradRejected;
    const netGradRejected = p * fwd.gradRejected + (1 - p) * rev.gradChosen;
    const nextChosen = pair.scoreChosen - lr * netGradChosen;
    const nextRejected = pair.scoreRejected - lr * netGradRejected;
    return {
      ...pair,
      scoreChosen: nextChosen,
      scoreRejected: nextRejected,
      ...evalMixedPair(nextChosen, nextRejected, p),
    };
  });
}

export interface RmParadigmSpec {
  readonly name: string;
  readonly example: string;
  readonly output: string;
  readonly tradeoff: string;
}

export const RM_PARADIGMS: readonly RmParadigmSpec[] = [
  {
    name: '单标量裁判（Scalar RM）',
    example: 'InstructGPT 6B RM',
    output: '末尾向量点积 → 1 个实数',
    tradeoff: '打分极快、部署便宜；但黑盒无解释，容易过拟合表面长度特征',
  },
  {
    name: '双标量分项裁判',
    example: 'Llama 2 有用性 + 安全性 RM',
    output: '两路独立打分再按规则合成',
    tradeoff: '防止有用与安全互相抵消；但需分别采集标注并权衡合成比例',
  },
  {
    name: '生成式裁判（GenRM / Rubric）',
    example: 'DeepSeek-GRM / Kimi K2 自评判',
    output: '先按细则写评语思维链 → 再裁决',
    tradeoff: '可解释、可做测试时多路投票提准度；代价是推理算力开销更大',
  },
];
