/**
 * 一层里两个子层的权重个数（不含偏置），用来复算正文“参数大头”一段的数字。
 * 多头注意力：WQ、WK、WV 把各头的投影拼在一起，各是 d × d；再加上 WO，也是 d × d。
 * 前馈网络：W₁ 是 d × d_ff，W₂ 是 d_ff × d。
 */
export function attentionWeights(dModel: number): number {
  return 4 * dModel * dModel;
}

export function feedForwardWeights(dModel: number, dFf: number): number {
  return 2 * dModel * dFf;
}

/** 前馈网络的两个偏置 b₁、b₂。 */
export function feedForwardBiases(dModel: number, dFf: number): number {
  return dFf + dModel;
}

/** 一个编码器层的两个层归一化，各有 γ、β 两组，每组 d 个数。 */
export function layerNormParameters(dModel: number): number {
  return 2 * 2 * dModel;
}
