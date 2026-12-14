import { useStore } from '@nanostores/react';
import { useEffect } from 'react';
import { Button } from '../../../../design-system/controls/Button';
import { sectionProgressOf } from '../../shared/progress/functions/progress-rules';
import {
  setSectionCompleted,
  startProgressPersistence,
} from '../../shared/progress/orchestration/progress-flow';
import { $progress } from '../../shared/progress/store/progress.store';

export interface CompletionToggleProps {
  sectionId: string;
}

/** 节末的“读完了”开关。答对本节全部测验时会自动变为已完成。 */
export function CompletionToggle({ sectionId }: CompletionToggleProps) {
  const progress = useStore($progress);
  useEffect(() => startProgressPersistence(), []);
  const completed = sectionProgressOf(progress, sectionId).completed;

  return completed ? (
    <Button
      variant="quiet"
      onClick={() => setSectionCompleted(sectionId, false)}
      aria-pressed="true"
    >
      ✓ 本节已完成（点击取消）
    </Button>
  ) : (
    <Button onClick={() => setSectionCompleted(sectionId, true)} aria-pressed="false">
      标记本节为已读
    </Button>
  );
}
