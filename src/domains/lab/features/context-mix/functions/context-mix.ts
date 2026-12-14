import type { Point } from '../../../../../design-system/viz/geometry';
import { weightedSum } from '../../../shared/math/attention';
import {
  AMBIGUOUS_WORD,
  WORD_CLUSTERS,
  type PlacedWord,
} from '../../../shared/word-plane/word-positions';
import { CONTEXT_WORDS, type MixContext } from '../definitions/contexts';

const ALL_WORDS: readonly PlacedWord[] = [
  AMBIGUOUS_WORD,
  ...WORD_CLUSTERS.flatMap((c) => c.words),
  ...CONTEXT_WORDS,
];

/** 在平面上找一个词的位置。找不到说明数据写错了，直接报错而不是悄悄画到原点。 */
export function positionOf(word: string): PlacedWord {
  const found = ALL_WORDS.find((w) => w.word === word);
  if (found === undefined) throw new Error(`平面上没有“${word}”`);
  return found;
}

/** 混合之后的新位置：新的 x = Σ_j w_j x_j，和正文公式一致。 */
export function mixedPosition(context: MixContext): Point {
  const total = context.terms.reduce((sum, t) => sum + t.weight, 0);
  if (Math.abs(total - 1) > 1e-9)
    throw new Error(`“${context.label}”的权重之和是 ${total}，不是 1`);
  const [x = 0, y = 0] = weightedSum(
    context.terms.map((t) => t.weight),
    context.terms.map((t) => {
      const p = positionOf(t.word);
      return [p.x, p.y];
    }),
  );
  return { x, y };
}
