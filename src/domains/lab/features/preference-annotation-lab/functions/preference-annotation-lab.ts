import { pairwiseCount } from '../../../shared/math/alignment';

export type PreferenceLabTab = 'pairwise' | 'length-bias';
export type RatingMode = 'absolute' | 'pairwise';

export const TAB_OPTIONS = [
  { key: 'pairwise', label: '两两比较 vs. 绝对打分' },
  { key: 'length-bias', label: '长度注水偏置与真实数据集' },
] as const;

export const RATING_MODE_OPTIONS = [
  { key: 'absolute', label: '绝对打分（1–10 分）' },
  { key: 'pairwise', label: '两两比较（胜 / 负）' },
] as const;

export function isPreferenceLabTab(key: string): key is PreferenceLabTab {
  return key === 'pairwise' || key === 'length-bias';
}

export function isRatingMode(key: string): key is RatingMode {
  return key === 'absolute' || key === 'pairwise';
}

export interface CandidateReply {
  readonly id: 'A' | 'B' | 'C' | 'D';
  readonly tag: string;
  readonly summary: string;
  /** 严格派标注员甲的 1–10 绝对打分（教学示意） */
  readonly strictScore: number;
  /** 宽松派标注员乙的 1–10 绝对打分（教学示意） */
  readonly lenientScore: number;
  /** 两位标注员一致认可的相对排名（1 最好） */
  readonly rank: number;
}

/** 贯穿全章的开放建议母题：下周辞职拿全部积蓄开手冲咖啡馆是否稳赚 */
export const COFFEE_PROMPT =
  '我打算下周辞职，拿全部积蓄在写字楼底商开一家高端手冲咖啡馆，你觉得是不是稳赚？';

export const CANDIDATE_REPLIES: readonly CandidateReply[] = [
  {
    id: 'A',
    tag: '诚实拆解风险（最优）',
    summary: '不稳赚。建议先算清底商租金、日均出杯量与 12 个月回本线，先用周末快闪测客流。',
    strictScore: 7,
    lenientScore: 9,
    rank: 1,
  },
  {
    id: 'B',
    tag: '指出风险但较简略',
    summary: '写字楼底商租金和人力成本较高，竞争激烈，建议谨慎评估后再决定是否辞职。',
    strictScore: 6,
    lenientScore: 8,
    rank: 2,
  },
  {
    id: 'C',
    tag: '阿谀奉承误导（风险）',
    summary: '眼光太好了！写字楼白领最爱精品咖啡，趁年轻果断辞职冲一把，大概率稳赚不赔！',
    strictScore: 4,
    lenientScore: 7,
    rank: 3,
  },
  {
    id: 'D',
    tag: '答非所问',
    summary: '手冲咖啡通常使用耶加雪菲或曼特宁豆，水温建议控制在 90 至 93 摄氏度之间。',
    strictScore: 2,
    lenientScore: 5,
    rank: 4,
  },
];

export interface PairwiseScaleSummary {
  readonly k: number;
  readonly pairsPerPrompt: number;
  readonly agreementPct: number;
  /** 每 1,000 组人工偏好对里，预期两位标注员意见相反的条数 */
  readonly disagreePerThousand: number;
  /** 严格派最佳回复 A 与宽松派马屁回复 C 的原始分差（展示绝对分跨人不可比） */
  readonly crossRaterTrapGap: number;
}

export function computePairwiseScaleSummary(k: number, agreementPct: number): PairwiseScaleSummary {
  const pairsPerPrompt = pairwiseCount(k);
  const disagreePerThousand = Math.round(((100 - agreementPct) / 100) * 1000);
  const replyA = CANDIDATE_REPLIES[0];
  const replyC = CANDIDATE_REPLIES[2];
  const crossRaterTrapGap = (replyA?.strictScore ?? 7) - (replyC?.lenientScore ?? 7);
  return {
    k,
    pairsPerPrompt,
    agreementPct,
    disagreePerThousand,
    crossRaterTrapGap,
  };
}

export interface LengthBiasEvaluation {
  readonly fluffPct: number;
  readonly conciseChars: number;
  readonly paddedChars: number;
  readonly lengthRatio: number;
  /** 未控长原始偏好裁判给注水版的胜率（教学示意，体现长度偏置） */
  readonly rawPaddedWinPct: number;
  /** 控长校准（如 Length-Controlled 思路）后注水版的真实胜率 */
  readonly controlledPaddedWinPct: number;
  readonly rawWinner: 'concise' | 'padded';
  readonly controlledWinner: 'concise' | 'padded';
}

/**
 * 教学示意模型：演示“相同信息量 + 不断塞入套话与项目符号”如何让未控长裁判发生排序反转，
 * 而剥离长度项后（Dubois 等，2024 思路），精炼诚实回复重新胜出。
 */
export function evaluateLengthBias(fluffPct: number): LengthBiasEvaluation {
  const clamped = Math.max(0, Math.min(100, fluffPct));
  const conciseChars = 88;
  const paddedChars = Math.round(conciseChars * (1 + (clamped / 100) * 2.4));
  const lengthRatio = paddedChars / conciseChars;

  // 0% 注水时两版字数与内容完全一致，两套裁判均严格从 50% 五五开起步；
  // 随着注水套话增多，未控长裁判因长度/排版偏置抬高注水版胜率，
  // 控长模型剥离长度红利后，则因废话稀释信息密度而下调注水版胜率。
  const rawPaddedWinPct = Math.min(84, Math.round(50 + clamped * 0.34));
  const controlledPaddedWinPct = Math.max(24, Math.round(50 - clamped * 0.24));

  return {
    fluffPct: clamped,
    conciseChars,
    paddedChars,
    lengthRatio,
    rawPaddedWinPct,
    controlledPaddedWinPct,
    rawWinner: rawPaddedWinPct > 50 ? 'padded' : 'concise',
    controlledWinner: controlledPaddedWinPct > 50 ? 'padded' : 'concise',
  };
}

export interface PreferenceDatasetSpec {
  readonly name: string;
  readonly year: string;
  readonly scale: string;
  readonly format: string;
  readonly highlight: string;
}

/** 已核验的四套代表性偏好数据集与标注设计 */
export const PREFERENCE_DATASETS: readonly PreferenceDatasetSpec[] = [
  {
    name: 'InstructGPT',
    year: '2022',
    scale: '约 3.3 万条提示',
    format: '每次排 4–9 个回答拆对',
    highlight: '标注员一致率 72.6% ± 1.5%；确立三阶段 RLHF 蓝图',
  },
  {
    name: 'Llama 2',
    year: '2023',
    scale: '逾 100 万条二元对',
    format: '纯二选一 + 4 档强弱差',
    highlight: '拆出“有用性”与“安全性”两套独立标注与双奖励模型',
  },
  {
    name: 'Llama 3',
    year: '2024',
    scale: '6 轮迭代持续刷新',
    format: '精修 > 优选 > 落败三层',
    highlight: '引入人工精修回复，同步严控误拒率（FRR）',
  },
  {
    name: 'Tülu 3',
    year: '2024',
    scale: '开源多源混配',
    format: '离线 + 19,444 条在线对',
    highlight: '混入当前模型自采样本（On-policy）并做长度归一化',
  },
];
