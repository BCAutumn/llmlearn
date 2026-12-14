import { useState } from 'react';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { formatNumber, subscript } from '../../../../design-system/viz/format';
import { MatrixGrid } from '../../../../design-system/viz/MatrixGrid';
import { feedForward, feedForwardSteps } from '../../shared/math/feed-forward';
import { DIMENSIONS, WORDS, X } from '../../shared/toy-sentence/toy-sentence';
import { FFN_PARAMS, HIDDEN_SIZE } from './definitions/params';
import { MERGED_BIAS, MERGED_WEIGHT, zeroedUnits } from './functions/feed-forward-demo';
import './FeedForwardExplorer.css';

type Mode = 'relu' | 'linear';
const MODE_OPTIONS: readonly { key: Mode; label: string }[] = [
  { key: 'relu', label: '保留 ReLU' },
  { key: 'linear', label: '去掉 ReLU' },
];
const isMode = (key: string): key is Mode => MODE_OPTIONS.some((o) => o.key === key);
const WORD_OPTIONS = WORDS.map((w, i) => ({ key: String(i), label: w }));
const HIDDEN_LABELS = Array.from({ length: HIDDEN_SIZE }, (_, j) => `h${subscript(j + 1)}`);

// 所有词、两种模式下出现过的最大绝对值：几个矩阵共用一个颜色刻度，同样的数同样的颜色
const HEAT_SCALE = Math.max(
  ...X.flatMap((x) =>
    [true, false].flatMap((useRelu) => {
      const s = feedForwardSteps(x, FFN_PARAMS, useRelu);
      return [...x, ...s.hidden, ...s.output].map((v) => Math.abs(v));
    }),
  ),
);

const vectorText = (v: readonly number[]) => `(${v.map((x) => formatNumber(x, 2)).join(', ')})`;

/** 一个词过前馈网络的三步，以及整句话“每行各算各的”。可以去掉 ReLU，看两层合并成一层。 */
export function FeedForwardExplorer() {
  const [wordIndex, setWordIndex] = useState(2);
  const [mode, setMode] = useState<Mode>('relu');
  const useRelu = mode === 'relu';
  const word = WORDS[wordIndex] ?? WORDS[0];
  const x = X[wordIndex] ?? X[0] ?? [];
  const steps = feedForwardSteps(x, FFN_PARAMS, useRelu);
  const outputs = feedForward(X, FFN_PARAMS, useRelu);
  const zeroed = zeroedUnits(steps.hidden);

  const readout = useRelu
    ? `“${word}”的 ${HIDDEN_SIZE} 个中间值里有 ${zeroed.length} 个是负数（${zeroed
        .map((j) => HIDDEN_LABELS[j])
        .join('、')}），被 ReLU 变成了 0，其余原样保留。关掉哪几个，取决于输入的是哪个词。`
    : `去掉 ReLU 后，W₁ 和 W₂ 可以先乘起来，合成下面这一个 3 × 3 矩阵：x 乘它，再加 ${vectorText(
        MERGED_BIAS,
      )}，得到的正是上面的 y。中间层再宽，整个网络也只相当于乘一个矩阵。`;

  return (
    <div className="lab-ffn">
      <div className="lab-ffn__controls">
        <div>
          <p className="lab-ffn__step">看哪个词</p>
          <ToggleGroup
            aria-label="看哪个词"
            options={WORD_OPTIONS}
            value={String(wordIndex)}
            onChange={(key) => setWordIndex(Number(key))}
          />
        </div>
        <div>
          <p className="lab-ffn__step">中间的 ReLU</p>
          <ToggleGroup
            aria-label="中间的 ReLU"
            options={MODE_OPTIONS}
            value={mode}
            onChange={(key) => isMode(key) && setMode(key)}
          />
        </div>
      </div>

      <div className="lab-ffn__body">
        <div className="lab-ffn__chain">
          <MatrixGrid
            name="x"
            subtitle={`“${word}”的向量 1 × 3`}
            values={[x]}
            colLabels={DIMENSIONS}
            digits={1}
            heat="diverging"
            heatScale={HEAT_SCALE}
          />
          <p className="lab-ffn__op">↓ 乘 W₁，加 b₁：3 维展开成 {HIDDEN_SIZE} 维</p>
          <MatrixGrid
            name="z"
            subtitle={`1 × ${HIDDEN_SIZE}`}
            values={[steps.hidden]}
            colLabels={HIDDEN_LABELS}
            digits={1}
            heat="diverging"
            heatScale={HEAT_SCALE}
          />
          <p className="lab-ffn__op">
            {useRelu ? '↓ ReLU：负数变成 0，正数不变' : '↓ 跳过 ReLU，原样往下传'}
          </p>
          <MatrixGrid
            name="h"
            subtitle={`1 × ${HIDDEN_SIZE}`}
            values={[steps.activated]}
            colLabels={HIDDEN_LABELS}
            digits={1}
            heat="diverging"
            heatScale={HEAT_SCALE}
            highlight={useRelu ? { cols: zeroed } : undefined}
          />
          <p className="lab-ffn__op">↓ 乘 W₂，加 b₂：压回 3 维</p>
          <MatrixGrid
            name="y"
            subtitle="输出 1 × 3"
            values={[steps.output]}
            colLabels={DIMENSIONS}
            digits={2}
            heat="diverging"
            heatScale={HEAT_SCALE}
          />
        </div>

        <div className="lab-ffn__sentence">
          <p className="lab-ffn__step">整句话：每个词用同一组参数，各算各的</p>
          <div className="lab-ffn__pair">
            <MatrixGrid
              name="X"
              subtitle="4 × 3"
              values={X}
              rowLabels={WORDS}
              digits={1}
              heat="diverging"
              heatScale={HEAT_SCALE}
              highlight={{ rows: [wordIndex] }}
              onCellActivate={(row) => setWordIndex(row)}
            />
            <span className="lab-ffn__arrow" aria-hidden="true">
              →
            </span>
            <MatrixGrid
              name="FFN(X)"
              subtitle="4 × 3"
              values={outputs}
              rowLabels={WORDS}
              digits={2}
              heat="diverging"
              heatScale={HEAT_SCALE}
              highlight={{ rows: [wordIndex] }}
            />
          </div>
          {!useRelu && (
            <MatrixGrid
              name="W₁W₂"
              subtitle="合成的 3 × 3 矩阵"
              values={MERGED_WEIGHT}
              digits={2}
              heat="diverging"
            />
          )}
        </div>
      </div>

      <p className="lab-ffn__readout" aria-live="polite">
        {readout}
      </p>
    </div>
  );
}
