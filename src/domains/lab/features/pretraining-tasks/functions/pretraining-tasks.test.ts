import { describe, expect, it } from 'vitest';
import { T5_CORRUPTED, T5_SENTENCE } from '../../../shared/t5-sentence/t5-sentence';
import {
  maskedWordTask,
  nextWordTask,
  normalizeHidden,
  sentinel,
  spanTask,
  spansOf,
  taskView,
  wordQuestions,
  type Piece,
} from './pretraining-tasks';

const N = T5_SENTENCE.length;
const text = (pieces: readonly (Piece | null)[]) => pieces.map((p) => p?.text ?? '—').join(' ');

describe('GPT：每个位置预测下一个词', () => {
  const view = nextWordTask(T5_SENTENCE);

  it('输入是整句右移一位，开头补 <s>；11 个词出 11 道题', () => {
    expect(text(view.input)).toBe('<s> Thank you for inviting me to your party last week');
    expect(text(view.answers)).toBe(T5_SENTENCE.join(' '));
    expect(view.questions.length).toBe(N);
  });

  it('第 5 题：读到 inviting，要答 me，只看得见 <s> Thank you for inviting', () => {
    const q = view.questions[4];
    expect(view.input[q?.at ?? -1]?.text).toBe('inviting');
    expect(q?.answer.text).toBe('me');
    expect(q?.seesInput.map((k) => view.input[k]?.text).join(' ')).toBe(
      '<s> Thank you for inviting',
    );
  });

  it('因果掩码挡住了后面的词，没有一道题看得见自己的答案', () => {
    expect(view.questions.every((q) => q.leakedAt === null)).toBe(true);
  });
});

describe('BERT：遮住一些词，只预测被遮住的词', () => {
  const view = maskedWordTask(T5_SENTENCE, T5_CORRUPTED);

  it('遮住 for、inviting、last：输入里换成 [MASK]，只出 3 道题，占 11 个词的 27.3%', () => {
    expect(text(view.input)).toBe('Thank you [MASK] [MASK] me to your party [MASK] week .');
    expect(view.questions.map((q) => q.answer.text)).toEqual(['for', 'inviting', 'last']);
    expect(Math.round((view.questions.length / N) * 1000) / 10).toBe(27.3);
  });

  it('每道题都看得见整句，但答案已经被换掉了，看不到', () => {
    view.questions.forEach((q) => {
      expect(q.seesInput.length).toBe(N);
      expect(q.leakedAt).toBeNull();
    });
  });

  it('一个词都不遮，就出不了题', () => {
    expect(maskedWordTask(T5_SENTENCE, []).questions.length).toBe(0);
  });
});

describe('如果 BERT 也预测下一个词', () => {
  const view = taskView('bert', T5_SENTENCE, T5_CORRUPTED, true);

  it('题目和 GPT 一样，但没有因果掩码，每道题都看得见整行', () => {
    expect(text(view.input)).toBe(text(nextWordTask(T5_SENTENCE).input));
    expect(view.questions.every((q) => q.seesInput.length === N)).toBe(true);
  });

  it('前 10 道题的答案就在输入里，紧挨在右边一格；只有最后一题的句号不在输入里', () => {
    const leaks = view.questions.map((q) => q.leakedAt);
    expect(leaks.slice(0, N - 1)).toEqual(Array.from({ length: N - 1 }, (_, k) => k + 1));
    expect(leaks[N - 1]).toBeNull();
    // 第 5 题要答 me，me 就在第 6 格
    expect(view.input[leaks[4] ?? -1]?.text).toBe('me');
  });
});

describe('T5：连续被遮住的词合成一段，换成一个记号', () => {
  const view = spanTask(T5_SENTENCE, T5_CORRUPTED);

  it('和论文图 2、表 3 一致：for inviting 连在一起，只用一个 <X>', () => {
    expect(text(view.input)).toBe('Thank you <X> me to your party <Y> week .');
    expect(text(view.answers)).toBe('<X> for inviting <Y> last <Z>');
  });

  it('解码器写 6 个词元，就是 6 道题：3 道答原句的词，3 道答记号；编码器读 10 个词元', () => {
    expect(view.questions.length).toBe(6);
    expect(wordQuestions(view)).toBe(3);
    expect(view.input.length).toBe(10);
  });

  it('和论文表 3 “Random spans”一行一致：遮住两段，每段三个词', () => {
    const other = spanTask(T5_SENTENCE, [2, 3, 4, 6, 7, 8]);
    expect(text(other.input)).toBe('Thank you <X> to <Y> week .');
    expect(text(other.answers)).toBe('<X> for inviting me <Y> your party last <Z>');
  });

  it('写第 3 个词元 inviting 时，看得见编码器的整行和已经写出的 <X> for', () => {
    const q = view.questions[2];
    expect(q?.answer.text).toBe('inviting');
    expect(q?.seesInput.length).toBe(view.input.length);
    expect(q?.seesWritten.map((t) => view.answers[t]?.text).join(' ')).toBe('<X> for');
    expect(view.questions.every((question) => question.leakedAt === null)).toBe(true);
  });

  it('3.1 节自测题：遮住 me、to、week，解码器写 <X> me to <Y> week <Z>', () => {
    const quiz = spanTask(T5_SENTENCE, [4, 5, 9]);
    expect(text(quiz.answers)).toBe('<X> me to <Y> week <Z>');
    expect(text(quiz.input)).toBe('Thank you for inviting <X> your party last <Y> .');
  });

  it('一个词都不遮：编码器读整句，解码器只写一个收尾的记号', () => {
    const none = spanTask(T5_SENTENCE, []);
    expect(none.input.length).toBe(N);
    expect(text(none.answers)).toBe('<X>');
  });

  it('全部遮住：编码器只读到一个记号，解码器要把整句写出来', () => {
    const all = spanTask(
      T5_SENTENCE,
      T5_SENTENCE.map((_, i) => i),
    );
    expect(text(all.input)).toBe('<X>');
    expect(all.questions.length).toBe(N + 2);
  });

  it('词和记号交替遮住时，最多 6 段，记号用到第 7 个也不重复', () => {
    const alternate = spanTask(T5_SENTENCE, [0, 2, 4, 6, 8, 10]);
    const marks = alternate.answers.filter((p) => p?.source === null).map((p) => p?.text);
    expect(marks.length).toBe(7);
    expect(new Set(marks).size).toBe(7);
  });
});

describe('辅助规则', () => {
  it('记号依次是 <X>、<Y>、<Z>，再往后从 <A> 接着用', () => {
    expect([0, 1, 2, 3].map(sentinel)).toEqual(['<X>', '<Y>', '<Z>', '<A>']);
  });

  it('遮住的位置去重、排序，丢掉范围以外的', () => {
    expect(normalizeHidden(11, [8, 2, 3, 2, -1, 11, 1.5])).toEqual([2, 3, 8]);
  });

  it('连在一起的位置合成一段', () => {
    expect(spansOf([2, 3, 8])).toEqual([
      [2, 3],
      [8, 8],
    ]);
    expect(spansOf([])).toEqual([]);
  });
});
