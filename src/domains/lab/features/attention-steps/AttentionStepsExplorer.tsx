import { useState } from 'react';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { formatNumber, formatPercent, subscript } from '../../../../design-system/viz/format';
import { MatrixGrid } from '../../../../design-system/viz/MatrixGrid';
import { ValueBars } from '../../../../design-system/viz/ValueBars';
import { transpose } from '../../shared/math/linear-algebra';
import { softmax } from '../../shared/math/softmax';
import { DIMENSIONS, WORDS } from '../../shared/toy-sentence/toy-sentence';
import { TOY_STEPS } from './functions/attention-steps';
import './AttentionStepsExplorer.css';

type Step = 'score' | 'scale' | 'softmax' | 'mix';
const STEP_OPTIONS: readonly { key: Step; label: string }[] = [
  { key: 'score', label: '① 打分 QKᵀ' },
  { key: 'scale', label: '② 缩放 ÷√dₖ' },
  { key: 'softmax', label: '③ 按行 softmax' },
  { key: 'mix', label: '④ 乘以 V' },
];
const WORD_OPTIONS = WORDS.map((w, i) => ({ key: String(i), label: w }));
const WORD_LABELS = [...WORDS];
const DIMENSION_LABELS = [...DIMENSIONS];
const SQRT_DK = Math.sqrt(TOY_STEPS.dk);
const KEYS_T = transpose(TOY_STEPS.keys);

const list = (values: readonly number[] | undefined, digits: number) =>
  `(${(values ?? []).map((v) => formatNumber(v, digits)).join(', ')})`;
const isStep = (key: string): key is Step => STEP_OPTIONS.some((o) => o.key === key);

function Arrow() {
  return (
    <span className="lab-steps__arrow" aria-hidden="true">
      →
    </span>
  );
}

/** 一步一步看 softmax(QKᵀ / √dₖ) V：选一步、选一个词，看它那一行怎样变化。 */
export function AttentionStepsExplorer() {
  const [step, setStep] = useState<Step>('score');
  const [row, setRow] = useState(WORDS.indexOf('吃'));
  const word = WORDS[row] ?? '';
  const rows = { rows: [row] };
  const weights = TOY_STEPS.weights[row] ?? [];

  const readouts: Record<Step, string> = {
    score: `第 ${row + 1} 行是“${word}”的查询 q = ${list(TOY_STEPS.queries[row], 1)} 和每个词的键做点积，得到 ${list(TOY_STEPS.scores[row], 2)}。`,
    scale: `每个分数除以 √${TOY_STEPS.dk} ≈ ${formatNumber(SQRT_DK, 2)}：${list(TOY_STEPS.scores[row], 2)} → ${list(TOY_STEPS.scaled[row], 2)}。分数之间的差距按同一比例缩小。`,
    softmax: `“${word}”这一行变成权重 ${weights.map((w) => formatPercent(w)).join('、')}，加起来是 100%。如果不缩放，最大的权重会是 ${formatPercent(Math.max(...softmax(TOY_STEPS.scores[row] ?? [])))}。`,
    mix: `输出第 ${row + 1} 行 = ${weights.map((w, j) => `${formatNumber(w, 2)} × v${subscript(j + 1)}`).join(' + ')} = ${list(TOY_STEPS.output[row], 2)}，vⱼ 是 V 的第 j 行。`,
  };

  return (
    <div className="lab-steps">
      <div className="lab-steps__controls">
        <ToggleGroup
          aria-label="计算步骤"
          options={STEP_OPTIONS}
          value={step}
          onChange={(key) => isStep(key) && setStep(key)}
        />
        <ToggleGroup
          aria-label="看哪个词的那一行"
          options={WORD_OPTIONS}
          value={String(row)}
          onChange={(key) => setRow(Number(key))}
        />
      </div>

      <div className="lab-steps__matrices">
        {step === 'score' && (
          <>
            <MatrixGrid
              name="Q"
              role="q"
              subtitle="4 × 3"
              values={TOY_STEPS.queries}
              rowLabels={WORD_LABELS}
              colLabels={DIMENSION_LABELS}
              highlight={rows}
              digits={1}
            />
            <MatrixGrid
              name="Kᵀ"
              role="k"
              subtitle="3 × 4"
              values={KEYS_T}
              rowLabels={DIMENSION_LABELS}
              colLabels={WORD_LABELS}
              digits={1}
            />
            <Arrow />
            <MatrixGrid
              name="S"
              subtitle="QKᵀ，4 × 4"
              values={TOY_STEPS.scores}
              rowLabels={WORD_LABELS}
              colLabels={WORD_LABELS}
              highlight={rows}
              heat
              digits={2}
              onCellActivate={(r) => setRow(r)}
            />
          </>
        )}
        {step === 'scale' && (
          <>
            <MatrixGrid
              name="S"
              subtitle="QKᵀ"
              values={TOY_STEPS.scores}
              rowLabels={WORD_LABELS}
              colLabels={WORD_LABELS}
              highlight={rows}
              heat
              digits={2}
              onCellActivate={(r) => setRow(r)}
            />
            <Arrow />
            <MatrixGrid
              name={`S ÷ √${TOY_STEPS.dk}`}
              subtitle="缩放后"
              values={TOY_STEPS.scaled}
              rowLabels={WORD_LABELS}
              colLabels={WORD_LABELS}
              highlight={rows}
              heat
              digits={2}
              onCellActivate={(r) => setRow(r)}
            />
          </>
        )}
        {step === 'softmax' && (
          <>
            <MatrixGrid
              name="A"
              subtitle="每行之和为 1"
              values={TOY_STEPS.weights}
              rowLabels={WORD_LABELS}
              colLabels={WORD_LABELS}
              highlight={rows}
              heat
              digits={2}
              onCellActivate={(r) => setRow(r)}
            />
            <div className="lab-steps__bars">
              <p className="lab-steps__colhead">“{word}”这一行</p>
              <ValueBars
                aria-label={`“${word}”分给每个词的权重`}
                bars={WORDS.map((w, j) => ({
                  key: w,
                  label: w,
                  ratio: weights[j] ?? 0,
                  valueText: formatPercent(weights[j] ?? 0),
                }))}
              />
            </div>
          </>
        )}
        {step === 'mix' && (
          <>
            <MatrixGrid
              name="A"
              subtitle="权重"
              values={TOY_STEPS.weights}
              rowLabels={WORD_LABELS}
              colLabels={WORD_LABELS}
              highlight={rows}
              heat
              digits={2}
              onCellActivate={(r) => setRow(r)}
            />
            <MatrixGrid
              name="V"
              role="v"
              subtitle="4 × 3"
              values={TOY_STEPS.values}
              rowLabels={WORD_LABELS}
              colLabels={DIMENSION_LABELS}
              digits={1}
            />
            <Arrow />
            <MatrixGrid
              name="输出"
              subtitle="AV，4 × 3"
              values={TOY_STEPS.output}
              rowLabels={WORD_LABELS}
              colLabels={DIMENSION_LABELS}
              highlight={rows}
              digits={2}
            />
          </>
        )}
      </div>

      <p className="lab-steps__readout" aria-live="polite">
        {readouts[step]}
      </p>
    </div>
  );
}
