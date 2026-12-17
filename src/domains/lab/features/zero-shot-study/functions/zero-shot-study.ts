/**
 * Wang 等（2022）的对照实验：三种结构 × 两类出题方式，算力大致相同，各练 1680 亿个词元，
 * 然后不给例子、直接用提示考（零样本）。分数是两套评测的平均正确率（%），
 * 照附录 E.2 完整结果表印出来的字符串存。
 */

export type Architecture = 'causal' | 'non-causal' | 'encoder-decoder';
export type Objective = 'lm' | 'mlm';
export type Stage = 'pretrained' | 'multitask';
export type Benchmark = 'eai' | 't0';

export const ARCHITECTURES: readonly { readonly key: Architecture; readonly name: string }[] = [
  { key: 'causal', name: '只用解码器' },
  { key: 'non-causal', name: '前缀语言模型' },
  { key: 'encoder-decoder', name: '编码器加解码器' },
];

/**
 * “预测下一个词”一列：只用解码器的模型每个位置都出题（论文叫 FLM）；
 * 另外两种结构前面有一段互相看得见的前缀，只在前缀之后出题（PLM）。
 * “猜遮住的片段”是 T5 的做法（MLM）。
 */
export const OBJECTIVES: readonly { readonly key: Objective; readonly name: string }[] = [
  { key: 'lm', name: '预测下一个词' },
  { key: 'mlm', name: '猜遮住的片段' },
];

export const STAGES: readonly { readonly key: Stage; readonly name: string }[] = [
  { key: 'pretrained', name: '只做预训练' },
  { key: 'multitask', name: '再做多任务微调' },
];

export const BENCHMARKS: readonly { readonly key: Benchmark; readonly name: string }[] = [
  { key: 'eai', name: 'EAI-Eval' },
  { key: 't0', name: 'T0-Eval' },
];

type Scores = Readonly<Record<Benchmark, string>>;
type Grid = Readonly<Record<Architecture, Readonly<Record<Objective, Scores | undefined>>>>;

/**
 * 只做预训练时，猜遮住片段的三个模型论文没有报：这样练出来的模型不适合直接拿来提示
 * （§4.1；附录 E.1 在 840 亿词元时测过，EAI-Eval 只比随机猜高一点）。
 */
export const SCORES: Readonly<Record<Stage, Grid>> = {
  pretrained: {
    causal: { lm: { eai: '44.2', t0: '42.4' }, mlm: undefined },
    'non-causal': { lm: { eai: '43.5', t0: '41.8' }, mlm: undefined },
    'encoder-decoder': { lm: { eai: '39.9', t0: '41.7' }, mlm: undefined },
  },
  multitask: {
    causal: { lm: { eai: '50.4', t0: '51.4' }, mlm: { eai: '47.1', t0: '50.3' } },
    'non-causal': { lm: { eai: '48.9', t0: '54.0' }, mlm: { eai: '51.0', t0: '55.2' } },
    'encoder-decoder': { lm: { eai: '44.2', t0: '45.8' }, mlm: { eai: '51.3', t0: '60.6' } },
  },
};

/** 随机猜的正确率（%），同一张表的最后一行。 */
export const RANDOM_BASELINE: Readonly<Record<Benchmark, string>> = { eai: '32.9', t0: '41.7' };

/** 画条时的满格分数：所有状态共用一把尺子，切换时条的长短可以直接比。 */
export const BAR_FULL_SCORE = 65;

export function isStage(key: string): key is Stage {
  return key === 'pretrained' || key === 'multitask';
}

export function isBenchmark(key: string): key is Benchmark {
  return key === 'eai' || key === 't0';
}

export interface Cell {
  readonly architecture: Architecture;
  readonly objective: Objective;
  /** 论文印出来的写法；论文没有测的格子是 undefined。 */
  readonly text: string | undefined;
  /** 条的长度，0 到 1：从随机猜的分数画起，到满格分数为止。 */
  readonly bar: number;
}

export function cell(
  stage: Stage,
  benchmark: Benchmark,
  architecture: Architecture,
  objective: Objective,
): Cell {
  const text = SCORES[stage][architecture][objective]?.[benchmark];
  const random = Number(RANDOM_BASELINE[benchmark]);
  const bar =
    text === undefined
      ? 0
      : Math.max(0, Math.min(1, (Number(text) - random) / (BAR_FULL_SCORE - random)));
  return { architecture, objective, text, bar };
}

export function allCells(stage: Stage, benchmark: Benchmark): Cell[] {
  return ARCHITECTURES.flatMap((a) => OBJECTIVES.map((o) => cell(stage, benchmark, a.key, o.key)));
}

/** 有分数的格子从高到低排。分数相同时保持表里的顺序。 */
export function ranked(stage: Stage, benchmark: Benchmark): Cell[] {
  return allCells(stage, benchmark)
    .filter((c) => c.text !== undefined)
    .sort((a, b) => Number(b.text) - Number(a.text));
}

export function best(stage: Stage, benchmark: Benchmark): Cell {
  const top = ranked(stage, benchmark)[0];
  if (top === undefined) throw new Error('这一步没有分数');
  return top;
}

export function cellName(c: Cell): string {
  const a = ARCHITECTURES.find((x) => x.key === c.architecture)?.name ?? '';
  const o = OBJECTIVES.find((x) => x.key === c.objective)?.name ?? '';
  return `${a}、${o}`;
}

/** 比随机猜高不到这么多分，就算“分不出高下”。 */
const INDISTINCT = 1;

/** 读数：这一步、这套评测谁最好，第二是谁，和随机猜比怎样。 */
export function describeComparison(stage: Stage, benchmark: Benchmark): string {
  const [first, second] = ranked(stage, benchmark);
  if (first === undefined || second === undefined) throw new Error('这一步的分数不够两个');
  const random = RANDOM_BASELINE[benchmark];
  const stageName = STAGES.find((s) => s.key === stage)?.name ?? '';
  const lead = `${stageName}：${cellName(first)}最好，${first.text} 分；第二是${cellName(second)}，${second.text} 分。随机猜是 ${random} 分`;
  const top = Number(first.text) - Number(random);
  const flat =
    top < INDISTINCT ? `，几种都只比它高不到 ${INDISTINCT} 分，这一步这套评测分不出高下。` : '。';
  const untested =
    stage === 'pretrained' ? '只猜遮住片段练出来的模型不适合直接拿来提示，论文这一步没有测。' : '';
  return `${lead}${flat}${untested}`;
}
