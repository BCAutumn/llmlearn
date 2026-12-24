import { useId, useState } from 'react';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { ValueBars } from '../../../../design-system/viz/ValueBars';
import { type CpPartitionMode } from '../../shared/math/pretraining';
import {
  analyzeCpBalance,
  CP_DEGREE_CHOICES,
  CP_PARTITION_MODES,
  isCpPartitionMode,
} from './functions/context-parallel-lab';
import './ContextParallelLabExplorer.css';

const SVG_SIZE = 256;
const PAD_L = 42;
const PAD_T = 22;
const PAD_R = 10;

/**
 * 给不同 GPU 行配可辨识的灰度/语义底色（同时在左列明确标出 G0..G7 编号，不单靠颜色区分）。
 */
function gpuFillStyle(gpu: number, cp: number): { fill: string; opacity: number } {
  const palette = ['var(--ink-q)', 'var(--ink-v)', 'var(--ink-k)', 'var(--color-ink)'];
  const fill = palette[gpu % palette.length] ?? 'var(--color-ink)';
  const tier = Math.floor(gpu / palette.length);
  const opacity = cp <= 4 ? 0.24 : tier === 0 ? 0.28 : 0.14;
  return { fill, opacity };
}

/** 5.8 上下文并行（CP）因果掩码负载均衡实验：顺序切分 vs. 首尾配对 Zig-Zag。 */
export function ContextParallelLabExplorer() {
  const [mode, setMode] = useState<CpPartitionMode>('contiguous');
  const [cp, setCp] = useState<number>(4);
  const hatchId = useId();

  const res = analyzeCpBalance(cp, mode);
  const gridSpan = SVG_SIZE - PAD_L - PAD_R;
  const cell = gridSpan / res.totalSlices;

  return (
    <div className="lab-cpl">
      <div className="lab-cpl__controls">
        <ToggleGroup
          aria-label="选择长序列切分方式"
          options={CP_PARTITION_MODES}
          value={mode}
          onChange={(key) => {
            if (isCpPartitionMode(key)) setMode(key);
          }}
        />
        <ToggleGroup
          aria-label="选择上下文并行卡数 CP"
          options={CP_DEGREE_CHOICES.map((n) => ({ key: String(n), label: `CP=${n} 卡` }))}
          value={String(cp)}
          onChange={(key) => setCp(Number(key))}
        />
      </div>

      <div className="lab-cpl__kpis" aria-live="polite">
        <div className="lab-cpl__kpi">
          <span className="lab-cpl__kpi-label">最重 / 最轻 GPU 负载比</span>
          <b className="lab-cpl__kpi-val">{res.imbalanceRatio.toFixed(1)}×</b>
        </div>
        <div className="lab-cpl__kpi">
          <span className="lab-cpl__kpi-label">木桶短板导致算力闲置</span>
          <b className="lab-cpl__kpi-val">{(res.idleWasteFraction * 100).toFixed(1)}%</b>
        </div>
        <div className="lab-cpl__kpi">
          <span className="lab-cpl__kpi-label">GPU 0 负责切片</span>
          <b className="lab-cpl__kpi-val">
            第 {(res.gpuLoads[0]?.slices ?? [0, 1]).map((s) => s + 1).join('、')} 片（共{' '}
            {res.totalSlices} 片）
          </b>
        </div>
      </div>

      <div className="lab-cpl__stage">
        <svg
          className="lab-cpl__svg"
          viewBox={`0 0 ${SVG_SIZE} ${SVG_SIZE - 8}`}
          role="img"
          aria-label={`${cp} 卡因果注意力下三角分配图：${mode === 'contiguous' ? '顺序切分' : '首尾配对 Zig-Zag'}，最重与最轻卡负载比 ${res.imbalanceRatio.toFixed(1)} 倍`}
        >
          <defs>
            <pattern
              id={hatchId}
              width="6"
              height="6"
              patternTransform="rotate(45)"
              patternUnits="userSpaceOnUse"
            >
              <line x1="0" y1="0" x2="0" y2="6" stroke="var(--color-rule)" strokeWidth="1" />
            </pattern>
          </defs>

          <text x={PAD_L + gridSpan / 2} y={13} textAnchor="middle" className="lab-cpl__axis-lbl">
            被注意的键 K（序列切片 1 → {res.totalSlices}）
          </text>

          {Array.from({ length: res.totalSlices }, (_, row) => {
            const owner = res.sliceOwner[row] ?? 0;
            const style = gpuFillStyle(owner, cp);
            const y = PAD_T + row * cell;

            return (
              <g key={`r-${row}`}>
                <text
                  x={PAD_L - 5}
                  y={y + cell / 2 + 3}
                  textAnchor="end"
                  className="lab-cpl__axis-lbl"
                >
                  s{row + 1}·G{owner}
                </text>

                {Array.from({ length: res.totalSlices }, (_, col) => {
                  const x = PAD_L + col * cell;
                  if (col > row) {
                    // 上三角被因果掩码遮住，无需计算注意力
                    return (
                      <rect
                        key={`c-${row}-${col}`}
                        x={x}
                        y={y}
                        width={cell}
                        height={cell}
                        fill={`url(#${hatchId})`}
                        stroke="var(--color-rule)"
                        strokeWidth={0.5}
                      />
                    );
                  }
                  if (col === row) {
                    // 对角线块只算下三角一半面积
                    return (
                      <g key={`c-${row}-${col}`}>
                        <rect
                          x={x}
                          y={y}
                          width={cell}
                          height={cell}
                          fill={`url(#${hatchId})`}
                          stroke="var(--color-rule)"
                          strokeWidth={0.5}
                        />
                        <polygon
                          points={`${x},${y} ${x},${y + cell} ${x + cell},${y + cell}`}
                          fill={style.fill}
                          fillOpacity={style.opacity}
                          stroke={style.fill}
                          strokeWidth={0.8}
                        />
                      </g>
                    );
                  }
                  return (
                    <rect
                      key={`c-${row}-${col}`}
                      x={x}
                      y={y}
                      width={cell}
                      height={cell}
                      fill={style.fill}
                      fillOpacity={style.opacity}
                      stroke={style.fill}
                      strokeWidth={0.8}
                    />
                  );
                })}
              </g>
            );
          })}
        </svg>

        <div className="lab-cpl__bars">
          <ValueBars
            aria-label="各 GPU 实际承担的因果注意力计算量（相对理想均衡 2.0 单位）"
            rowHeight={cp <= 4 ? 32 : 24}
            bars={res.gpuLoads.map((item) => ({
              key: `g-${item.gpu}`,
              label: `GPU ${item.gpu}（s${item.slices.map((s) => s + 1).join('+s')}）`,
              ratio: item.loadUnits / Math.max(2, res.maxLoad),
              valueText: `${item.loadUnits.toFixed(1)} 单位`,
            }))}
          />
        </div>
      </div>

      <p className="lab-cpl__readout" aria-live="polite">
        {mode === 'contiguous' ? (
          <>
            顺序连续切分把序列最靠前的短行全给了 <b>GPU 0</b>（仅 {res.minLoad.toFixed(1)} 单位），
            最靠后、必须回头看完整篇长文的重行全压给了 <b>GPU {cp - 1}</b>（高达{' '}
            <b>{res.maxLoad.toFixed(1)} 单位</b>，是最轻卡的{' '}
            <b>{res.imbalanceRatio.toFixed(1)} 倍</b>
            ）！其余显卡算完只能干等最慢卡，全组浪费{' '}
            <b>{(res.idleWasteFraction * 100).toFixed(1)}%</b> 算力。点上方切到“首尾配对
            Zig-Zag”立刻看它归零。
          </>
        ) : (
          <>
            把序列切成 <b>{res.totalSlices} 片</b>后按“最轻配最重”首尾配对（如 GPU 0 拿第 1 片 + 第{' '}
            {res.totalSlices} 片），下三角面积两两互补，全部 <b>{cp} 张卡精确各担 2.0 单位</b>
            （负载比 <b>1.0×</b>、木桶闲置 <b>0.0%</b>）——这就是现代 Ring / Zig-Zag
            上下文并行的核心巧思。
          </>
        )}
      </p>
    </div>
  );
}
