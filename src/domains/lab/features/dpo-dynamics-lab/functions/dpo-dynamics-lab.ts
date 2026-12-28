import { dpoStep, type DpoStepResult } from '../../../shared/math/alignment';

export type DpoLabTab = 'dpo-calc' | 'length-norm';
export type DpoPresetKey = 'normal' | 'reversed' | 'displacement';
export type TrajectoryMode = 'plain-dpo' | 'llama3-nll';

export const TAB_OPTIONS = [
  { key: 'dpo-calc', label: '隐式奖励、错题权重与似然偏移' },
  { key: 'length-norm', label: '求和 DPO vs. 长度归一化（Tülu 3 思路）' },
] as const;

export const PRESET_OPTIONS = [
  { key: 'normal', label: '正常分离（好升坏降）' },
  { key: 'reversed', label: '模型判反（错题猛推）' },
  { key: 'displacement', label: '似然偏移（好坏齐降）' },
] as const;

export const TRAJECTORY_OPTIONS = [
  { key: 'plain-dpo', label: '标准 DPO（无 NLL 锚定）' },
  { key: 'llama3-nll', label: 'Llama 3 补丁（+0.2×NLL）' },
] as const;

export function isDpoLabTab(key: string): key is DpoLabTab {
  return key === 'dpo-calc' || key === 'length-norm';
}

export function isDpoPresetKey(key: string): key is DpoPresetKey {
  return key === 'normal' || key === 'reversed' || key === 'displacement';
}

export function isTrajectoryMode(key: string): key is TrajectoryMode {
  return key === 'plain-dpo' || key === 'llama3-nll';
}

export const DPO_PRESETS: Record<
  DpoPresetKey,
  { readonly deltaW: number; readonly deltaL: number; readonly desc: string }
> = {
  normal: {
    deltaW: 2.0,
    deltaL: -2.0,
    desc: '理想情况：优选回复相对参考模型上升 +2.0，落败回复下降 −2.0，分差拉开且好回答概率升高。',
  },
  reversed: {
    deltaW: -2.0,
    deltaL: 2.0,
    desc: '模型当前把好坏排反了：动态权重 σ(r̂_l − r̂_w) 自动抬高，对这条“错题”施加更强的纠错梯度。',
  },
  displacement: {
    deltaW: -3.0,
    deltaL: -7.0,
    desc: '似然偏移陷阱：优选回复相对参考模型暴跌了 −3.0，但因为落败回复跌得更惨（−7.0），分差照样 +0.40、损失照样很低！',
  },
};

export interface DpoCalcView {
  readonly deltaW: number;
  readonly deltaL: number;
  readonly step: DpoStepResult;
  readonly isBothDropping: boolean;
  readonly isReversed: boolean;
  /** 根据实时滑块值动态生成的准确解说，彻底避免拖动滑块后残留过期预设文案 */
  readonly statusMessage: string;
}

/** 用相对参考模型的对数概率偏移 Δ_w = ln(π/π_ref) 与 Δ_l 精确计算 DPO 隐式奖励与错题权重。 */
export function evaluateDpoCalc(deltaW: number, deltaL: number, beta: number): DpoCalcView {
  // 设参考模型对数概率基准为 -12，使 logPi - logRef 精确等于传入偏移量
  const refBase = -12;
  const step = dpoStep(refBase + deltaW, refBase + deltaL, refBase, refBase, beta);
  const isBothDropping = deltaW < -0.5 && deltaL < deltaW;
  const isReversed = step.rewardMargin < -1e-6;

  let statusMessage: string;
  if (isBothDropping) {
    statusMessage = `警报——已触发似然偏移：优选回复的对数概率掉了 ${Math.abs(deltaW).toFixed(1)}，但只要落败回复掉得更深（−${Math.abs(deltaL).toFixed(1)}），隐式分差照样高达 +${step.rewardMargin.toFixed(2)}、损失低至 ${step.loss.toFixed(3)}。`;
  } else if (isReversed) {
    statusMessage = `模型当前把好坏排反了（分差 −${Math.abs(step.rewardMargin).toFixed(2)}）：动态错题权重 σ(r̂_l − r̂_w) 自动抬高到 ${(step.gradientWeight * 100).toFixed(1)}%，对该错题施加更强的纠错梯度。`;
  } else if (deltaW > 0 && deltaL < 0) {
    statusMessage = `健康分离状态：优选回复相对参考模型上升 +${deltaW.toFixed(1)}、落败回复下降 −${Math.abs(deltaL).toFixed(1)}，隐式分差 +${step.rewardMargin.toFixed(2)}，动态权重回落到 ${(step.gradientWeight * 100).toFixed(1)}%。`;
  } else {
    statusMessage = `当前隐式分差为 ${step.rewardMargin >= 0 ? '+' : '−'}${Math.abs(step.rewardMargin).toFixed(2)}，动态错题权重 ${(step.gradientWeight * 100).toFixed(1)}%；可拖动上方滑块或切换预设对比似然偏移。`;
  }

  return {
    deltaW,
    deltaL,
    step,
    isBothDropping,
    isReversed,
    statusMessage,
  };
}

export interface DisplacementPoint {
  readonly stepIdx: number;
  readonly logProbChosen: number;
  readonly logProbRejected: number;
}

/**
 * 教学示意轨迹：模拟高语义相似偏好对（如“不能” vs “绝不”）在 8 步训练中，
 * 标准 DPO 出现优选与落败对数概率同步下滑（Razin 2024），而 Llama 3 加 0.2×NLL 稳住优选曲线。
 */
export function buildDisplacementTrajectory(mode: TrajectoryMode): readonly DisplacementPoint[] {
  const pts: DisplacementPoint[] = [];
  let w = -10.0;
  let l = -10.2;
  for (let i = 0; i <= 8; i += 1) {
    pts.push({ stepIdx: i, logProbChosen: w, logProbRejected: l });
    if (mode === 'plain-dpo') {
      // 压低高相似落败样本连坐拉低优选样本，但分差仍在扩大
      w -= 0.42;
      l -= 0.95;
    } else {
      // 0.2×NLL 正样本监督项拉住优选概率缓步回升，同时继续压低落败概率
      w += 0.14;
      l -= 0.62;
    }
  }
  return pts;
}

export interface LengthNormCompare {
  readonly conciseTokens: number;
  readonly verboseTokens: number;
  readonly concisePerTokenLift: number;
  readonly verbosePerTokenLift: number;
  /** 标准求和 DPO 隐式奖励 β · ∑ ln(π/π_ref) */
  readonly sumDpoConcise: number;
  readonly sumDpoVerbose: number;
  /** 长度归一化 DPO / SimPO 思路（除以词元数 |y|，按每词元均值打分） */
  readonly normConcise: number;
  readonly normVerbose: number;
  readonly sumWinner: 'concise' | 'verbose';
  readonly normWinner: 'concise' | 'verbose';
}

/**
 * 精确演示标准求和式 DPO 的长度放大效应（均取 β = 0.1，不做任何隐藏缩放）：
 * 即使精炼回复的“每词元平均提升”更高，只要啰嗦回复篇幅更长，累加总和 β·∑ln(π/π_ref) 就能反超；
 * 除以序列长度 |y| 后（Tülu 3 长度归一化 DPO-norm），直接比对每词元隐式奖励 β·(1/|y|)ln(π/π_ref)，排序恢复真实质量。
 */
export function compareLengthNormalization(
  conciseTokens: number,
  verboseTokens: number,
  concisePerTokenLift: number,
  verbosePerTokenLift: number,
  beta = 0.1,
): LengthNormCompare {
  const sumDpoConcise = beta * conciseTokens * concisePerTokenLift;
  const sumDpoVerbose = beta * verboseTokens * verbosePerTokenLift;
  const normConcise = beta * concisePerTokenLift;
  const normVerbose = beta * verbosePerTokenLift;
  return {
    conciseTokens,
    verboseTokens,
    concisePerTokenLift,
    verbosePerTokenLift,
    sumDpoConcise,
    sumDpoVerbose,
    normConcise,
    normVerbose,
    sumWinner: sumDpoVerbose > sumDpoConcise ? 'verbose' : 'concise',
    normWinner: normVerbose > normConcise ? 'verbose' : 'concise',
  };
}
