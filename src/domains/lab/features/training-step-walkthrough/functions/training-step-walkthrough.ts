export type StepLabTab = 'sequence' | 'update';

export const STEP_LAB_TABS = [
  { key: 'sequence', label: '1. 一条打包样本的损失与困惑度' },
  { key: 'update', label: '2. 一次梯度下降如何抬高正确词概率' },
] as const;

export function isStepLabTab(key: string): key is StepLabTab {
  return key === 'sequence' || key === 'update';
}

export interface PackedTokenPosition {
  readonly pos: number;
  readonly inputToken: string;
  readonly targetToken: string;
  /** 教学示意的正确答案预测概率；若该位置不产生预测目标（如末位）则为 null。 */
  readonly prob: number | null;
  /** 是否属于跨文档边界（<eos> → 下一篇首词），开启文档隔离掩码时需忽略损失。 */
  readonly isCrossDocBoundary: boolean;
  /** 若未屏蔽跨文档边界时，模型硬猜下一篇首词的极低示意概率。 */
  readonly unmaskedCrossDocProb?: number;
  readonly docId: 1 | 2;
}

/**
 * 承接第 4.11 节 8 词元打包示例（两篇短文用 <eos> 分隔），全部概率为便于手算的 2 的负整数次幂教学示意值。
 */
export const PACKED_SAMPLE_POSITIONS: readonly PackedTokenPosition[] = [
  { pos: 1, inputToken: '我', targetToken: '喜欢', prob: 0.5, isCrossDocBoundary: false, docId: 1 },
  {
    pos: 2,
    inputToken: '喜欢',
    targetToken: '苹果',
    prob: 0.25,
    isCrossDocBoundary: false,
    docId: 1,
  },
  {
    pos: 3,
    inputToken: '苹果',
    targetToken: '<eos>',
    prob: 0.5,
    isCrossDocBoundary: false,
    docId: 1,
  },
  {
    pos: 4,
    inputToken: '<eos>',
    targetToken: '今天',
    prob: null,
    isCrossDocBoundary: true,
    unmaskedCrossDocProb: 0.0625,
    docId: 1,
  },
  {
    pos: 5,
    inputToken: '今天',
    targetToken: '天气',
    prob: 0.5,
    isCrossDocBoundary: false,
    docId: 2,
  },
  {
    pos: 6,
    inputToken: '天气',
    targetToken: '很好',
    prob: 0.125,
    isCrossDocBoundary: false,
    docId: 2,
  },
  {
    pos: 7,
    inputToken: '很好',
    targetToken: '<eos>',
    prob: 0.5,
    isCrossDocBoundary: false,
    docId: 2,
  },
  {
    pos: 8,
    inputToken: '<eos>',
    targetToken: '无',
    prob: null,
    isCrossDocBoundary: false,
    docId: 2,
  },
] as const;

export interface PositionLossRow {
  readonly pos: number;
  readonly inputToken: string;
  readonly targetToken: string;
  readonly docId: 1 | 2;
  readonly visibleTokens: readonly string[];
  readonly active: boolean;
  readonly prob: number | null;
  readonly bits: number | null;
  readonly nats: number | null;
  readonly note: string;
}

export interface PackedSequenceSummary {
  readonly rows: readonly PositionLossRow[];
  readonly validTargets: number;
  readonly totalBits: number;
  readonly avgBits: number;
  readonly avgNats: number;
  readonly perplexity: number;
}

/** 计算 8 词元打包序列在开启或关闭跨文档边界损失掩码时的逐位置损失、平均损失与困惑度。 */
export function evaluatePackedSample(maskCrossDoc: boolean): PackedSequenceSummary {
  const rows: PositionLossRow[] = [];
  let validTargets = 0;
  let totalBits = 0;
  let totalNats = 0;

  for (let i = 0; i < PACKED_SAMPLE_POSITIONS.length; i++) {
    const item = PACKED_SAMPLE_POSITIONS[i];
    if (!item) continue;

    // 因果注意力下当前位置能看到的上文：开启文档隔离时，文档 2 不看文档 1 的词元
    const visibleTokens: string[] = [];
    for (let j = 0; j <= i; j++) {
      const prev = PACKED_SAMPLE_POSITIONS[j];
      if (!prev) continue;
      if (!maskCrossDoc || prev.docId === item.docId) {
        visibleTokens.push(prev.inputToken);
      }
    }

    let prob: number | null = item.prob;
    let note = '正常参与交叉熵损失计算';
    if (item.pos === 8) {
      prob = null;
      note = '序列末尾没有下一个词元，忽略';
    } else if (item.isCrossDocBoundary) {
      if (maskCrossDoc) {
        prob = null;
        note = '跨文档边界（<eos> → 下一篇首词），损失掩码置 0 忽略';
      } else {
        prob = item.unmaskedCrossDocProb ?? 0.0625;
        note = '未屏蔽跨文档边界：模型被迫从篇一末尾盲猜篇二首词，产生噪声损失';
      }
    }

    const active = prob !== null;
    const bits = prob !== null ? -Math.log2(prob) : null;
    const nats = prob !== null ? -Math.log(prob) : null;

    if (bits !== null && nats !== null) {
      validTargets += 1;
      totalBits += bits;
      totalNats += nats;
    }

    rows.push({
      pos: item.pos,
      inputToken: item.inputToken,
      targetToken: item.targetToken,
      docId: item.docId,
      visibleTokens,
      active,
      prob,
      bits,
      nats,
      note,
    });
  }

  const avgBits = validTargets > 0 ? totalBits / validTargets : 0;
  const avgNats = validTargets > 0 ? totalNats / validTargets : 0;
  const perplexity = Math.pow(2, avgBits);

  return { rows, validTargets, totalBits, avgBits, avgNats, perplexity };
}

export interface TwoWordUpdateState {
  readonly step: number;
  /** 两个候选词的原始输出打分（logits）：[苹果（正确词）, 香蕉（干扰词）]。 */
  readonly zTarget: number;
  readonly zOther: number;
  readonly pTarget: number;
  readonly pOther: number;
  readonly lossNats: number;
  readonly lossBits: number;
  /** 以自然对数交叉熵对 logits 求偏导：pTarget - 1（负号表示应调高 zTarget）。 */
  readonly gradTarget: number;
  readonly gradOther: number;
}

/**
 * 追踪位置 2（输入“喜欢” → 正确目标“苹果”）的简化两词输出层梯度下降过程。
 * 初值设 z_苹果 = 0, z_香蕉 = ln(3) ≈ 1.0986，使初始概率严格为 [0.25, 0.75]，
 * 对应交叉熵对 z_苹果 的精确梯度为 0.25 − 1 = −0.75。
 */
export function simulateTwoWordUpdates(
  learningRate: number,
  steps: number,
): readonly TwoWordUpdateState[] {
  const lr = Math.max(0.05, Math.min(2.0, learningRate));
  const totalSteps = Math.max(0, Math.min(8, Math.round(steps)));

  let zTarget = 0;
  let zOther = Math.log(3);
  const history: TwoWordUpdateState[] = [];

  for (let step = 0; step <= totalSteps; step++) {
    const maxZ = Math.max(zTarget, zOther);
    const eT = Math.exp(zTarget - maxZ);
    const eO = Math.exp(zOther - maxZ);
    const pTarget = eT / (eT + eO);
    const pOther = eO / (eT + eO);
    const lossNats = -Math.log(pTarget);
    const lossBits = -Math.log2(pTarget);
    const gradTarget = pTarget - 1;
    const gradOther = pOther;

    history.push({
      step,
      zTarget,
      zOther,
      pTarget,
      pOther,
      lossNats,
      lossBits,
      gradTarget,
      gradOther,
    });

    if (step < totalSteps) {
      zTarget = zTarget - lr * gradTarget;
      zOther = zOther - lr * gradOther;
    }
  }

  return history;
}
