import { useState } from 'react';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { formatNumber, formatPercent } from '../../../../design-system/viz/format';
import { MatrixGrid } from '../../../../design-system/viz/MatrixGrid';
import { ValueBars } from '../../../../design-system/viz/ValueBars';
import { DIMENSIONS, WORDS, W_Q, X } from '../../shared/toy-sentence/toy-sentence';
import { scoreTable, type ScoreMode } from './functions/qkv-scores';
import './QkvScoresExplorer.css';

const MODE_OPTIONS = [
  { key: 'x', label: '直接用词向量 x 打分' },
  { key: 'qk', label: '用查询 q 和键 k 打分' },
];
const WORD_OPTIONS = WORDS.map((w, i) => ({ key: String(i), label: w }));
const DIMENSION_LABELS = [...DIMENSIONS];
const WORD_LABELS = [...WORDS];
const TABLES = { x: scoreTable('x'), qk: scoreTable('qk') };

// 正文用“吃”和“苹果”这一对说明对称性，图里固定显示这一对
const EAT = WORDS.indexOf('吃');
const APPLE = WORDS.indexOf('苹果');

const vectorText = (v: readonly number[] | undefined) =>
  `(${(v ?? []).map((n) => formatNumber(n, n % 1 === 0 ? 0 : 2)).join(', ')})`;
const isMode = (key: string): key is ScoreMode => key === 'x' || key === 'qk';

/** 切换两种打分方式，选一个提问的词，看它给每个词打多少分、分到多少权重。 */
export function QkvScoresExplorer() {
  const [mode, setMode] = useState<ScoreMode>('x');
  const [asker, setAsker] = useState(EAT);
  const table = TABLES[mode];
  const word = WORDS[asker] ?? '';
  const weights = table.weights[asker] ?? [];
  const scores = table.scores[asker] ?? [];

  const best = Math.max(...weights);
  const tied = best - Math.min(...weights) < 1e-9;
  const top = weights.indexOf(best);
  const focusLine = tied
    ? '四个分数都一样，softmax 只能把权重平均分给每个词。'
    : `权重最大的是“${WORDS[top] ?? ''}”${top === asker ? '（它自己）' : ''}，占 ${formatPercent(best)}。`;
  const askLine =
    mode === 'x' ? (
      <>
        “{word}”拿自己的 x = {vectorText(X[asker])} 和每个词的 x 做点积。
      </>
    ) : (
      <>
        “{word}”的查询 q = xW<sup>Q</sup> = {vectorText(table.queries[asker])}，和每个词的键 k
        做点积。
      </>
    );
  const forward = table.scores[EAT]?.[APPLE] ?? 0;
  const backward = table.scores[APPLE]?.[EAT] ?? 0;
  const symmetryLine =
    forward === backward
      ? `“吃”给“苹果”打 ${formatNumber(forward)} 分，“苹果”给“吃”也是 ${formatNumber(backward)} 分：打分是对称的。`
      : `“吃”给“苹果”打 ${formatNumber(forward)} 分，“苹果”给“吃”只打 ${formatNumber(backward)} 分：不再对称。`;

  return (
    <div className="lab-qk">
      <div className="lab-qk__controls">
        <div>
          <p className="lab-qk__step">打分方式</p>
          <ToggleGroup
            aria-label="打分方式"
            options={MODE_OPTIONS}
            value={mode}
            onChange={(key) => isMode(key) && setMode(key)}
          />
        </div>
        <div>
          <p className="lab-qk__step">提问的词</p>
          <ToggleGroup
            aria-label="提问的词"
            options={WORD_OPTIONS}
            value={String(asker)}
            onChange={(key) => setAsker(Number(key))}
          />
        </div>
      </div>

      <div>
        <p className="lab-qk__step">
          ① 每个词的向量
          {mode === 'qk' && (
            <>
              ：Q = XW<sup>Q</sup>，K = XW<sup>K</sup> = X
            </>
          )}
        </p>
        <div className="lab-qk__matrices">
          {mode === 'x' ? (
            <MatrixGrid
              name="X"
              subtitle="词向量"
              values={X}
              rowLabels={WORD_LABELS}
              colLabels={DIMENSION_LABELS}
              highlight={{ rows: [asker] }}
              digits={1}
            />
          ) : (
            <>
              <MatrixGrid
                name="W"
                sup="Q"
                role="q"
                subtitle="手工设定"
                values={W_Q}
                rowLabels={DIMENSION_LABELS}
                colLabels={DIMENSION_LABELS}
                digits={0}
              />
              <MatrixGrid
                name="Q"
                role="q"
                subtitle="查询"
                values={table.queries}
                rowLabels={WORD_LABELS}
                colLabels={DIMENSION_LABELS}
                highlight={{ rows: [asker] }}
                digits={1}
              />
              <MatrixGrid
                name="K"
                role="k"
                subtitle="键"
                values={table.keys}
                rowLabels={WORD_LABELS}
                colLabels={DIMENSION_LABELS}
                digits={1}
              />
            </>
          )}
        </div>
      </div>

      <div className="lab-qk__result">
        <div>
          <p className="lab-qk__step">② 打分：第 i 行是第 i 个词给每个词打的分（点格子换一行）</p>
          <MatrixGrid
            name="S"
            subtitle={mode === 'x' ? 'S = X Xᵀ' : 'S = Q Kᵀ'}
            values={table.scores}
            rowLabels={WORD_LABELS}
            colLabels={WORD_LABELS}
            highlight={{ rows: [asker], cell: [EAT, APPLE] }}
            heat
            digits={2}
            onCellActivate={(row) => setAsker(row)}
          />
        </div>
        <div>
          <p className="lab-qk__step">③ “{word}”这一行做 softmax，得到权重</p>
          <ValueBars
            aria-label={`“${word}”分给每个词的权重`}
            bars={WORDS.map((w, i) => ({
              key: w,
              label: w,
              ratio: weights[i] ?? 0,
              valueText: formatPercent(weights[i] ?? 0),
            }))}
          />
          <p className="lab-qk__scores">分数：{scores.map((s) => formatNumber(s, 2)).join('，')}</p>
        </div>
      </div>

      <p className="lab-qk__readout" aria-live="polite">
        <span>
          {askLine}
          {focusLine}
        </span>
        <span className="lab-qk__symmetry">{symmetryLine}</span>
      </p>
    </div>
  );
}
