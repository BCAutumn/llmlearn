import { readStored, writeStored } from '../../../../../shared/browser/local-storage';
import { PROGRESS_STORAGE_KEY, progressStateSchema } from '../definitions/progress';
import { withCompletion, withSolvedQuiz } from '../functions/progress-rules';
import { $progress, progressActions } from '../store/progress.store';

let started = false;

/** 恢复本地进度并开始自动保存。页面上多个组件都会调用，只初始化一次。 */
export function startProgressPersistence(): void {
  if (started) return;
  started = true;
  const stored = readStored(PROGRESS_STORAGE_KEY, progressStateSchema);
  if (stored !== undefined) progressActions.replace(stored);
  $progress.listen((state) => writeStored(PROGRESS_STORAGE_KEY, state));
}

/**
 * 记录答对一道题。本节一共有哪些题，从页面上的测验元素读取：
 * 测验组件在服务端就渲染了 data-quiz-id，水合之前也能数清楚。
 */
export function recordSolvedQuiz(sectionId: string, quizId: string): void {
  const article = document.querySelector(`[data-section-id="${CSS.escape(sectionId)}"]`);
  const quizIds = Array.from(article?.querySelectorAll<HTMLElement>('[data-quiz-id]') ?? [])
    .map((el) => el.dataset['quizId'])
    .filter((id): id is string => id !== undefined);
  progressActions.replace(withSolvedQuiz($progress.get(), sectionId, quizId, quizIds));
}

export function setSectionCompleted(sectionId: string, completed: boolean): void {
  progressActions.replace(withCompletion($progress.get(), sectionId, completed));
}
