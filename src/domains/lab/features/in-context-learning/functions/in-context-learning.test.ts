import { describe, expect, it } from 'vitest';
import {
  accuracyAt,
  accuracyPoints,
  buildPrompt,
  describeSize,
  GPT3_SIZES,
  ICL_TASKS,
  iclTask,
  LISTED_DEMOS,
  SHOTS,
  sizeX,
  type Demo,
} from './in-context-learning';

const LARGEST = GPT3_SIZES.length - 1;
const at = (key: Parameters<typeof iclTask>[0], shots: 'zero' | 'one' | 'few', i = LARGEST) =>
  accuracyAt(iclTask(key), shots, i).value;

// 论文对“去掉符号”的说明：单词的每两个字母之间插进一个随机的标点或空格
const SEPARATORS = new Set([' ', '.', '!', '/', ',', '?', ';', ':', '-']);
function removeInsertions(scrambled: string): string | undefined {
  // 题面只有 ASCII 字符，按 UTF-16 单元拆就是按字符拆
  const chars = scrambled.split('');
  if (chars.length % 2 === 0) return undefined;
  const letters = chars.filter((_, i) => i % 2 === 0);
  const inserted = chars.filter((_, i) => i % 2 === 1);
  if (!letters.every((c) => /^[a-z]$/.test(c))) return undefined;
  if (!inserted.every((c) => SEPARATORS.has(c))) return undefined;
  return letters.join('');
}
const question = (demo: Demo) => (demo.lines[demo.lines.length - 1] ?? '').replace(/ =$/, '');

describe('表 H.1 的数（正文引用的）', () => {
  it('去掉符号：1750 亿参数的模型零样本 8.26%，单样本 45.4%，少样本 67.2%（表 3.10 同）', () => {
    expect([at('symbols', 'zero'), at('symbols', 'one'), at('symbols', 'few')]).toEqual([
      8.26, 45.4, 67.2,
    ]);
  });

  it('两位数加法：1750 亿参数的模型少样本 100%，130 亿的约一半', () => {
    expect(at('addition', 'few')).toBe(100);
    expect(at('addition', 'few', 6)).toBe(55.5);
  });

  it('倒拼的单词：任何大小、任何提示都不到 1%（论文：没有一个模型能把字母倒回来）', () => {
    for (const shots of SHOTS) {
      for (let i = 0; i < GPT3_SIZES.length; i += 1) {
        expect(at('reversed', shots, i)).toBeLessThan(1);
      }
    }
  });

  it('每个任务、每种提示都有八个模型的数，都在 0 到 100 之间', () => {
    for (const task of ICL_TASKS) {
      for (const shots of SHOTS) {
        expect(task.accuracy[shots]).toHaveLength(GPT3_SIZES.length);
        for (const text of task.accuracy[shots]) {
          expect(Number(text)).toBeGreaterThanOrEqual(0);
          expect(Number(text)).toBeLessThanOrEqual(100);
        }
      }
    }
  });
});

describe('提示里的题都答得对', () => {
  it('去掉符号：每个例子和要答的题，删掉插进去的字符就是答案', () => {
    const task = iclTask('symbols');
    for (const demo of [...task.demos, task.query]) {
      expect(removeInsertions(question(demo))).toBe(demo.answer);
    }
  });

  it('倒拼的单词：每个例子和要答的题，倒过来就是答案', () => {
    const task = iclTask('reversed');
    for (const demo of [...task.demos, task.query]) {
      expect(question(demo).split('').reverse().join('')).toBe(demo.answer);
    }
  });

  it('两位数加法：每个例子和要答的题，两个加数都在 0 到 99 之间，答案是它们的和', () => {
    const task = iclTask('addition');
    for (const demo of [...task.demos, task.query]) {
      const match = /^Q: What is (\d+) plus (\d+)\?$/.exec(demo.lines[0] ?? '');
      expect(match).not.toBeNull();
      const a = Number(match?.[1]);
      const b = Number(match?.[2]);
      expect(a).toBeLessThan(100);
      expect(b).toBeLessThan(100);
      expect(Number(demo.answer)).toBe(a + b);
      expect(demo.lines[1]).toBe('A:');
    }
  });

  it('两种单词任务的单词都是 5 到 14 个字母（论文取的长度）', () => {
    for (const key of ['symbols', 'reversed'] as const) {
      const task = iclTask(key);
      for (const demo of [...task.demos, task.query]) {
        expect(demo.answer.length).toBeGreaterThanOrEqual(5);
        expect(demo.answer.length).toBeLessThanOrEqual(14);
      }
    }
  });
});

describe('拼提示', () => {
  it('零样本没有例子，单样本一个，少样本 K 个，只列出前三个', () => {
    const task = iclTask('symbols');
    expect(buildPrompt(task, 'zero')).toMatchObject({ demoCount: 0, omitted: 0 });
    expect(buildPrompt(task, 'zero').listed).toEqual([]);
    expect(buildPrompt(task, 'one')).toMatchObject({ demoCount: 1, omitted: 0 });
    const few = buildPrompt(task, 'few');
    expect(few.demoCount).toBe(100);
    expect(few.listed).toHaveLength(LISTED_DEMOS);
    expect(few.listed.length + few.omitted).toBe(100);
  });

  it('三种提示要答的是同一道题', () => {
    for (const task of ICL_TASKS) {
      const queries = SHOTS.map((s) => buildPrompt(task, s).query);
      expect(new Set(queries).size).toBe(1);
    }
  });

  it('每个任务都备够了列出来的例子', () => {
    for (const task of ICL_TASKS) {
      expect(task.demos.length).toBeGreaterThanOrEqual(LISTED_DEMOS);
      expect(task.k).toBeGreaterThan(LISTED_DEMOS);
    }
  });
});

describe('画图和读数', () => {
  it('横轴是参数个数的对数，从小到大递增', () => {
    expect(sizeX(0)).toBeCloseTo(Math.log10(125e6), 12);
    expect(sizeX(LARGEST)).toBeCloseTo(Math.log10(175e9), 12);
    const xs = accuracyPoints(iclTask('symbols'), 'few').map((p) => p.x);
    expect(xs).toEqual([...xs].sort((a, b) => a - b));
  });

  it('读数：最大的模型去掉符号，多给例子高了 58.9 个百分点', () => {
    expect(describeSize(iclTask('symbols'), LARGEST)).toBe(
      '1750 亿个参数：零样本 8.26%，单样本 45.4%，少样本 67.2%。例子从 0 个加到 100 个，正确率高了 58.9 个百分点，参数一个没变。',
    );
  });

  it('读数：130 亿参数做加法，单样本比少样本还高', () => {
    expect(describeSize(iclTask('addition'), 6)).toContain('这里单样本比少样本还高。');
  });

  it('读数：三种都不到 1% 时，不报差了几个百分点', () => {
    const text = describeSize(iclTask('reversed'), LARGEST);
    expect(text).toContain('三种提示都不到 1%');
    expect(text).not.toContain('百分点');
  });

  it('超出范围的模型编号报错', () => {
    expect(() => describeSize(iclTask('symbols'), GPT3_SIZES.length)).toThrow();
    expect(() => sizeX(-1)).toThrow();
  });
});
