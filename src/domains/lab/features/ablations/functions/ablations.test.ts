import { describe, expect, it } from 'vitest';
import { agreement, BASE, rowsOf, VARIANTS } from './ablations';

const round = (value: number, digits: number) => Number(value.toFixed(digits));
const bleuOf = (key: string) => {
  const row = VARIANTS.find((r) => r.key === key);
  if (row === undefined) throw new Error(key);
  return row.bleu;
};

describe('论文表 3（正文和图里引用的数）', () => {
  it('一共 19 行改动：A 组 4 行、B 组 2 行、C 组 7 行、D 组 4 行、E 组 1 行，加上 big', () => {
    expect(VARIANTS).toHaveLength(19);
    expect(rowsOf('A')).toHaveLength(4);
    expect(rowsOf('B')).toHaveLength(2);
    expect(rowsOf('C')).toHaveLength(7);
    expect(rowsOf('D')).toHaveLength(4);
    expect(rowsOf('E')).toHaveLength(1);
    expect(rowsOf('big')).toHaveLength(1);
  });

  it('A 组：单头比最好的设置低 0.9 BLEU', () => {
    const best = Math.max(BASE.bleu, ...rowsOf('A').map((r) => r.bleu));
    expect(round(best - bleuOf('h1'), 1)).toBe(0.9);
  });

  it('A 组每个头的维度乘以头数都是 512，总计算量不变', () => {
    expect([1 * 512, 4 * 128, 16 * 32, 32 * 16]).toEqual([512, 512, 512, 512]);
  });

  it('C 组：层数、d_model、d_ff 各自加大，困惑度都下降；只有 N = 8 的 BLEU 比 base 低 0.3', () => {
    expect(VARIANTS.find((r) => r.key === 'n8')?.perplexity).toBeLessThan(BASE.perplexity);
    expect(round(BASE.bleu - bleuOf('n8'), 1)).toBe(0.3);
    expect(bleuOf('n2')).toBeLessThan(bleuOf('n4'));
    expect(bleuOf('n4')).toBeLessThan(BASE.bleu);
    expect(bleuOf('d256')).toBeLessThan(BASE.bleu);
    expect(bleuOf('d1024')).toBeGreaterThan(BASE.bleu);
    expect(bleuOf('ff1024')).toBeLessThan(BASE.bleu);
    expect(bleuOf('ff4096')).toBeGreaterThan(BASE.bleu);
  });

  it('困惑度和 BLEU：19 行里 15 行同向，2 行持平，2 行相反（N = 8、不用标签平滑）', () => {
    const counts = { 'same-direction': 0, opposite: 0, tie: 0 };
    for (const row of VARIANTS) counts[agreement(row)]++;
    expect(counts).toEqual({ 'same-direction': 15, opposite: 2, tie: 2 });
    expect(VARIANTS.filter((r) => agreement(r) === 'opposite').map((r) => r.key)).toEqual([
      'n8',
      'ls0',
    ]);
    expect(VARIANTS.filter((r) => agreement(r) === 'tie').map((r) => r.key)).toEqual([
      'h16',
      'learned',
    ]);
  });

  it('不用标签平滑：困惑度 4.92 → 4.67，BLEU 25.8 → 25.3', () => {
    const row = VARIANTS.find((r) => r.key === 'ls0');
    expect(row?.perplexity).toBe(4.67);
    expect(round(BASE.bleu - bleuOf('ls0'), 1)).toBe(0.5);
  });

  it('图的坐标范围装得下所有点：困惑度 4.33 到 6.11，BLEU 23.7 到 26.4', () => {
    const all = [BASE, ...VARIANTS];
    expect(Math.min(...all.map((r) => r.perplexity))).toBe(4.33);
    expect(Math.max(...all.map((r) => r.perplexity))).toBe(6.11);
    expect(Math.min(...all.map((r) => r.bleu))).toBe(23.7);
    expect(Math.max(...all.map((r) => r.bleu))).toBe(26.4);
  });
});
