import { useStore } from '@nanostores/react';
import { useEffect, useRef, useState } from 'react';
import { ChoiceList } from '../../../../design-system/controls/ChoiceList';
import {
  recordSolvedQuiz,
  startProgressPersistence,
} from '../../shared/progress/orchestration/progress-flow';
import { sectionProgressOf } from '../../shared/progress/functions/progress-rules';
import { $progress } from '../../shared/progress/store/progress.store';
import {
  choiceStateOf,
  choose,
  INITIAL_QUIZ_STATE,
  showsHint,
  solvedState,
  type QuizState,
} from './functions/quiz-state';
import './QuizCard.css';

export interface QuizCardProps {
  /** 本节内唯一的 id，用于记录进度。改了 id 会让读者之前的作答记录失效。 */
  id: string;
  question: string;
  options: readonly string[];
  /** 正确选项的序号，从 0 开始。 */
  answer: number;
  /** 选错时的提示：引导思路，不直接给答案。 */
  hint: string;
  /** 答对后的解析：说明为什么对，最好再联系一下几何意义或后文。 */
  explanation: string;
}

/** 节内自测题。答对后记入本节进度。 */
export function QuizCard({ id, question, options, answer, hint, explanation }: QuizCardProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [sectionId, setSectionId] = useState<string | undefined>(undefined);
  const [state, setState] = useState<QuizState>(INITIAL_QUIZ_STATE);
  const progress = useStore($progress);

  useEffect(() => {
    startProgressPersistence();
    setSectionId(rootRef.current?.closest<HTMLElement>('[data-section-id]')?.dataset['sectionId']);
  }, []);

  // 之前答对过的题，重新打开页面时直接显示已答对
  const solvedBefore =
    sectionId !== undefined && sectionProgressOf(progress, sectionId).solved.includes(id);
  const shown = solvedBefore && !state.solved ? solvedState(answer) : state;

  const onChoose = (key: string) => {
    const next = choose(shown, Number(key), answer);
    setState(next);
    if (next.solved && sectionId !== undefined) recordSolvedQuiz(sectionId, id);
  };

  return (
    <div ref={rootRef} className="quiz" data-quiz-id={id}>
      <p className="quiz__question">
        <span className="quiz__tag">自测</span>
        {question}
      </p>
      <ChoiceList
        aria-label="选项"
        locked={shown.solved}
        onChoose={onChoose}
        items={options.map((label, index) => ({
          key: String(index),
          label,
          state: choiceStateOf(shown, index, answer),
        }))}
      />
      <p className="quiz__feedback" role="status">
        {shown.solved && (
          <>
            <b>答对了。</b>
            {explanation}
          </>
        )}
        {showsHint(shown, answer) && (
          <>
            <b>再想想：</b>
            {hint}
          </>
        )}
      </p>
    </div>
  );
}
