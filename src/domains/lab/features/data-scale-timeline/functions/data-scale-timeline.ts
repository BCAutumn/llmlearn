import type { ValueBar } from '../../../../../design-system/viz/ValueBars';
import {
  CORPUS_COMPOSITIONS,
  EPOCH_AI_HUMAN_TEXT_STOCK_T,
  PRETRAINING_SCALE_HISTORY,
  type CorpusCompositionKey,
  type CorpusCompositionSpec,
  type ScaleEntryKind,
} from '../../../shared/data/corpus-specs';

export type TimelineTab = 'scale' | 'composition';
export type ScaleMode = 'linear' | 'log';

export const TIMELINE_TABS = [
  { key: 'scale', label: '规模演变（2020–2024）' },
  { key: 'composition', label: '真实语料构成拆解' },
] as const;

export const SCALE_MODES = [
  { key: 'linear', label: '线性标尺（看 4 年增长）' },
  { key: 'log', label: '对数标尺（对照有效存量估算）' },
] as const;

export function isTimelineTab(key: string): key is TimelineTab {
  return key === 'scale' || key === 'composition';
}

export function isScaleMode(key: string): key is ScaleMode {
  return key === 'linear' || key === 'log';
}

export function isCompositionKey(key: string): key is CorpusCompositionKey {
  return CORPUS_COMPOSITIONS.some((c) => c.key === key);
}

export function compositionFor(key: CorpusCompositionKey): CorpusCompositionSpec {
  const found = CORPUS_COMPOSITIONS.find((c) => c.key === key);
  return found ?? CORPUS_COMPOSITIONS[0];
}

function formatTokens(tokensT: number): string {
  return tokensT < 1
    ? `${Math.round(tokensT * 1000)}B`
    : `${tokensT.toFixed(tokensT % 1 === 0 ? 0 : 1)}T`;
}

function ratioFor(tokensT: number, mode: ScaleMode): number {
  const maxLinear = 18;
  // 对数映射范围 [0.1T, 320T]，既能看清 GPT-3（0.3T），也能对照 320T 有效存量中位数
  const logMin = Math.log10(0.1);
  const logMax = Math.log10(EPOCH_AI_HUMAN_TEXT_STOCK_T.effectiveMedian);
  if (mode === 'linear') return tokensT / maxLinear;
  return (Math.log10(tokensT) - logMin) / (logMax - logMin);
}

/** 按统计口径拆分为“模型训练消费量”与“开源语料库存规模”两组，避免混淆两种概念。 */
export function buildGroupedScaleBars(mode: ScaleMode): {
  readonly trainingBars: readonly ValueBar[];
  readonly datasetBars: readonly ValueBar[];
} {
  const mapKind = (kind: ScaleEntryKind): ValueBar[] =>
    PRETRAINING_SCALE_HISTORY.filter((entry) => entry.kind === kind).map((entry) => ({
      key: entry.key,
      label: entry.label,
      ratio: ratioFor(entry.tokensT, mode),
      valueText: `${formatTokens(entry.tokensT)} · ${entry.year}`,
    }));

  const trainingBars = mapKind('training');
  const datasetBars = mapKind('dataset');

  if (mode === 'log') {
    datasetBars.push(
      {
        key: 'epoch-quality',
        label: '质量筛选后人类文本（中位数）',
        ratio: ratioFor(EPOCH_AI_HUMAN_TEXT_STOCK_T.qualityMedian, mode),
        valueText: `~${EPOCH_AI_HUMAN_TEXT_STOCK_T.qualityMedian}T 独立存量`,
      },
      {
        key: 'epoch-effective',
        label: '含多轮复训有效存量（中位数）',
        ratio: 1,
        valueText: `~${EPOCH_AI_HUMAN_TEXT_STOCK_T.effectiveMedian}T 有效存量`,
      },
    );
  }

  return { trainingBars, datasetBars };
}

export function describeScaleMode(mode: ScaleMode): string {
  if (mode === 'linear') {
    return '上组是模型实际消耗的训练词元量：从 2020 年 GPT-3 的 3,000 亿词元到 2024 年 Qwen2.5 的 18 万亿词元，四年增长了 60 倍（按每年读 500 万词元估算，15 万亿词元相当于连续读 300 万年）。下组是开源语料库自身库存规模，两者统计口径不同。';
  }
  return '切到对数标尺后，下方补充了 Epoch AI（Villalobos 等，2024 更新版图 3）的两个估算中位数：考虑质量后的公开人类文本存量约 100T，进一步计入多轮重复训练价值后的有效存量约 320T（95% 置信区间 65T–1,700T）。当前旗舰模型的训练消费量（15T–18T）距离估算上限约差一个数量级。';
}
