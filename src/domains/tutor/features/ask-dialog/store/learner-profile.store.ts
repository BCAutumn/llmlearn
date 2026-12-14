import { atom } from 'nanostores';
import type { LearnerBackground, LearnerProfile } from '../../../definitions/tutor';

/** 读者自报的背景，用来让 AI 的讲法贴近读者的工作。 */
export const $learnerProfile = atom<LearnerProfile>({ background: 'student' });

export const learnerProfileActions = {
  replace(profile: LearnerProfile): void {
    $learnerProfile.set(profile);
  },
  setBackground(background: LearnerBackground): void {
    $learnerProfile.set({ ...$learnerProfile.get(), background });
  },
};
