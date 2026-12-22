import { useState } from 'react';
import { Slider } from '../../../../design-system/controls/Slider';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { formatNumber } from '../../../../design-system/viz/format';
import { LinePlot } from '../../../../design-system/viz/LinePlot';
import {
  DEPTH_CURVE,
  describeNormPlacement,
  isNormMode,
  MAX_DEPTH,
  MIN_DEPTH,
  NORM_MODES,
  pointAtDepth,
  type NormMode,
} from './functions/norm-placement';
import './NormPlacementExplorer.css';

function BlockDiagram({ mode }: { mode: NormMode }) {
  const isPre = mode === 'pre-ln';
  const label = isPre
    ? 'Pre-LN 结构示意：输入 x 沿右侧残差主干直通到加号，左侧分支先做归一化再进子层；全部层叠完后再补一次最终归一化。'
    : 'Post-LN 结构示意：输入 x 进子层后与残差相加，再一起过归一化；残差主干在每一层都被归一化截断。';

  return (
    <svg className="lab-normpos__svg" viewBox="0 0 280 248" role="img" aria-label={label}>
      <defs>
        <marker
          id="lab-normpos-arrow"
          viewBox="0 0 10 10"
          refX={9}
          refY={5}
          markerWidth={6}
          markerHeight={6}
          orient="auto-start-reverse"
        >
          <path className="lab-normpos__head" d="M0 0L10 5L0 10z" />
        </marker>
      </defs>

      {isPre ? (
        <>
          {/* 顶层额外归一化 */}
          <rect
            className="lab-normpos__box lab-normpos__box--dashed"
            x={66}
            y={10}
            width={148}
            height={28}
            rx={5}
          />
          <text className="lab-normpos__text" x={140} y={29} textAnchor="middle">
            末层之后再补一次 Norm
          </text>
          <line
            className="lab-normpos__line"
            x1={140}
            y1={52}
            x2={140}
            y2={40}
            markerEnd="url(#lab-normpos-arrow)"
          />

          {/* 单层外框 */}
          <rect className="lab-normpos__frame" x={20} y={54} width={240} height={158} rx={7} />
          <text className="lab-normpos__tag" x={252} y={70} textAnchor="end">
            × L 层
          </text>

          {/* 残差主干一路直通（加粗） */}
          <line
            className="lab-normpos__highway"
            x1={140}
            y1={234}
            x2={140}
            y2={92}
            markerEnd="url(#lab-normpos-arrow)"
          />
          <line className="lab-normpos__highway" x1={140} y1={70} x2={140} y2={52} />

          {/* 左侧分支：先 Norm 再 Sublayer，最后汇入加号 */}
          <path
            className="lab-normpos__line"
            d="M140 198 H78 V182"
            markerEnd="url(#lab-normpos-arrow)"
          />
          <circle className="lab-normpos__dot" cx={140} cy={198} r={3.5} />
          <rect className="lab-normpos__box" x={34} y={148} width={88} height={30} rx={5} />
          <text className="lab-normpos__text" x={78} y={168} textAnchor="middle">
            归一化
          </text>
          <line
            className="lab-normpos__line"
            x1={78}
            y1={148}
            x2={78}
            y2={132}
            markerEnd="url(#lab-normpos-arrow)"
          />
          <rect className="lab-normpos__box" x={34} y={96} width={88} height={32} rx={5} />
          <text className="lab-normpos__text" x={78} y={117} textAnchor="middle">
            子层
          </text>
          <path
            className="lab-normpos__line"
            d="M78 96 V81 H126"
            markerEnd="url(#lab-normpos-arrow)"
          />

          {/* 残差相加 */}
          <circle className="lab-normpos__plus" cx={140} cy={81} r={10} />
          <path className="lab-normpos__line" d="M135 81 H145 M140 76 V86" />
          <text className="lab-normpos__note" x={156} y={148}>
            残差主干直通
          </text>
          <text className="lab-normpos__io" x={140} y={244} textAnchor="middle">
            输入 x
          </text>
        </>
      ) : (
        <>
          <line
            className="lab-normpos__line"
            x1={140}
            y1={42}
            x2={140}
            y2={18}
            markerEnd="url(#lab-normpos-arrow)"
          />
          <text className="lab-normpos__io" x={140} y={13} textAnchor="middle">
            送入下一层 / 输出
          </text>

          {/* 单层外框 */}
          <rect className="lab-normpos__frame" x={20} y={42} width={240} height={170} rx={7} />
          <text className="lab-normpos__tag" x={252} y={58} textAnchor="end">
            × L 层
          </text>

          {/* 顶部的 Norm 截断主干 */}
          <rect
            className="lab-normpos__box lab-normpos__box--emph"
            x={74}
            y={56}
            width={132}
            height={30}
            rx={5}
          />
          <text className="lab-normpos__text" x={140} y={76} textAnchor="middle">
            归一化（在主干上）
          </text>
          <line
            className="lab-normpos__line"
            x1={140}
            y1={104}
            x2={140}
            y2={88}
            markerEnd="url(#lab-normpos-arrow)"
          />

          {/* 残差相加 */}
          <circle className="lab-normpos__plus" cx={140} cy={115} r={10} />
          <path className="lab-normpos__line" d="M135 115 H145 M140 110 V120" />

          {/* 子层 */}
          <line
            className="lab-normpos__line"
            x1={140}
            y1={144}
            x2={140}
            y2={127}
            markerEnd="url(#lab-normpos-arrow)"
          />
          <rect className="lab-normpos__box" x={86} y={144} width={108} height={34} rx={5} />
          <text className="lab-normpos__text" x={140} y={166} textAnchor="middle">
            子层
          </text>
          <line
            className="lab-normpos__line"
            x1={140}
            y1={234}
            x2={140}
            y2={180}
            markerEnd="url(#lab-normpos-arrow)"
          />

          {/* 残差绕过子层，但在加号之后仍要进 Norm */}
          <circle className="lab-normpos__dot" cx={140} cy={198} r={3.5} />
          <path
            className="lab-normpos__residual"
            d="M140 198 H222 V115 H152"
            markerEnd="url(#lab-normpos-arrow)"
          />
          <text className="lab-normpos__note" x={228} y={160}>
            残差
          </text>
          <text className="lab-normpos__io" x={140} y={244} textAnchor="middle">
            输入 x
          </text>
        </>
      )}
    </svg>
  );
}

/** Post-LN 与 Pre-LN 的结构与顶层梯度随深度变化对照（对应 Xiong 等 2020 定理 1 / 图 3）。 */
export function NormPlacementExplorer() {
  const [mode, setMode] = useState<NormMode>('post-ln');
  const [depth, setDepth] = useState(12);

  const current = pointAtDepth(depth);
  const maxGrad = Math.max(...DEPTH_CURVE.map((p) => Math.max(p.postTopGrad, p.preTopGrad)), 1);
  const yMax = Math.ceil(maxGrad * 2) / 2;
  const yTicks = [0, yMax / 2, yMax];

  const postPoints = DEPTH_CURVE.map((p) => ({ x: p.depth, y: p.postTopGrad }));
  const prePoints = DEPTH_CURVE.map((p) => ({ x: p.depth, y: p.preTopGrad }));
  const activePoints = mode === 'post-ln' ? postPoints : prePoints;
  const otherPoints = mode === 'post-ln' ? prePoints : postPoints;
  const activeY = mode === 'post-ln' ? current.postTopGrad : current.preTopGrad;
  const otherY = mode === 'post-ln' ? current.preTopGrad : current.postTopGrad;

  return (
    <div className="lab-normpos">
      <div className="lab-normpos__controls">
        <ToggleGroup
          aria-label="选择归一化位置"
          options={NORM_MODES}
          value={mode}
          onChange={(key) => {
            if (isNormMode(key)) setMode(key);
          }}
        />
        <Slider
          label="网络层数 L"
          labelWidth="5.5em"
          min={MIN_DEPTH}
          max={MAX_DEPTH}
          step={2}
          value={depth}
          valueText={`${depth} 层`}
          onChange={setDepth}
        />
      </div>

      <div className="lab-normpos__body">
        <div className="lab-normpos__diagram">
          <BlockDiagram mode={mode} />
        </div>
        <div className="lab-normpos__chart">
          <LinePlot
            aria-label="Post-LN 与 Pre-LN 顶层参数梯度大小随网络深度 L 的变化"
            height={230}
            marginLeft={42}
            x={{ domain: [MIN_DEPTH, MAX_DEPTH], ticks: [2, 8, 16, 24], label: '总层数 L' }}
            y={{
              domain: [0, yMax],
              ticks: yTicks,
              format: (v) => formatNumber(v, 1),
              label: '顶层梯度大小',
            }}
            series={[
              {
                key: 'other',
                points: otherPoints,
                variant: 'reference',
                label: {
                  text: mode === 'post-ln' ? 'Pre-LN' : 'Post-LN',
                  at: otherPoints[otherPoints.length - 1] ?? { x: MAX_DEPTH, y: 0 },
                  placement: mode === 'post-ln' ? 'below' : 'above',
                },
              },
              {
                key: 'active',
                points: activePoints,
                variant: 'main',
                label: {
                  text: mode === 'post-ln' ? 'Post-LN' : 'Pre-LN',
                  at: activePoints[activePoints.length - 1] ?? { x: MAX_DEPTH, y: 0 },
                  placement: mode === 'post-ln' ? 'above' : 'below',
                },
              },
            ]}
            markers={[
              {
                key: 'other-mark',
                point: { x: depth, y: otherY },
                emphasis: 'muted',
              },
              {
                key: 'active-mark',
                point: { x: depth, y: activeY },
                emphasis: 'strong',
                label: formatNumber(activeY, 2),
                placement: ['above', 'below', 'left'],
                guides: true,
              },
            ]}
          />
          <p className="lab-normpos__metrics">
            L = {depth} 层顶层梯度：Post-LN <b>{formatNumber(current.postTopGrad, 2)}</b>，Pre-LN{' '}
            <b>{formatNumber(current.preTopGrad, 2)}</b>
          </p>
        </div>
      </div>

      <p className="lab-normpos__readout" aria-live="polite">
        {describeNormPlacement(mode, current)}
      </p>
    </div>
  );
}
