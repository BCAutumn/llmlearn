import { atom } from 'nanostores';
import type { ProgressState } from '../definitions/progress';

/** 只负责保存状态；规则在 functions/progress-rules，读写本地存储在 orchestration。 */
export const $progress = atom<ProgressState>({ sections: {} });

export const progressActions = {
  replace(state: ProgressState): void {
    $progress.set(state);
  },
};
