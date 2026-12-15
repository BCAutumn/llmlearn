import { useState } from 'react';
import { Button } from '../../../../design-system/controls/Button';
import { formatNumber, formatPercent } from '../../../../design-system/viz/format';
import type { Point } from '../../../../design-system/viz/geometry';
import { ValueBars } from '../../../../design-system/viz/ValueBars';
import { VectorPlane } from '../../../../design-system/viz/VectorPlane';
import { INITIAL_H, nextWordScores, topWords, VOCABULARY } from './functions/output-layer';
import './OutputLayerExplorer.css';

const TOP_K = 5;
// 靠右边缘的词把字写在点的左边，免得被平面的边界切掉；“手机”写在点的下方，让开“电脑”的字
const LABEL_LEFT = new Set(['电脑', '芯片']);
const LABEL_BELOW = new Set(['手机']);
const signed = (v: number) => (v < 0 ? `(${formatNumber(v, 2)})` : formatNumber(v, 2));

/** 拖动解码器最后一行的输出 h，看它和每个词的点积、softmax 之后的概率。 */
export function OutputLayerExplorer() {
  const [h, setH] = useState<Point>(INITIAL_H);
  const all = nextWordScores(h);
  const top = topWords(h, TOP_K);
  const best = top[0];
  const bestWord = VOCABULARY.find((w) => w.word === best?.word);

  return (
    <div className="lab-out">
      <div className="lab-out__body">
        <VectorPlane
          range={4}
          step={0.25}
          vectors={[{ id: 'h', point: h, role: 'ink', label: 'h', draggable: true }]}
          onMove={(_, point) => setH(point)}
          aria-label="解码器输出 h 和词表里 10 个词的向量；圆点越大，这个词的概率越高"
          underlay={(toSvg) =>
            VOCABULARY.map((w, i) => {
              const p = toSvg(w);
              const probability = all[i]?.probability ?? 0;
              return (
                <g key={w.word}>
                  {/* 圆的面积和概率成正比，最小留一个点，免得概率很小的词看不见 */}
                  <circle
                    className="lab-out__dot"
                    cx={p.x}
                    cy={p.y}
                    r={3 + 14 * Math.sqrt(probability)}
                  />
                  <text
                    className="lab-out__word"
                    data-best={w.word === best?.word}
                    x={LABEL_LEFT.has(w.word) ? p.x - 8 : p.x + 8}
                    y={LABEL_BELOW.has(w.word) ? p.y + 18 : p.y - 8}
                    textAnchor={LABEL_LEFT.has(w.word) ? 'end' : 'start'}
                  >
                    {w.word}
                  </text>
                </g>
              );
            })
          }
        />

        <div className="lab-out__side">
          <p className="lab-out__colhead">下一个词的概率，前 {TOP_K} 个</p>
          <ValueBars
            aria-label="概率最高的几个词"
            bars={top.map((w) => ({
              key: w.word,
              label: w.word,
              ratio: w.probability,
              valueText: formatPercent(w.probability),
            }))}
          />
          {best !== undefined && bestWord !== undefined && (
            <p className="lab-out__readout" aria-live="polite">
              h = ({formatNumber(h.x, 2)}, {formatNumber(h.y, 2)})。分数最高的是“{best.word}”：h · e
              = {signed(h.x)} × {signed(bestWord.x)} + {signed(h.y)} × {signed(bestWord.y)} ={' '}
              {formatNumber(best.score, 2)}，softmax 之后概率 {formatPercent(best.probability)}。
            </p>
          )}
          <Button variant="quiet" onClick={() => setH(INITIAL_H)}>
            复位
          </Button>
        </div>
      </div>
    </div>
  );
}
