import { useState } from 'react';
import { Slider } from '../../../../design-system/controls/Slider';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { formatNumber } from '../../../../design-system/viz/format';
import { clamp, type Point } from '../../../../design-system/viz/geometry';
import { LinePlot } from '../../../../design-system/viz/LinePlot';
import {
  bowlLoss,
  CURVATURE,
  descend,
  MAX_STEPS,
  sgdFactors,
  START,
  type Optimizer,
} from './functions/gradient-descent';
import './GradientDescentExplorer.css';

const OPTIMIZERS: readonly { key: Optimizer; label: string }[] = [
  { key: 'sgd', label: '梯度下降' },
  { key: 'adam', label: 'Adam' },
];
const isOptimizer = (key: string): key is Optimizer => OPTIMIZERS.some((o) => o.key === key);

// 等高线：损失等于这些值的点连成的椭圆。最外一圈正好经过起点
const LEVELS = [0.1, 0.5, 1.5, 3, 6, bowlLoss(START)];
const START_LOSS = bowlLoss(START);

const pointText = (w: Point) => `(${formatNumber(w.x, 2)}, ${formatNumber(w.y, 2)})`;

/** 选优化器和学习率，看参数在一道窄长山谷里怎样一步步走向最低点。 */
export function GradientDescentExplorer() {
  const [optimizer, setOptimizer] = useState<Optimizer>('sgd');
  const [learningRate, setLearningRate] = useState(0.05);
  const [steps, setSteps] = useState(MAX_STEPS);
  const path = descend(optimizer, learningRate, steps);
  const current = path[path.length - 1] ?? START;
  const loss = bowlLoss(current);
  const offChart = Math.abs(current.x) > 5 || Math.abs(current.y) > 2;

  return (
    <div className="lab-gd">
      <div className="lab-gd__controls">
        <ToggleGroup
          aria-label="优化方法"
          options={OPTIMIZERS}
          value={optimizer}
          onChange={(key) => isOptimizer(key) && setOptimizer(key)}
        />
        <Slider
          label="学习率"
          labelWidth="4.5em"
          min={0.01}
          max={0.25}
          step={0.01}
          value={learningRate}
          valueText={`${optimizer === 'sgd' ? 'η' : 'α'} = ${formatNumber(learningRate, 2)}`}
          onChange={setLearningRate}
        />
        <Slider
          label="走几步"
          labelWidth="4.5em"
          min={0}
          max={MAX_STEPS}
          step={1}
          value={steps}
          valueText={`${steps} 步`}
          onChange={setSteps}
        />
      </div>

      <LinePlot
        aria-label={`参数平面上的等高线和优化路径。走了 ${steps} 步，参数 ${pointText(current)}，损失 ${formatNumber(loss, 2)}`}
        equalScale
        marginLeft={32}
        x={{ domain: [-5, 5], ticks: [-4, -2, 0, 2, 4], label: '参数 w₁（平缓的方向）' }}
        y={{ domain: [-2, 2], ticks: [-2, -1, 0, 1, 2], label: '参数 w₂' }}
        series={[]}
        underlay={(toSvg) => {
          const o = toSvg({ x: 0, y: 0 });
          return LEVELS.map((level) => {
            const rx = toSvg({ x: Math.sqrt((2 * level) / CURVATURE.x), y: 0 }).x - o.x;
            const ry = o.y - toSvg({ x: 0, y: Math.sqrt((2 * level) / CURVATURE.y) }).y;
            return (
              <ellipse key={level} className="lab-gd__contour" cx={o.x} cy={o.y} rx={rx} ry={ry} />
            );
          });
        }}
        overlay={(toSvg) => {
          // 发散时坐标会大到上亿，先夹到画面外不远处，折线的走向不变，SVG 坐标也不会大得离谱
          const points = path.map((w) => toSvg({ x: clamp(w.x, -50, 50), y: clamp(w.y, -20, 20) }));
          return (
            <>
              <polyline
                className="lab-gd__path"
                points={points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}
              />
              {points.slice(1, -1).map((p, i) => (
                <circle key={i} className="lab-gd__step" cx={p.x} cy={p.y} r={2.5} />
              ))}
            </>
          );
        }}
        markers={[
          {
            key: 'start',
            point: START,
            emphasis: 'muted',
            label: '起点',
            placement: 'above-right',
          },
          {
            key: 'goal',
            point: { x: 0, y: 0 },
            emphasis: 'muted',
            label: '最低点',
            placement: 'below',
          },
          { key: 'now', point: current },
        ]}
      />

      <p className="lab-gd__readout" aria-live="polite">
        走了 {steps} 步，参数{offChart ? '已经跑出画面' : `到了 ${pointText(current)}`}，损失{' '}
        <b>{loss > 1e6 ? '超过一百万' : formatNumber(loss, loss >= 100 ? 0 : 2)}</b>（起点是{' '}
        {formatNumber(START_LOSS, 2)}）。
        {describe(optimizer, learningRate)}
      </p>
    </div>
  );
}

function describe(optimizer: Optimizer, learningRate: number): string {
  if (optimizer === 'adam') {
    return 'Adam 给两个参数各配一个步长：不管梯度是大是小，每一步每个参数大约挪 α 这么远，两个方向一起往最低点走。';
  }
  const f = sgdFactors(learningRate);
  const crawl = `沿平缓的 w₁ 方向，每步只走剩下距离的 ${formatNumber((1 - f.x) * 100, 1)}%。`;
  if (Math.abs(f.y) > 1 + 1e-9) {
    return '学习率太大：在陡的 w₂ 方向上，每一步都跨过谷底，而且越跨越远。';
  }
  if (Math.abs(Math.abs(f.y) - 1) < 1e-9) {
    return 'w₂ 每一步从谷底一侧跳到另一侧，跳得一样远，永远停不下来。学习率再大一点就会发散。';
  }
  if (f.y < 0) {
    return `在陡的 w₂ 方向上每一步都跨过谷底，来回摆着靠近；${crawl}`;
  }
  return `沿陡的 w₂ 方向稳稳地落进谷底；接着${crawl}学习率还能再调大。`;
}
