import {
  crossEntropyNats,
  infoBits,
  sequenceCompressionStats,
} from '../../../shared/math/pretraining';

export type PredictorTier = 'uniform' | 'unigram' | 'context';

export const PREDICTOR_TIERS = [
  { key: 'uniform', label: '1. 均匀乱猜（未训练）' },
  { key: 'unigram', label: '2. 只看常见词频（无语境）' },
  { key: 'context', label: '3. 理解语境与规律' },
] as const;

export interface CandidateDist {
  readonly token: string;
  readonly prob: number;
  readonly isTarget: boolean;
}

export interface ContextCase {
  readonly key: string;
  readonly label: string;
  readonly skill: string;
  readonly prefix: string;
  readonly target: string;
  /** 三档预测器在当前位置上的教学示意候选分布（均为教学示意概率，用于体会损失与比特关系）。 */
  readonly tiers: Record<
    PredictorTier,
    {
      readonly targetProb: number;
      readonly topCandidates: readonly CandidateDist[];
      readonly note: string;
    }
  >;
}

/** 词表规模（取 2^15 = 32,768，均匀猜测每词元精确需要 15.00 比特，便于心算）。 */
export const DEMO_VOCAB_SIZE = 32_768;

const UNIFORM_PROB = 1 / DEMO_VOCAB_SIZE;

export const CONTEXT_CASES = [
  {
    key: 'grammar',
    label: '语法搭配',
    skill: '句法与动宾搭配',
    prefix: '虽然下着大雨，他还是按时赶到了',
    target: '机场',
    tiers: {
      uniform: {
        targetProb: UNIFORM_PROB,
        topCandidates: [
          { token: '机场（答案）', prob: UNIFORM_PROB, isTarget: true },
          { token: '其余 32,767 个词元各占', prob: UNIFORM_PROB, isTarget: false },
        ],
        note: '未训练模型把概率均匀撒在 32,768 个词元上，给“机场”仅 1/32,768，每猜一个词都要消耗整整 15.0 比特。',
      },
      unigram: {
        targetProb: 0.002,
        topCandidates: [
          { token: '的', prob: 0.06, isTarget: false },
          { token: '了', prob: 0.035, isTarget: false },
          { token: '在', prob: 0.025, isTarget: false },
          { token: '机场（答案）', prob: 0.002, isTarget: true },
        ],
        note: '只背单字频率、不看上文时，模型总把高概率给“的、了、在”，不知道“赶到了”后面必须接地点名词。',
      },
      context: {
        targetProb: 0.25,
        topCandidates: [
          { token: '公司', prob: 0.3, isTarget: false },
          { token: '机场（答案）', prob: 0.25, isTarget: true },
          { token: '现场', prob: 0.2, isTarget: false },
          { token: '车站', prob: 0.12, isTarget: false },
        ],
        note: '学会汉语语法和语境后，概率几乎全部收拢到“公司、机场、现场、车站”等少数地点名词，编码只需 2.0 比特。',
      },
    },
  },
  {
    key: 'fact',
    label: '世界常识',
    skill: '事实记忆与实体关联',
    prefix: '水的化学式是 H₂O，二氧化碳的化学式是',
    target: 'CO₂',
    tiers: {
      uniform: {
        targetProb: UNIFORM_PROB,
        topCandidates: [
          { token: 'CO₂（答案）', prob: UNIFORM_PROB, isTarget: true },
          { token: '其余 32,767 个词元各占', prob: UNIFORM_PROB, isTarget: false },
        ],
        note: '毫无常识时，预测化学式和在整本字典里闭眼盲抽没有区别，需要 15.0 比特。',
      },
      unigram: {
        targetProb: 0.0005,
        topCandidates: [
          { token: '的', prob: 0.06, isTarget: false },
          { token: '一种', prob: 0.015, isTarget: false },
          { token: 'CO₂（答案）', prob: 0.0005, isTarget: true },
        ],
        note: '仅靠词频统计，“CO₂”在普通语料里很罕见，模型仍需近 11 比特才能编码它。',
      },
      context: {
        targetProb: 0.88,
        topCandidates: [
          { token: 'CO₂（答案）', prob: 0.88, isTarget: true },
          { token: 'CO2', prob: 0.09, isTarget: false },
          { token: 'O₂', prob: 0.01, isTarget: false },
        ],
        note: '为了把这类句子的交叉熵压到接近 0，模型被迫在权重里记下基础化学常识，此时仅耗约 0.18 比特。',
      },
    },
  },
  {
    key: 'arithmetic',
    label: '算术与规则',
    skill: '步骤计算与进位规律',
    prefix: '列竖式计算：37 + 48 =',
    target: '85',
    tiers: {
      uniform: {
        targetProb: UNIFORM_PROB,
        topCandidates: [
          { token: '85（答案）', prob: UNIFORM_PROB, isTarget: true },
          { token: '其余 32,767 个词元各占', prob: UNIFORM_PROB, isTarget: false },
        ],
        note: '完全不懂算术时，给“85”的概率只是 1/32,768，损失高达 10.40 nats。',
      },
      unigram: {
        targetProb: 0.004,
        topCandidates: [
          { token: '10', prob: 0.02, isTarget: false },
          { token: '100', prob: 0.015, isTarget: false },
          { token: '85（答案）', prob: 0.004, isTarget: true },
        ],
        note: '只知道“等号后面常出现数字”但不会算加法，模型只能把概率分散在成百上千个数字上，损失约 5.52 nats。',
      },
      context: {
        targetProb: 0.9,
        topCandidates: [
          { token: '85（答案）', prob: 0.9, isTarget: true },
          { token: '84', prob: 0.04, isTarget: false },
          { token: '75', prob: 0.03, isTarget: false },
        ],
        note: '世上所有加法组合无穷无尽，死背装不下；压缩算术文本最省参数的办法，是在内部学出进位计算规律。',
      },
    },
  },
  {
    key: 'code',
    label: '代码上下文',
    skill: '变量作用域与结构追踪',
    prefix: 'def area(width, height): return width *',
    target: 'height',
    tiers: {
      uniform: {
        targetProb: UNIFORM_PROB,
        topCandidates: [
          { token: 'height（答案）', prob: UNIFORM_PROB, isTarget: true },
          { token: '其余 32,767 个词元各占', prob: UNIFORM_PROB, isTarget: false },
        ],
        note: '未训练模型看不懂函数定义，消耗 15.0 比特。',
      },
      unigram: {
        targetProb: 0.001,
        topCandidates: [
          { token: 'x', prob: 0.03, isTarget: false },
          { token: '2', prob: 0.02, isTarget: false },
          { token: 'height（答案）', prob: 0.001, isTarget: true },
        ],
        note: '不追踪前文参数名，只能瞎猜常见变量名 x 或数字 2，代价近 10 比特。',
      },
      context: {
        targetProb: 0.85,
        topCandidates: [
          { token: 'height（答案）', prob: 0.85, isTarget: true },
          { token: 'width', prob: 0.06, isTarget: false },
          { token: '2', prob: 0.03, isTarget: false },
        ],
        note: '注意力机制回头锁定前文参数 height，结合函数名 area 的语义，把这一步压缩到约 0.23 比特。',
      },
    },
  },
] as const satisfies readonly ContextCase[];

export function isPredictorTier(key: string): key is PredictorTier {
  return key === 'uniform' || key === 'unigram' || key === 'context';
}

export function caseByKey(key: string): ContextCase {
  return CONTEXT_CASES.find((c) => c.key === key) ?? CONTEXT_CASES[0];
}

export function evaluateCaseTier(caseItem: ContextCase, tier: PredictorTier) {
  const entry = caseItem.tiers[tier];
  const nats = crossEntropyNats(entry.targetProb);
  const bits = infoBits(entry.targetProb);
  const allProbs = CONTEXT_CASES.map((c) => c.tiers[tier].targetProb);
  const fourCaseSummary = sequenceCompressionStats(allProbs, DEMO_VOCAB_SIZE);
  return {
    entry,
    nats,
    bits,
    pplAtPos: Math.exp(nats),
    fourCaseSummary,
  };
}
