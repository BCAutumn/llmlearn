import { useState } from 'react';
import { Slider } from '../../../../design-system/controls/Slider';
import { formatNumber, subscript } from '../../../../design-system/viz/format';
import { MatrixGrid } from '../../../../design-system/viz/MatrixGrid';
import { angularSpeed, positionalEncoding } from '../../shared/math/positional-encoding';
import './PositionClockExplorer.css';

// 正文的小例子：d_model = 8，4 根指针，转速依次是 1、0.1、0.01、0.001
const D_MODEL = 8;
const POINTERS = Array.from({ length: D_MODEL / 2 }, (_, i) => i);
const POS_MAX = 60;
const K_MAX = 10;
const COL_LABELS = POINTERS.flatMap((i) => [`sin${subscript(i)}`, `cos${subscript(i)}`]);

const toDegrees = (radians: number) => (radians * 180) / Math.PI;
// 转速是 1、0.1、0.01、0.001，小数位数正好是 −log₁₀ω；取整是为了躲开浮点误差
const speedText = (omega: number) =>
  formatNumber(omega, Math.max(0, Math.round(-Math.log10(omega))));

// 表盘的画布坐标
const SIZE = 120;
const C = SIZE / 2;
const R = 46;
/** 指针尖的位置。(sin θ, cos θ) 当作 (横, 纵) 坐标：θ = 0 指向正上方，θ 增大时顺时针转，和钟表一样。 */
const tip = (angle: number, radius = R) => ({
  x: C + radius * Math.sin(angle),
  y: C - radius * Math.cos(angle),
});

function Dial({ index, pos, k }: { index: number; pos: number; k: number }) {
  const omega = angularSpeed(index, D_MODEL);
  const now = tip(pos * omega);
  const later = tip((pos + k) * omega);
  return (
    <figure className="lab-clock__dial">
      <svg
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        role="img"
        aria-label={`第 ${index} 根指针：位置 ${pos} 转到 ${formatNumber(pos * omega, 2)} 弧度`}
      >
        <circle className="lab-clock__face" cx={C} cy={C} r={R + 6} />
        <line className="lab-clock__tick" x1={C} y1={C - R - 6} x2={C} y2={C - R + 2} />
        {k > 0 && (
          <line
            className="lab-clock__hand lab-clock__hand--later"
            x1={C}
            y1={C}
            x2={later.x}
            y2={later.y}
          />
        )}
        <line className="lab-clock__hand" x1={C} y1={C} x2={now.x} y2={now.y} />
        <circle className="lab-clock__pivot" cx={C} cy={C} r={3.5} />
      </svg>
      <figcaption className="lab-clock__caption">
        <span className="lab-clock__name">第 {index} 根</span>
        <span>每步 {speedText(omega)} 弧度</span>
        <span>约 {formatNumber(toDegrees(omega), omega >= 0.1 ? 1 : 2)}°</span>
      </figcaption>
    </figure>
  );
}

/** 拖动位置 pos，看 4 根转速不同的指针；再拖动 k，看往后挪 k 步时每根指针多转的角度。 */
export function PositionClockExplorer() {
  const [pos, setPos] = useState(5);
  const [k, setK] = useState(3);
  const turns = POINTERS.map((i) => k * angularSpeed(i, D_MODEL));

  return (
    <div className="lab-clock">
      <div className="lab-clock__controls">
        <Slider
          label="位置 pos"
          labelWidth="6em"
          min={0}
          max={POS_MAX}
          step={1}
          value={pos}
          valueText={`pos = ${pos}`}
          onChange={setPos}
        />
        <Slider
          label="往后挪 k 步"
          labelWidth="6em"
          min={0}
          max={K_MAX}
          step={1}
          value={k}
          valueText={`k = ${k}`}
          onChange={setK}
        />
      </div>

      <div className="lab-clock__dials">
        {POINTERS.map((i) => (
          <Dial key={i} index={i} pos={pos} k={k} />
        ))}
      </div>
      <p className="lab-clock__legend">
        <span className="lab-clock__key" aria-hidden="true" />
        实线：位置 {pos}
        <span className="lab-clock__key lab-clock__key--later" aria-hidden="true" />
        虚线：位置 {pos + k}
      </p>

      <div className="lab-clock__vectors">
        <MatrixGrid
          name={`PE(${pos})`}
          subtitle="1 × 8"
          values={[positionalEncoding(pos, D_MODEL)]}
          colLabels={COL_LABELS}
          digits={2}
          heat="diverging"
          heatScale={1}
        />
        <MatrixGrid
          name={`PE(${pos + k})`}
          subtitle="1 × 8"
          values={[positionalEncoding(pos + k, D_MODEL)]}
          colLabels={COL_LABELS}
          digits={2}
          heat="diverging"
          heatScale={1}
        />
      </div>

      <p className="lab-clock__readout" aria-live="polite">
        {k === 0
          ? `k = 0：两个位置重合。把 k 拉大，看每根指针多转多少。`
          : `从位置 ${pos} 挪到 ${pos + k}，四根指针分别多转了 ${turns.map((t) => formatNumber(t, 3)).join('、')} 弧度（约 ${turns.map((t) => `${formatNumber(toDegrees(t), 1)}°`).join('、')}），都是 k × 转速，和 pos 无关。`}
      </p>
    </div>
  );
}
