import { formatNumber } from '../../../../../design-system/viz/format';

/**
 * Attention 论文表 1：三种层的每层计算量、必须依次完成的操作数、任意两个位置之间的最长路径。
 * 表里写的是 O(·)，只说明随 n、d 怎样增长；这里把式子直接代入数字，只用来比较量级。
 */

export type LayerKind = 'self-attention' | 'recurrent' | 'convolutional';

export const LAYER_KINDS: readonly LayerKind[] = ['self-attention', 'recurrent', 'convolutional'];

export const LAYER_NAMES: Readonly<Record<LayerKind, string>> = {
  'self-attention': '自注意力',
  recurrent: '循环层',
  convolutional: '卷积层',
};

/** 卷积核宽度。论文没有指定，图里取 3。 */
export const KERNEL_WIDTH = 3;

/** 每层计算量的式子：n²·d、n·d²、k·n·d²。 */
export function layerCost(kind: LayerKind, n: number, d: number, k = KERNEL_WIDTH): number {
  switch (kind) {
    case 'self-attention':
      return n * n * d;
    case 'recurrent':
      return n * d * d;
    case 'convolutional':
      return k * n * d * d;
  }
}

/** 必须一步接一步完成的操作数：循环层要按顺序走 n 步，另外两种一步就能全部并行。 */
export function sequentialSteps(kind: LayerKind, n: number): number {
  return kind === 'recurrent' ? n : 1;
}

/**
 * 第 1 个位置的信息传到第 n 个位置，最多要经过几步。
 * 自注意力一步直达；循环层要一个接一个传 n − 1 次；
 * 卷积层一层只连到相邻 k 个位置，按论文的说法用扩张卷积，叠 ⌈log_k n⌉ 层才连得上。
 */
export function longestPath(kind: LayerKind, n: number, k = KERNEL_WIDTH): number {
  switch (kind) {
    case 'self-attention':
      return 1;
    case 'recurrent':
      return n - 1;
    case 'convolutional': {
      // 用整数连乘而不是对数相除，避免 log(9)/log(3) 算出 2.0000000001 这类误差
      let layers = 0;
      let reach = 1;
      while (reach < n) {
        reach *= k;
        layers++;
      }
      return layers;
    }
  }
}

/** 自注意力和循环层每层计算量之比，正好是 n/d：n 比 d 小，自注意力就更省。 */
export function attentionToRecurrentRatio(n: number, d: number): number {
  return layerCost('self-attention', n, d) / layerCost('recurrent', n, d);
}

/** 读数：自注意力和循环层的计算量谁大，再说顺序步数和传话步数。n、d 都是 2 的幂，比值总是整数或整数分之一。 */
export function describeComparison(n: number, d: number): string {
  const ratio = attentionToRecurrentRatio(n, d);
  const compare =
    ratio < 1
      ? `n 比 d 小，自注意力这一项只有循环层的 n/d = 1/${formatNumber(1 / ratio, 0)}`
      : ratio === 1
        ? 'n 等于 d，自注意力和循环层这一项一样大'
        : `n 比 d 大，自注意力这一项是循环层的 n/d = ${formatNumber(ratio, 0)} 倍`;
  return `n = ${n}，d = ${d}：${compare}。不管哪种情况，循环层都要一步接一步算 ${n} 步，第 1 个词的信息要传 ${n - 1} 次才到最后一个词；自注意力一步就把所有位置连起来。`;
}
