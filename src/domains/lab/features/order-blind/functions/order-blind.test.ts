import { describe, expect, it } from 'vitest';
import { BASE_ORDER, OTHER_ORDERS, WORDS } from '../definitions/sentences';
import { outputDistance, runSentence } from './order-blind';

// 2.6 节正文“注意力分不清先后”的说法由这里验证
describe('不加位置编码：注意力分不清词序', () => {
  it('五种换序的句子里，每个词的输出都和“狗咬人”里一模一样', () => {
    for (const order of OTHER_ORDERS) {
      for (const word of WORDS)
        expect(outputDistance(word, BASE_ORDER, order, false)).toBeLessThan(1e-12);
    }
  });

  it('输出只是跟着词换了行', () => {
    const a = runSentence(BASE_ORDER, false).outputs;
    const b = runSentence(['人', '咬', '狗'], false).outputs;
    expect(b[0]?.[0]).toBeCloseTo(a[2]?.[0] ?? NaN, 12);
    expect(b[2]?.[3]).toBeCloseTo(a[0]?.[3] ?? NaN, 12);
  });
});

describe('加上位置编码：词序不同，输出就不同', () => {
  it('五种换序里，每个词的输出都和“狗咬人”里明显不同', () => {
    for (const order of OTHER_ORDERS) {
      for (const word of WORDS)
        expect(outputDistance(word, BASE_ORDER, order, true)).toBeGreaterThan(0.3);
    }
  });

  it('“咬”在两句里都在位置 1，输入相同，输出却不同：别的词挪了位置', () => {
    const order = ['人', '咬', '狗'] as const;
    expect(runSentence(order, true).inputs[1]).toEqual(runSentence(BASE_ORDER, true).inputs[1]);
    expect(outputDistance('咬', BASE_ORDER, order, true)).toBeGreaterThan(1);
  });
});
