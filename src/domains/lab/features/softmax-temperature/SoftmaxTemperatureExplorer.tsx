import { useState } from 'react';
import { Slider } from '../../../../design-system/controls/Slider';
import { formatNumber, formatPercent } from '../../../../design-system/viz/format';
import { ValueBars } from '../../../../design-system/viz/ValueBars';
import { softmax } from '../../shared/math/softmax';
import { sliderToTemperature } from './functions/temperature-scale';
import './SoftmaxTemperatureExplorer.css';

// 例句“小狗没有过马路，因为它太累了”中，“它”对各个词的打分（示意数值）
const WORDS = ['小狗', '没有', '过', '马路', '累'] as const;
const INITIAL_SCORES = [2.0, 0.5, -0.5, 1.0, 1.5];

/** 拖动每个词的分数和温度，观察 softmax 权重怎样变化。 */
export function SoftmaxTemperatureExplorer() {
  const [scores, setScores] = useState<readonly number[]>(INITIAL_SCORES);
  const [position, setPosition] = useState(50);
  const tau = sliderToTemperature(position);
  const weights = softmax(scores, tau);
  const total = weights.reduce((sum, w) => sum + w, 0);

  const setScore = (index: number, value: number) =>
    setScores((current) => current.map((s, i) => (i === index ? value : s)));

  return (
    <div className="lab-sm">
      <div className="lab-sm__cols">
        <div>
          <p className="lab-sm__colhead">分数 z（拖动）</p>
          {WORDS.map((word, i) => (
            <Slider
              key={word}
              label={word}
              labelWidth="2.5em"
              min={-4}
              max={4}
              step={0.1}
              value={scores[i] ?? 0}
              valueText={formatNumber(scores[i] ?? 0, 1)}
              onChange={(value) => setScore(i, value)}
            />
          ))}
        </div>
        <div>
          <p className="lab-sm__colhead">softmax 权重</p>
          <ValueBars
            aria-label="每个词的 softmax 权重"
            rowHeight={44}
            bars={WORDS.map((word, i) => ({
              key: word,
              label: word,
              ratio: weights[i] ?? 0,
              valueText: formatPercent(weights[i] ?? 0),
            }))}
          />
        </div>
      </div>
      <div className="lab-sm__tau">
        <Slider
          label="温度 τ"
          min={0}
          max={100}
          step={1}
          value={position}
          valueText={`τ = ${formatNumber(tau, 2)}`}
          onChange={setPosition}
        />
        <p className="lab-sm__sum" aria-live="polite">
          权重之和 = {formatNumber(total, 3)}
        </p>
      </div>
    </div>
  );
}
