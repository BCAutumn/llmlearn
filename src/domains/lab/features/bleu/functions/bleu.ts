import { formatNumber } from '../../../../../design-system/viz/format';

/**
 * BLEU（Papineni 等，2002）：机器译文和人工参考译文有多少相同的片段。
 * 这里按原论文 §2 实现：修正的 n 元组精确率（按单独一条参考译文里的最多出现次数截断）、
 * 1 到 4 元组取几何平均、再乘简短惩罚。计数和长度先在整个测试集上加起来再算（§2.1.1、§2.2.2）；
 * 图里只有一句话，所以“整个测试集”就是这一句。
 */

/** 论文 §2.3 的基线设置：最长看 4 个词的片段，四种长度权重相同。 */
export const MAX_ORDER = 4;

/**
 * 原论文 §2.1 例 2 的两条参考译文。论文比较前会统一大小写（§2.3），
 * 例子算出的 2/7 也没有把句号算进去，所以这里全用小写、去掉标点。
 */
export const PAPER_REFERENCES: readonly (readonly string[])[] = [
  ['the', 'cat', 'is', 'on', 'the', 'mat'],
  ['there', 'is', 'a', 'cat', 'on', 'the', 'mat'],
];

/** 一句话里所有长度为 n 的连续片段，用空格连成字符串，方便计数。 */
export function ngrams(tokens: readonly string[], n: number): string[] {
  const out: string[] = [];
  for (let i = 0; i + n <= tokens.length; i++) out.push(tokens.slice(i, i + n).join(' '));
  return out;
}

function countAll(items: readonly string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const item of items) counts.set(item, (counts.get(item) ?? 0) + 1);
  return counts;
}

export interface PrecisionPart {
  readonly n: number;
  /** 截断后匹配上的片段数。 */
  readonly matched: number;
  /** 译文里这种长度的片段总数（不截断）。 */
  readonly total: number;
}

/**
 * 修正的 n 元组精确率的分子和分母。
 * 每种片段在译文里出现几次，最多只算它在某一条参考译文里出现的最多次数：
 * 把“the”重复七遍，参考译文里“the”最多出现两次，就只算匹配了两个。
 */
export function modifiedPrecision(
  candidate: readonly string[],
  references: readonly (readonly string[])[],
  n: number,
): PrecisionPart {
  const counts = countAll(ngrams(candidate, n));
  const maxRef = new Map<string, number>();
  for (const reference of references) {
    for (const [gram, count] of countAll(ngrams(reference, n))) {
      maxRef.set(gram, Math.max(maxRef.get(gram) ?? 0, count));
    }
  }
  let matched = 0;
  let total = 0;
  for (const [gram, count] of counts) {
    matched += Math.min(count, maxRef.get(gram) ?? 0);
    total += count;
  }
  return { n, matched, total };
}

/**
 * 最接近译文长度的那条参考译文的长度（论文的 best match length）。
 * 原文没有说一样近时取哪条。这里取短的那条，和 sacreBLEU 2.6.0（_get_closest_ref_len）、
 * NLTK 3.10.4（closest_ref_length）的做法一致。图里两条参考译文长 6 和 7 个词，不会一样近。
 */
export function bestMatchLength(
  candidateLength: number,
  referenceLengths: readonly number[],
): number {
  let best = Number.POSITIVE_INFINITY;
  for (const length of referenceLengths) {
    const gap = Math.abs(length - candidateLength);
    const bestGap = Math.abs(best - candidateLength);
    if (gap < bestGap || (gap === bestGap && length < best)) best = length;
  }
  return best;
}

/** 简短惩罚：译文比参考译文短时乘上 e^(1 − r/c)，不短就是 1。空译文记为 0。 */
export function brevityPenalty(candidateLength: number, referenceLength: number): number {
  if (candidateLength === 0) return 0;
  if (candidateLength > referenceLength) return 1;
  return Math.exp(1 - referenceLength / candidateLength);
}

/**
 * 几个比例的几何平均：取对数相加再取指数，就是论文写的 exp(Σ wₙ log pₙ)，wₙ = 1/N。
 * 有一个是 0 就是 0，不让 log 0 变成 −∞ 再参与运算。
 */
export function geometricMean(values: readonly number[]): number {
  if (values.length === 0 || values.some((value) => value <= 0)) return 0;
  return Math.exp(values.reduce((sum, value) => sum + Math.log(value), 0) / values.length);
}

export interface BleuResult {
  readonly parts: readonly PrecisionPart[];
  readonly candidateLength: number;
  readonly referenceLength: number;
  readonly penalty: number;
  /** 四种精确率的几何平均。任何一种是 0（或者译文太短、根本没有这种片段），它就是 0。 */
  readonly geometricMean: number;
  /** 0 到 1 之间；论文里写的 BLEU 是它乘以 100。 */
  readonly score: number;
}

/** 测试集里的一句：一句机器译文和它的几条参考译文。 */
export interface Segment {
  readonly candidate: readonly string[];
  readonly references: readonly (readonly string[])[];
}

/**
 * 整个测试集的 BLEU（原论文 §2.1.1、§2.2.2）：每种长度的片段，匹配数和总数先在所有句子上各自加起来再相除；
 * 简短惩罚用全部译文的总长度 c，和每句最接近的参考译文长度之和 r。
 */
export function corpusBleu(segments: readonly Segment[], maxOrder = MAX_ORDER): BleuResult {
  const parts: PrecisionPart[] = [];
  for (let n = 1; n <= maxOrder; n++) {
    let matched = 0;
    let total = 0;
    for (const { candidate, references } of segments) {
      const part = modifiedPrecision(candidate, references, n);
      matched += part.matched;
      total += part.total;
    }
    parts.push({ n, matched, total });
  }
  const mean = geometricMean(
    parts.map((part) => (part.total === 0 ? 0 : part.matched / part.total)),
  );
  let candidateLength = 0;
  let referenceLength = 0;
  for (const { candidate, references } of segments) {
    candidateLength += candidate.length;
    referenceLength += bestMatchLength(
      candidate.length,
      references.map((reference) => reference.length),
    );
  }
  const penalty = brevityPenalty(candidateLength, referenceLength);
  return {
    parts,
    candidateLength,
    referenceLength,
    penalty,
    geometricMean: mean,
    score: penalty * mean,
  };
}

/** 只有一句话的测试集。 */
export function bleu(
  candidate: readonly string[],
  references: readonly (readonly string[])[],
  maxOrder = MAX_ORDER,
): BleuResult {
  return corpusBleu([{ candidate, references }], maxOrder);
}

/**
 * 译文里每个词在 1 元组那一行算不算匹配上了：同一个词超出截断次数的部分不算。
 * 图里用它把没匹配上的词标出来。
 */
export function unigramMatches(
  candidate: readonly string[],
  references: readonly (readonly string[])[],
): boolean[] {
  const allowed = new Map<string, number>();
  for (const reference of references) {
    for (const [word, count] of countAll(reference)) {
      allowed.set(word, Math.max(allowed.get(word) ?? 0, count));
    }
  }
  const used = new Map<string, number>();
  return candidate.map((word) => {
    const usedSoFar = used.get(word) ?? 0;
    used.set(word, usedSoFar + 1);
    return usedSoFar < (allowed.get(word) ?? 0);
  });
}

export interface CandidatePreset {
  readonly key: string;
  readonly label: string;
  readonly tokens: readonly string[];
}

/** 图里可以一键换上的几句译文，各自演示 BLEU 的一个部件。 */
export const PRESETS: readonly CandidatePreset[] = [
  { key: 'copy', label: '照抄参考译文 1', tokens: ['the', 'cat', 'is', 'on', 'the', 'mat'] },
  { key: 'drop', label: '漏了一个词', tokens: ['the', 'cat', 'is', 'on', 'mat'] },
  { key: 'prefix', label: '只译了前四个词', tokens: ['the', 'cat', 'is', 'on'] },
  { key: 'inverted', label: '换成倒装句', tokens: ['on', 'the', 'mat', 'is', 'the', 'cat'] },
  // 原论文 §2.1 例 2 的译文
  {
    key: 'repeat',
    label: '一个词重复七遍',
    tokens: ['the', 'the', 'the', 'the', 'the', 'the', 'the'],
  },
];

/** 自己拼译文时可以点的词：参考译文里的词，再加几个参考译文里没有的。 */
export const WORD_BANK: readonly string[] = [
  'the',
  'a',
  'cat',
  'dog',
  'is',
  'sat',
  'on',
  'under',
  'mat',
  'there',
];

/** 译文最多拼这么长：参考译文只有 6、7 个词，12 个词足够演示“译文太长”，图也不会被撑得太高。 */
export const MAX_CANDIDATE_LENGTH = 12;

/** 当前译文正好是哪个预设；自己改过之后就不是任何一个。 */
export function matchingPreset(tokens: readonly string[]): string {
  const preset = PRESETS.find(
    (p) => p.tokens.length === tokens.length && p.tokens.every((t, i) => t === tokens[i]),
  );
  return preset?.key ?? '';
}

/** 读数里的公式不在中间折行：把空格换成不换行空格。 */
const keepTogether = (text: string) => text.replaceAll(' ', '\u00a0');

const CHINESE_COUNT = ['零', '一', '两', '三'];

/** 译文不到 4 个词时缺哪几种长度的片段：3 个词缺 4 个词的，1 个词缺 2 到 4 个词的。 */
function missingOrders(length: number): string {
  const missing = MAX_ORDER - length;
  const orders =
    missing === 1
      ? `${MAX_ORDER} 个词的片段`
      : missing === 2
        ? `${length + 1} 个和 ${MAX_ORDER} 个词的片段`
        : `${length + 1} 到 ${MAX_ORDER} 个词的片段`;
  return `${orders}，这${CHINESE_COUNT[missing] ?? '几'}项`;
}

/**
 * 把 BLEU 的三个部件依次说出来，读者能对着上面的数值条核对。
 * 只有最长的 4 元组没对上时，才提示“单句常这样”：那是正文“换成倒装句”说的情形；
 * 更短的片段就没对上（比如一个词重复七遍），是译文本身太差，不该归到句子短上。
 */
export function describeBleu(result: BleuResult): string {
  const { candidateLength: c, referenceLength: r, penalty } = result;
  if (c === 0) return '译文是空的，BLEU 是 0。点下面的词拼一句。';
  if (c < MAX_ORDER) {
    return `译文只有 ${c} 个词，没有 ${missingOrders(c)}精确率算不出来，BLEU 记为 0。`;
  }
  const zero = result.parts.find((part) => part.matched === 0);
  if (zero !== undefined) {
    const lead = `${zero.n} 个词的片段一个也没对上，几何平均里乘进了一个 0，BLEU 就是 0。`;
    return zero.n === MAX_ORDER
      ? `${lead}单独一句话常常这样，所以 BLEU 要在整个测试集上合起来算，见正文。`
      : lead;
  }
  const bp =
    c > r
      ? `译文 ${c} 个词，比最接近的参考译文（${r} 个词）长，不罚，${keepTogether('BP = 1')}`
      : c === r
        ? `译文和最接近的参考译文一样长（${r} 个词），不罚，${keepTogether('BP = 1')}`
        : `译文 ${c} 个词，比最接近的参考译文（${r} 个词）短，${keepTogether(`BP = exp(1 − ${r}/${c}) ≈ ${formatNumber(penalty, 2)}`)}`;
  const score = result.score === 1 ? 'BLEU = 100' : `BLEU ≈ ${formatNumber(result.score * 100, 1)}`;
  return `四种精确率的几何平均是 ${formatNumber(result.geometricMean, 3)}。${bp}。两者相乘再乘以 100，${keepTogether(score)}。`;
}
