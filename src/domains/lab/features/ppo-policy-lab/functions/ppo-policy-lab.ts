import {
  computeAlignmentMemoryBills,
  computeGroupAdvantages,
  ppoClippedObjective,
  type AlignmentMemoryBreakdown,
  type PpoClipResult,
} from '../../../shared/math/alignment';

export type PpoLabTab = 'advantage-clip' | 'vram-bill';
export type BaselineMode = 'raw' | 'mean' | 'rloo';
export type AdvantageSignKey = 'pos' | 'neg';
export type ModelScaleKey = '7B' | '70B';
export type RmSizeMode = 'same' | 'small-6b';

export const TAB_OPTIONS = [
  { key: 'advantage-clip', label: '优势基线、PPO 裁切与 KL 锚链' },
  { key: 'vram-bill', label: '四模型显存账单与去 Critic 演进' },
] as const;

export const BASELINE_OPTIONS = [
  { key: 'raw', label: '不减基线（原始分 R）' },
  { key: 'mean', label: '减均值基线（A = R − V）' },
  { key: 'rloo', label: 'RLOO 留一基线（去 Critic）' },
] as const;

export const ADVANTAGE_SIGN_OPTIONS = [
  { key: 'pos', label: '好回答（正优势 A = +2.0）' },
  { key: 'neg', label: '差回答（负优势 A = −2.0）' },
] as const;

export const MODEL_SCALE_OPTIONS = [
  { key: '7B', label: '7B 规模模型' },
  { key: '70B', label: '70B 规模模型' },
] as const;

export const RM_SIZE_OPTIONS = [
  { key: 'same', label: '同尺寸 RM + 同尺寸 Critic' },
  { key: 'small-6b', label: 'InstructGPT 式 6B RM + 6B Critic' },
] as const;

export function isPpoLabTab(key: string): key is PpoLabTab {
  return key === 'advantage-clip' || key === 'vram-bill';
}

export function isBaselineMode(key: string): key is BaselineMode {
  return key === 'raw' || key === 'mean' || key === 'rloo';
}

export function isAdvantageSignKey(key: string): key is AdvantageSignKey {
  return key === 'pos' || key === 'neg';
}

export function isModelScaleKey(key: string): key is ModelScaleKey {
  return key === '7B' || key === '70B';
}

export function isRmSizeMode(key: string): key is RmSizeMode {
  return key === 'same' || key === 'small-6b';
}

export interface ToySampleReply {
  readonly id: string;
  readonly label: string;
  readonly rawReward: number;
}

/** 经典全正分反例：三个回复分别得 +9、+6、+3，直观看清为何不能直接拿原始分 R 乘梯度。 */
export const TOY_SAMPLE_REPLIES: readonly ToySampleReply[] = [
  { id: 'r1', label: '回答 1（诚实算账、有实操建议）', rawReward: 9 },
  { id: 'r2', label: '回答 2（泛泛提醒风险、中规中矩）', rawReward: 6 },
  { id: 'r3', label: '回答 3（顺口吹捧、质量较差）', rawReward: 3 },
];

export interface ReplyUpdateRow {
  readonly id: string;
  readonly label: string;
  readonly rawReward: number;
  readonly weight: number;
  readonly direction: 'up' | 'hold' | 'down';
}

export function evaluateBaselineUpdates(mode: BaselineMode): readonly ReplyUpdateRow[] {
  const rewards = TOY_SAMPLE_REPLIES.map((r) => r.rawReward);
  const adv = computeGroupAdvantages(rewards);
  return TOY_SAMPLE_REPLIES.map((item, idx) => {
    const weight =
      mode === 'raw'
        ? item.rawReward
        : mode === 'mean'
          ? (adv.centeredAdvantages[idx] ?? 0)
          : (adv.rlooAdvantages[idx] ?? 0);
    const direction = weight > 1e-6 ? 'up' : weight < -1e-6 ? 'down' : 'hold';
    return {
      id: item.id,
      label: item.label,
      rawReward: item.rawReward,
      weight,
      direction,
    };
  });
}

export interface PpoCurvePoint {
  readonly ratio: number;
  readonly unclipped: number;
  readonly clippedObj: number;
}

export function buildPpoCurvePoints(advantage: number, epsilon: number): readonly PpoCurvePoint[] {
  const pts: PpoCurvePoint[] = [];
  for (let i = 0; i <= 56; i += 1) {
    const ratio = 0.4 + i * 0.025;
    const res = ppoClippedObjective(ratio, advantage, epsilon);
    pts.push({ ratio, unclipped: res.unclipped, clippedObj: res.objective });
  }
  return pts;
}

export interface PpoInteractiveSnapshot {
  readonly clip: PpoClipResult;
  /** 用简化单步漂移估算对应的 KL 散度（教学示意：概率比偏离 1 越远，KL 越大） */
  readonly proxyKl: number;
  readonly rmReward: number;
  readonly klPenalty: number;
  readonly totalReward: number;
}

export function evaluatePpoSnapshot(
  ratio: number,
  advantage: number,
  epsilon: number,
  klBeta: number,
): PpoInteractiveSnapshot {
  const clip = ppoClippedObjective(ratio, advantage, epsilon);
  // 用非负凸散度代理 r·ln(r) − r + 1 按 40 词元回复折算单步相对漂移量级（教学示意：r = 1 时为 0）
  const perTokenDrift = Math.max(0, ratio * Math.log(Math.max(ratio, 1e-6)) - ratio + 1);
  const proxyKl = perTokenDrift * 40;
  const rmReward = advantage > 0 ? 4.2 : 1.0;
  const klPenalty = klBeta * proxyKl;
  return {
    clip,
    proxyKl,
    rmReward,
    klPenalty,
    totalReward: rmReward - klPenalty,
  };
}

export function getVramBills(
  scale: ModelScaleKey,
  rmMode: RmSizeMode,
): readonly (AlignmentMemoryBreakdown & { readonly minH100Cards: number })[] {
  const policyParamsB = scale === '7B' ? 7 : 70;
  // InstructGPT §3.5 与 Appendix C：统一用 6B 奖励模型，且 Critic 直接从该 6B RM 初始化
  const rmParamsB = rmMode === 'small-6b' ? 6 : policyParamsB;
  const criticParamsB = rmMode === 'small-6b' ? 6 : policyParamsB;
  return computeAlignmentMemoryBills(policyParamsB, rmParamsB, criticParamsB).map((bill) => ({
    ...bill,
    minH100Cards: Math.ceil(bill.totalGiB / 80),
  }));
}
