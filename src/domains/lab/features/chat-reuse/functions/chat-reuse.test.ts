import { describe, expect, it } from 'vitest';
import { attentionSteps, causalMask } from '../../../shared/math/scaled-attention';
import { W_K, W_Q, W_V } from '../../../shared/toy-sentence/toy-sentence';
import { X_TARGET } from '../../../shared/toy-translation/toy-translation';
import {
  chatTotals,
  describeChat,
  formatShare,
  MAX_TURNS,
  totalCost,
  turnBlocks,
  turnCost,
  type Alignment,
  type Turn,
} from './chat-reuse';

describe('前提：接上新的话，前面位置的结果变不变', () => {
  // 拿 2.8 节的五个词当一段对话：先有前三个，再接上后两个
  const before = X_TARGET.slice(0, 3);
  const outputs = (masked: boolean) => ({
    short: attentionSteps(before, W_Q, W_K, W_V, masked ? causalMask(3) : undefined).output,
    long: attentionSteps(X_TARGET, W_Q, W_K, W_V, masked ? causalMask(5) : undefined).output,
  });
  const same = (a: readonly number[] | undefined, b: readonly number[] | undefined) =>
    a !== undefined &&
    b !== undefined &&
    a.length === b.length &&
    a.every((v, i) => Math.abs(v - (b[i] ?? Number.NaN)) < 1e-12);

  it('带因果掩码：前三个位置的输出一点不变，可以直接取用', () => {
    const { short, long } = outputs(true);
    for (let i = 0; i < 3; i += 1) expect(same(short[i], long[i])).toBe(true);
  });

  it('不带掩码（像编码器）：前三个位置的输出全变了，只能重算', () => {
    const { short, long } = outputs(false);
    for (let i = 0; i < 3; i += 1) expect(same(short[i], long[i])).toBe(false);
  });
});

describe('计算量', () => {
  const turns = (n: number, turn: Turn): Turn[] => Array.from({ length: n }, () => turn);

  it('只用解码器每一轮算的一样多：问和答各过 24 层', () => {
    const t = turns(5, { user: 1, model: 1 });
    for (let i = 0; i < 5; i += 1) expect(turnCost('decoder-only', 'params', t, i)).toBe(48);
  });

  it('参数一样多时，编码器加解码器第 t 轮算 24t：编码器重读 2t − 1 段，解码器写 1 段，各 12 层', () => {
    const t = turns(5, { user: 1, model: 1 });
    for (let i = 0; i < 5; i += 1) {
      expect(turnCost('encoder-decoder', 'params', t, i)).toBe(24 * (i + 1));
    }
  });

  it('聊 n 轮的总量：只用解码器是 n 份，编码器加解码器是 n(n+1)/4 份或 n(n+1)/2 份', () => {
    for (let n = 1; n <= MAX_TURNS; n += 1) {
      const p = chatTotals('params', n);
      expect(p.decoderOnly).toBe(n);
      expect(p.encoderDecoder).toBeCloseTo((n * (n + 1)) / 4, 12);
      expect(p.ratio).toBeCloseTo((n + 1) / 4, 12);
      const c = chatTotals('compute', n);
      expect(c.encoderDecoder).toBeCloseTo((n * (n + 1)) / 2, 12);
      expect(c.ratio).toBeCloseTo((n + 1) / 2, 12);
    }
  });

  it('参数一样多时，前两轮编码器加解码器更省，第 3 轮打平，之后更费；单轮计算量一样多时，第 1 轮就打平', () => {
    expect(chatTotals('params', 2).ratio).toBeLessThan(1);
    expect(chatTotals('params', 3).ratio).toBeCloseTo(1, 12);
    expect(chatTotals('params', 4).ratio).toBeGreaterThan(1);
    expect(chatTotals('compute', 1).ratio).toBeCloseTo(1, 12);
    expect(chatTotals('compute', 2).ratio).toBeGreaterThan(1);
  });

  it('只要每轮一样长，倍数和问、答各多长无关', () => {
    const alignments: Alignment[] = ['params', 'compute'];
    for (const a of alignments) {
      for (const turn of [
        { user: 30, model: 200 },
        { user: 500, model: 20 },
      ]) {
        const t = turns(6, turn);
        const ratio = totalCost('encoder-decoder', a, t, 6) / totalCost('decoder-only', a, t, 6);
        expect(ratio).toBeCloseTo(chatTotals(a, 6).ratio, 12);
      }
    }
  });

  it('轮数超出范围时报错', () => {
    expect(() => chatTotals('params', 0)).toThrow();
    expect(() => chatTotals('params', MAX_TURNS + 1)).toThrow();
    expect(() => turnBlocks('decoder-only', 0)).toThrow();
  });
});

describe('每段话的状态', () => {
  it('第 t 轮有 2t 段话，问答交替；最后一轮的两段是新算的', () => {
    const blocks = turnBlocks('encoder-decoder', 4);
    expect(blocks).toHaveLength(8);
    expect(blocks.map((b) => b.speaker)).toEqual([
      'user',
      'model',
      'user',
      'model',
      'user',
      'model',
      'user',
      'model',
    ]);
    expect(blocks.slice(6).every((b) => b.state === 'new' && b.turn === 4)).toBe(true);
  });

  it('之前的话：只用解码器直接取用，编码器加解码器重算', () => {
    expect(
      turnBlocks('decoder-only', 4)
        .slice(0, 6)
        .every((b) => b.state === 'reused'),
    ).toBe(true);
    expect(
      turnBlocks('encoder-decoder', 4)
        .slice(0, 6)
        .every((b) => b.state === 'recomputed'),
    ).toBe(true);
  });
});

describe('读数', () => {
  it('份数和倍数去掉末尾的 0', () => {
    expect(formatShare(18)).toBe('18');
    expect(formatShare(0.5)).toBe('0.5');
    expect(formatShare(2.25)).toBe('2.25');
    expect(formatShare(10)).toBe('10');
  });

  it('聊到第 8 轮、参数一样多', () => {
    expect(describeChat('params', 8)).toBe(
      '聊到第 8 轮，只用解码器一共算了 8 份，编码器加解码器算了 18 份，是它的 2.25 倍。再聊下去，差距还会拉大：编码器每一轮都要把整段历史重读一遍。',
    );
  });

  it('第 1 轮、参数一样多：编码器加解码器更省；单轮计算量一样多：打平', () => {
    expect(describeChat('params', 1)).toContain('这时编码器加解码器还更省');
    expect(describeChat('compute', 1)).toBe(
      '聊到第 1 轮，只用解码器一共算了 1 份，编码器加解码器也算了 1 份，两边正好一样多。从下一轮起，编码器加解码器就算得更多了。',
    );
  });

  it('打平的两处，下一轮编码器加解码器确实算得更多', () => {
    expect(describeChat('params', 3)).toContain('两边正好一样多');
    expect(chatTotals('params', 4).ratio).toBeGreaterThan(1);
    expect(chatTotals('compute', 2).ratio).toBeGreaterThan(1);
    // 其余轮次都不打平，读数里不会出现“1 倍”
    for (const alignment of ['params', 'compute'] as const) {
      for (let n = 1; n <= MAX_TURNS; n += 1)
        expect(describeChat(alignment, n)).not.toContain('是它的 1 倍');
    }
  });
});
