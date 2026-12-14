import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Slider } from '../../../../design-system/controls/Slider';
import { formatNumber } from '../../../../design-system/viz/format';
import { divergingStyle } from '../../../../design-system/viz/heat';
import { resolveColors, type Rgb } from '../../../../design-system/viz/resolve-colors';
import { useColorSchemeVersion } from '../../../../design-system/viz/useColorScheme';
import {
  cellInfo,
  D_MODEL,
  POSITIONS,
  TABLE,
  TRACKED_POINTERS,
} from './functions/position-heatmap';
import './PositionHeatmapExplorer.css';

// 颜色分成 2 × LEVELS + 1 级，和 MatrixGrid 的发散色同一套算法，量化到 1/32 肉眼看不出来
const LEVELS = 32;
const PALETTE_CSS = Array.from(
  { length: 2 * LEVELS + 1 },
  (_, k) => divergingStyle((k - LEVELS) / LEVELS).background,
);
const levelOf = (value: number) => Math.round((Math.min(1, Math.max(-1, value)) + 1) * LEVELS);

/** 一个像素一格，CSS 再把画布放大，格子边缘用 pixelated 保持锐利。 */
function drawTable(canvas: HTMLCanvasElement, palette: readonly Rgb[]) {
  const context = canvas.getContext('2d');
  if (context === null) return;
  const image = context.createImageData(D_MODEL, POSITIONS);
  TABLE.forEach((row, pos) =>
    row.forEach((value, dim) => {
      const [r, g, b] = palette[levelOf(value)] ?? [128, 128, 128];
      const offset = (pos * D_MODEL + dim) * 4;
      image.data[offset] = r;
      image.data[offset + 1] = g;
      image.data[offset + 2] = b;
      image.data[offset + 3] = 255;
    }),
  );
  context.putImageData(image, 0, 0);
}

// 小图的画布坐标
const PLOT_W = 500;
const PLOT_H = 56;
const PAD_X = 6;
const PAD_Y = 6;
const plotX = (pos: number) => PAD_X + (pos / (POSITIONS - 1)) * (PLOT_W - 2 * PAD_X);
const plotY = (value: number) => PLOT_H / 2 - value * (PLOT_H / 2 - PAD_Y);
// 指针其实是连续转动的，细线画出连续的 sin 曲线；圆点才是编码表里真正用到的整数位置
const CURVE_STEPS = 400;

function PointerCurve({ pointer, pos }: { pointer: number; pos: number }) {
  const dim = 2 * pointer;
  const { speed } = cellInfo(0, dim);
  const curve = Array.from({ length: CURVE_STEPS + 1 }, (_, s) => {
    const p = (s / CURVE_STEPS) * (POSITIONS - 1);
    return `${plotX(p).toFixed(1)},${plotY(Math.sin(p * speed)).toFixed(1)}`;
  }).join(' ');
  const value = TABLE[pos]?.[dim] ?? 0;
  return (
    <div className="lab-pe-heat__curve">
      <p className="lab-pe-heat__curve-label">
        第 {dim} 维 · 第 {pointer} 根指针的 sin
        <span>每步 {formatNumber(speed, Math.max(0, Math.round(-Math.log10(speed))))} 弧度</span>
      </p>
      <div className="lab-pe-heat__wavebox">
        <svg viewBox={`0 0 ${PLOT_W} ${PLOT_H}`} preserveAspectRatio="none" aria-hidden="true">
          <line
            className="lab-pe-heat__zero"
            x1={PAD_X}
            x2={PLOT_W - PAD_X}
            y1={PLOT_H / 2}
            y2={PLOT_H / 2}
          />
          <line
            className="lab-pe-heat__cursor"
            x1={plotX(pos)}
            x2={plotX(pos)}
            y1={0}
            y2={PLOT_H}
          />
          <polyline className="lab-pe-heat__wave" points={curve} />
        </svg>
        <span
          className="lab-pe-heat__dot"
          style={{
            left: `${(plotX(pos) / PLOT_W) * 100}%`,
            top: `${(plotY(value) / PLOT_H) * 100}%`,
          }}
          aria-hidden="true"
        />
      </div>
    </div>
  );
}

/** 64 维、前 50 个位置的整张位置编码表：一行一个位置，一列一个维度。 */
export function PositionHeatmapExplorer() {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const scheme = useColorSchemeVersion();
  const [pos, setPos] = useState(10);
  const [dim, setDim] = useState(0);

  useEffect(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    if (root === null || canvas === null) return;
    drawTable(canvas, resolveColors(root, PALETTE_CSS));
  }, [scheme]);

  const pick = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const col = Math.floor(((event.clientX - box.left) / box.width) * D_MODEL);
    const row = Math.floor(((event.clientY - box.top) / box.height) * POSITIONS);
    if (col < 0 || col >= D_MODEL || row < 0 || row >= POSITIONS) return;
    setDim(col);
    setPos(row);
  };

  const cell = cellInfo(pos, dim);
  const speedDigits = cell.speed >= 0.1 ? 2 : Math.ceil(-Math.log10(cell.speed)) + 1;

  return (
    <div className="lab-pe-heat" ref={rootRef}>
      <div className="lab-pe-heat__controls">
        <Slider
          label="位置"
          labelWidth="3em"
          min={0}
          max={POSITIONS - 1}
          step={1}
          value={pos}
          valueText={`第 ${pos} 行`}
          onChange={setPos}
        />
        <Slider
          label="维度"
          labelWidth="3em"
          min={0}
          max={D_MODEL - 1}
          step={1}
          value={dim}
          valueText={`第 ${dim} 列`}
          onChange={setDim}
        />
      </div>

      <div className="lab-pe-heat__chart">
        <div className="lab-pe-heat__axis-x" aria-hidden="true">
          <span>第 0 维：转得最快</span>
          <span>第 63 维：几乎不转</span>
        </div>
        <div className="lab-pe-heat__axis-y" aria-hidden="true">
          <span>位置 0</span>
          <span>位置 49</span>
        </div>
        <div
          className="lab-pe-heat__plot"
          onPointerMove={pick}
          onPointerDown={pick}
          style={{ '--row': pos, '--col': dim }}
        >
          <canvas
            ref={canvasRef}
            width={D_MODEL}
            height={POSITIONS}
            role="img"
            aria-label="位置编码热力图：50 行位置 × 64 列维度。左边几列随位置快速正负交替，越往右变化越慢，最右边的 sin 列接近 0、cos 列接近 1。"
          />
          <span className="lab-pe-heat__row" aria-hidden="true" />
          <span className="lab-pe-heat__col" aria-hidden="true" />
        </div>
      </div>

      <p className="lab-pe-heat__legend" aria-hidden="true">
        {[-1, 0, 1].map((t) => (
          <span key={t} className="lab-pe-heat__key">
            <span className="lab-pe-heat__swatch" style={divergingStyle(t)} />
            {formatNumber(t, 0)}
          </span>
        ))}
      </p>

      <p className="lab-pe-heat__readout" aria-live="polite">
        位置 {pos}、第 {dim} 维 = {cell.kind}({pos} × {formatNumber(cell.speed, speedDigits)}) ={' '}
        <b>{formatNumber(cell.value, 3)}</b>。这一维属于第 {cell.pointer} 根指针，它转一圈要走约{' '}
        {formatNumber(cell.wavelength, cell.wavelength < 100 ? 1 : 0)} 个位置。
      </p>

      <div className="lab-pe-heat__curves">
        {TRACKED_POINTERS.map((pointer) => (
          <PointerCurve key={pointer} pointer={pointer} pos={pos} />
        ))}
      </div>
    </div>
  );
}
