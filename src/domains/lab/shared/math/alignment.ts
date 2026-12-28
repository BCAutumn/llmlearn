/**
 * 第 8 章《偏好对齐》跨实验复用的核心纯数学原语。
 *
 * 仅沉淀在多节或多实验之间共享的基础公式（Bradley-Terry、KL 散度、
 * 优势基线、PPO 裁切、DPO/SimPO、Goodhart 过度优化曲线、拒答正交投影），
 * 各交互实验的专属情景数据与界面派生状态保留在对应 feature 目录下，避免单文件膨胀。
 */

export const ALIGNMENT_BYTES_PER_GIB = 1024 ** 3;

/** 数值稳定的 Sigmoid 挤压函数：将任意实数映射到 (0, 1)。 */
export function sigmoid(x: number): number {
  if (x >= 0) {
    const z = Math.exp(-x);
    return 1 / (1 + z);
  }
  const z = Math.exp(x);
  return z / (1 + z);
}

/** 数值稳定的 log(sigmoid(x)) = -log(1 + exp(-x))，避免极大负数下溢为 0。 */
export function logSigmoid(x: number): number {
  if (x >= 0) {
    return -Math.log1p(Math.exp(-x));
  }
  return x - Math.log1p(Math.exp(x));
}

/** K 个候选回答两两配对可生成的成对比较总数 C(K, 2) = K(K-1)/2。 */
export function pairwiseCount(k: number): number {
  if (k < 2) return 0;
  return (k * (k - 1)) / 2;
}

export interface BradleyTerryResult {
  /** 原始分差 r_w - r_l */
  readonly diff: number;
  /** 扣除边际项后的有效分差 r_w - r_l - margin */
  readonly effectiveDiff: number;
  /** 预测胜率 σ(r_w - r_l - margin) */
  readonly winProb: number;
  /** 二元交叉熵损失 -ln σ(r_w - r_l - margin)（单位：nats） */
  readonly loss: number;
  /** 损失对优选分数 r_w 的偏导 ∂L/∂r_w = -(1 - winProb)（负梯度推动 r_w 上涨） */
  readonly gradChosen: number;
  /** 损失对劣选分数 r_l 的偏导 ∂L/∂r_l = +(1 - winProb)（负梯度推动 r_l 下降） */
  readonly gradRejected: number;
}

/**
 * Bradley-Terry 奖励模型单对样本前向与梯度计算。
 * 支持 Llama 2 引入的边际项 margin（默认 0 即标准 InstructGPT 形式）。
 */
export function bradleyTerryStep(
  chosenScore: number,
  rejectedScore: number,
  margin = 0,
): BradleyTerryResult {
  const diff = chosenScore - rejectedScore;
  const effectiveDiff = diff - margin;
  const winProb = sigmoid(effectiveDiff);
  const loss = -logSigmoid(effectiveDiff);
  const errorWeight = 1 - winProb;
  return {
    diff,
    effectiveDiff,
    winProb,
    loss,
    gradChosen: -errorWeight,
    gradRejected: errorWeight,
  };
}

/** 离散分布的信息熵 H(P) = -∑ p_i ln p_i（单位：nats）。 */
export function discreteEntropy(p: readonly number[]): number {
  let sum = 0;
  for (const pi of p) {
    if (pi > 0) {
      sum -= pi * Math.log(pi);
    }
  }
  return sum;
}

/** 离散分布的交叉熵 H(P, Q) = -∑ p_i ln q_i（单位：nats）。 */
export function discreteCrossEntropy(p: readonly number[], q: readonly number[]): number {
  let sum = 0;
  for (let i = 0; i < p.length; i += 1) {
    const pi = p[i] ?? 0;
    const qi = Math.max(q[i] ?? 1e-12, 1e-12);
    if (pi > 0) {
      sum -= pi * Math.log(qi);
    }
  }
  return sum;
}

/**
 * 离散 KL 散度 D_KL(P || Q) = ∑ p_i ln(p_i / q_i) = H(P, Q) - H(P)（单位：nats）。
 * 在 RLHF 中用于衡量新策略 π_θ 相对冻结参考模型 π_ref 的分布漂移。
 */
export function discreteKlDivergence(p: readonly number[], q: readonly number[]): number {
  let sum = 0;
  for (let i = 0; i < p.length; i += 1) {
    const pi = p[i] ?? 0;
    const qi = Math.max(q[i] ?? 1e-12, 1e-12);
    if (pi > 0) {
      sum += pi * Math.log(pi / qi);
    }
  }
  return Math.max(0, sum);
}

export interface AdvantageSummary {
  /** 组内平均分（最简基线 V） */
  readonly baseline: number;
  /** 减去组均值的中心化优势 A_i = R_i - mean(R) */
  readonly centeredAdvantages: readonly number[];
  /** RLOO 留一法无偏优势 A_i = R_i - mean_{j != i}(R_j)（Ahmadian 等，2024） */
  readonly rlooAdvantages: readonly number[];
  /** GRPO 组内标准化优势 (R_i - mean) / std（std=0 时返回 0） */
  readonly normalizedAdvantages: readonly number[];
}

/** 根据同一提示采样出的 k 个回答得分，计算均值基线、RLOO 留一基线与组内标准化优势。 */
export function computeGroupAdvantages(rewards: readonly number[]): AdvantageSummary {
  const k = rewards.length;
  if (k === 0) {
    return {
      baseline: 0,
      centeredAdvantages: [],
      rlooAdvantages: [],
      normalizedAdvantages: [],
    };
  }
  const total = rewards.reduce((acc, r) => acc + r, 0);
  const baseline = total / k;
  const centeredAdvantages = rewards.map((r) => r - baseline);
  const rlooAdvantages =
    k <= 1 ? centeredAdvantages : rewards.map((r) => r - (total - r) / (k - 1));
  const variance = centeredAdvantages.reduce((acc, a) => acc + a * a, 0) / k;
  const std = Math.sqrt(variance);
  const normalizedAdvantages =
    std > 1e-12 ? centeredAdvantages.map((a) => a / std) : rewards.map(() => 0);

  return {
    baseline,
    centeredAdvantages,
    rlooAdvantages,
    normalizedAdvantages,
  };
}

export interface PpoClipResult {
  /** 未裁切目标 r_t * A */
  readonly unclipped: number;
  /** 裁切后的概率比 clip(r_t, 1 - ε, 1 + ε) */
  readonly clippedRatio: number;
  /** 裁切分支目标 clip(r_t) * A */
  readonly clippedTerm: number;
  /** 最终 PPO 悲观下界目标 min(r_t * A, clip(r_t) * A) */
  readonly objective: number;
  /** 是否进入平顶区（裁切生效，策略更新梯度被截断为 0） */
  readonly isClipped: boolean;
  /** 目标对概率比 r_t 的有效斜率（裁切生效时为 0，否则为 A） */
  readonly effectiveSlope: number;
}

/**
 * PPO 悲观裁切单步目标（Schulman 等，2017）。
 * 仅在优势为正且概率比过高（r > 1 + ε），或优势为负且概率比过低（r < 1 - ε）时截断斜率。
 */
export function ppoClippedObjective(
  ratio: number,
  advantage: number,
  epsilon: number,
): PpoClipResult {
  const clippedRatio = Math.min(1 + epsilon, Math.max(1 - epsilon, ratio));
  const unclipped = ratio * advantage;
  const clippedTerm = clippedRatio * advantage;
  const isClipped = clippedTerm < unclipped - 1e-12;
  const objective = isClipped ? clippedTerm : unclipped;
  return {
    unclipped,
    clippedRatio,
    clippedTerm,
    objective,
    isClipped,
    effectiveSlope: isClipped ? 0 : advantage,
  };
}

export interface AlignmentMemoryBreakdown {
  readonly key: 'ppo' | 'rloo' | 'dpo' | 'simpo';
  readonly label: string;
  readonly modelCount: number;
  /** 静态总显存（GiB，不含动态激活与 KV 缓存） */
  readonly totalGiB: number;
  /** 每参数折合静态字节数（与第 5.5 节 16 字节/参数训练态、2 字节/参数 BF16 冻结态一致） */
  readonly bytesPerParam: number;
  readonly components: readonly {
    readonly role: string;
    readonly trainable: boolean;
    readonly paramsB: number;
    readonly gib: number;
  }[];
}

/** 统一格式化数值，将 ASCII 连字符替换为排版规范的 Unicode 负号 −（U+2212）。 */
export function formatSigned(value: number, digits: number, showPlus = false): string {
  const fixed = Math.abs(value) < 10 ** -(digits + 2) ? (0).toFixed(digits) : value.toFixed(digits);
  if (fixed.startsWith('-')) {
    return `−${fixed.slice(1)}`;
  }
  return showPlus && Number(fixed) > 0 ? `+${fixed}` : fixed;
}

/**
 * 计算不同偏好对齐算法在标准混合精度 AdamW 下的静态模型显存账单（单位：GiB）。
 * 口径与第 5.5 节保持一致：可训练模型 16 字节/参数（BF16 权重+梯度 + FP32 主权重与 Adam 一二阶矩），
 * 冻结推理模型 2 字节/参数（BF16 权重），未计入批次激活与采样 KV 缓存。
 * 支持为 Critic 与 RM 单独指定参数量（例如 InstructGPT 用 6B RM 并从其初始化 6B Critic）。
 */
export function computeAlignmentMemoryBills(
  policyParamsB: number,
  rewardModelParamsB: number = policyParamsB,
  criticParamsB: number = policyParamsB,
): readonly AlignmentMemoryBreakdown[] {
  const trainableBytes = 16;
  const frozenBytes = 2;
  const toGiB = (paramsB: number, bytesPerParam: number) =>
    (paramsB * 1e9 * bytesPerParam) / ALIGNMENT_BYTES_PER_GIB;

  const policyTrainGiB = toGiB(policyParamsB, trainableBytes);
  const criticTrainGiB = toGiB(criticParamsB, trainableBytes);
  const refFrozenGiB = toGiB(policyParamsB, frozenBytes);
  const rmFrozenGiB = toGiB(rewardModelParamsB, frozenBytes);

  return [
    {
      key: 'ppo',
      label: '完整 PPO（4 模型）',
      modelCount: 4,
      totalGiB: policyTrainGiB + criticTrainGiB + refFrozenGiB + rmFrozenGiB,
      bytesPerParam:
        trainableBytes +
        frozenBytes +
        (trainableBytes * criticParamsB + frozenBytes * rewardModelParamsB) / policyParamsB,
      components: [
        {
          role: '策略模型 Actor（训练态）',
          trainable: true,
          paramsB: policyParamsB,
          gib: policyTrainGiB,
        },
        {
          role: '价值模型 Critic（训练态）',
          trainable: true,
          paramsB: criticParamsB,
          gib: criticTrainGiB,
        },
        {
          role: '参考模型 Reference（冻结）',
          trainable: false,
          paramsB: policyParamsB,
          gib: refFrozenGiB,
        },
        {
          role: '奖励模型 RM（冻结）',
          trainable: false,
          paramsB: rewardModelParamsB,
          gib: rmFrozenGiB,
        },
      ],
    },
    {
      key: 'rloo',
      label: 'RLOO / GRPO（3 模型，去 Critic）',
      modelCount: 3,
      totalGiB: policyTrainGiB + refFrozenGiB + rmFrozenGiB,
      bytesPerParam:
        trainableBytes + frozenBytes + (frozenBytes * rewardModelParamsB) / policyParamsB,
      components: [
        {
          role: '策略模型 Actor（训练态）',
          trainable: true,
          paramsB: policyParamsB,
          gib: policyTrainGiB,
        },
        {
          role: '参考模型 Reference（冻结）',
          trainable: false,
          paramsB: policyParamsB,
          gib: refFrozenGiB,
        },
        {
          role: '奖励模型 RM（冻结）',
          trainable: false,
          paramsB: rewardModelParamsB,
          gib: rmFrozenGiB,
        },
      ],
    },
    {
      key: 'dpo',
      label: '标准 DPO（2 模型，离线对比）',
      modelCount: 2,
      totalGiB: policyTrainGiB + refFrozenGiB,
      bytesPerParam: trainableBytes + frozenBytes,
      components: [
        {
          role: '策略模型 Actor（训练态）',
          trainable: true,
          paramsB: policyParamsB,
          gib: policyTrainGiB,
        },
        {
          role: '参考模型 Reference（冻结）',
          trainable: false,
          paramsB: policyParamsB,
          gib: refFrozenGiB,
        },
      ],
    },
    {
      key: 'simpo',
      label: 'SimPO（1 模型，无参考模型）',
      modelCount: 1,
      totalGiB: policyTrainGiB,
      bytesPerParam: trainableBytes,
      components: [
        {
          role: '策略模型 Actor（训练态）',
          trainable: true,
          paramsB: policyParamsB,
          gib: policyTrainGiB,
        },
      ],
    },
  ];
}

export interface DpoStepResult {
  readonly implicitRewardChosen: number;
  readonly implicitRewardRejected: number;
  readonly rewardMargin: number;
  readonly winProb: number;
  readonly loss: number;
  /** 动态错题权重 σ(r̂_l - r̂_w)：排错越离谱越接近 1，已排对越接近 0 */
  readonly gradientWeight: number;
}

/** DPO 单对样本隐式奖励、损失与动态梯度权重计算（Rafailov 等，2023）。 */
export function dpoStep(
  logPiChosen: number,
  logPiRejected: number,
  logRefChosen: number,
  logRefRejected: number,
  beta: number,
): DpoStepResult {
  const implicitRewardChosen = beta * (logPiChosen - logRefChosen);
  const implicitRewardRejected = beta * (logPiRejected - logRefRejected);
  const rewardMargin = implicitRewardChosen - implicitRewardRejected;
  const winProb = sigmoid(rewardMargin);
  const loss = -logSigmoid(rewardMargin);
  const gradientWeight = sigmoid(-rewardMargin);
  return {
    implicitRewardChosen,
    implicitRewardRejected,
    rewardMargin,
    winProb,
    loss,
    gradientWeight,
  };
}

/**
 * Gao 等（2023）奖励模型过度优化的真实金牌得分拟合曲线。
 * d = sqrt(D_KL(π || π_init))：
 * - Best-of-N: R_gold(d) = d * (α - β * d)，峰值 d* = α / (2β)
 * - RL (PPO):  R_gold(d) = d * (α - β * ln(d))，峰值 d* = exp(α / β - 1)
 */
export function goodhartGoldReward(
  d: number,
  alpha: number,
  beta: number,
  mode: 'bon' | 'rl',
): number {
  if (d <= 0) return 0;
  if (mode === 'bon') {
    return d * (alpha - beta * d);
  }
  return d * (alpha - beta * Math.log(d));
}

export function goodhartPeakDistance(alpha: number, beta: number, mode: 'bon' | 'rl'): number {
  if (beta <= 0) return 0;
  if (mode === 'bon') {
    return alpha / (2 * beta);
  }
  return Math.exp(alpha / beta - 1);
}

export interface Vector2D {
  readonly x: number;
  readonly y: number;
}

/**
 * Arditi 等（2024）单方向拒答几何干预（内部自动归一化方向向量，确保严格单位投影）：
 * - mode = 'ablate'：按强度 λ ∈ [0, 1] 正交消融 h' = h − λ (h · r̂) r̂（λ = 1 即严格正交投影至 h'·r̂ = 0）
 * - mode = 'inject'：按强度 α ≥ 0 沿拒答方向正向注入 h' = h + α r̂
 */
export function interveneAlongDirection(
  h: Vector2D,
  dir: Vector2D,
  strength: number,
  mode: 'ablate' | 'inject' = strength < 0 ? 'ablate' : 'inject',
): { readonly projection: number; readonly result: Vector2D } {
  const norm = Math.hypot(dir.x, dir.y);
  const ux = norm > 1e-12 ? dir.x / norm : 1;
  const uy = norm > 1e-12 ? dir.y / norm : 0;
  const projection = h.x * ux + h.y * uy;

  if (mode === 'ablate') {
    const eraseFactor = Math.max(0, Math.min(1, Math.abs(strength)));
    return {
      projection,
      result: {
        x: h.x - eraseFactor * projection * ux,
        y: h.y - eraseFactor * projection * uy,
      },
    };
  }
  return {
    projection,
    result: {
      x: h.x + strength * ux,
      y: h.y + strength * uy,
    },
  };
}
