import { useState } from 'react';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { formatNumber } from '../../../../design-system/viz/format';
import { ValueBars } from '../../../../design-system/viz/ValueBars';
import { WordPlane } from '../../shared/word-plane/WordPlane';
import { AMBIGUOUS_WORD, WORD_CLUSTERS } from '../../shared/word-plane/word-positions';
import { MIX_CONTEXTS } from './definitions/contexts';
import { mixedPosition, positionOf } from './functions/context-mix';
import './ContextMixExplorer.css';

const FOCUS = AMBIGUOUS_WORD.word;
const CLUSTER_WORDS = new Set(WORD_CLUSTERS.flatMap((c) => c.words.map((w) => w.word)));
const CONTEXT_OPTIONS = MIX_CONTEXTS.map((c) => ({ key: c.key, label: c.label }));

/** 选一种上下文，看“苹果”按权重混进句中其他词之后，在平面上被推到哪里。 */
export function ContextMixExplorer() {
  const [key, setKey] = useState('eat');
  const context = MIX_CONTEXTS.find((c) => c.key === key) ?? MIX_CONTEXTS[0];
  if (context === undefined) return null;

  const mixed = mixedPosition(context);
  const others = context.terms.filter((t) => t.word !== FOCUS);
  const moved = others.length > 0;
  const formula = context.terms.map((t) => `${formatNumber(t.weight, 2)} × x${t.word}`).join(' + ');
  const landed =
    context.expectedCluster === undefined
      ? `“${FOCUS}”留在原处，仍然夹在两团中间。`
      : `“${FOCUS}”被推进了“${context.expectedCluster}”一团。`;

  return (
    <div className="lab-mix">
      <ToggleGroup
        aria-label="选择上下文"
        options={CONTEXT_OPTIONS}
        value={context.key}
        onChange={setKey}
      />

      <div className="lab-mix__body">
        <WordPlane
          clusters={WORD_CLUSTERS}
          aria-label={`示意图：在“${context.label}”里，${landed}`}
          overlay={(toSvg) => {
            const from = toSvg(AMBIGUOUS_WORD);
            const to = toSvg(mixed);
            return (
              <>
                {others.map((t) => {
                  const p = toSvg(positionOf(t.word));
                  return (
                    <line
                      key={`pull-${t.word}`}
                      className="lab-mix__pull"
                      x1={to.x}
                      y1={to.y}
                      x2={p.x}
                      y2={p.y}
                      // 线越粗，这个词混进来的比例越大
                      strokeWidth={1 + t.weight * 8}
                    />
                  );
                })}
                {others
                  .filter((t) => !CLUSTER_WORDS.has(t.word))
                  .map((t) => {
                    const p = toSvg(positionOf(t.word));
                    return (
                      <g key={`word-${t.word}`}>
                        <circle className="lab-mix__context-dot" cx={p.x} cy={p.y} r={4} />
                        <text className="lab-mix__context-word" x={p.x + 7} y={p.y + 5}>
                          {t.word}
                        </text>
                      </g>
                    );
                  })}
                {moved && <circle className="lab-wp__ghost" cx={from.x} cy={from.y} r={6} />}
                {/* 用 transform 定位整组：切换例句时圆点和文字能一起滑过去 */}
                <g
                  className="lab-mix__focus"
                  style={{ transform: `translate(${to.x}px, ${to.y}px)` }}
                >
                  <circle className="lab-wp__focus" cx={0} cy={0} r={6} />
                  <text className="lab-wp__focus-word lab-mix__focus-word" x={11} y={5}>
                    {FOCUS}
                  </text>
                </g>
              </>
            );
          }}
        />

        <div className="lab-mix__side">
          <p className="lab-mix__colhead">句中每个词混进来的比例</p>
          <ValueBars
            aria-label="句中每个词混进来的比例"
            bars={context.terms.map((t) => ({
              key: t.word,
              label: t.word,
              ratio: t.weight,
              valueText: formatNumber(t.weight, 2),
            }))}
          />
        </div>
      </div>

      <p className="lab-mix__readout" aria-live="polite">
        <span className="lab-mix__formula">
          新的 x{FOCUS} = {formula}
        </span>
        <span>{landed}</span>
      </p>
    </div>
  );
}
