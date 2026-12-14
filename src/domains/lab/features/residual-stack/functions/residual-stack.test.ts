import { describe, expect, it } from 'vitest';
import { norm } from '../../../shared/math/linear-algebra';
import { layerNorm } from '../../../shared/math/layer-norm';
import {
  averageStepSimilarity,
  DIM,
  formatMagnitude,
  INPUT,
  MAX_LAYERS,
  runStack,
} from './residual-stack';

describe('一摞层的三种接法', () => {
  it('改动幅度为 0：直接替换把输入抹成 0，残差连接原样输出', () => {
    const plain = runStack('plain', 6, 0);
    expect(plain[1]?.every((v) => v === 0)).toBe(true);
    const residual = runStack('residual', 6, 0);
    residual.forEach((row) => expect(row).toEqual(INPUT));
  });

  it('改动幅度为 0 时，残差 + 层归一化只在第 1 层归一化一次，之后不变', () => {
    const rows = runStack('residual-norm', 6, 0);
    const once = layerNorm(INPUT);
    rows
      .slice(1)
      .forEach((row) => row.forEach((v, i) => expect(v).toBeCloseTo(once[i] ?? NaN, 12)));
  });

  it('直接替换：幅度 0.3 时 12 层后长度缩到输入的千分之一以下，幅度 1.5 时涨到 10 倍以上', () => {
    const start = norm(INPUT);
    expect(norm(runStack('plain', 12, 0.3)[12] ?? [])).toBeLessThan(start / 1000);
    expect(norm(runStack('plain', 12, 1.5)[12] ?? [])).toBeGreaterThan(start * 10);
  });

  it('直接替换时相邻两层几乎不相关；残差连接在小幅度时每层只是小改', () => {
    expect(Math.abs(averageStepSimilarity(runStack('plain', 12, 0.3)))).toBeLessThan(0.15);
    expect(averageStepSimilarity(runStack('residual', 12, 0.3))).toBeGreaterThan(0.9);
  });

  it('残差连接：幅度大、层数多时，长度越加越大', () => {
    const start = norm(INPUT);
    const lengths = runStack('residual', 12, 1).map((row) => norm(row));
    expect(lengths[12]).toBeGreaterThan(start * 10);
    expect(lengths[6]).toBeGreaterThan(start * 2);
  });

  it('残差 + 层归一化：每层的长度都是 √8', () => {
    for (const s of [0.3, 1, 1.5]) {
      runStack('residual-norm', MAX_LAYERS, s)
        .slice(1)
        .forEach((row) => expect(norm(row)).toBeCloseTo(Math.sqrt(DIM), 9));
    }
  });

  it('长度读数：太小或太大时写成科学计数法', () => {
    expect(formatMagnitude(2.345)).toBe('2.35');
    expect(formatMagnitude(0.00057)).toBe('5.7 × 10⁻⁴');
    expect(formatMagnitude(23456)).toBe('2.3 × 10⁴');
    expect(formatMagnitude(0)).toBe('0');
  });
});
