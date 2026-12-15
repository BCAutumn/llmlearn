import { useState } from 'react';
import { Button } from '../../../../design-system/controls/Button';
import { Slider } from '../../../../design-system/controls/Slider';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { formatNumber, formatPercent } from '../../../../design-system/viz/format';
import { LinePlot } from '../../../../design-system/viz/LinePlot';
import { sampleFunction } from '../../../../design-system/viz/plot-scale';
import { ValueBars } from '../../../../design-system/viz/ValueBars';
import { negativeLogLikelihood } from '../../shared/math/cross-entropy';
import { INITIAL_PROBABILITIES, summarizeLoss } from './functions/loss-curve';
import './LossCurveExplorer.css';

// 纵轴只画到 5：p = 1% 时损失约 4.6，再往左曲线冲上去，画不画都一样
const Y_MAX = 5;
const CURVE = sampleFunction((p) => negativeLogLikelihood(p), 0, 1, 400);
// 右边数值条的满格：损失 2 约对应 p = 13.5%，再小的 p 条就顶满了，读数照常显示
const BAR_FULL = 2;

/** 调一调模型给正确答案的概率，看每个位置的损失、整句的平均损失和困惑度怎样跟着变。 */
export function LossCurveExplorer() {
  const [probabilities, setProbabilities] = useState<readonly number[]>(INITIAL_PROBABILITIES);
  const [selected, setSelected] = useState(2);
  const summary = summarizeLoss(probabilities);
  const current = summary.positions[selected];
  const p = current?.probability ?? 1;
  const loss = current?.loss ?? 0;
  const answer = current?.answer ?? '';

  const setProbability = (value: number) =>
    setProbabilities((ps) => ps.map((old, i) => (i === selected ? value : old)));

  return (
    <div className="lab-loss">
      <div className="lab-loss__controls">
        <ToggleGroup
          aria-label="看哪个位置"
          options={summary.positions.map((pos, i) => ({
            key: String(i),
            label: `${pos.input} → ${pos.answer}`,
            accessibleName: `第 ${i + 1} 个位置：输入 ${pos.input}，答案 ${pos.answer}`,
          }))}
          value={String(selected)}
          onChange={(key) => setSelected(Number(key))}
        />
        <Slider
          label={`给“${answer}”的概率`}
          labelWidth="9em"
          min={0.01}
          max={1}
          step={0.01}
          value={p}
          valueText={`p = ${formatPercent(p, 0)}`}
          onChange={setProbability}
        />
      </div>

      <div className="lab-loss__body">
        <div className="lab-loss__panel">
          <LinePlot
            aria-label={`损失 −ln p 随概率 p 变化的曲线。当前位置 p = ${formatPercent(p, 0)}，损失 ${formatNumber(loss, 2)}`}
            x={{ domain: [0, 1], ticks: [0, 0.25, 0.5, 0.75, 1], label: '给正确答案的概率 p' }}
            y={{ domain: [0, Y_MAX], ticks: [0, 1, 2, 3, 4, 5], label: '损失 −ln p' }}
            series={[{ key: 'curve', points: CURVE }]}
            markers={summary.positions.map((pos, i) => ({
              key: String(i),
              point: { x: pos.probability, y: pos.loss },
              emphasis: i === selected ? 'strong' : 'muted',
              label: i === selected ? `${pos.answer} ${formatNumber(pos.loss, 2)}` : undefined,
              placement: pos.probability > 0.8 ? 'above-left' : 'above-right',
              guides: i === selected,
            }))}
          />
        </div>
        <div className="lab-loss__panel">
          <p className="lab-loss__colhead">每个位置的损失</p>
          <ValueBars
            aria-label="每个位置的损失"
            rowHeight={32}
            bars={summary.positions.map((pos, i) => ({
              key: String(i),
              label: `${i === selected ? '▸ ' : ''}${pos.answer}`,
              ratio: pos.loss / BAR_FULL,
              valueText: formatNumber(pos.loss, 2),
            }))}
          />
          <p className="lab-loss__total">
            平均 <b>{formatNumber(summary.mean, 2)}</b>　困惑度{' '}
            <b>{formatNumber(summary.perplexity, 2)}</b>
          </p>
          <Button variant="quiet" onClick={() => setProbabilities(INITIAL_PROBABILITIES)}>
            恢复示意数值
          </Button>
        </div>
      </div>

      <p className="lab-loss__readout" aria-live="polite">
        输入“{current?.input}”，答案是“{answer}”。模型给它的概率是 {formatPercent(p, 0)}
        ，这个位置的损失是 −ln {formatNumber(p, 2)} = <b>{formatNumber(loss, 2)}</b>
        {p >= 1 ? '：完全确定，损失为 0。' : p < 0.1 ? '：几乎没想到它，损失很大。' : '。'}
        整句 5 个位置平均 {formatNumber(summary.mean, 2)}，困惑度 e
        <sup>{formatNumber(summary.mean, 2)}</sup> = {formatNumber(summary.perplexity, 2)}。
      </p>
    </div>
  );
}
