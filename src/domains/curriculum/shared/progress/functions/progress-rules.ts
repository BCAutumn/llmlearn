import {
  EMPTY_SECTION_PROGRESS,
  type ProgressState,
  type SectionProgress,
} from '../definitions/progress';

/**
 * 进度规则：
 * - 有测验的小节，全部测验答对即视为完成；
 * - 没有测验的小节，由读者在节末手动标记完成；
 * - 读者可以随时取消“已完成”，但已答对的题不会被清掉。
 */

export function sectionProgressOf(state: ProgressState, sectionId: string): SectionProgress {
  return state.sections[sectionId] ?? EMPTY_SECTION_PROGRESS;
}

export function withSolvedQuiz(
  state: ProgressState,
  sectionId: string,
  quizId: string,
  quizIdsInSection: readonly string[],
): ProgressState {
  const current = sectionProgressOf(state, sectionId);
  const solved = current.solved.includes(quizId) ? current.solved : [...current.solved, quizId];
  const allSolved =
    quizIdsInSection.length > 0 && quizIdsInSection.every((id) => solved.includes(id));
  return {
    sections: {
      ...state.sections,
      [sectionId]: { solved, completed: current.completed || allSolved },
    },
  };
}

export function withCompletion(
  state: ProgressState,
  sectionId: string,
  completed: boolean,
): ProgressState {
  const current = sectionProgressOf(state, sectionId);
  return { sections: { ...state.sections, [sectionId]: { ...current, completed } } };
}

export function completedCount(state: ProgressState, sectionIds: readonly string[]): number {
  return sectionIds.filter((id) => sectionProgressOf(state, id).completed).length;
}
