import { useState } from 'react';
import { Slider } from '../../../../design-system/controls/Slider';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { divergingStyle } from '../../../../design-system/viz/heat';
import { LinePlot, type PlotSeries } from '../../../../design-system/viz/LinePlot';
import { DialGrid } from '../../shared/rotary-dials/DialGrid';
import {
  BASES,
  contributions,
  curveLabel,
  decayCurve,
  describeDecay,
  dialAngles,
  DISTANCES,
  isBase,
  LOG_MAX,
  POINTERS,
  scoreRatio,
  type Base,
} from './functions/rope-decay';
import './RopeDecayExplorer.css';

const BASE_OPTIONS = [
  { key: '10000', label: '底数 10000（RoFormer、LLaMA）' },
  { key: '500000', label: '底数 500000（Llama 3）' },
] as const;

// 两条曲线只和底数有关，算一次就够
const CURVES: Readonly<Record<Base, PlotSeries['points']>> = {
  10000: decayCurve(10000),
  500000: decayCurve(500000),
};

const tickText = (t: number) => String(10 ** t);

/** 拖动距离、切换底数，看 64 根指针各转了多少，分数随距离怎样变小。 */
export function RopeDecayExplorer() {
  const [base, setBase] = useState<Base>(10000);
  const [index, setIndex] = useState(6);
  const distance = DISTANCES[index] ?? 1;
  const angles = dialAngles(distance, base);
  const weights = contributions(distance, base);
  const other: Base = base === 10000 ? 500000 : 10000;

  const series: PlotSeries[] = BASES.map((b) => ({
    key: String(b),
    points: CURVES[b],
    variant: b === base ? 'main' : 'reference',
    label: curveLabel(b),
  }));

  return (
    <div className="lab-decay">
      <ToggleGroup
        aria-label="底数"
        options={BASE_OPTIONS}
        value={String(base)}
        onChange={(key) => {
          const value = Number(key);
          if (isBase(value)) setBase(value);
        }}
      />
      <Slider
        label="相隔几步"
        labelWidth="5em"
        min={0}
        max={DISTANCES.length - 1}
        step={1}
        value={index}
        valueText={`${distance} 步`}
        onChange={setIndex}
      />
      <div className="lab-decay__body">
        <DialGrid
          columns={8}
          aria-label={`${POINTERS} 根指针在相隔 ${distance} 步时各自多转的角度`}
          dials={angles.map((hand, i) => ({
            hand,
            fill: divergingStyle(weights[i] ?? 0).background,
          }))}
        />
        <LinePlot
          aria-label={`分数随距离变小的曲线：底数 ${base} 是实线，底数 ${other} 是虚线`}
          x={{ domain: [0, LOG_MAX], ticks: [0, 1, 2, 3, 4], format: tickText, label: '相隔几步' }}
          y={{ domain: [-0.5, 1], ticks: [-0.5, 0, 0.5, 1], label: '分数 ÷ 相隔 0 步的分数' }}
          height={260}
          series={series}
          markers={BASES.map((b) => ({
            key: String(b),
            point: { x: Math.log10(distance), y: scoreRatio(distance, b) },
            emphasis: b === base ? 'strong' : 'muted',
          }))}
        />
      </div>
      <p className="lab-decay__readout" aria-live="polite">
        {describeDecay(distance, base)}
      </p>
    </div>
  );
}
