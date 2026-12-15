import { causalMask, attentionSteps } from '../../../shared/math/scaled-attention';
import { rowSoftmax } from '../../../shared/math/softmax';
import type { Matrix } from '../../../shared/math/linear-algebra';
import { W_K, W_Q, W_V } from '../../../shared/toy-sentence/toy-sentence';
import {
  CROSS_SCALED,
  SOURCE_WORDS,
  TARGET_INPUT,
  X_SOURCE,
  X_TARGET,
} from '../../../shared/toy-translation/toy-translation';

export type AttentionKind = 'encoder' | 'decoder' | 'cross';

export interface KindView {
  /** 行：提供查询的那一串词 */
  readonly rowWords: readonly string[];
  /** 列：提供键和值的那一串词 */
  readonly colWords: readonly string[];
  /** 缩放、加掩码之后的分数，被遮住的位置是 −∞ */
  readonly masked: Matrix;
  readonly weights: Matrix;
}

const ENCODER = attentionSteps(X_SOURCE, W_Q, W_K, W_V);
const DECODER_MASKED = attentionSteps(X_TARGET, W_Q, W_K, W_V, causalMask(X_TARGET.length));
const DECODER_UNMASKED = attentionSteps(X_TARGET, W_Q, W_K, W_V);

/** 三种注意力各自的分数和权重。解码器的自注意力可以去掉掩码，用来演示“偷看答案”。 */
export function kindView(kind: AttentionKind, masked = true): KindView {
  if (kind === 'encoder') {
    return { rowWords: SOURCE_WORDS, colWords: SOURCE_WORDS, ...pick(ENCODER) };
  }
  if (kind === 'decoder') {
    return {
      rowWords: TARGET_INPUT,
      colWords: TARGET_INPUT,
      ...pick(masked ? DECODER_MASKED : DECODER_UNMASKED),
    };
  }
  return {
    rowWords: TARGET_INPUT,
    colWords: SOURCE_WORDS,
    masked: CROSS_SCALED,
    weights: rowSoftmax(CROSS_SCALED),
  };
}

function pick(steps: { readonly masked: Matrix; readonly weights: Matrix }) {
  return { masked: steps.masked, weights: steps.weights };
}
