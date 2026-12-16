/**
 * 没有人工标注的一句话，三个家族怎样把它变成练习题。
 *
 * - GPT（只用解码器）：每个位置预测下一个词，因果掩码挡住后面的词（Radford 等，2018）。
 * - BERT（只用编码器）：随机遮住一些词，只预测被遮住的词（Devlin 等，2018，§3.1）。
 * - T5（编码器加解码器）：连续被遮住的词合成一段，换成一个记号；
 *   解码器写出被遮住的各段，每段前面写上它的记号，最后再写一个记号（Raffel 等，2019，§3.1.4）。
 *
 * 这里只做出题的规则，不涉及任何数值计算；图里的读数和正文里引用的题数都由测试复算。
 */

export type Family = 'gpt' | 'bert' | 't5';

/** 一个词元。source 是它在原句里的位置；<s>、[MASK]、<X> 这类特殊词元没有 source。 */
export interface Piece {
  readonly text: string;
  readonly source: number | null;
}

/** 一道题：在第 at 格答出 answer。 */
export interface Question {
  /** GPT、BERT：输入的第几格；T5：解码器要写的第几个词元。 */
  readonly at: number;
  readonly answer: Piece;
  /** 答这道题时，输入里看得见的格子。 */
  readonly seesInput: readonly number[];
  /** 只有 T5 用：解码器自己已经写出、看得见的词元（它前面那几个）。 */
  readonly seesWritten: readonly number[];
  /** 看得见的输入里，有没有一格恰好就是答案本身。有的话，模型照抄就能答对。 */
  readonly leakedAt: number | null;
}

export interface TaskView {
  /** 模型读的那一行。T5 是编码器读的那一行。 */
  readonly input: readonly Piece[];
  /**
   * GPT、BERT：和输入逐格对齐，第 k 格的答案，没有题的格子是 null。
   * T5：解码器要写的整串，和输入不对齐。
   */
  readonly answers: readonly (Piece | null)[];
  readonly aligned: boolean;
  readonly questions: readonly Question[];
}

const START = '<s>';
const MASK = '[MASK]';
/** 论文图 2 把记号写成 <X>、<Y>、<Z>；遮出的段更多时接着用 A、B、C…… */
const SENTINEL_LETTERS = ['X', 'Y', 'Z', 'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'] as const;

export function sentinel(k: number): string {
  return `<${SENTINEL_LETTERS[k] ?? String(k + 1)}>`;
}

const special = (text: string): Piece => ({ text, source: null });
const word = (tokens: readonly string[], i: number): Piece => ({
  text: tokens[i] ?? '',
  source: i,
});
const range = (n: number) => Array.from({ length: n }, (_, i) => i);

/** 去重、排序，丢掉句子范围以外的位置。 */
export function normalizeHidden(n: number, hidden: Iterable<number>): number[] {
  return [...new Set(hidden)]
    .filter((i) => Number.isInteger(i) && i >= 0 && i < n)
    .sort((a, b) => a - b);
}

/** 把被遮住的位置按“连在一起”分段，每段是 [起点, 终点]，两端都包含。 */
export function spansOf(hidden: readonly number[]): [number, number][] {
  const spans: [number, number][] = [];
  for (const i of hidden) {
    const last = spans[spans.length - 1];
    if (last !== undefined && last[1] === i - 1) last[1] = i;
    else spans.push([i, i]);
  }
  return spans;
}

function leakedAt(input: readonly Piece[], seen: readonly number[], answer: Piece): number | null {
  if (answer.source === null) return null;
  return seen.find((k) => input[k]?.source === answer.source) ?? null;
}

/**
 * GPT 的出题方式：输入是句子整体右移一位、开头补 <s>，第 k 格预测原句的第 k 个词。
 * seeAll = true 时去掉因果掩码，每格都看得见整行，用来演示“编码器不能这样出题”。
 */
export function nextWordTask(tokens: readonly string[], seeAll = false): TaskView {
  const n = tokens.length;
  const input = [special(START), ...range(n - 1).map((i) => word(tokens, i))];
  const answers = range(n).map((i) => word(tokens, i));
  const questions = answers.map((answer, k) => {
    const seesInput = seeAll ? range(n) : range(k + 1);
    return {
      at: k,
      answer,
      seesInput,
      seesWritten: [],
      leakedAt: leakedAt(input, seesInput, answer),
    };
  });
  return { input, answers, aligned: true, questions };
}

/** BERT 的出题方式：被遮住的词换成 [MASK]，只在这些位置出题；每个位置都看得见整句。 */
export function maskedWordTask(tokens: readonly string[], hiddenRaw: Iterable<number>): TaskView {
  const n = tokens.length;
  const hidden = new Set(normalizeHidden(n, hiddenRaw));
  const input = range(n).map((i) => (hidden.has(i) ? special(MASK) : word(tokens, i)));
  const answers = range(n).map((i) => (hidden.has(i) ? word(tokens, i) : null));
  const seesInput = range(n);
  const questions = [...hidden].map((i) => {
    const answer = word(tokens, i);
    return {
      at: i,
      answer,
      seesInput,
      seesWritten: [],
      leakedAt: leakedAt(input, seesInput, answer),
    };
  });
  return { input, answers, aligned: true, questions };
}

/**
 * T5 的出题方式：每一段连续被遮住的词换成一个记号，编码器读剩下的句子；
 * 解码器依次写出“记号 + 这一段的词”，最后写一个收尾的记号。
 * 解码器写第 t 个词元时，看得见编码器的整行（交叉注意力）和自己已经写出的前 t 个词元。
 */
export function spanTask(tokens: readonly string[], hiddenRaw: Iterable<number>): TaskView {
  const n = tokens.length;
  const hidden = normalizeHidden(n, hiddenRaw);
  const spans = spansOf(hidden);
  const startsAt = new Map(spans.map(([start], k) => [start, k]));
  const hiddenSet = new Set(hidden);

  const input: Piece[] = [];
  for (const i of range(n)) {
    const k = startsAt.get(i);
    if (k !== undefined) input.push(special(sentinel(k)));
    if (!hiddenSet.has(i)) input.push(word(tokens, i));
  }

  const target: Piece[] = [];
  spans.forEach(([start, end], k) => {
    target.push(special(sentinel(k)));
    for (let i = start; i <= end; i += 1) target.push(word(tokens, i));
  });
  target.push(special(sentinel(spans.length)));

  const seesInput = range(input.length);
  const questions = target.map((answer, t) => ({
    at: t,
    answer,
    seesInput,
    seesWritten: range(t),
    leakedAt: leakedAt(input, seesInput, answer),
  }));
  return { input, answers: target, aligned: false, questions };
}

export function taskView(
  family: Family,
  tokens: readonly string[],
  hidden: Iterable<number>,
  bertPredictsNext = false,
): TaskView {
  if (family === 'gpt') return nextWordTask(tokens);
  if (family === 't5') return spanTask(tokens, hidden);
  return bertPredictsNext ? nextWordTask(tokens, true) : maskedWordTask(tokens, hidden);
}

/** 题目里有几道答的是原句的词（其余答的是记号）。 */
export function wordQuestions(view: TaskView): number {
  return view.questions.filter((q) => q.answer.source !== null).length;
}
