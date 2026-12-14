import { scoreAll, weightedSum } from '../../../shared/math/attention';
import { concatColumns, matmul, type Matrix } from '../../../shared/math/linear-algebra';
import { softmax } from '../../../shared/math/softmax';
import { W_K, W_Q_OBJECT, W_Q_SUBJECT, W_V, X } from '../../../shared/toy-sentence/toy-sentence';

/** 一个头的三个投影矩阵。 */
export interface HeadWeights {
  readonly wq: Matrix;
  readonly wk: Matrix;
  readonly wv: Matrix;
}

/** 一个头里，某一个词作为提问者的那一行。 */
export interface HeadRow {
  readonly dk: number;
  readonly query: readonly number[];
  /** 缩放前的分数 q·k */
  readonly scores: readonly number[];
  /** softmax(分数 / √dₖ) */
  readonly weights: readonly number[];
  readonly output: readonly number[];
}

/** 一个头的缩放点积注意力，只算第 asker 个词那一行。 */
export function headRow(x: Matrix, asker: number, head: HeadWeights): HeadRow {
  const queries = matmul(x, head.wq);
  const keys = matmul(x, head.wk);
  const values = matmul(x, head.wv);
  const dk = keys[0]?.length ?? 0;
  const query = queries[asker];
  if (query === undefined || dk === 0) throw new Error(`没有第 ${asker} 个词`);
  const scores = scoreAll(query, keys);
  const weights = softmax(scores.map((s) => s / Math.sqrt(dk)));
  return { dk, query, scores, weights, output: weightedSum(weights, values) };
}

/**
 * 把几个头的投影矩阵左右拼起来，当成一个维度更大的头来算。
 * 这正是“不分头”的做法：参数一样多，但只有一次 softmax、一组权重。
 */
export function mergedHead(heads: readonly HeadWeights[]): HeadWeights {
  return {
    wq: concatColumns(...heads.map((h) => h.wq)),
    wk: concatColumns(...heads.map((h) => h.wk)),
    wv: concatColumns(...heads.map((h) => h.wv)),
  };
}

/** 2.5 节正文的两个头：头 1 让动词找宾语，头 2 让动词找主语。键、值都取单位矩阵。 */
export const TOY_HEADS: readonly HeadWeights[] = [
  { wq: W_Q_OBJECT, wk: W_K, wv: W_V },
  { wq: W_Q_SUBJECT, wk: W_K, wv: W_V },
];

export const toyHeadRows = (asker: number) => TOY_HEADS.map((head) => headRow(X, asker, head));
export const toyMergedRow = (asker: number) => headRow(X, asker, mergedHead(TOY_HEADS));
