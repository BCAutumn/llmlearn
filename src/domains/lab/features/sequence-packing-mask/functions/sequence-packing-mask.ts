export type PackingMode = 'packed-isolated' | 'packed-naive' | 'padded';

export const PACKING_MODES = [
  { key: 'packed-isolated', label: '拼接 + 文档隔离掩码（Llama 3）' },
  { key: 'packed-naive', label: '直接拼接 + 普通因果掩码' },
  { key: 'padded', label: '单独补齐 <pad>（不拼接）' },
] as const;

export interface PackedTokenSlot {
  readonly index: number;
  readonly token: string;
  readonly docId: 'A' | 'B' | 'pad';
  readonly isEos: boolean;
  readonly isPad: boolean;
}

const PACKED_TOKENS: readonly PackedTokenSlot[] = [
  { index: 0, token: '我', docId: 'A', isEos: false, isPad: false },
  { index: 1, token: '喜欢', docId: 'A', isEos: false, isPad: false },
  { index: 2, token: '苹果', docId: 'A', isEos: false, isPad: false },
  { index: 3, token: '<eos>', docId: 'A', isEos: true, isPad: false },
  { index: 4, token: '今天', docId: 'B', isEos: false, isPad: false },
  { index: 5, token: '天气', docId: 'B', isEos: false, isPad: false },
  { index: 6, token: '很好', docId: 'B', isEos: false, isPad: false },
  { index: 7, token: '<eos>', docId: 'B', isEos: true, isPad: false },
];

const PADDED_TOKENS: readonly PackedTokenSlot[] = [
  { index: 0, token: '我', docId: 'A', isEos: false, isPad: false },
  { index: 1, token: '喜欢', docId: 'A', isEos: false, isPad: false },
  { index: 2, token: '苹果', docId: 'A', isEos: false, isPad: false },
  { index: 3, token: '<eos>', docId: 'A', isEos: true, isPad: false },
  { index: 4, token: '<pad>', docId: 'pad', isEos: false, isPad: true },
  { index: 5, token: '<pad>', docId: 'pad', isEos: false, isPad: true },
  { index: 6, token: '<pad>', docId: 'pad', isEos: false, isPad: true },
  { index: 7, token: '<pad>', docId: 'pad', isEos: false, isPad: true },
];

export function isPackingMode(key: string): key is PackingMode {
  return key === 'packed-isolated' || key === 'packed-naive' || key === 'padded';
}

export function tokensForMode(mode: PackingMode): readonly PackedTokenSlot[] {
  return mode === 'padded' ? PADDED_TOKENS : PACKED_TOKENS;
}

/**
 * 判断在指定打包模式下，第 row 个词元（查询）能否看见第 col 个词元（键）：
 * - packed-naive：标准下三角因果掩码（col <= row），文档 B 会看见文档 A；
 * - packed-isolated：块对角因果掩码（col <= row 且 docId 相同），阻断跨文档注意力；
 * - padded：仅文档 A 内部做因果注意力，所有 <pad> 位置既不被看见也不主动看别处。
 */
export function canAttendInPacking(mode: PackingMode, row: number, col: number): boolean {
  const slots = tokensForMode(mode);
  const q = slots[row];
  const k = slots[col];
  if (q === undefined || k === undefined) return false;
  if (q.isPad || k.isPad) return false;
  if (col > row) return false;
  if (mode === 'packed-isolated') {
    return q.docId === k.docId;
  }
  return true;
}

/**
 * 判断第 row 个位置是否参与“预测下一个词”的交叉熵损失计算，并返回它对应的预测目标。
 */
export function lossTargetForSlot(
  mode: PackingMode,
  row: number,
): {
  readonly computesLoss: boolean;
  readonly targetToken: string | null;
  readonly reason: string;
} {
  const slots = tokensForMode(mode);
  const curr = slots[row];
  const next = slots[row + 1];
  if (curr === undefined || next === undefined) {
    return {
      computesLoss: false,
      targetToken: null,
      reason: '位于序列末尾，没有下一个词可供预测，不计算损失。',
    };
  }
  if (curr.isPad || next.isPad) {
    return {
      computesLoss: false,
      targetToken: null,
      reason: '涉及填充占位符 <pad>，损失掩码将其置 0，不产生梯度。',
    };
  }
  if (curr.isEos && mode === 'packed-isolated') {
    return {
      computesLoss: false,
      targetToken: null,
      reason:
        '前一篇文档已在 <eos> 结束，隔离策略不要求由文档 A 去预测毫不相干的文档 B 首词“今天”。',
    };
  }
  if (curr.isEos && mode === 'packed-naive') {
    return {
      computesLoss: true,
      targetToken: next.token,
      reason: `未隔离边界时，模型被迫从文档 A 末尾的 <eos> 去预测无关的“${next.token}”，会引入跨文档噪声梯度。`,
    };
  }
  return {
    computesLoss: true,
    targetToken: next.token,
    reason: `参与交叉熵损失计算：用前面看得见的词预测下一个词“${next.token}”。`,
  };
}

/** 有效词元占比（非 <pad> 槽位占上下文窗口的比例）。 */
export function effectiveUtilization(mode: PackingMode): number {
  const slots = tokensForMode(mode);
  const active = slots.filter((s) => !s.isPad).length;
  return active / slots.length;
}
