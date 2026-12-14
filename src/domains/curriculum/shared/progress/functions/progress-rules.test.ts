import { describe, expect, it } from 'vitest';
import type { ProgressState } from '../definitions/progress';
import { sectionProgressOf, withCompletion, withSolvedQuiz } from './progress-rules';

const empty: ProgressState = { sections: {} };
const SECTION = '02-attention/math-warmup';
const QUIZZES = ['q1', 'q2'];

describe('学习进度规则', () => {
  it('只答对部分测验时，本节不算完成', () => {
    const state = withSolvedQuiz(empty, SECTION, 'q1', QUIZZES);
    expect(sectionProgressOf(state, SECTION)).toEqual({ solved: ['q1'], completed: false });
  });

  it('本节测验全部答对后自动完成', () => {
    const state = withSolvedQuiz(
      withSolvedQuiz(empty, SECTION, 'q1', QUIZZES),
      SECTION,
      'q2',
      QUIZZES,
    );
    expect(sectionProgressOf(state, SECTION).completed).toBe(true);
  });

  it('同一道题重复答对不会重复记录', () => {
    const state = withSolvedQuiz(
      withSolvedQuiz(empty, SECTION, 'q1', QUIZZES),
      SECTION,
      'q1',
      QUIZZES,
    );
    expect(sectionProgressOf(state, SECTION).solved).toEqual(['q1']);
  });

  it('取消“已完成”时保留已答对的题', () => {
    const solved = withSolvedQuiz(
      withSolvedQuiz(empty, SECTION, 'q1', QUIZZES),
      SECTION,
      'q2',
      QUIZZES,
    );
    const state = withCompletion(solved, SECTION, false);
    expect(sectionProgressOf(state, SECTION)).toEqual({ solved: ['q1', 'q2'], completed: false });
  });

  it('没有测验的小节只能手动标记完成', () => {
    expect(sectionProgressOf(withSolvedQuiz(empty, 'x/y', 'q', []), 'x/y').completed).toBe(false);
    expect(sectionProgressOf(withCompletion(empty, 'x/y', true), 'x/y').completed).toBe(true);
  });
});
