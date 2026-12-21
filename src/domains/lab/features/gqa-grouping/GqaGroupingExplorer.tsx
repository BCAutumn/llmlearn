import { useState } from 'react';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { formatPercent, subscript } from '../../../../design-system/viz/format';
import { ValueBars } from '../../../../design-system/viz/ValueBars';
import {
  describeGqa,
  GQA_OPTIONS,
  gqaMetrics,
  isGqaMode,
  kvGroupOf,
  QUERY_HEADS,
  type GqaMode,
} from './functions/gqa-grouping';
import './GqaGroupingExplorer.css';

const SVG_W = 520;
const SVG_H = 188;
const Q_Y = 34;
const KV_Y = 140;
const PAD_X = 36;

function centerX(index: number, count: number): number {
  const usable = SVG_W - PAD_X * 2;
  return PAD_X + ((index + 0.5) * usable) / count;
}

/** MHA / GQA / MQA 分组连线示意与缓存/参数比例对照。 */
export function GqaGroupingExplorer() {
  const [mode, setMode] = useState<GqaMode>('gqa-2');
  const option = GQA_OPTIONS.find((o) => o.key === mode) ?? GQA_OPTIONS[0];
  const metrics = gqaMetrics(option.kvHeads);

  const qIndices = Array.from({ length: QUERY_HEADS }, (_, i) => i);
  const kvIndices = Array.from({ length: option.kvHeads }, (_, i) => i);

  const diagramLabel = `${option.label}：上方 ${QUERY_HEADS} 个查询头（Q）连向下方 ${option.kvHeads} 组键和值（K、V），每 ${metrics.queriesPerKv} 个查询头共用 1 组键值。`;

  return (
    <div className="lab-gqa">
      <ToggleGroup
        aria-label="选择注意力头共享方式"
        options={GQA_OPTIONS.map((o) => ({ key: o.key, label: o.label }))}
        value={mode}
        onChange={(key) => {
          if (isGqaMode(key)) setMode(key);
        }}
      />

      <div className="lab-gqa__diagram">
        <svg
          className="lab-gqa__svg"
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          role="img"
          aria-label={diagramLabel}
        >
          {/* 分组连线：每个 Q 连向自己所属的 KV 组 */}
          {qIndices.map((qi) => {
            const qx = centerX(qi, QUERY_HEADS);
            const gi = kvGroupOf(qi, option.kvHeads);
            const kx = centerX(gi, option.kvHeads);
            return (
              <path
                key={qi}
                className="lab-gqa__wire"
                d={`M${qx} ${Q_Y + 18} C${qx} ${(Q_Y + KV_Y) / 2}, ${kx} ${(Q_Y + KV_Y) / 2}, ${kx} ${KV_Y - 20}`}
              />
            );
          })}

          {/* 上排：8 个查询头 Q */}
          {qIndices.map((qi) => {
            const qx = centerX(qi, QUERY_HEADS);
            return (
              <g key={qi}>
                <rect
                  className="lab-gqa__q"
                  x={qx - 20}
                  y={Q_Y - 16}
                  width={40}
                  height={32}
                  rx={5}
                />
                <text className="lab-gqa__qtext" x={qx} y={Q_Y + 5} textAnchor="middle">
                  {`Q${subscript(qi + 1)}`}
                </text>
              </g>
            );
          })}

          {/* 下排：n_kv 组 K/V（字母标签与颜色同时区分，满足色盲可读性） */}
          {kvIndices.map((gi) => {
            const kx = centerX(gi, option.kvHeads);
            const groupW = 68;
            return (
              <g key={gi}>
                <rect
                  className="lab-gqa__kvbox"
                  x={kx - groupW / 2}
                  y={KV_Y - 19}
                  width={groupW}
                  height={38}
                  rx={6}
                />
                <rect
                  className="lab-gqa__k"
                  x={kx - 29}
                  y={KV_Y - 13}
                  width={27}
                  height={26}
                  rx={4}
                />
                <text className="lab-gqa__ktext" x={kx - 15.5} y={KV_Y + 4} textAnchor="middle">
                  {`K${subscript(gi + 1)}`}
                </text>
                <rect
                  className="lab-gqa__v"
                  x={kx + 2}
                  y={KV_Y - 13}
                  width={27}
                  height={26}
                  rx={4}
                />
                <text className="lab-gqa__vtext" x={kx + 15.5} y={KV_Y + 4} textAnchor="middle">
                  {`V${subscript(gi + 1)}`}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <div className="lab-gqa__bars">
        <ValueBars
          aria-label="相对标准多头注意力（MHA）的显存与参数比例"
          rowHeight={32}
          bars={[
            {
              key: 'kv',
              label: 'KV 缓存大小',
              ratio: metrics.kvCacheRatio,
              valueText: formatPercent(metrics.kvCacheRatio, 1),
            },
            {
              key: 'params',
              label: '注意力投影参数',
              ratio: metrics.attnParamRatio,
              valueText: formatPercent(metrics.attnParamRatio, 1),
            },
          ]}
        />
      </div>

      <p className="lab-gqa__readout" aria-live="polite">
        {describeGqa(option)}
      </p>
    </div>
  );
}
