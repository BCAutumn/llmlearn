import { describe, expect, it } from 'vitest';
import {
  allCells,
  BAR_FULL_SCORE,
  BENCHMARKS,
  best,
  cell,
  cellName,
  describeComparison,
  RANDOM_BASELINE,
  ranked,
  STAGES,
} from './zero-shot-study';

describe('论文的三条结论都能从表里读出来', () => {
  it('发现 1：只做预训练时，只用解码器、预测下一个词在两套评测上都最好', () => {
    for (const b of BENCHMARKS) {
      expect(best('pretrained', b.key)).toMatchObject({ architecture: 'causal', objective: 'lm' });
    }
  });

  it('发现 2：再做多任务微调后，编码器加解码器、猜遮住的片段在两套评测上都最好', () => {
    for (const b of BENCHMARKS) {
      expect(best('multitask', b.key)).toMatchObject({
        architecture: 'encoder-decoder',
        objective: 'mlm',
      });
    }
  });

  it('只做预训练时，前缀语言模型离只用解码器不到 1 分，编码器加解码器落后得多（§4.1）', () => {
    const score = (a: 'causal' | 'non-causal' | 'encoder-decoder') =>
      Number(cell('pretrained', 'eai', a, 'lm').text);
    expect(score('causal') - score('non-causal')).toBeLessThan(1);
    expect(score('causal') - score('encoder-decoder')).toBeGreaterThan(4);
  });

  it('只做预训练时，T0-Eval 上几种都和随机猜差不多（§4.1）', () => {
    for (const c of ranked('pretrained', 't0')) {
      expect(Number(c.text) - Number(RANDOM_BASELINE.t0)).toBeLessThan(1);
    }
  });

  it('多任务微调后，EAI-Eval 上前缀语言模型、猜遮住的片段紧随第一；T0-Eval 上第一领先一大截', () => {
    const [first, second] = ranked('multitask', 'eai');
    expect(second).toMatchObject({ architecture: 'non-causal', objective: 'mlm' });
    expect(Number(first?.text) - Number(second?.text)).toBeCloseTo(0.3, 10);
    const [t0First, t0Second] = ranked('multitask', 't0');
    expect(Number(t0First?.text) - Number(t0Second?.text)).toBeCloseTo(5.4, 10);
  });
});

describe('格子和条', () => {
  it('只做预训练时，猜遮住片段的三格没有分数；多任务微调后六格都有', () => {
    expect(allCells('pretrained', 'eai').filter((c) => c.text === undefined)).toHaveLength(3);
    expect(
      allCells('pretrained', 'eai').every((c) => c.objective === 'lm' || c.text === undefined),
    ).toBe(true);
    expect(allCells('multitask', 't0').every((c) => c.text !== undefined)).toBe(true);
  });

  it('条从随机猜画起：分数越高条越长，都在 0 到 1 之间，最高分也不满格', () => {
    for (const s of STAGES) {
      for (const b of BENCHMARKS) {
        const cells = ranked(s.key, b.key);
        const bars = cells.map((c) => c.bar);
        expect(bars).toEqual([...bars].sort((x, y) => y - x));
        for (const c of cells) {
          expect(c.bar).toBeGreaterThanOrEqual(0);
          expect(c.bar).toBeLessThan(1);
          expect(Number(c.text)).toBeLessThan(BAR_FULL_SCORE);
        }
      }
    }
    expect(cell('pretrained', 'eai', 'causal', 'mlm').bar).toBe(0);
  });
});

describe('读数', () => {
  it('只做预训练、EAI-Eval', () => {
    expect(describeComparison('pretrained', 'eai')).toBe(
      '只做预训练：只用解码器、预测下一个词最好，44.2 分；第二是前缀语言模型、预测下一个词，43.5 分。随机猜是 32.9 分。只猜遮住片段练出来的模型不适合直接拿来提示，论文这一步没有测。',
    );
  });

  it('只做预训练、T0-Eval：说明分不出高下', () => {
    expect(describeComparison('pretrained', 't0')).toContain('这一步这套评测分不出高下');
  });

  it('再做多任务微调、T0-Eval', () => {
    expect(describeComparison('multitask', 't0')).toBe(
      '再做多任务微调：编码器加解码器、猜遮住的片段最好，60.6 分；第二是前缀语言模型、猜遮住的片段，55.2 分。随机猜是 41.7 分。',
    );
  });

  it('格子的名字是“结构、出题方式”', () => {
    expect(cellName(cell('multitask', 'eai', 'causal', 'lm'))).toBe('只用解码器、预测下一个词');
  });
});
