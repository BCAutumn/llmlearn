import { useStore } from '@nanostores/react';
import { useEffect, useId, useRef, useState } from 'react';
import { Button } from '../../../../design-system/controls/Button';
import {
  ASK_TUTOR_EVENT,
  LEARNER_BACKGROUND_LABELS,
  LEARNER_BACKGROUNDS,
  type AskTutorDetail,
  type LearnerBackground,
  type TutorTopic,
} from '../../definitions/tutor';
import { buildTutorPrompt } from './functions/build-prompt';
import { copyPrompt } from './orchestration/copy-prompt';
import { startProfilePersistence } from './orchestration/persist-profile';
import { $learnerProfile, learnerProfileActions } from './store/learner-profile.store';
import './AskDialog.css';

export interface AskDialogProps {
  bookTitle: string;
}

type CopyStatus = 'idle' | 'copied' | 'failed';

function isBackground(value: string): value is LearnerBackground {
  return LEARNER_BACKGROUNDS.some((background) => background === value);
}

function topicLabel(topic: TutorTopic): string {
  return topic.kind === 'concept' ? `概念：${topic.name}` : `第 ${topic.number} 节：${topic.title}`;
}

/**
 * “问 AI”对话框：把读者的问题、读者背景和教材原文拼成一段提示词，复制后粘贴到任何 AI 里。
 * 不在页面里直接调用 AI 接口：不需要读者交出密钥，也不绑定任何一家厂商。
 */
export function AskDialog({ bookTitle }: AskDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [topic, setTopic] = useState<TutorTopic | undefined>(undefined);
  const [question, setQuestion] = useState('');
  const [status, setStatus] = useState<CopyStatus>('idle');
  const profile = useStore($learnerProfile);
  const questionId = useId();
  const backgroundId = useId();

  useEffect(() => {
    startProfilePersistence();
    const onAsk = (event: CustomEvent<AskTutorDetail>) => {
      setTopic(event.detail.topic);
      setQuestion('');
      setStatus('idle');
      dialogRef.current?.showModal();
    };
    document.addEventListener(ASK_TUTOR_EVENT, onAsk);
    return () => document.removeEventListener(ASK_TUTOR_EVENT, onAsk);
  }, []);

  const prompt =
    topic === undefined ? '' : buildTutorPrompt({ bookTitle, topic, question, profile });

  const onCopy = async () => {
    setStatus((await copyPrompt(prompt)) ? 'copied' : 'failed');
  };

  return (
    <dialog ref={dialogRef} className="ask-dialog" aria-labelledby={`${questionId}-title`}>
      {topic !== undefined && (
        <form
          method="dialog"
          className="ask-dialog__inner"
          onSubmit={(event) => event.preventDefault()}
        >
          <header>
            <h2 id={`${questionId}-title`} className="ask-dialog__title">
              问 AI
            </h2>
            <p className="ask-dialog__topic">{topicLabel(topic)}</p>
          </header>
          <label className="ask-dialog__field" htmlFor={questionId}>
            <span>哪里没看懂？可以把那段话粘贴进来。留空则请 AI 换个方式讲一遍。</span>
            <textarea
              id={questionId}
              value={question}
              onChange={(event) => setQuestion(event.currentTarget.value)}
            />
          </label>
          <label className="ask-dialog__field" htmlFor={backgroundId}>
            <span>你的背景（让 AI 用贴近你工作的例子）</span>
            <select
              id={backgroundId}
              value={profile.background}
              onChange={(event) => {
                const value = event.currentTarget.value;
                if (isBackground(value)) learnerProfileActions.setBackground(value);
              }}
            >
              {LEARNER_BACKGROUNDS.map((key) => (
                <option key={key} value={key}>
                  {LEARNER_BACKGROUND_LABELS[key]}
                </option>
              ))}
            </select>
          </label>
          <details>
            <summary>查看将要复制的提示词</summary>
            <pre data-testid="tutor-prompt">{prompt}</pre>
          </details>
          <div className="ask-dialog__actions">
            <Button variant="primary" onClick={() => void onCopy()}>
              复制提示词
            </Button>
            <Button variant="quiet" onClick={() => dialogRef.current?.close()}>
              关闭
            </Button>
            <p className="ask-dialog__status" role="status">
              {status === 'copied' && '已复制。粘贴到任意 AI 对话里即可。'}
              {status === 'failed' && '浏览器没有允许写入剪贴板，请展开上面的提示词手动复制。'}
            </p>
          </div>
          <p className="ask-dialog__hint">
            用 Claude Code、Codex
            这类编程助手学习效果更好：在本书的代码仓库目录里打开它，直接提问。仓库里的 AGENTS.md
            会告诉它去哪里读教材原文和概念卡，它还能现场为你做一个可视化。
          </p>
        </form>
      )}
    </dialog>
  );
}
