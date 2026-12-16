import { describe, expect, it } from 'vitest';
import {
  bestPrevious,
  GPU_TFLOPS,
  lookupRow,
  plottedRows,
  TABLE2,
  trainingFlops,
} from './translation-results';

const round = (value: number, digits: number) => Number(value.toFixed(digits));
const flops = (key: string, pair: 'en-de' | 'en-fr') => {
  const value = lookupRow(key).flops[pair];
  if (value === undefined) throw new Error(`${key} 没有 ${pair} 的训练成本`);
  return value;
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
        const a = lookupRow(single);
        const b = lookupRow(ensemble);
        const bleuA = a.bleu[pair];
        const bleuB = b.bleu[pair];
        const costA = a.flops[pair];
        const costB = b.flops[pair];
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
    const ensembles = TABLE2.filter((r) => r.ensemble && (r.bleu['en-fr'] ?? 0) > 41.0);
    expect(ensembles.map((r) => r.key)).toEqual(['gnmt-ensemble', 'convs2s-ensemble']);
  });

  it('英德：big 28.4 比此前最好的 26.36（ConvS2S 集成）高 2.04，base 27.3 也更高', () => {
    const best = bestPrevious('en-de');
    expect(best.row.key).toBe('convs2s-ensemble');
    expect(round(28.4 - best.bleu, 2)).toBe(2.04);
    expect(lookupRow('base').bleu['en-de']).toBeGreaterThan(best.bleu);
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
      .map((r) => r.bleu['en-fr'])
      .filter((b) => b !== undefined);
    expect(Math.max(...singles)).toBe(40.56);
    const others = TABLE2.filter((r) => !r.transformer)
      .map((r) => r.bleu['en-fr'])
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
