import { useState } from 'react';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { formatPercent, subscript } from '../../../../design-system/viz/format';
import { MatrixGrid } from '../../../../design-system/viz/MatrixGrid';
import { ValueBars } from '../../../../design-system/viz/ValueBars';
import { DIMENSIONS, WORDS } from '../../shared/toy-sentence/toy-sentence';
import {
  mergedHead,
  toyHeadRows,
  toyMergedRow,
  TOY_HEADS,
  type HeadRow,
} from './functions/multi-head';
import './MultiHeadExplorer.css';

type Mode = 'split' | 'merged';
const MODE_OPTIONS: readonly { key: Mode; label: string }[] = [
  { key: 'split', label: '两个头各算各的' },
  { key: 'merged', label: '拼成一个大头' },
];
const isMode = (key: string): key is Mode => MODE_OPTIONS.some((o) => o.key === key);
const WORD_OPTIONS = WORDS.map((w, i) => ({ key: String(i), label: w }));
const DIMENSION_LABELS = [...DIMENSIONS];
const HEAD_NAMES = ['动词找宾语', '动词找主语'];
// 拼接后的 6 维：下标标明来自哪个头。列标签兼作 React key，必须互不相同
const JOINED_LABELS = TOY_HEADS.flatMap((_, h) => DIMENSIONS.map((d) => `${d}${subscript(h + 1)}`));
const MERGED = mergedHead(TOY_HEADS);

const isTied = (weights: readonly number[]) => Math.max(...weights) - Math.min(...weights) < 1e-9;

/** 一句话说清一组权重给了谁。 */
function focusText(weights: readonly number[]): string {
  if (isTied(weights)) return '把权重平均分给了每个词';
  const best = Math.max(...weights);
  return `把 ${formatPercent(best)} 的权重给了“${WORDS[weights.indexOf(best)] ?? ''}”`;
}

function mergedText(weights: readonly number[]): string {
  if (isTied(weights)) return '大头只做一次 softmax，把权重平均分给了每个词。';
  const best = Math.max(...weights);
  const tops = WORDS.filter((_, j) => best - (weights[j] ?? 0) < 1e-9);
  return `大头只做一次 softmax，“${tops.join('”和“')}”${tops.length > 1 ? '各' : ''}分到 ${formatPercent(best)}。只有一组权重，输出只能是这几个词的同一种混合，谁是谁已经分不开了。`;
}

function WeightBars({ row, label }: { row: HeadRow; label: string }) {
  return (
    <ValueBars
      aria-label={label}
      rowHeight={28}
      bars={WORDS.map((w, j) => ({
        key: w,
        label: w,
        ratio: row.weights[j] ?? 0,
        valueText: formatPercent(row.weights[j] ?? 0),
      }))}
    />
  );
}

/**
 * 同样的参数，分成两个头和拼成一个大头有什么不同：
 * 两个头各做一次 softmax，能同时盯住两个词；大头只有一组权重，只能取个平均。
 */
export function MultiHeadExplorer() {
  const [mode, setMode] = useState<Mode>('split');
  const [asker, setAsker] = useState(WORDS.indexOf('吃'));
  const word = WORDS[asker] ?? '';
  const heads = toyHeadRows(asker);
  const merged = toyMergedRow(asker);
  const joined = heads.flatMap((h) => [...h.output]);

  const readout =
    mode === 'split'
      ? `“${word}”在头 1 里${focusText(heads[0]?.weights ?? [])}，在头 2 里${focusText(heads[1]?.weights ?? [])}。两个头的输出拼在一起，两份信息各占三维，互不干扰。`
      : mergedText(merged.weights);

  return (
    <div className="lab-mh">
      <div className="lab-mh__controls">
        <div>
          <p className="lab-mh__step">怎么用这些参数</p>
          <ToggleGroup
            aria-label="怎么用这些参数"
            options={MODE_OPTIONS}
            value={mode}
            onChange={(key) => isMode(key) && setMode(key)}
          />
        </div>
        <div>
          <p className="lab-mh__step">提问的词</p>
          <ToggleGroup
            aria-label="提问的词"
            options={WORD_OPTIONS}
            value={String(asker)}
            onChange={(key) => setAsker(Number(key))}
          />
        </div>
      </div>

      {mode === 'split' ? (
        <>
          <div className="lab-mh__heads">
            {TOY_HEADS.map((head, h) => {
              const row = heads[h];
              if (row === undefined) return null;
              return (
                <section key={h} className="lab-mh__head" aria-label={`头 ${h + 1}`}>
                  <p className="lab-mh__title">
                    头 {h + 1}：{HEAD_NAMES[h]}
                  </p>
                  <MatrixGrid
                    name={`W${subscript(h + 1)}`}
                    sup="Q"
                    role="q"
                    subtitle="3 × 3"
                    values={head.wq}
                    rowLabels={DIMENSION_LABELS}
                    colLabels={DIMENSION_LABELS}
                  />
                  <p className="lab-mh__step">“{word}”的权重（÷√3 后 softmax）</p>
                  <WeightBars row={row} label={`头 ${h + 1} 里“${word}”分给每个词的权重`} />
                  <MatrixGrid
                    name={`输出${subscript(h + 1)}`}
                    subtitle="1 × 3"
                    values={[row.output]}
                    colLabels={DIMENSION_LABELS}
                    heat
                    digits={2}
                  />
                </section>
              );
            })}
          </div>
          <div>
            <p className="lab-mh__step">
              拼接两个头的输出（之后再乘 W<sup>O</sup> 变回 3 维）
            </p>
            <MatrixGrid
              name="Concat"
              subtitle="1 × 6"
              values={[joined]}
              colLabels={JOINED_LABELS}
              heat
              digits={2}
            />
          </div>
        </>
      ) : (
        <div className="lab-mh__merged">
          <MatrixGrid
            name="W"
            sup="Q"
            role="q"
            subtitle="两个头的矩阵左右拼接，3 × 6"
            values={MERGED.wq}
            rowLabels={DIMENSION_LABELS}
            colLabels={JOINED_LABELS}
          />
          <div className="lab-mh__merged-row">
            <div className="lab-mh__bars">
              <p className="lab-mh__step">“{word}”的权重（÷√6 后 softmax）</p>
              <WeightBars row={merged} label={`大头里“${word}”分给每个词的权重`} />
            </div>
            <MatrixGrid
              name="输出"
              subtitle="1 × 6"
              values={[merged.output]}
              colLabels={JOINED_LABELS}
              heat
              digits={2}
            />
          </div>
        </div>
      )}

      <p className="lab-mh__readout" aria-live="polite">
        {readout}
      </p>
    </div>
  );
}
