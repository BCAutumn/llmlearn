import { z } from 'astro/zod';
import { readStored, writeStored } from '../../../../../shared/browser/local-storage';
import { LEARNER_BACKGROUNDS } from '../../../definitions/tutor';
import { $learnerProfile, learnerProfileActions } from '../store/learner-profile.store';

const STORAGE_KEY = 'llmlearn:learner-profile:v1';
const profileSchema = z.object({ background: z.enum(LEARNER_BACKGROUNDS) });

let started = false;

/** 从本地存储恢复读者背景，之后每次修改都写回。多个组件调用也只初始化一次。 */
export function startProfilePersistence(): void {
  if (started) return;
  started = true;
  const stored = readStored(STORAGE_KEY, profileSchema);
  if (stored !== undefined) learnerProfileActions.replace(stored);
  $learnerProfile.listen((profile) => writeStored(STORAGE_KEY, profile));
}
