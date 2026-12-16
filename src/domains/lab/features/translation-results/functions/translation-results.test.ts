import { describe, expect, it } from 'vitest';
import {
  bestPrevious,
  bleuCell,
  bleuGap,
  costComparison,
  describeChoice,
  GPU_TFLOPS,
  lookupRow,
  plottedRows,
  TABLE2,
  trainingFlops,
  type LanguagePair,
} from './translation-results';

const round = (value: number, digits: number) => Number(value.toFixed(digits));
const flops = (key: string, pair: LanguagePair) => {
  const value = lookupRow(key).flops[pair];
  if (value === undefined) throw new Error(`${key} 没有 ${pair} 的训练成本`);
  return value;
};
const bleuOf = (key: string, pair: LanguagePair) => bleuCell(lookupRow(key), pair)?.bleu;
const point = (key: string, pair: LanguagePair) => {
  const found = plottedRows(pair).find((p) => p.row.key === key);
  if (found === undefined) throw new Error(`${key} 在 ${pair} 上画不出来`);
  return found;
};

describe('论文表 2（正文引用的数）', () => {
  it('每个模型的集成版本都比它的单个版本分数高，训练成本也高', () => {
    const pairs = [
      ['gnmt', 'gnmt-ensemble'],
      ['convs2s', 'convs2s-ensemble'],
      ['deep-att', 'deep-att-ensemble'],
    ] as const;
    let compared = 0;
    for (const [single, ensemble] of pairs) {
      for (const pair of ['en-de', 'en-fr'] as const) {
        const bleuA = bleuOf(single, pair);
        const bleuB = bleuOf(ensemble, pair);
        const costA = lookupRow(single).flops[pair];
        const costB = lookupRow(ensemble).flops[pair];
        if (bleuA === undefined || bleuB === undefined) continue;
        if (costA === undefined || costB === undefined) continue;
        expect(bleuB).toBeGreaterThan(bleuA);
        expect(costB).toBeGreaterThan(costA);
        compared++;
      }
    }
    expect(compared).toBe(5);
  });

  it('按 §6.1 正文的 41.0 算，big 在英译法上低于 GNMT + RL 集成和 ConvS2S 集成', () => {
    const ensembles = TABLE2.filter((r) => r.ensemble && (bleuOf(r.key, 'en-fr') ?? 0) > 41.0);
    expect(ensembles.map((r) => r.key)).toEqual(['gnmt-ensemble', 'convs2s-ensemble']);
  });

  it('英德：big 28.4 比此前最好的 26.36（ConvS2S 集成）高 2.04，base 27.3 也更高', () => {
    const best = bestPrevious('en-de');
    expect(best.row.key).toBe('convs2s-ensemble');
    expect(round(28.4 - best.bleu, 2)).toBe(2.04);
    expect(bleuOf('base', 'en-de')).toBeGreaterThan(best.bleu);
  });

  it('英德的训练成本是 base 的几倍：ConvS2S 2.9、GNMT + RL 7.0、ConvS2S 集成 23、GNMT + RL 集成 55', () => {
    const base = flops('base', 'en-de');
    expect(round(flops('convs2s', 'en-de') / base, 1)).toBe(2.9);
    expect(round(flops('gnmt', 'en-de') / base, 1)).toBe(7);
    expect(Math.round(flops('convs2s-ensemble', 'en-de') / base)).toBe(23);
    expect(Math.round(flops('gnmt-ensemble', 'en-de') / base)).toBe(55);
    // big 和单个 GNMT + RL 的训练成本一样，都是 2.3 × 10¹⁹
    expect(flops('big', 'en-de')).toBe(flops('gnmt', 'en-de'));
  });

  it('英法：big 41.8 高过此前所有单模型（MoE 40.56）和集成（ConvS2S 集成 41.29）；base 38.1 比表里其他模型都低', () => {
    const best = bestPrevious('en-fr');
    expect(best.row.key).toBe('convs2s-ensemble');
    expect(best.bleu).toBe(41.29);
    const singles = TABLE2.filter((r) => !r.transformer && !r.ensemble)
      .map((r) => bleuOf(r.key, 'en-fr'))
      .filter((b) => b !== undefined);
    expect(Math.max(...singles)).toBe(40.56);
    const others = TABLE2.filter((r) => !r.transformer)
      .map((r) => bleuOf(r.key, 'en-fr'))
      .filter((b) => b !== undefined);
    expect(Math.min(...others)).toBeGreaterThan(38.1);
  });

  it('英法：big 的训练成本不到 MoE 的 1/4（约 0.19），约是 ConvS2S 集成的 1/52', () => {
    const big = flops('big', 'en-fr');
    expect(round(big / flops('moe', 'en-fr'), 2)).toBe(0.19);
    expect(Math.round(flops('convs2s-ensemble', 'en-fr') / big)).toBe(52);
  });

  it('按论文的办法估算：8 块 P100 训练 12 小时约 3.3 × 10¹⁸，3.5 天约 2.3 × 10¹⁹', () => {
    const base = trainingFlops(12, 8, GPU_TFLOPS.P100);
    expect(round(base / 1e18, 2)).toBe(3.28);
    expect(round(base / 1e18, 1)).toBe(flops('base', 'en-de') / 1e18);
    const big = trainingFlops(3.5 * 24, 8, GPU_TFLOPS.P100);
    expect(round(big / 1e19, 2)).toBe(2.3);
  });

  it('能画进图里的点：英德 7 个（ByteNet 没有训练成本），英法 9 个', () => {
    expect(plottedRows('en-de')).toHaveLength(7);
    expect(plottedRows('en-fr')).toHaveLength(9);
    const xs = plottedRows('en-fr').map((p) => Math.log10(p.flops));
    expect(round(Math.min(...xs), 2)).toBe(18.52);
    expect(round(Math.max(...xs), 2)).toBe(21.08);
  });
});

describe('表 2 照论文的写法', () => {
  it('BLEU 存的是论文印出来的字符串，GNMT + RL 集成的英德写作 26.30', () => {
    expect(lookupRow('gnmt-ensemble').bleu['en-de']).toBe('26.30');
    for (const row of TABLE2) {
      for (const text of Object.values(row.bleu)) {
        if (text !== undefined) expect(text).toMatch(/^\d+\.\d+$/);
      }
    }
  });

  it('BLEU 的差按两者里多的小数位数写：26.36 和 28.4 差 2.04，24.6 和 27.3 差 2.7', () => {
    expect(bleuGap(point('convs2s-ensemble', 'en-de'), point('big', 'en-de'))).toBe('低 2.04');
    expect(bleuGap(point('gnmt', 'en-de'), point('base', 'en-de'))).toBe('低 2.7');
    expect(bleuGap(point('convs2s-ensemble', 'en-fr'), point('base', 'en-fr'))).toBe('高 3.19');
  });
});

describe('读数（正文和图里引用的数）', () => {
  it('默认选中的 ConvS2S 集成：训练成本是 base 的 23 倍、big 的 3.3 倍，BLEU 比两者都低', () => {
    expect(
      describeChoice('en-de', point('convs2s-ensemble', 'en-de')).replaceAll('\u00a0', ' '),
    ).toBe(
      'ConvS2S 集成：BLEU 26.36，训练成本 7.7 × 10¹⁹ 次浮点运算。训练成本是 Transformer base 的 23 倍、big 的 3.3 倍；BLEU 比 base 低 0.94，比 big 低 2.04。',
    );
  });

  it('和 big 一样多时写“和 big 一样多”：英德的 GNMT + RL 也是 2.3 × 10¹⁹', () => {
    expect(
      costComparison(flops('gnmt', 'en-de'), flops('base', 'en-de'), flops('big', 'en-de')),
    ).toBe('训练成本是 Transformer base 的 7.0 倍，和 big 一样多');
    expect(costComparison(3.3e18, 3.3e18, 2.3e19)).toBe(
      '训练成本和 Transformer base 一样多，是 big 的 0.14 倍',
    );
  });

  it('英法选 MoE：训练成本是 big 的 5.2 倍', () => {
    expect(describeChoice('en-fr', point('moe', 'en-fr'))).toContain('big 的 5.2 倍');
  });

  it('每个能选的模型，读数都通顺：没有“的 一样多”，BLEU 照论文写', () => {
    for (const pair of ['en-de', 'en-fr'] as const) {
      for (const p of plottedRows(pair).filter((r) => !r.row.transformer)) {
        const text = describeChoice(pair, p);
        expect(text).not.toContain('的 一样多');
        expect(text).toContain(`BLEU ${p.bleuText}，`);
      }
    }
  });
});
