/**
 * 确定性 BPE（字节对编码）教学训练引擎、已学规则推理切分器与 UTF-8 字节拆解工具。
 * 用于 4.5 节交互实验逐步展示：统计相邻对频次 → 合并最高频一对 → 用已学规则切分新词。
 */

export interface WeightedWord {
  readonly word: string;
  readonly freq: number;
  /** 初始符号序列（通常为字符 + 词尾标记，或 UTF-8 十六进制字节）。 */
  readonly initialSymbols: readonly string[];
}

export interface PairCount {
  readonly left: string;
  readonly right: string;
  readonly merged: string;
  readonly count: number;
}

export interface BpeMergeRule {
  readonly left: string;
  readonly right: string;
  readonly merged: string;
}

export interface BpeStepSnapshot {
  readonly step: number;
  /** 达成这一步刚刚执行的合并（第 0 步为 null）。 */
  readonly mergedThisStep: PairCount | null;
  /** 当前每条词条切分后的符号序列。 */
  readonly words: readonly {
    readonly word: string;
    readonly freq: number;
    readonly symbols: readonly string[];
  }[];
  /** 当前语料中频次最高的前若干对相邻符号（供下一步候选展示）。 */
  readonly topPairs: readonly PairCount[];
  /** 当前词表大小 = 初始符号数 + step。 */
  readonly vocabSize: number;
  /** 当前加权总词元数（sum(freq * symbols.length)）。 */
  readonly totalTokens: number;
  /** 累计新合并出的词元列表（按合并先后排序）。 */
  readonly learnedTokens: readonly string[];
  /** 累计学到的合并规则表（供推理阶段按顺序套用到新词）。 */
  readonly learnedRules: readonly BpeMergeRule[];
}

export interface BpeEncodeStep {
  readonly ruleIndex: number | null;
  readonly rule: BpeMergeRule | null;
  readonly symbols: readonly string[];
}

/** 统计当前所有词条中相邻符号对的加权出现次数，按频次降序、字典序稳定打破平局。 */
export function countAdjacentPairs(
  words: readonly { readonly freq: number; readonly symbols: readonly string[] }[],
): readonly PairCount[] {
  const counts = new Map<string, PairCount>();
  for (const item of words) {
    for (let i = 0; i < item.symbols.length - 1; i++) {
      const left = item.symbols[i];
      const right = item.symbols[i + 1];
      if (left === undefined || right === undefined) continue;
      const key = `${left}\u0000${right}`;
      const existing = counts.get(key);
      if (existing === undefined) {
        counts.set(key, { left, right, merged: `${left}${right}`, count: item.freq });
      } else {
        counts.set(key, { ...existing, count: existing.count + item.freq });
      }
    }
  }
  return [...counts.values()].sort((a, b) => {
    if (b.count !== a.count) return b.count - a.count;
    if (a.left !== b.left) return a.left.localeCompare(b.left);
    return a.right.localeCompare(b.right);
  });
}

/** 在单条符号序列中从左到右贪心合并所有紧邻的 (left, right)。 */
export function mergePairInSymbols(
  symbols: readonly string[],
  left: string,
  right: string,
): readonly string[] {
  const out: string[] = [];
  let i = 0;
  while (i < symbols.length) {
    const curr = symbols[i];
    const next = symbols[i + 1];
    if (curr === left && next === right) {
      out.push(`${left}${right}`);
      i += 2;
    } else if (curr !== undefined) {
      out.push(curr);
      i += 1;
    }
  }
  return out;
}

/** 从初始语料出发，执行最多 maxMerges 次 BPE 合并，返回第 0 步到终步的全部快照。 */
export function runBpeTraining(
  corpus: readonly WeightedWord[],
  maxMerges: number,
): readonly BpeStepSnapshot[] {
  const baseVocab = new Set<string>();
  for (const item of corpus) {
    for (const sym of item.initialSymbols) baseVocab.add(sym);
  }
  const baseSize = baseVocab.size;

  let current = corpus.map((item) => ({
    word: item.word,
    freq: item.freq,
    symbols: [...item.initialSymbols],
  }));

  const learned: string[] = [];
  const rules: BpeMergeRule[] = [];
  const snapshots: BpeStepSnapshot[] = [];

  const totalTokensOf = (
    list: readonly { readonly freq: number; readonly symbols: readonly string[] }[],
  ) => list.reduce((sum, item) => sum + item.freq * item.symbols.length, 0);

  snapshots.push({
    step: 0,
    mergedThisStep: null,
    words: current,
    topPairs: countAdjacentPairs(current).slice(0, 6),
    vocabSize: baseSize,
    totalTokens: totalTokensOf(current),
    learnedTokens: [],
    learnedRules: [],
  });

  for (let step = 1; step <= maxMerges; step++) {
    const pairs = countAdjacentPairs(current);
    const best = pairs[0];
    if (best === undefined) break;

    current = current.map((item) => ({
      ...item,
      symbols: [...mergePairInSymbols(item.symbols, best.left, best.right)],
    }));
    learned.push(best.merged);
    rules.push({ left: best.left, right: best.right, merged: best.merged });

    snapshots.push({
      step,
      mergedThisStep: best,
      words: current,
      topPairs: countAdjacentPairs(current).slice(0, 6),
      vocabSize: baseSize + learned.length,
      totalTokens: totalTokensOf(current),
      learnedTokens: [...learned],
      learnedRules: [...rules],
    });
  }

  return snapshots;
}

/**
 * 推理阶段切分新词：按训练学到的合并规则优先级依次扫描并合并，
 * 只记录真正发生变化的步骤，便于读者一步步看清未登录词如何被拆成已有词元。
 */
export function applyBpeMerges(
  initialSymbols: readonly string[],
  rules: readonly BpeMergeRule[],
): readonly BpeEncodeStep[] {
  let current = [...initialSymbols];
  const trace: BpeEncodeStep[] = [{ ruleIndex: null, rule: null, symbols: [...current] }];

  for (let i = 0; i < rules.length; i++) {
    const rule = rules[i];
    if (rule === undefined) continue;
    const next = [...mergePairInSymbols(current, rule.left, rule.right)];
    if (next.length !== current.length) {
      current = next;
      trace.push({ ruleIndex: i + 1, rule, symbols: [...current] });
    }
  }

  return trace;
}

/** 把任意字符串拆成逐字形簇的 UTF-8 十六进制字节（如“中” → ["E4", "B8", "AD"]）。 */
export function inspectUtf8Chars(
  text: string,
): readonly { readonly char: string; readonly hexBytes: readonly string[] }[] {
  const encoder = new TextEncoder();
  const segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' });
  return Array.from(segmenter.segment(text), ({ segment: char }) => {
    const bytes = encoder.encode(char);
    const hexBytes = Array.from(bytes, (b) => b.toString(16).toUpperCase().padStart(2, '0'));
    return { char, hexBytes };
  });
}
