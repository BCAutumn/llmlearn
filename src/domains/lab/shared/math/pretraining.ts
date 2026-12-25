/**
 * 第 5 章《预训练》共用数学模块：
 * 1. 下一个词元预测、交叉熵（nats）、信息比特（bits）与困惑度（PPL）换算；
 * 2. Chinchilla 规模定律（Besiroglu 等 2024 表 1 复现拟合）与 IsoFLOP 曲线；
 * 3. 预训练算力（6ND + 长上下文注意力项）与 GPU 天数 / MFU 换算；
 * 4. 混合精度 AdamW 训练显存账单（ZeRO 16 字节/参数 + Korthikanti 等 2023 激活显存公式）。
 */

export const BYTES_PER_GIB = 1024 ** 3;

/** NVIDIA H100 SXM5 稠密 BF16 理论峰值算力（不开启 2:4 结构化稀疏），单位：TFLOP/s。 */
export const H100_BF16_DENSE_TFLOPS = 989;

/** 单张 H100 80GB 显存容量（以 GiB 近似口径对齐第 3.6 节：80 GiB）。 */
export const H100_VRAM_GIB = 80;

/** NVIDIA H100 SXM5 单卡 NVLink 4.0 双向带宽（机内 8 卡互联），单位：GB/s。 */
export const H100_NVLINK_BIDIR_GBPS = 900;

/** InfiniBand NDR 400 Gb/s 单端口单向带宽（跨节点网卡，400 ÷ 8 = 50），单位：GB/s。 */
export const IB_NDR_UNIDIR_GBPS = 50;

/* -------------------------------------------------------------------------- */
/* 5.1 预测与压缩                                                             */
/* -------------------------------------------------------------------------- */

export function crossEntropyNats(prob: number): number {
  const clamped = Math.max(1e-12, Math.min(1, prob));
  return -Math.log(clamped);
}

export function infoBits(prob: number): number {
  const clamped = Math.max(1e-12, Math.min(1, prob));
  return -Math.log2(clamped);
}

export interface SequenceCompressionStats {
  readonly totalNats: number;
  readonly avgNats: number;
  readonly perplexity: number;
  readonly totalBits: number;
  readonly avgBitsPerToken: number;
  /** 相对“对 V 个词元均匀乱猜”（每词元 log2(V) 比特）的压缩比（压缩后体积 / 原始均匀编码体积）。 */
  readonly compressionRatio: number;
}

export function sequenceCompressionStats(
  probs: readonly number[],
  vocabSize = 32_768,
): SequenceCompressionStats {
  const n = Math.max(1, probs.length);
  let totalNats = 0;
  let totalBits = 0;
  for (const p of probs) {
    totalNats += crossEntropyNats(p);
    totalBits += infoBits(p);
  }
  const avgNats = totalNats / n;
  const avgBitsPerToken = totalBits / n;
  const uniformBits = Math.log2(Math.max(2, vocabSize));
  return {
    totalNats,
    avgNats,
    perplexity: Math.exp(avgNats),
    totalBits,
    avgBitsPerToken,
    compressionRatio: avgBitsPerToken / uniformBits,
  };
}

/* -------------------------------------------------------------------------- */
/* 5.2 规模定律（Chinchilla / Besiroglu 2024 复现拟合）                         */
/* -------------------------------------------------------------------------- */

/**
 * Besiroglu 等（2024，arXiv:2404.10102 表 1）对 Hoffmann 等（2022）Chinchilla 数据集
 * 方法 3 的重新精确拟合参数，消除原论文印刷取整与优化未收敛造成的偏差，重新对齐方法 1/2（约 20 词元/参数）。
 */
export const CHINCHILLA_REFIT_PARAMS = {
  E: 1.8172,
  A: 482.01,
  B: 2085.43,
  alpha: 0.3478,
  beta: 0.3658,
} as const;

export function chinchillaLoss(params: number, tokens: number): number {
  const { E, A, B, alpha, beta } = CHINCHILLA_REFIT_PARAMS;
  return E + A * Math.pow(params, -alpha) + B * Math.pow(tokens, -beta);
}

export interface ScalingAllocation {
  readonly computeFlops: number;
  readonly params: number;
  readonly tokens: number;
  readonly tokensPerParam: number;
  readonly loss: number;
}

/**
 * 在固定训练算力 C = 6ND 下，求 Chinchilla 参数化损失函数 L(N, C/(6N)) 的精确解析最优点。
 */
export function chinchillaOptimalAllocation(computeFlops: number): ScalingAllocation {
  const { A, B, alpha, beta } = CHINCHILLA_REFIT_PARAMS;
  const params = Math.pow(
    (alpha * A) / (beta * B * Math.pow(6 / computeFlops, beta)),
    1 / (alpha + beta),
  );
  const tokens = computeFlops / (6 * params);
  return {
    computeFlops,
    params,
    tokens,
    tokensPerParam: tokens / params,
    loss: chinchillaLoss(params, tokens),
  };
}

export interface RealScalingModel {
  readonly key: string;
  readonly label: string;
  readonly year: number;
  /** 模型参数量（十亿 B）。 */
  readonly paramsB: number;
  /** 预训练词元消费量（十亿 B）。 */
  readonly tokensB: number;
  readonly regime: 'undertrained' | 'chinchilla' | 'overtrained';
  readonly source: string;
}

/** 2020–2024 年代表性稠密大模型的参数量、训练词元量与 D/N 比例演进（全部取自原论文）。 */
export const REAL_SCALING_MODELS = [
  {
    key: 'gpt3',
    label: 'GPT-3 175B',
    year: 2020,
    paramsB: 175,
    tokensB: 300,
    regime: 'undertrained',
    source: 'Brown 等（2020）：300B 词元，D/N ≈ 1.7（显著欠训练）',
  },
  {
    key: 'gopher',
    label: 'Gopher 280B',
    year: 2021,
    paramsB: 280,
    tokensB: 300,
    regime: 'undertrained',
    source: 'Rae 等（2021）：300B 词元，D/N ≈ 1.1（算力与 Chinchilla 相当）',
  },
  {
    key: 'chinchilla',
    label: 'Chinchilla 70B',
    year: 2022,
    paramsB: 70,
    tokensB: 1400,
    regime: 'chinchilla',
    source: 'Hoffmann 等（2022）：1.4T 词元，D/N = 20（训练算力最优标杆）',
  },
  {
    key: 'llama1-7b',
    label: 'LLaMA 1 7B',
    year: 2023,
    paramsB: 6.7,
    tokensB: 1000,
    regime: 'overtrained',
    source: 'Touvron 等（2023a）：1.0T 词元，D/N ≈ 149（开始为推理小模型刻意多训）',
  },
  {
    key: 'llama3-405b',
    label: 'Llama 3 405B',
    year: 2024,
    paramsB: 405,
    tokensB: 15_600,
    regime: 'overtrained',
    source: 'Llama Team（2024）：约 15.6T 词元，D/N ≈ 38.5（接近并略高于算力最优）',
  },
  {
    key: 'llama3-70b',
    label: 'Llama 3 70B',
    year: 2024,
    paramsB: 70.55,
    tokensB: 15_000,
    regime: 'overtrained',
    source: 'Llama Team（2024）：超 15T 词元，D/N ≈ 213（显著过训练以换取推理效率）',
  },
  {
    key: 'llama3-8b',
    label: 'Llama 3 8B',
    year: 2024,
    paramsB: 8.03,
    tokensB: 15_000,
    regime: 'overtrained',
    source: 'Llama Team（2024）：超 15T 词元，D/N ≈ 1,868（面向海量推理部署的深度过训练）',
  },
] as const satisfies readonly RealScalingModel[];

/* -------------------------------------------------------------------------- */
/* 5.3 算力账单（FLOPs、6ND、注意力二次项与 GPU 天数）                           */
/* -------------------------------------------------------------------------- */

/** 单次矩阵乘法 (m × k) · (k × n) 所需的浮点运算次数（每次内积含 1 乘 + 1 加 = 2 FLOPs）。 */
export function matmulFlops(m: number, k: number, n: number): number {
  return 2 * m * k * n;
}

export interface ComputeBudgetInput {
  /** 模型参数量 N（个）。 */
  readonly params: number;
  /** 总训练词元量 D（个）。 */
  readonly tokens: number;
  /** 层数 L。 */
  readonly layers: number;
  /** 隐藏维度 d。 */
  readonly dModel: number;
  /** 训练序列长度 S。 */
  readonly seqLen: number;
  /** 使用的 GPU 数量。 */
  readonly numGpus: number;
  /** 模型算力利用率 MFU（0 到 1，例如 0.41 表示 41%）。 */
  readonly mfu: number;
  /** 单卡理论峰值（默认 H100 SXM 稠密 BF16：989 TFLOP/s）。 */
  readonly peakTflopsPerGpu?: number;
}

export interface ComputeBudgetResult {
  /** 线性矩阵投影与嵌入的前向+反向算力：6ND。 */
  readonly projectionFlops: number;
  /**
   * 序列注意力核（QKᵀ 与 AV）的前向+反向算力：12 × L × S × d × D
   * （按 Narayanan 等 2021 / PaLM 附录 B 标准稠密公式计；采用因果半三角跳过时实际执行量为一半）。
   */
  readonly attentionFlops: number;
  readonly totalFlops: number;
  readonly attentionShare: number;
  readonly effectiveClusterFlopsPerSec: number;
  readonly wallClockDays: number;
  readonly gpuHours: number;
}

export function estimateTrainingCompute(input: ComputeBudgetInput): ComputeBudgetResult {
  const peakTflops = input.peakTflopsPerGpu ?? H100_BF16_DENSE_TFLOPS;
  const projectionFlops = 6 * input.params * input.tokens;
  const attentionFlops = 12 * input.layers * input.seqLen * input.dModel * input.tokens;
  const totalFlops = projectionFlops + attentionFlops;
  const effectiveClusterFlopsPerSec = input.numGpus * peakTflops * 1e12 * input.mfu;
  const wallClockSeconds = totalFlops / effectiveClusterFlopsPerSec;
  const wallClockDays = wallClockSeconds / 86_400;
  const gpuHours = (wallClockSeconds * input.numGpus) / 3600;

  return {
    projectionFlops,
    attentionFlops,
    totalFlops,
    attentionShare: totalFlops === 0 ? 0 : attentionFlops / totalFlops,
    effectiveClusterFlopsPerSec,
    wallClockDays,
    gpuHours,
  };
}

/* -------------------------------------------------------------------------- */
/* 5.4 训练显存账单（ZeRO 16 字节/参数 + Korthikanti 2023 激活公式）              */
/* -------------------------------------------------------------------------- */

export type CheckpointMode = 'none' | 'selective' | 'full';

export interface TrainingMemoryInput {
  readonly params: number;
  readonly layers: number;
  readonly dModel: number;
  readonly queryHeads: number;
  readonly microBatch: number;
  readonly seqLen: number;
  readonly checkpointMode: CheckpointMode;
}

export interface TrainingMemoryResult {
  /** BF16 工作权重：2 字节/参数。 */
  readonly weightsGiB: number;
  /** BF16 梯度：2 字节/参数。 */
  readonly gradsGiB: number;
  /** AdamW FP32 状态（4B 主权重 + 4B 一阶动量 m + 4B 二阶动量 v = 12 字节/参数）。 */
  readonly optimizerGiB: number;
  /** 静态训练状态合计（权重 + 梯度 + 优化器 = 16 字节/参数）。 */
  readonly staticStateGiB: number;
  /** 前向激活显存（依 Korthikanti 等 2023 §4.1 及不同重计算模式估算）。 */
  readonly activationsGiB: number;
  readonly totalGiB: number;
  /** 仅按 80 GiB 单卡总容量粗估所需最少卡数（未含框架开销与通信缓冲）。 */
  readonly minGpus80GiB: number;
  /** 相对不做重计算的额外计算开销比例（例如全层重计算约 +33%）。 */
  readonly recomputeOverheadPct: number;
}

export function estimateTrainingMemory(input: TrainingMemoryInput): TrainingMemoryResult {
  const weightsBytes = 2 * input.params;
  const gradsBytes = 2 * input.params;
  const optimizerBytes = 12 * input.params;
  const sbh = input.seqLen * input.microBatch * input.dModel;

  let activationBytes: number;
  let recomputeOverheadPct: number;
  if (input.checkpointMode === 'none') {
    // Korthikanti 等（2023 §4.1）：每层 sbh * (34 + 5 * n_q * s / d) 字节
    const perLayer = sbh * (34 + (5 * input.queryHeads * input.seqLen) / input.dModel);
    activationBytes = input.layers * perLayer;
    recomputeOverheadPct = 0;
  } else if (input.checkpointMode === 'selective') {
    // 选择性重计算 / FlashAttention：去掉二次项 5 * n_q * s / d，每层仅保留 34 * sbh
    activationBytes = input.layers * sbh * 34;
    recomputeOverheadPct = 6;
  } else {
    // 全层激活检查点（Chen 等 2016）：每层只存输入 2 * sbh（BF16），另留 1 层工作缓存 34 * sbh
    activationBytes = input.layers * sbh * 2 + sbh * 34;
    recomputeOverheadPct = 33;
  }

  const weightsGiB = weightsBytes / BYTES_PER_GIB;
  const gradsGiB = gradsBytes / BYTES_PER_GIB;
  const optimizerGiB = optimizerBytes / BYTES_PER_GIB;
  const staticStateGiB = weightsGiB + gradsGiB + optimizerGiB;
  const activationsGiB = activationBytes / BYTES_PER_GIB;
  const totalGiB = staticStateGiB + activationsGiB;

  return {
    weightsGiB,
    gradsGiB,
    optimizerGiB,
    staticStateGiB,
    activationsGiB,
    totalGiB,
    minGpus80GiB: Math.max(1, Math.ceil(totalGiB / H100_VRAM_GIB)),
    recomputeOverheadPct,
  };
}

/* -------------------------------------------------------------------------- */
/* 5.5 分布式训练：ZeRO / 4D 并行显存拆解、张量并行分块矩阵与流水线气泡模拟        */
/* -------------------------------------------------------------------------- */

export type ZeroStage = 0 | 1 | 2 | 3;

export interface DistributedStaticInput {
  /** 模型总参数量 Ψ（个）。 */
  readonly params: number;
  /** 张量并行度 TP（机内通常 ≤ 8）。 */
  readonly tp: number;
  /** 上下文并行度 CP（切分长序列激活，不切静态权重）。 */
  readonly cp: number;
  /** 流水线并行度 PP（按层切分模型）。 */
  readonly pp: number;
  /** 数据并行度 DP（也是 ZeRO / FSDP 分片组大小 N_d）。 */
  readonly dp: number;
  /** ZeRO 阶段：0 = 基线 DP，1 = 切优化器，2 = 切优化器+梯度，3 = 切优化器+梯度+权重（FSDP）。 */
  readonly zeroStage: ZeroStage;
}

export interface DistributedStaticResult {
  readonly totalGpus: number;
  /** 单卡分摊的模型参数分片（仅经 TP × PP 模型切分，不含 ZeRO-3 权重切分）。 */
  readonly localModelParams: number;
  readonly weightsGiB: number;
  readonly gradsGiB: number;
  readonly optimizerGiB: number;
  readonly totalStaticGiB: number;
  /** 不切分单卡原静态显存相对当前的缩减倍数。 */
  readonly reductionFactor: number;
  /** 每步数据并行通信量（以本地参数量 Ψ_local 为单位：DP=1 为 0；DP/ZeRO-1/2 为 2；ZeRO-3 为 3）。 */
  readonly dpCommMultiplier: number;
  /** TP > 8 通常意味着张量并行溢出单台 8 卡 NVLink 节点，被迫跨机走慢速 InfiniBand。 */
  readonly tpExceedsNode: boolean;
}

/**
 * 计算混合精度 AdamW（2B 权重 + 2B 梯度 + 12B 优化器状态 = 16B/参数）
 * 在 4D 并行 + ZeRO 分片下的单卡静态显存账单（Rajbhandari 等，2020 §3）。
 */
export function estimateDistributedStaticMemory(
  input: DistributedStaticInput,
): DistributedStaticResult {
  const tp = Math.max(1, Math.round(input.tp));
  const cp = Math.max(1, Math.round(input.cp));
  const pp = Math.max(1, Math.round(input.pp));
  const dp = Math.max(1, Math.round(input.dp));
  const totalGpus = tp * cp * pp * dp;

  // TP 和 PP 直接把模型权重切开，所以每张卡只负责 totalParams / (tp * pp) 这份子模型
  const localModelParams = input.params / (tp * pp);

  const weightsBytes = input.zeroStage === 3 ? (2 * localModelParams) / dp : 2 * localModelParams;
  const gradsBytes = input.zeroStage >= 2 ? (2 * localModelParams) / dp : 2 * localModelParams;
  const optimizerBytes =
    input.zeroStage >= 1 ? (12 * localModelParams) / dp : 12 * localModelParams;

  const weightsGiB = weightsBytes / BYTES_PER_GIB;
  const gradsGiB = gradsBytes / BYTES_PER_GIB;
  const optimizerGiB = optimizerBytes / BYTES_PER_GIB;
  const totalStaticGiB = weightsGiB + gradsGiB + optimizerGiB;
  const baselineGiB = (16 * input.params) / BYTES_PER_GIB;

  return {
    totalGpus,
    localModelParams,
    weightsGiB,
    gradsGiB,
    optimizerGiB,
    totalStaticGiB,
    reductionFactor: totalStaticGiB > 0 ? baselineGiB / totalStaticGiB : 1,
    dpCommMultiplier: dp === 1 ? 0 : input.zeroStage === 3 ? 3 : 2,
    tpExceedsNode: tp > 8,
  };
}

/** 5.5 张量并行手算示意矩阵：x (1×2) → 列切 A (2×4) → 逐元素 ReLU → 行切 B (4×2) → 单次 All-Reduce。 */
export const TP_MLP_EXAMPLE = {
  x: [2, -1],
  /** 列切给 GPU 0 的左半部分 A1 (2×2)。 */
  a1: [
    [1, 0],
    [0, 2],
  ],
  /** 列切给 GPU 1 的右半部分 A2 (2×2)。 */
  a2: [
    [-1, 2],
    [1, 1],
  ],
  /** 行切给 GPU 0 的上半部分 B1 (2×2)。 */
  b1: [
    [1, 2],
    [0, 1],
  ],
  /** 行切给 GPU 1 的下半部分 B2 (2×2)。 */
  b2: [
    [2, -1],
    [1, 0],
  ],
} as const;

function matVec1x2(
  v: readonly [number, number],
  m: readonly [readonly [number, number], readonly [number, number]],
): readonly [number, number] {
  return [v[0] * m[0][0] + v[1] * m[1][0], v[0] * m[0][1] + v[1] * m[1][1]];
}

function relu2(v: readonly [number, number]): readonly [number, number] {
  return [Math.max(0, v[0]), Math.max(0, v[1])];
}

export interface TpMlpVerification {
  readonly z1: readonly [number, number];
  readonly z2: readonly [number, number];
  readonly h1: readonly [number, number];
  readonly h2: readonly [number, number];
  readonly y1Partial: readonly [number, number];
  readonly y2Partial: readonly [number, number];
  readonly tpOutput: readonly [number, number];
  readonly singleGpuOutput: readonly [number, number];
}

/** 同时按“单卡全量乘法”和“2 卡列切+行切张量并行”计算 ReLU(xA)B，供正文与交互图共用。 */
export function verifyTensorParallelMlp(): TpMlpVerification {
  const { x, a1, a2, b1, b2 } = TP_MLP_EXAMPLE;
  const z1 = matVec1x2(x, a1);
  const z2 = matVec1x2(x, a2);
  const h1 = relu2(z1);
  const h2 = relu2(z2);
  const y1Partial = matVec1x2(h1, b1);
  const y2Partial = matVec1x2(h2, b2);
  const tpOutput: readonly [number, number] = [
    y1Partial[0] + y2Partial[0],
    y1Partial[1] + y2Partial[1],
  ];

  // 单卡全量对照：先拼出 2×4 的 A 与 4×2 的 B，直接一次算完
  const fullA0 = [a1[0][0], a1[0][1], a2[0][0], a2[0][1]] as const;
  const fullA1 = [a1[1][0], a1[1][1], a2[1][0], a2[1][1]] as const;
  const fullB = [b1[0], b1[1], b2[0], b2[1]] as const;
  const fullH = ([0, 1, 2, 3] as const).map((col) =>
    Math.max(0, x[0] * fullA0[col] + x[1] * fullA1[col]),
  );
  let out0 = 0;
  let out1 = 0;
  for (const idx of [0, 1, 2, 3] as const) {
    const hVal = fullH[idx] ?? 0;
    out0 += hVal * fullB[idx][0];
    out1 += hVal * fullB[idx][1];
  }
  const singleGpuOutput: readonly [number, number] = [out0, out1];

  return { z1, z2, h1, h2, y1Partial, y2Partial, tpOutput, singleGpuOutput };
}

export type PipelineMode = 'naive' | 'gpipe' | '1f1b' | 'interleaved';

export interface PipelineBlock {
  readonly gpu: number;
  readonly type: 'F' | 'B';
  readonly microBatch: number;
  /** 虚拟阶段块编号（0 或 1，仅交错 1F1B 有 2 块）。 */
  readonly chunk: number;
  readonly start: number;
  readonly end: number;
}

export interface PipelineScheduleResult {
  readonly mode: PipelineMode;
  readonly stages: number;
  readonly microBatches: number;
  readonly virtualChunks: number;
  /** 离散模拟格数（以单虚拟块前向耗时为 1 格）。 */
  readonly makespan: number;
  /** 换算回统一物理单位“单物理阶段前向耗时 t_f”的总耗时（makespan / v），用于跨模式公平比较。 */
  readonly makespanPhysicalTf: number;
  readonly usefulPerGpu: number;
  /** 实际模拟出的气泡占比（空闲时间 / 总耗时）。 */
  readonly bubbleFraction: number;
  /** 经典闭式参考值 (p - 1) / (v·m + p - 1)（当交错模式 m 为 p 的倍数时与模拟值精确重合）。 */
  readonly formulaBubbleFraction: number;
  /** 第 0 号 GPU 峰值需同时暂存的微批激活数量（以整段层等效计）。 */
  readonly peakStoredMicroBatches: number;
  readonly blocks: readonly PipelineBlock[];
}

function getNum(arr: readonly number[], index: number, fallback = 0): number {
  return arr[index] ?? fallback;
}

function getGrid(grid: readonly (readonly number[])[], row: number, col: number): number {
  return grid[row]?.[col] ?? -1;
}

function setGrid(grid: number[][], row: number, col: number, value: number): void {
  const target = grid[row];
  if (target !== undefined) target[col] = value;
}

/**
 * 离散时间模拟四种流水线并行调度（取反向耗时 t_b = 2·t_f，与 5.3 节反向 4ND vs 前向 2ND 一致）：
 * - naive：不切微批，每次仅 1 张卡在工作；
 * - gpipe：先做完全部 m 个微批前向，再倒序做全部反向；
 * - 1f1b：热身最多 p - g 个前向，随后一前一后交替，将峰值激活从 m 压到 p；
 * - interleaved：每卡持有 v = 2 段非连续层（Narayanan 等，2021 图 4），气泡率再减半。
 */
export function simulatePipelineSchedule(
  stages: number,
  microBatches: number,
  mode: PipelineMode,
): PipelineScheduleResult {
  const p = Math.max(2, Math.min(8, Math.round(stages)));
  const rawM = Math.max(1, Math.min(16, Math.round(microBatches)));
  const m = mode === 'naive' ? 1 : rawM;
  const v = mode === 'interleaved' ? 2 : 1;
  const totalVS = p * v;
  const fDur = 1;
  const bDur = 2;

  const blocks: PipelineBlock[] = [];
  const fDone: number[][] = Array.from({ length: m }, () => Array<number>(totalVS).fill(-1));
  const bDone: number[][] = Array.from({ length: m }, () => Array<number>(totalVS).fill(-1));

  if (mode === 'naive' || mode === 'gpipe') {
    const gpuFree = Array<number>(p).fill(0);
    for (let mb = 0; mb < m; mb++) {
      for (let g = 0; g < p; g++) {
        const dep = g === 0 ? 0 : getGrid(fDone, mb, g - 1);
        const start = Math.max(getNum(gpuFree, g), dep);
        const end = start + fDur;
        setGrid(fDone, mb, g, end);
        gpuFree[g] = end;
        blocks.push({ gpu: g, type: 'F', microBatch: mb, chunk: 0, start, end });
      }
    }
    for (let mb = 0; mb < m; mb++) {
      for (let g = p - 1; g >= 0; g--) {
        const dep = g === p - 1 ? getGrid(fDone, mb, g) : getGrid(bDone, mb, g + 1);
        const start = Math.max(getNum(gpuFree, g), dep);
        const end = start + bDur;
        setGrid(bDone, mb, g, end);
        gpuFree[g] = end;
        blocks.push({ gpu: g, type: 'B', microBatch: mb, chunk: 0, start, end });
      }
    }
  } else if (mode === '1f1b') {
    const nextF = Array<number>(p).fill(0);
    const nextB = Array<number>(p).fill(0);
    const busyUntil = Array<number>(p).fill(0);
    const inflight = Array<number>(p).fill(0);
    const totalTasks = m * p * 2;
    let completed = 0;

    for (let t = 0; completed < totalTasks && t < 5000; t++) {
      for (const blk of blocks) {
        if (blk.type === 'B' && blk.end === t) inflight[blk.gpu] = getNum(inflight, blk.gpu) - 1;
      }
      for (let g = 0; g < p; g++) {
        if (getNum(busyUntil, g) > t) continue;
        // 1F1B 峰值上限：第 g 号卡最多暂存 (p - g) 个尚未反向的微批激活
        const cap = p - g;
        const mbB = getNum(nextB, g);
        const bDep =
          mbB < m ? (g === p - 1 ? getGrid(fDone, mbB, g) : getGrid(bDone, mbB, g + 1)) : -1;
        const bReady = mbB < m && bDep !== -1 && bDep <= t;

        const mbF = getNum(nextF, g);
        const fDep = mbF < m ? (g === 0 ? 0 : getGrid(fDone, mbF, g - 1)) : -1;
        const fReady = mbF < m && fDep !== -1 && fDep <= t && getNum(inflight, g) < cap;

        if (bReady) {
          setGrid(bDone, mbB, g, t + bDur);
          busyUntil[g] = t + bDur;
          nextB[g] = mbB + 1;
          blocks.push({ gpu: g, type: 'B', microBatch: mbB, chunk: 0, start: t, end: t + bDur });
          completed++;
        } else if (fReady) {
          setGrid(fDone, mbF, g, t + fDur);
          busyUntil[g] = t + fDur;
          inflight[g] = getNum(inflight, g) + 1;
          nextF[g] = mbF + 1;
          blocks.push({ gpu: g, type: 'F', microBatch: mbF, chunk: 0, start: t, end: t + fDur });
          completed++;
        }
      }
    }
  } else {
    // 交错 1F1B（v = 2）：按每 p 个微批为一波交错经过 chunk 0 与 chunk 1
    interface QueueItem {
      readonly vs: number;
      readonly mb: number;
      readonly chunk: number;
    }
    const fQueue: QueueItem[][] = Array.from({ length: p }, () => []);
    const bQueue: QueueItem[][] = Array.from({ length: p }, () => []);
    for (let w = 0; w < m; w += p) {
      const end = Math.min(m, w + p);
      for (let c = 0; c < v; c++) {
        for (let mb = w; mb < end; mb++) {
          for (let g = 0; g < p; g++) fQueue[g]?.push({ vs: c * p + g, mb, chunk: c });
        }
      }
      for (let c = v - 1; c >= 0; c--) {
        for (let mb = w; mb < end; mb++) {
          for (let g = 0; g < p; g++) bQueue[g]?.push({ vs: c * p + g, mb, chunk: c });
        }
      }
    }

    const fIdx = Array<number>(p).fill(0);
    const bIdx = Array<number>(p).fill(0);
    const busyUntil = Array<number>(p).fill(0);
    const firstWave = Math.min(p, m);
    const warmup = Array.from({ length: p }, (_, g) =>
      Math.min(fQueue[g]?.length ?? 0, (p - g - 1) * 2 + (v - 1) * firstWave + 1),
    );
    const expectNext: ('F' | 'B')[] = Array<'F' | 'B'>(p).fill('F');
    const totalTasks = m * totalVS * 2;
    let completed = 0;

    for (let t = 0; completed < totalTasks && t < 5000; t++) {
      const anyActive = busyUntil.some((u) => u > t);
      const tryStep = (allowFallback: boolean): boolean => {
        let launched = false;
        for (let g = 0; g < p; g++) {
          if (getNum(busyUntil, g) > t) continue;
          const fi = getNum(fIdx, g);
          const bi = getNum(bIdx, g);
          const fItem = fQueue[g]?.[fi];
          const bItem = bQueue[g]?.[bi];
          const hasF = fItem !== undefined;
          const hasB = bItem !== undefined;
          const canF =
            fItem !== undefined &&
            (fItem.vs === 0 ||
              (getGrid(fDone, fItem.mb, fItem.vs - 1) !== -1 &&
                getGrid(fDone, fItem.mb, fItem.vs - 1) <= t));
          const canB =
            bItem !== undefined &&
            (() => {
              const dep =
                bItem.vs === totalVS - 1
                  ? getGrid(fDone, bItem.mb, bItem.vs)
                  : getGrid(bDone, bItem.mb, bItem.vs + 1);
              return dep !== -1 && dep <= t;
            })();

          let doType: 'F' | 'B' | null = null;
          if (fi < getNum(warmup, g)) {
            if (canF) doType = 'F';
            else if (allowFallback && canB) doType = 'B';
          } else if (hasF && hasB) {
            if (expectNext[g] === 'B') {
              if (canB) doType = 'B';
              else if (allowFallback && canF) doType = 'F';
            } else {
              if (canF) doType = 'F';
              else if (allowFallback && canB) doType = 'B';
            }
          } else if (hasB && canB) {
            doType = 'B';
          } else if (hasF && canF) {
            doType = 'F';
          }

          if (doType === 'F' && fItem !== undefined) {
            setGrid(fDone, fItem.mb, fItem.vs, t + fDur);
            busyUntil[g] = t + fDur;
            fIdx[g] = fi + 1;
            if (fi + 1 >= getNum(warmup, g)) expectNext[g] = 'B';
            blocks.push({
              gpu: g,
              type: 'F',
              microBatch: fItem.mb,
              chunk: fItem.chunk,
              start: t,
              end: t + fDur,
            });
            completed++;
            launched = true;
          } else if (doType === 'B' && bItem !== undefined) {
            setGrid(bDone, bItem.mb, bItem.vs, t + bDur);
            busyUntil[g] = t + bDur;
            bIdx[g] = bi + 1;
            expectNext[g] = 'F';
            blocks.push({
              gpu: g,
              type: 'B',
              microBatch: bItem.mb,
              chunk: bItem.chunk,
              start: t,
              end: t + bDur,
            });
            completed++;
            launched = true;
          }
        }
        return launched;
      };
      // m 非 p 的整数倍时，最后不足一波的边界允许回退，防止死锁
      const launched = tryStep(false);
      if (!launched && !anyActive) tryStep(true);
    }
  }

  const makespan = blocks.reduce((acc, blk) => Math.max(acc, blk.end), 0);
  const usefulPerGpu = m * v * (fDur + bDur);
  const bubbleFraction = makespan > 0 ? Math.max(0, 1 - usefulPerGpu / makespan) : 0;
  const formulaBubbleFraction = (p - 1) / (v * m + p - 1);

  // 计算 GPU 0 在整个步骤中同时暂存的激活峰值（每一虚拟块为 1/v 层）
  const events: [number, number][] = [];
  for (const blk of blocks) {
    if (blk.gpu !== 0) continue;
    events.push([blk.type === 'F' ? blk.start : blk.end, blk.type === 'F' ? 1 : -1]);
  }
  events.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let peakChunks = 0;
  let current = 0;
  for (const [, delta] of events) {
    current += delta;
    if (current > peakChunks) peakChunks = current;
  }

  return {
    mode,
    stages: p,
    microBatches: m,
    virtualChunks: v,
    makespan,
    makespanPhysicalTf: makespan / v,
    usefulPerGpu,
    bubbleFraction,
    formulaBubbleFraction,
    peakStoredMicroBatches: peakChunks / v,
    blocks,
  };
}

/* -------------------------------------------------------------------------- */
/* 5.6 混合精度浮点数、权重更新吞噬与万卡集群可靠性估算                          */
/* -------------------------------------------------------------------------- */

export type FloatFormatKey = 'fp32' | 'bf16' | 'fp16' | 'fp8-e4m3' | 'fp8-e5m2';

export interface FloatFormatSpec {
  readonly key: FloatFormatKey;
  readonly label: string;
  readonly bits: number;
  readonly signBits: 1;
  readonly expBits: number;
  readonly mantBits: number;
  readonly bias: number;
  readonly maxFinite: number;
  readonly minNormal: number;
  readonly minSubnormal: number;
  /** FP8 E4M3 不设无穷大，仅把全 1 编码留作 NaN（Micikevicius 等，2022）。 */
  readonly hasInfinity: boolean;
}

export const FLOAT_FORMATS: Record<FloatFormatKey, FloatFormatSpec> = {
  fp32: {
    key: 'fp32',
    label: 'FP32（单精度）',
    bits: 32,
    signBits: 1,
    expBits: 8,
    mantBits: 23,
    bias: 127,
    maxFinite: (2 - Math.pow(2, -23)) * Math.pow(2, 127),
    minNormal: Math.pow(2, -126),
    minSubnormal: Math.pow(2, -149),
    hasInfinity: true,
  },
  bf16: {
    key: 'bf16',
    label: 'BF16（脑浮点）',
    bits: 16,
    signBits: 1,
    expBits: 8,
    mantBits: 7,
    bias: 127,
    maxFinite: (2 - Math.pow(2, -7)) * Math.pow(2, 127),
    minNormal: Math.pow(2, -126),
    minSubnormal: Math.pow(2, -133),
    hasInfinity: true,
  },
  fp16: {
    key: 'fp16',
    label: 'FP16（IEEE 半精度）',
    bits: 16,
    signBits: 1,
    expBits: 5,
    mantBits: 10,
    bias: 15,
    maxFinite: 65_504,
    minNormal: Math.pow(2, -14),
    minSubnormal: Math.pow(2, -24),
    hasInfinity: true,
  },
  'fp8-e4m3': {
    key: 'fp8-e4m3',
    label: 'FP8（E4M3）',
    bits: 8,
    signBits: 1,
    expBits: 4,
    mantBits: 3,
    bias: 7,
    maxFinite: 448,
    minNormal: Math.pow(2, -6),
    minSubnormal: Math.pow(2, -9),
    hasInfinity: false,
  },
  'fp8-e5m2': {
    key: 'fp8-e5m2',
    label: 'FP8（E5M2）',
    bits: 8,
    signBits: 1,
    expBits: 5,
    mantBits: 2,
    bias: 15,
    maxFinite: 57_344,
    minNormal: Math.pow(2, -14),
    minSubnormal: Math.pow(2, -16),
    hasInfinity: true,
  },
};

export type FloatStatus = 'normal' | 'subnormal' | 'underflow' | 'overflow';

export interface FloatQuantizeResult {
  readonly format: FloatFormatSpec;
  readonly quantized: number;
  readonly status: FloatStatus;
  readonly relError: number;
  /** 当前量级下相邻两个可表示浮点数的刻度间距（ULP）。 */
  readonly ulp: number;
}

function roundToNearestEven(x: number): number {
  const floor = Math.floor(x);
  const diff = x - floor;
  if (diff < 0.5) return floor;
  if (diff > 0.5) return floor + 1;
  return floor % 2 === 0 ? floor : floor + 1;
}

/** 将实数量化到指定浮点格式（支持正规数、次正规数、下溢归零与上溢 Inf/NaN）。 */
export function quantizeFloatFormat(value: number, key: FloatFormatKey): FloatQuantizeResult {
  const fmt = FLOAT_FORMATS[key];
  if (value === 0) {
    return { format: fmt, quantized: 0, status: 'normal', relError: 0, ulp: fmt.minSubnormal };
  }
  const sign = value < 0 ? -1 : 1;
  const abs = Math.abs(value);

  if (key === 'fp32') {
    const q = Math.fround(value);
    if (!Number.isFinite(q)) {
      return { format: fmt, quantized: q, status: 'overflow', relError: Infinity, ulp: Infinity };
    }
    if (q === 0) {
      return { format: fmt, quantized: 0, status: 'underflow', relError: 1, ulp: fmt.minSubnormal };
    }
    const exp = Math.floor(Math.log2(Math.abs(q)));
    const ulp = Math.max(fmt.minSubnormal, Math.pow(2, exp - fmt.mantBits));
    return {
      format: fmt,
      quantized: q,
      status: Math.abs(q) < fmt.minNormal ? 'subnormal' : 'normal',
      relError: Math.abs(q - value) / abs,
      ulp,
    };
  }

  // 远超最大有限值时直接判溢出（保留 maxFinite 附近半格以内交给就近舍入到偶数处理，符合 IEEE 754）
  if (abs > fmt.maxFinite * 2) {
    const q = fmt.hasInfinity ? sign * Infinity : Number.NaN;
    return { format: fmt, quantized: q, status: 'overflow', relError: Infinity, ulp: Infinity };
  }

  // 次正规数与下溢区间
  if (abs < fmt.minNormal) {
    const scaled = abs / fmt.minSubnormal;
    const rounded = roundToNearestEven(scaled);
    if (rounded === 0) {
      return {
        format: fmt,
        quantized: 0,
        status: 'underflow',
        relError: 1,
        ulp: fmt.minSubnormal,
      };
    }
    const qAbs = rounded * fmt.minSubnormal;
    const status: FloatStatus = qAbs >= fmt.minNormal ? 'normal' : 'subnormal';
    const q = sign * qAbs;
    return {
      format: fmt,
      quantized: q,
      status,
      relError: Math.abs(q - value) / abs,
      ulp: fmt.minSubnormal,
    };
  }

  // 正规数：按该指数段内的 2^mantBits 个刻度就近舍入到偶数
  const exp = Math.floor(Math.log2(abs));
  const step = Math.pow(2, exp - fmt.mantBits);
  const qAbs = roundToNearestEven(abs / step) * step;
  if (qAbs > fmt.maxFinite) {
    const q = fmt.hasInfinity ? sign * Infinity : Number.NaN;
    return { format: fmt, quantized: q, status: 'overflow', relError: Infinity, ulp: step };
  }
  const q = sign * qAbs;
  return {
    format: fmt,
    quantized: q,
    status: 'normal',
    relError: Math.abs(q - value) / abs,
    ulp: step,
  };
}

export interface WeightSwampingTrajectory {
  readonly steps: readonly number[];
  readonly fp32Master: readonly number[];
  readonly pureBf16: readonly number[];
  readonly finalFp32: number;
  readonly finalBf16: number;
  readonly bf16Stalled: boolean;
}

/**
 * 模拟连续 numSteps 步微小权重更新（每步减去 delta）：
 * 对比“FP32 主权重累加再转 BF16”与“纯 BF16 直接减”是否因步长小于半个刻度而彻底停滞（吞噬效应）。
 */
export function simulateWeightSwamping(
  initialWeight: number,
  stepDelta: number,
  numSteps: number,
): WeightSwampingTrajectory {
  const n = Math.max(1, Math.min(300, Math.round(numSteps)));
  const steps: number[] = [0];
  const fp32Master: number[] = [initialWeight];
  const pureBf16: number[] = [quantizeFloatFormat(initialWeight, 'bf16').quantized];

  let wMaster = Math.fround(initialWeight);
  let wBf16 = pureBf16[0] ?? initialWeight;

  for (let i = 1; i <= n; i++) {
    wMaster = Math.fround(wMaster - Math.fround(stepDelta));
    wBf16 = quantizeFloatFormat(wBf16 - stepDelta, 'bf16').quantized;
    steps.push(i);
    fp32Master.push(wMaster);
    pureBf16.push(wBf16);
  }

  return {
    steps,
    fp32Master,
    pureBf16,
    finalFp32: wMaster,
    finalBf16: wBf16,
    bf16Stalled: Math.abs(wBf16 - (pureBf16[0] ?? initialWeight)) < 1e-9,
  };
}

/**
 * Llama 3 405B 54 天实测快照（Llama Team，2024 §3.3.4 表 5）：
 * 16,384 张 H100 上 54 天共发生 419 次意外中断 → 单卡日故障率 λ₁ ≈ 419 / (54 × 16384)。
 */
export const LLAMA3_PER_GPU_DAILY_FAILURE_RATE = 419 / (54 * 16_384);

export interface ClusterReliabilityInput {
  readonly numGpus: number;
  /** 检查点保存间隔（分钟）。 */
  readonly checkpointIntervalMin: number;
  /** 单次故障检测、替换节点并从检查点恢复的停机耗时（分钟）。 */
  readonly recoveryTimeMin: number;
  /** 单卡日均意外故障率（默认对齐 Llama 3 54 天实测口径）。 */
  readonly perGpuDailyRate?: number;
}

export interface ClusterReliabilityResult {
  readonly expectedFaultsPerDay: number;
  /** 集群平均无故障间隔（小时）。 */
  readonly mtbfHours: number;
  /** 全集群连续 24 小时零故障的概率（泊松指数模型 exp(-λ_total)）。 */
  readonly zeroFaultDayProb: number;
  /** 每次崩溃平均浪费的回滚重算时间（约半个检查点间隔，分钟）。 */
  readonly avgRollbackMin: number;
  /** 有效推进训练时间占比（Goodput，0–1）。 */
  readonly effectiveShare: number;
  /** 检查点回滚损耗占比（0–1）。 */
  readonly rollbackShare: number;
  /** 停机检测与重拉耗时占比（0–1）。 */
  readonly downtimeShare: number;
}

/**
 * 基于独立泊松故障模型（Young-Daly 经典思路）估算大规模同步集群的 MTBF 与有效训练时间占比。
 * 设同步集群中任一 GPU 故障即触发整任务中断，则总故障率 λ_cluster = N_gpu · λ₁。
 */
export function estimateClusterReliability(
  input: ClusterReliabilityInput,
): ClusterReliabilityResult {
  const gpus = Math.max(1, input.numGpus);
  const lambda1 = input.perGpuDailyRate ?? LLAMA3_PER_GPU_DAILY_FAILURE_RATE;
  const expectedFaultsPerDay = gpus * lambda1;
  const mtbfHours = 24 / Math.max(1e-9, expectedFaultsPerDay);
  const mtbfMin = mtbfHours * 60;
  const zeroFaultDayProb = Math.exp(-expectedFaultsPerDay);

  // 每次在 MTBF 内发生 1 次故障：平均回滚半个检查点间隔，并支付一次重拉停机时间
  const avgRollbackMin = Math.min(mtbfMin, input.checkpointIntervalMin / 2);
  const cycleMin = mtbfMin + input.recoveryTimeMin;
  const effectiveMin = Math.max(0, mtbfMin - avgRollbackMin);

  return {
    expectedFaultsPerDay,
    mtbfHours,
    zeroFaultDayProb,
    avgRollbackMin,
    effectiveShare: effectiveMin / cycleMin,
    rollbackShare: avgRollbackMin / cycleMin,
    downtimeShare: input.recoveryTimeMin / cycleMin,
  };
}

/* -------------------------------------------------------------------------- */
/* 5.7 学习率调度（Cosine / WSD）、全局梯度裁剪与临界批次大小                    */
/* -------------------------------------------------------------------------- */

export interface LrSchedulePoint {
  readonly progress: number;
  readonly cosine: number;
  readonly wsd: number;
}

/**
 * 对比标准余弦衰减（锁死原始计划总步数 plannedTotal）与 WSD（Warmup-Stable-Decay）
 * 在“按原计划结束（1.0）”或“临时续训（如 1.5）”时的学习率曲线（归一化到峰值 1.0）。
 */
export function buildLrScheduleComparison(
  totalHorizon: number,
  wsdDecayFraction: number,
  warmupFraction = 0.05,
  minLrRatio = 0.1,
): readonly LrSchedulePoint[] {
  const horizon = Math.max(1, totalHorizon);
  const decayFrac = Math.max(0.05, Math.min(0.4, wsdDecayFraction));
  const decayStart = horizon * (1 - decayFrac);
  const steps = 120;
  const out: LrSchedulePoint[] = [];

  for (let i = 0; i <= steps; i++) {
    const p = (i / steps) * horizon;

    // 余弦调度按原计划 1.0 锁定周期：超过 1.0 后学习率已贴底，无法无缝维持高位巡航
    let cosine: number;
    if (p < warmupFraction) {
      cosine = p / Math.max(1e-6, warmupFraction);
    } else if (p <= 1.0) {
      const ratio = (p - warmupFraction) / Math.max(1e-6, 1.0 - warmupFraction);
      cosine = minLrRatio + 0.5 * (1 - minLrRatio) * (1 + Math.cos(Math.PI * ratio));
    } else {
      cosine = minLrRatio;
    }

    // WSD：预热 → 恒定巡航 → 临近当前实际终点时按线性退火直降至 0
    let wsd: number;
    if (p < warmupFraction) {
      wsd = p / Math.max(1e-6, warmupFraction);
    } else if (p <= decayStart) {
      wsd = 1.0;
    } else {
      const ratio = (p - decayStart) / Math.max(1e-6, horizon - decayStart);
      wsd = Math.max(0, 1 - ratio);
    }

    out.push({ progress: p, cosine, wsd });
  }
  return out;
}

/**
 * 构造一条从 WSD 恒定巡航主干分叉出去的退火分支（起点在 branchEnd * (1 - decayFrac)，终点在 branchEnd 降到 0）。
 * 用于在续训图中直观说明：追加预算时并不是“改写过去的 95% 学习率历史”，而是沿着主干继续巡航，再于新终点分叉退火。
 */
export function buildWsdBranchCurve(
  branchEnd: number,
  wsdDecayFraction: number,
  steps = 24,
): readonly { readonly progress: number; readonly lr: number }[] {
  const end = Math.max(0.2, branchEnd);
  const decayFrac = Math.max(0.05, Math.min(0.4, wsdDecayFraction));
  const decayStart = end * (1 - decayFrac);
  const out: { readonly progress: number; readonly lr: number }[] = [];
  for (let i = 0; i <= steps; i++) {
    const ratio = i / steps;
    out.push({
      progress: decayStart + ratio * (end - decayStart),
      lr: Math.max(0, 1 - ratio),
    });
  }
  return out;
}

export interface GradientClipComparison {
  readonly raw: readonly [number, number];
  readonly rawNorm: number;
  readonly threshold: number;
  readonly triggered: boolean;
  /** 全局 L2 范数裁剪后的向量（保持方向角完全不变）。 */
  readonly globalClipped: readonly [number, number];
  readonly globalNorm: number;
  /** 逐分量硬截断到 [-c, c] 后的向量（可能发生显著方向偏转）。 */
  readonly elementClipped: readonly [number, number];
  readonly elementNorm: number;
  /** 逐分量截断造成的方向角偏转（度）；全局裁剪恒为 0°。 */
  readonly elementAngleErrorDeg: number;
}

/** 对比 2D 梯度向量在“全局 L2 范数裁剪”与“逐分量硬截断”下的模长与方向角变化。 */
export function compareGradientClipping(
  gx: number,
  gy: number,
  threshold: number,
): GradientClipComparison {
  const c = Math.max(0.1, threshold);
  const rawNorm = Math.hypot(gx, gy);
  const triggered = rawNorm > c;
  const scale = triggered ? c / rawNorm : 1;
  const globalClipped: readonly [number, number] = [gx * scale, gy * scale];
  const globalNorm = Math.hypot(globalClipped[0], globalClipped[1]);

  const clamp = (v: number) => Math.max(-c, Math.min(c, v));
  const elementClipped: readonly [number, number] = [clamp(gx), clamp(gy)];
  const elementNorm = Math.hypot(elementClipped[0], elementClipped[1]);

  let elementAngleErrorDeg = 0;
  if (rawNorm > 1e-9 && elementNorm > 1e-9) {
    const cosTheta = Math.max(
      -1,
      Math.min(1, (gx * elementClipped[0] + gy * elementClipped[1]) / (rawNorm * elementNorm)),
    );
    elementAngleErrorDeg = (Math.acos(cosTheta) * 180) / Math.PI;
  }

  return {
    raw: [gx, gy],
    rawNorm,
    threshold: c,
    triggered,
    globalClipped,
    globalNorm,
    elementClipped,
    elementNorm,
    elementAngleErrorDeg,
  };
}

export interface BatchNoiseTradeoffResult {
  readonly batchSizeM: number;
  readonly bCritM: number;
  /** 达到目标损失所需步数相对理论最少步数 S_min 的倍率：1 + B_crit / B（McCandlish 等，2018）。 */
  readonly stepRatio: number;
  /** 达到目标损失所耗词元/算力相对最小算力 E_min 的倍率：1 + B / B_crit。 */
  readonly computeRatio: number;
  /** 相对最省算力基线的有效算力利用率（E_min / E = 1 / (1 + B/B_crit)）。 */
  readonly dataEfficiency: number;
  readonly regime: 'noise' | 'knee' | 'curvature';
}

/** McCandlish 等（2018 §2.3）大批量训练时间—算力帕累托权衡模型。 */
export function evaluateBatchNoiseTradeoff(
  batchSizeM: number,
  bCritM: number,
): BatchNoiseTradeoffResult {
  const b = Math.max(0.25, batchSizeM);
  const crit = Math.max(0.25, bCritM);
  const ratio = b / crit;
  const stepRatio = 1 + 1 / ratio;
  const computeRatio = 1 + ratio;
  const regime: 'noise' | 'knee' | 'curvature' =
    ratio < 0.5 ? 'noise' : ratio <= 2.0 ? 'knee' : 'curvature';

  return {
    batchSizeM: b,
    bCritM: crit,
    stepRatio,
    computeRatio,
    dataEfficiency: 1 / computeRatio,
    regime,
  };
}

/* -------------------------------------------------------------------------- */
/* 5.8 长上下文扩展：上下文并行（CP）因果掩码负载均衡（顺序 vs. Zig-Zag）         */
/* -------------------------------------------------------------------------- */

export type CpPartitionMode = 'contiguous' | 'zigzag';

export interface CpGpuLoad {
  readonly gpu: number;
  /** 该 GPU 负责的序列切片编号列表（总共切成 2·CP 个等长切片）。 */
  readonly slices: readonly number[];
  /**
   * 相对单张理想均衡卡的因果注意力计算量单位（总下三角面积归一化为 2·CP，
   * 使得完美均衡时每张卡恰好承担 2.0 单位；顺序切分 CP=4 时四卡恰好为 0.5, 1.5, 2.5, 3.5）。
   */
  readonly loadUnits: number;
}

export interface CpBalanceResult {
  readonly cp: number;
  readonly mode: CpPartitionMode;
  readonly totalSlices: number;
  /** 每个切片（0 .. 2·CP - 1）归属哪张 GPU。 */
  readonly sliceOwner: readonly number[];
  readonly gpuLoads: readonly CpGpuLoad[];
  readonly minLoad: number;
  readonly maxLoad: number;
  /** 最重卡与最轻卡的算力比（顺序切分为 2·CP − 1 倍，Zig-Zag 恒为 1.0×）。 */
  readonly imbalanceRatio: number;
  /** 因等待最慢卡导致的集群闲置算力比例：1 − avgLoad / maxLoad。 */
  readonly idleWasteFraction: number;
}

/**
 * 计算 CP 张 GPU 上因果自注意力（下三角掩码）的负载均衡对比：
 * 把序列均分为 2·CP 个等长小片，第 k 片（0-indexed）的因果注意力面积正比于 (k + 0.5)。
 * - contiguous（顺序切分）：GPU g 拿连续两片 (2g, 2g+1)，面积之和正比于 4g + 2，极端失衡（最慢卡是最快卡的 2·CP − 1 倍）；
 * - zigzag（首尾配对）：GPU g 拿对称两片 (g, 2·CP − 1 − g)，面积之和恒等于 2·CP，所有卡精确 1.0× 均衡！
 */
export function evaluateContextParallelBalance(
  cpDegree: number,
  mode: CpPartitionMode,
): CpBalanceResult {
  const cp = Math.max(2, Math.min(8, Math.round(cpDegree)));
  const totalSlices = 2 * cp;
  const sliceOwner = Array<number>(totalSlices).fill(0);
  const gpuSlices: number[][] = Array.from({ length: cp }, () => []);

  for (let g = 0; g < cp; g++) {
    const pair: readonly [number, number] =
      mode === 'contiguous' ? [2 * g, 2 * g + 1] : [g, totalSlices - 1 - g];
    for (const s of pair) {
      sliceOwner[s] = g;
      gpuSlices[g]?.push(s);
    }
  }

  // 总下三角（以小片为单位）面积 = sum_{k=0}^{2cp-1} (k + 0.5) = (2cp)^2 / 2 = 2 * cp^2
  // 归一化因子 = cp，使平均每卡负载固定为 2.0 单位（对 CP=4 顺序切分恰好输出 0.5, 1.5, 2.5, 3.5）
  const gpuLoads: CpGpuLoad[] = gpuSlices.map((slices, gpu) => {
    const rawArea = slices.reduce((acc, s) => acc + (s + 0.5), 0);
    return {
      gpu,
      slices,
      loadUnits: rawArea / cp,
    };
  });

  const loads = gpuLoads.map((x) => x.loadUnits);
  const minLoad = Math.min(...loads);
  const maxLoad = Math.max(...loads);
  const avgLoad = loads.reduce((a, b) => a + b, 0) / cp;

  return {
    cp,
    mode,
    totalSlices,
    sliceOwner,
    gpuLoads,
    minLoad,
    maxLoad,
    imbalanceRatio: minLoad > 0 ? maxLoad / minLoad : 1,
    idleWasteFraction: maxLoad > 0 ? Math.max(0, 1 - avgLoad / maxLoad) : 0,
  };
}
