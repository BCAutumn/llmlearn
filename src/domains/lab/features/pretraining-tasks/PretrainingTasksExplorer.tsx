import { useState } from 'react';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { formatPercent } from '../../../../design-system/viz/format';
import { T5_CORRUPTED, T5_SENTENCE } from '../../shared/t5-sentence/t5-sentence';
import {
  normalizeHidden,
  taskView,
  wordQuestions,
  type Family,
  type Question,
  type TaskView,
} from './functions/pretraining-tasks';
import './PretrainingTasksExplorer.css';

const N = T5_SENTENCE.length;

const FAMILY_OPTIONS: readonly { key: Family; label: string }[] = [
  { key: 'gpt', label: 'GPT：只用解码器' },
  { key: 'bert', label: 'BERT：只用编码器' },
  { key: 't5', label: 'T5：编码器加解码器' },
];
const BERT_OPTIONS = [
  { key: 'mask', label: '遮住一些词（BERT 的做法）' },
  { key: 'next', label: '改成预测下一个词' },
];

const isFamily = (key: string): key is Family => FAMILY_OPTIONS.some((o) => o.key === key);
const q = (text: string) => `“${text}”`;

/** 刚切到一种出题方式时默认看哪一道题：尽量挑一道答原句的词、位置居中的题。 */
function defaultQuestion(family: Family, bertNext: boolean, view: TaskView): number {
  if (family === 'gpt' || (family === 'bert' && bertNext)) {
    return Math.min(4, view.questions.length - 1);
  }
  const k = view.questions.findIndex((question) => question.answer.source !== null);
  return Math.max(k, 0);
}

function describe(
  family: Family,
  bertNext: boolean,
  view: TaskView,
  question: Question | undefined,
): { readout: string; summary: string } {
  const count = view.questions.length;
  const inputText = (k: number) => view.input[k]?.text ?? '';

  if (family === 'gpt') {
    if (question === undefined) return { readout: '', summary: '' };
    const seen = question.seesInput.map(inputText).join(' ');
    return {
      readout: `第 ${question.at + 1} 题：读到 ${q(inputText(question.at))}，要答 ${q(question.answer.text)}。因果掩码挡住了右边，它只看得见 ${seen}。`,
      summary: `这句话 ${N} 个词，每个位置都出一道题，一共 ${count} 道。`,
    };
  }

  if (family === 'bert' && bertNext) {
    const leaks = view.questions.filter((x) => x.leakedAt !== null).length;
    const summary = `${count} 道题里有 ${leaks} 道看得见自己的答案。模型只要学会“抄右边一格”就能拿高分，学不到语言。`;
    if (question === undefined) return { readout: '', summary };
    const readout =
      question.leakedAt === null
        ? `最后一题要答 ${q(question.answer.text)}，它不在输入里，这一题没有漏。可其余 ${leaks} 道题的答案都摆在输入里。`
        : `第 ${question.at + 1} 题：读到 ${q(inputText(question.at))}，要答 ${q(question.answer.text)}。可编码器不加掩码，整行都看得见，${q(question.answer.text)} 就在右边一格（粗框），照抄就能答对。`;
    return { readout, summary };
  }

  if (family === 'bert') {
    if (question === undefined) {
      return {
        readout: '一个词都没遮，这句话出不了题。点上面原句里的词，把它遮住。',
        summary: `遮了 0 个词，0 道题。`,
      };
    }
    return {
      readout: `这一格的 ${q(question.answer.text)} 换成了 [MASK]。答这道题时整句都看得见，可答案已经被换掉了，只能靠两边的上下文猜。`,
      summary: `遮了 ${count} 个词，就出 ${count} 道题，占 ${N} 个词的 ${formatPercent(count / N)}。BERT 论文遮的是 15%。`,
    };
  }

  const words = wordQuestions(view);
  const summary = `编码器读 ${view.input.length} 个词元。解码器写 ${count} 个，就是 ${count} 道题：${words} 道答原句的词，${count - words} 道答记号。`;
  if (question === undefined) return { readout: '', summary };
  const answer = question.answer.text;
  let readout: string;
  if (question.answer.source !== null) {
    const written = question.seesWritten.map((t) => view.answers[t]?.text ?? '').join(' ');
    readout = `解码器要写 ${q(answer)}。它看得见编码器读的整行（通过交叉注意力），和自己已经写出的 ${written}。`;
  } else if (count === 1) {
    readout = `一个词都没遮，解码器只写一个记号 ${q(answer)} 就结束了。`;
  } else if (question.at === count - 1) {
    readout = `最后写一个记号 ${q(answer)} 收尾，表示被遮住的都补完了。`;
  } else {
    readout = `解码器先写记号 ${q(answer)}，表示接下来补的是编码器那一行里 ${answer} 的位置。`;
  }
  return { readout, summary };
}

/** 同一句没有标注的话，三个家族各自怎样出题：点原句里的词把它遮住，点一道题看它答题时看得见什么。 */
export function PretrainingTasksExplorer() {
  const [family, setFamily] = useState<Family>('gpt');
  const [hidden, setHidden] = useState<readonly number[]>(T5_CORRUPTED);
  const [bertNext, setBertNext] = useState(false);
  const [choice, setChoice] = useState<number | null>(null);

  const view = taskView(family, T5_SENTENCE, hidden, bertNext);
  const picked = choice ?? defaultQuestion(family, bertNext, view);
  const selectedIndex = Math.min(picked, view.questions.length - 1);
  const selected = view.questions[selectedIndex];
  const { readout, summary } = describe(family, bertNext, view, selected);
  const canHide = family === 't5' || (family === 'bert' && !bertNext);

  const toggleHidden = (i: number) => {
    setHidden((h) => (h.includes(i) ? h.filter((x) => x !== i) : normalizeHidden(N, [...h, i])));
    setChoice(null);
  };

  return (
    <div className="lab-tasks">
      <div className="lab-tasks__controls">
        <ToggleGroup
          aria-label="看哪一个家族怎样出题"
          options={FAMILY_OPTIONS}
          value={family}
          onChange={(key) => {
            if (!isFamily(key)) return;
            setFamily(key);
            setChoice(null);
          }}
        />
        {family === 'bert' && (
          <ToggleGroup
            aria-label="BERT 怎样出题"
            options={BERT_OPTIONS}
            value={bertNext ? 'next' : 'mask'}
            onChange={(key) => {
              setBertNext(key === 'next');
              setChoice(null);
            }}
          />
        )}
      </div>

      <div className="lab-tasks__block">
        <p className="lab-tasks__label">
          {canHide ? '原句：点一个词把它遮住，再点一次放回' : '原句：这种出题方式不遮词'}
        </p>
        <ol className="lab-tasks__row">
          {T5_SENTENCE.map((w, i) => (
            <li key={i}>
              {canHide ? (
                <button
                  type="button"
                  className="lab-tasks__word"
                  aria-pressed={hidden.includes(i)}
                  aria-label={`${hidden.includes(i) ? '放回' : '遮住'}第 ${i + 1} 个词 ${w}`}
                  onClick={() => toggleHidden(i)}
                >
                  {w}
                </button>
              ) : (
                <span className="lab-tasks__word">{w}</span>
              )}
            </li>
          ))}
        </ol>
      </div>

      {view.aligned ? (
        <div className="lab-tasks__block">
          <p className="lab-tasks__label">
            每一格：上面是这个位置的输入，下面是它要答的词；点一格，看答题时看得见什么
          </p>
          <ol className="lab-tasks__row">
            {view.input.map((piece, k) => {
              const index = view.questions.findIndex((x) => x.at === k);
              const answer = view.answers[k] ?? null;
              const seen = selected?.seesInput.includes(k) ?? true;
              const state = selected?.leakedAt === k ? 'leak' : seen ? 'seen' : 'unseen';
              const body = (
                <>
                  <span
                    className="lab-tasks__piece"
                    data-state={state}
                    data-special={piece.source === null || undefined}
                  >
                    {piece.text}
                  </span>
                  <span className="lab-tasks__down" aria-hidden="true">
                    ↓
                  </span>
                  <span className="lab-tasks__answer" data-empty={answer === null || undefined}>
                    {answer?.text ?? '—'}
                  </span>
                </>
              );
              return (
                <li key={k}>
                  {index >= 0 ? (
                    <button
                      type="button"
                      className="lab-tasks__col"
                      aria-pressed={index === selectedIndex}
                      aria-label={`第 ${k + 1} 格：输入 ${piece.text}，要答 ${answer?.text ?? ''}`}
                      onClick={() => setChoice(index)}
                    >
                      {body}
                    </button>
                  ) : (
                    <span className="lab-tasks__col">{body}</span>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
      ) : (
        <>
          <div className="lab-tasks__block">
            <p className="lab-tasks__label">编码器读</p>
            <ol className="lab-tasks__row">
              {view.input.map((piece, k) => (
                <li key={k}>
                  <span
                    className="lab-tasks__piece"
                    data-state="seen"
                    data-special={piece.source === null || undefined}
                  >
                    {piece.text}
                  </span>
                </li>
              ))}
            </ol>
          </div>
          <div className="lab-tasks__block">
            <p className="lab-tasks__label">解码器写：点一个词元，看写它时看得见什么</p>
            <ol className="lab-tasks__row">
              {view.answers.map((piece, t) => {
                const state =
                  t === selectedIndex ? 'current' : t < selectedIndex ? 'seen' : 'unseen';
                return (
                  <li key={t}>
                    <button
                      type="button"
                      className="lab-tasks__piece lab-tasks__target"
                      data-state={state}
                      data-special={piece?.source === null || undefined}
                      aria-pressed={t === selectedIndex}
                      aria-label={`解码器写的第 ${t + 1} 个词元：${piece?.text ?? ''}`}
                      onClick={() => setChoice(t)}
                    >
                      {piece?.text}
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>
        </>
      )}

      <p className="lab-tasks__legend">
        <span className="lab-tasks__legend-item">
          <span className="lab-tasks__key" data-state="seen" aria-hidden="true" />
          答这道题时看得见
        </span>
        <span className="lab-tasks__legend-item">
          <span className="lab-tasks__key" data-state="unseen" aria-hidden="true" />
          看不见
        </span>
        {family === 'bert' && bertNext && (
          <span className="lab-tasks__legend-item">
            <span className="lab-tasks__key" data-state="leak" aria-hidden="true" />
            看得见的答案
          </span>
        )}
      </p>

      <div className="lab-tasks__readout" aria-live="polite">
        <p className="lab-tasks__now">{readout}</p>
        <p className="lab-tasks__summary">{summary}</p>
      </div>
    </div>
  );
}
