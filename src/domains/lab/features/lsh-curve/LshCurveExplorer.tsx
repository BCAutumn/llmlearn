import { useState } from 'react';
import { Slider } from '../../../../design-system/controls/Slider';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { formatNumber, formatPercent } from '../../../../design-system/viz/format';
import { LinePlot } from '../../../../design-system/viz/LinePlot';
import {
  lshHitProbability,
  lshInflectionThreshold,
  sampleLshCurve,
} from '../../shared/math/minhash-lsh';
import { activePresetKey, describeLshState, LSH_PRESETS } from './functions/lsh-curve';
import './LshCurveExplorer.css';

const DIAGONAL_POINTS = [
  { x: 0, y: 0 },
  { x: 1, y: 1 },
] as const;

/** LSH S 型命中概率曲线：拖动条带数 b、每带行数 r 与相似度 s，观察筛选门槛如何变陡或平移。 */
export function LshCurveExplorer() {
  const [bands, setBands] = useState(14);
  const [rows, setRows] = useState(8);
  const [sim, setSim] = useState(0.8);

  const curve = sampleLshCurve(bands, rows, 100);
  const threshold = lshInflectionThreshold(bands, rows);
  const pAtSim = lshHitProbability(sim, bands, rows);
  const pAtThreshold = lshHitProbability(threshold, bands, rows);
  const presetKey = activePresetKey(bands, rows);

  return (
    <div className="lab-lsh">
      <div className="lab-lsh__controls">
        <ToggleGroup
          aria-label="选择 LSH 参数预设"
          options={LSH_PRESETS.map((p) => ({ key: p.key, label: p.label }))}
          value={presetKey}
          onChange={(key) => {
            const preset = LSH_PRESETS.find((p) => p.key === key);
            if (preset !== undefined) {
              setBands(preset.bands);
              setRows(preset.rows);
            }
          }}
        />
        <Slider
          label="条带数 b"
          labelWidth="6.5em"
          min={2}
          max={28}
          step={1}
          value={bands}
          valueText={`${bands} 带`}
          onChange={setBands}
        />
        <Slider
          label="每带行数 r"
          labelWidth="6.5em"
          min={2}
          max={16}
          step={1}
          value={rows}
          valueText={`${rows} 行`}
          onChange={setRows}
        />
        <Slider
          label="文档相似度 s"
          labelWidth="6.5em"
          min={0.1}
          max={0.95}
          step={0.05}
          value={sim}
          valueText={formatNumber(sim, 2)}
          onChange={setSim}
        />
      </div>

      <LinePlot
        aria-label="LSH 候选命中概率随杰卡德相似度 s 变化的 S 型曲线"
        height={240}
        marginLeft={46}
        x={{
          domain: [0, 1],
          ticks: [0, 0.25, 0.5, 0.75, 1],
          format: (v) => formatNumber(v, 2),
          label: '杰卡德相似度 s',
        }}
        y={{
          domain: [0, 1],
          ticks: [0, 0.5, 1],
          format: (v) => formatPercent(v, 0),
          label: '至少一条带撞桶的概率',
        }}
        series={[
          {
            key: 'diag',
            points: DIAGONAL_POINTS,
            variant: 'reference',
            label: { text: '单次哈希 y = s', at: { x: 0.45, y: 0.45 }, placement: 'below' },
          },
          {
            key: 'lsh',
            points: curve,
            variant: 'main',
            label: {
              text: `${bands}×${rows}`,
              at: {
                x: Math.max(0.12, Math.min(0.82, threshold - 0.06)),
                y: lshHitProbability(Math.max(0.12, Math.min(0.82, threshold - 0.06)), bands, rows),
              },
              placement: 'left',
            },
          },
        ]}
        markers={[
          {
            key: 'threshold',
            point: { x: threshold, y: pAtThreshold },
            emphasis: 'muted',
            label: `拐点 ${formatNumber(threshold, 2)}`,
            placement: ['below', 'right', 'left'],
          },
          {
            key: 'current',
            point: { x: sim, y: pAtSim },
            emphasis: 'strong',
            label: formatPercent(pAtSim, 1),
            placement: ['above', 'left', 'right', 'below'],
            guides: true,
          },
        ]}
      />

      <p className="lab-lsh__readout" aria-live="polite">
        {describeLshState(bands, rows, sim)}
      </p>
    </div>
  );
}
