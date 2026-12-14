/**
 * 正弦位置编码，论文 §3.5：
 *   PE(pos, 2i)   = sin(pos / 10000^(2i/d_model))
 *   PE(pos, 2i+1) = cos(pos / 10000^(2i/d_model))
 * 教材把每一对 (sin, cos) 讲成一根“指针”：第 i 根指针每往后一个位置转 ω_i 弧度，
 * ω_i = 1 / 10000^(2i/d_model)。这里的函数和教材的说法一一对应。
 */

/** 论文公式里的 10000。 */
export const PAPER_BASE = 10000;

/** 第 i 根指针每一步转多少弧度：ω_i = 1 / base^(2i/d_model)。 */
export function angularSpeed(i: number, dModel: number, base = PAPER_BASE): number {
  if (!Number.isInteger(i) || i < 0 || 2 * i >= dModel) {
    throw new Error(`指针编号必须在 0 到 ${dModel / 2 - 1} 之间：${i}`);
  }
  return 1 / base ** ((2 * i) / dModel);
}

/** 第 i 根指针转一圈要走多少个位置：2π / ω_i，也就是论文说的“波长”。 */
export function wavelength(i: number, dModel: number, base = PAPER_BASE): number {
  return (2 * Math.PI) / angularSpeed(i, dModel, base);
}

/** 位置 pos 的编码向量，长度 d_model：第 2i、2i+1 个数是第 i 根指针的 (sin, cos)。 */
export function positionalEncoding(pos: number, dModel: number, base = PAPER_BASE): number[] {
  if (!Number.isInteger(dModel) || dModel <= 0 || dModel % 2 !== 0) {
    throw new Error(`d_model 必须是正偶数：${dModel}`);
  }
  return Array.from({ length: dModel }, (_, j) => {
    const angle = pos * angularSpeed(Math.floor(j / 2), dModel, base);
    return j % 2 === 0 ? Math.sin(angle) : Math.cos(angle);
  });
}

/** 前 count 个位置（从 0 开始）的编码，一行一个位置。 */
export function positionalEncodingTable(
  count: number,
  dModel: number,
  base = PAPER_BASE,
): number[][] {
  return Array.from({ length: count }, (_, pos) => positionalEncoding(pos, dModel, base));
}
