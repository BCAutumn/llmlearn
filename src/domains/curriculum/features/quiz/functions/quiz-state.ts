import type { ChoiceState } from '../../../../../design-system/controls/ChoiceList';

/**
 * 测验的作答状态。规则：可以一直试，答错的选项划掉并给提示；答对后锁定并显示解析。
 * 不计分、不限次数：自测的目的是让读者发现自己哪里没懂，而不是考试。
 */
export interface QuizState {
  readonly tried: readonly number[];
  readonly solved: boolean;
}

export const INITIAL_QUIZ_STATE: QuizState = { tried: [], solved: false };

export function choose(state: QuizState, choice: number, answer: number): QuizState {
  if (state.solved || state.tried.includes(choice)) return state;
  return { tried: [...state.tried, choice], solved: choice === answer };
}

export function solvedState(answer: number): QuizState {
  return { tried: [answer], solved: true };
}

export function choiceStateOf(state: QuizState, index: number, answer: number): ChoiceState {
  if (!state.tried.includes(index)) return 'idle';
  return index === answer ? 'correct' : 'incorrect';
}

/** 最近一次选错时才显示提示；答对后改为显示解析。 */
export function showsHint(state: QuizState, answer: number): boolean {
  const last = state.tried.at(-1);
  return !state.solved && last !== undefined && last !== answer;
}
