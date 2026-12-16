import { describe, expect, it } from 'vitest';
import {
  agreement,
  BASE,
  changedSettings,
  effectiveSettings,
  FINDINGS,
  LABEL_PLACEMENTS,
  rowsOf,
  VARIANTS,
  type AblationGroup,
} from './ablations';

const round = (value: number, digits: number) => Number(value.toFixed(digits));
const rowOf = (key: string) => {
  const row = VARIANTS.find((r) => r.key === key);
  if (row === undefined) throw new Error(key);
  return row;
};
const bleuOf = (key: string) => rowOf(key).bleu;
const GROUPS: readonly AblationGroup[] = ['A', 'B', 'C', 'D', 'E', 'big'];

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

  it('A 组：头数乘每个头的维度都是 512，总计算量不变', () => {
    for (const row of rowsOf('A')) {
      const { h, dk, dv, dModel } = effectiveSettings(row);
      expect(h * dk).toBe(dModel);
      expect(h * dv).toBe(dModel);
    }
  });

  it('C 组：层数 N、d_model、d_ff 各自从小到大，困惑度一路下降（base 在中间）', () => {
    const c = [BASE, ...rowsOf('C')];
    for (const key of ['N', 'dModel', 'dff'] as const) {
      const others = c.filter((row) =>
        changedSettings(row).every(
          (changed) =>
            changed === key || (key === 'dModel' && (changed === 'dk' || changed === 'dv')),
        ),
      );
      const sorted = [...others].sort(
        (a, b) => effectiveSettings(a)[key] - effectiveSettings(b)[key],
      );
      expect(sorted.length).toBeGreaterThanOrEqual(3);
      for (let i = 1; i < sorted.length; i++) {
        expect(sorted[i]?.perplexity).toBeLessThan(sorted[i - 1]?.perplexity ?? 0);
      }
    }
  });

  it('C 组的 BLEU：模型越大越高，只有 N 从 6 加到 8 是例外，低了 0.3', () => {
    expect(bleuOf('n2')).toBeLessThan(bleuOf('n4'));
    expect(bleuOf('n4')).toBeLessThan(BASE.bleu);
    expect(round(BASE.bleu - bleuOf('n8'), 1)).toBe(0.3);
    expect(bleuOf('d256')).toBeLessThan(BASE.bleu);
    expect(bleuOf('d1024')).toBeGreaterThan(BASE.bleu);
    expect(bleuOf('ff1024')).toBeLessThan(BASE.bleu);
    expect(bleuOf('ff4096')).toBeGreaterThan(BASE.bleu);
  });

  it('多数行只改一个方面；big 一次改了 d_model、d_ff、h、P_drop 和训练步数，多训练了 20 万步', () => {
    expect(changedSettings(rowOf('dk16'))).toEqual(['dk']);
    expect(changedSettings(rowOf('h1'))).toEqual(['h', 'dk', 'dv']);
    expect(changedSettings(rowOf('d256'))).toEqual(['dModel', 'dk', 'dv']);
    expect(changedSettings(rowOf('learned'))).toEqual([]);
    expect(changedSettings(rowOf('big'))).toEqual(['dModel', 'dff', 'h', 'pDrop', 'trainSteps']);
    expect(effectiveSettings(rowOf('big')).trainSteps - effectiveSettings(BASE).trainSteps).toBe(
      200_000,
    );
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

describe('图下的读法', () => {
  it('A 组的数：单头低 0.9，32 个头降到 25.4', () => {
    const best = Math.max(BASE.bleu, ...rowsOf('A').map((r) => r.bleu));
    expect(FINDINGS.A).toContain(`低 ${round(best - bleuOf('h1'), 1)} BLEU`);
    expect(FINDINGS.A).toContain(`32 个头时 BLEU 降到 ${bleuOf('h32')}`);
  });

  it('C、D、E 组和 big 的数', () => {
    expect(FINDINGS.C).toContain(`低了 ${round(BASE.bleu - bleuOf('n8'), 1)}`);
    expect(FINDINGS.D).toContain(
      `困惑度反而降到 ${rowOf('ls0').perplexity}，BLEU 却降到 ${bleuOf('ls0')}`,
    );
    expect(FINDINGS.E).toContain(`BLEU 只差 ${round(BASE.bleu - bleuOf('learned'), 1)}`);
    expect(rowOf('learned').perplexity).toBe(BASE.perplexity);
    const steps = effectiveSettings(rowOf('big')).trainSteps - effectiveSettings(BASE).trainSteps;
    expect(FINDINGS.big).toContain(`多训练了 ${steps / 10_000} 万步`);
    const all = [BASE, ...VARIANTS];
    expect(Math.min(...all.map((r) => r.perplexity))).toBe(rowOf('big').perplexity);
    expect(Math.max(...all.map((r) => r.bleu))).toBe(bleuOf('big'));
  });

  it('每个点都有标签位置的候选；每组不超过 9 行，手机上的圈码 ①…⑨ 够用', () => {
    for (const row of [BASE, ...VARIANTS]) {
      expect(LABEL_PLACEMENTS[row.key]?.length ?? 0).toBeGreaterThan(0);
    }
    for (const group of GROUPS) expect(rowsOf(group).length).toBeLessThanOrEqual(9);
  });
});
