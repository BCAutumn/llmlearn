import type { ValueBar } from '../../../../../design-system/viz/ValueBars';
import {
  CORPUS_COMPOSITIONS,
  EPOCH_AI_HUMAN_TEXT_STOCK_T,
  PRETRAINING_SCALE_HISTORY,
  type CorpusCompositionKey,
  type CorpusCompositionSpec,
} from '../../../shared/data/corpus-specs';

export type TimelineTab = 'scale' | 'composition';
export type ScaleMode = 'linear' | 'log';

export const TIMELINE_TABS = [
  { key: 'scale', label: '规模演变（2020–2024）' },
  { key: 'composition', label: '真实语料构成拆解' },
] as const;

export const SCALE_MODES = [
  { key: 'linear', label: '线性标尺（看 4 年暴涨）' },
  { key: 'log', label: '对数标尺（对照 300T 数据墙）' },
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

/** 构造规模演变条形图数据；对数模式下附加 Epoch AI 300T 人类文本存量上限作参照。 */
export function buildScaleBars(mode: ScaleMode): readonly ValueBar[] {
  const maxLinear = 18;
  // 对数映射范围 [0.1T, 300T]，让 GPT-3（0.3T）也有清晰长度，同时可直观比较 18T 与 300T
  const logMin = Math.log10(0.1);
  const logMax = Math.log10(EPOCH_AI_HUMAN_TEXT_STOCK_T.median);

  const ratioFor = (tokensT: number): number => {
    if (mode === 'linear') return tokensT / maxLinear;
    return (Math.log10(tokensT) - logMin) / (logMax - logMin);
  };

  const formatTokens = (tokensT: number): string =>
    tokensT < 1
      ? `${Math.round(tokensT * 1000)}B`
      : `${tokensT.toFixed(tokensT % 1 === 0 ? 0 : 1)}T`;

  const bars: ValueBar[] = PRETRAINING_SCALE_HISTORY.map((entry) => ({
    key: entry.key,
    label: entry.label,
    ratio: ratioFor(entry.tokensT),
    valueText: `${formatTokens(entry.tokensT)} · ${entry.year}`,
  }));

  if (mode === 'log') {
    bars.push({
      key: 'epoch-stock',
      label: '人类公开文本估计',
      ratio: 1,
      valueText: `~${EPOCH_AI_HUMAN_TEXT_STOCK_T.median}T 上限`,
    });
  }

  return bars;
}

export function describeScaleMode(mode: ScaleMode): string {
  if (mode === 'linear') {
    return '从 2020 年 GPT-3 的 3000 亿词元到 2024 年 Qwen2.5 的 18 万亿词元，短短四年增长了 60 倍。按一个人每年读 50 本十万词元的书估算，15 万亿词元相当于连续读 300 万年。';
  }
  return '切到对数标尺把 Epoch AI 估计的“公开人类文本有效存量中位数（约 300T，90% 置信区间 100T–1,000T）”放进同一张图，就能看出 18T 已走过一大段路：离天花板只剩大约一个数量级。';
}
