import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { formatNumber } from './format';
import type { Point } from './geometry';
import {
  dotBox,
  estimateTextWidth,
  LABEL_FONT_SIZE,
  LABEL_OFFSETS,
  labelBox,
  placeLabels,
  type Box,
  type LabelPlacement,
} from './label-placement';
import { linearScale, linePath, type PlotBox } from './plot-scale';
import './LinePlot.css';

export type { LabelPlacement } from './label-placement';

export interface PlotAxis {
  readonly domain: readonly [number, number];
  readonly ticks: readonly number[];
  /** 刻度的写法。默认按刻度本身需要的小数位数显示。 */
  readonly format?: ((value: number) => string) | undefined;
  /** 轴的名字：纵轴写在左上角，横轴写在右下角，都横着写，中文不用歪头读。 */
  readonly label: string;
}

export interface PlotLabel {
  readonly text: string;
  /** 标签挂在哪个数据点旁边。 */
  readonly at: Point;
  readonly placement?: LabelPlacement | undefined;
}

export interface PlotSeries {
  readonly key: string;
  readonly points: readonly Point[];
  /** main：主曲线，实线；reference：对照曲线，细虚线。靠线型而不是颜色区分，深浅色和打印都分得清。 */
  readonly variant?: 'main' | 'reference' | undefined;
  /** 直接标在曲线旁的名字，代替图例。 */
  readonly label?: PlotLabel | undefined;
}

export interface PlotMarker {
  readonly key: string;
  readonly point: Point;
  /** strong：当前关注的点，大而实；muted：陪衬的点，小而浅。 */
  readonly emphasis?: 'strong' | 'muted' | undefined;
  readonly label?: string | undefined;
  /**
   * 标签放在哪一边。给一个就放在那里；给几个时按顺序挑第一个不压住别的点、别的标签、也不出界的，
   * 点挤在一起、画布宽窄不定时用。标签按 markers 的顺序依次放，排在前面的先挑。
   */
  readonly placement?: LabelPlacement | readonly LabelPlacement[] | undefined;
  /** 从点向两条坐标轴画虚线，方便读数。 */
  readonly guides?: boolean | undefined;
}

export interface LinePlotProps {
  x: PlotAxis;
  y: PlotAxis;
  series: readonly PlotSeries[];
  markers?: readonly PlotMarker[] | undefined;
  /**
   * 量到容器宽度之前用的画布宽度（服务端渲染、没有激活的静态页）：这时整张图按容器宽度缩放。
   * 激活后改用容器的实际宽度画，字号在任何屏幕上都是 CSS 里写的大小，手机上不会缩成看不清的小字。
   */
  width?: number | undefined;
  /** 画布高度（px），不随宽度变化。equalScale 为真时忽略，改由两轴的范围算出。 */
  height?: number | undefined;
  /** 两轴每单位长度相同：画参数空间这类“距离和方向有意义”的图时用。 */
  equalScale?: boolean | undefined;
  /** 左边留给纵轴刻度的宽度。 */
  marginLeft?: number | undefined;
  /** 画在曲线下面的图形（等高线等），参数把数据坐标换算成 SVG 坐标。会被裁剪在绘图区内。 */
  underlay?: ((toSvg: (p: Point) => Point) => ReactNode) | undefined;
  /** 画在曲线上面、标签下面的图形，同样裁剪在绘图区内。 */
  overlay?: ((toSvg: (p: Point) => Point) => ReactNode) | undefined;
  'aria-label': string;
}

const MARGIN_TOP = 28;
// 右边留出半个刻度字的宽度：最后一个刻度（如 100%）居中写在轴的终点上
const MARGIN_RIGHT = 24;
const MARGIN_BOTTOM = 46;
const MIN_WIDTH = 240;
const MARKER_RADIUS = { strong: 5.5, muted: 4 } as const;

/** 统一把 SVG 数值坐标舍入到 2 位小数，消除跨 JS 引擎超越函数 1 ULP 差异导致的 React hydration 警告。 */
function roundSvg(value: number): number {
  return Number(value.toFixed(2));
}

/** 刻度需要几位小数：取能把所有刻度都写准的最少位数，最多 4 位。 */
function tickDigits(ticks: readonly number[]): number {
  for (let digits = 0; digits < 4; digits++) {
    if (ticks.every((t) => Math.abs(Number(t.toFixed(digits)) - t) < 1e-9)) return digits;
  }
  return 4;
}

/**
 * 函数曲线图：坐标轴、刻度、横向网格线，加上一条或几条曲线和几个标出的点。
 * 曲线靠线型区分并直接在旁边标名字，不用图例；颜色只用墨色，深浅两种配色都不用另调。
 */
export function LinePlot({
  x,
  y,
  series,
  markers = [],
  width: fallbackWidth = 480,
  height = 260,
  equalScale = false,
  marginLeft = 40,
  underlay,
  overlay,
  'aria-label': label,
}: LinePlotProps) {
  const clipId = useId();
  const wrapRef = useRef<HTMLDivElement>(null);
  // 首次渲染必须和服务端一致，所以先用 fallbackWidth，挂载后再换成量到的宽度
  const [measured, setMeasured] = useState<number | undefined>(undefined);
  useEffect(() => {
    const wrap = wrapRef.current;
    if (wrap === null) return;
    const update = () => setMeasured(Math.max(MIN_WIDTH, Math.floor(wrap.clientWidth)));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(wrap);
    return () => observer.disconnect();
  }, []);
  const width = measured ?? fallbackWidth;
  const plotWidth = width - marginLeft - MARGIN_RIGHT;
  const xSpan = x.domain[1] - x.domain[0];
  const ySpan = y.domain[1] - y.domain[0];
  const plotHeight = equalScale
    ? (plotWidth * Math.abs(ySpan)) / Math.abs(xSpan)
    : height - MARGIN_TOP - MARGIN_BOTTOM;
  const totalHeight = plotHeight + MARGIN_TOP + MARGIN_BOTTOM;
  const box: PlotBox = { left: marginLeft, top: MARGIN_TOP, width: plotWidth, height: plotHeight };
  const sx = linearScale(x.domain, [box.left, box.left + box.width]);
  const sy = linearScale(y.domain, [box.top + box.height, box.top]);
  const toSvg = (p: Point): Point => ({ x: sx(p.x), y: sy(p.y) });
  const bottom = box.top + box.height;
  const xDigits = tickDigits(x.ticks);
  const yDigits = tickDigits(y.ticks);
  const formatX = x.format ?? ((v: number) => formatNumber(v, xDigits));
  const formatY = y.format ?? ((v: number) => formatNumber(v, yDigits));
  const inside = (p: Point) =>
    p.x >= Math.min(...x.domain) &&
    p.x <= Math.max(...x.domain) &&
    p.y >= Math.min(...y.domain) &&
    p.y <= Math.max(...y.domain);

  const labelText = (
    key: string,
    text: string,
    at: Point,
    placement: LabelPlacement,
    muted: boolean,
  ) => {
    const anchor = toSvg(at);
    const offset = LABEL_OFFSETS[placement];
    return (
      <text
        key={key}
        className={`ds-lineplot__label${muted ? ' ds-lineplot__label--muted' : ''}`}
        x={roundSvg(anchor.x + offset.dx)}
        y={roundSvg(anchor.y + offset.dy)}
        textAnchor={offset.anchor}
      >
        {text}
      </text>
    );
  };

  // 标签的位置在这里一次挑好：圆点、曲线的名字和纵轴的名字都是障碍，前面的标签放好后也算障碍。
  // 标签不能越过横轴（下面是刻度）和纵轴（左边是刻度），上边和右边的留白可以占用
  const visibleMarkers = markers.filter((m) => inside(m.point));
  const dots = new Map(
    visibleMarkers.map((m) => [
      m.key,
      dotBox(toSvg(m.point), m.emphasis === 'muted' ? MARKER_RADIUS.muted : MARKER_RADIUS.strong),
    ]),
  );
  const obstacles: Box[] = [
    ...dots.values(),
    ...series.flatMap((s) =>
      s.label === undefined
        ? []
        : [labelBox(toSvg(s.label.at), s.label.placement ?? 'right', s.label.text)],
    ),
    {
      left: 0,
      top: 0,
      right: estimateTextWidth(y.label, LABEL_FONT_SIZE),
      bottom: 14 + 0.25 * LABEL_FONT_SIZE,
    },
  ];
  const labelled = visibleMarkers.flatMap((m) =>
    m.label === undefined
      ? []
      : [{ key: m.key, label: m.label, point: m.point, placement: m.placement }],
  );
  const placements = placeLabels(
    labelled.map((m) => ({
      anchor: toSvg(m.point),
      text: m.label,
      candidates:
        m.placement === undefined
          ? ['above']
          : typeof m.placement === 'string'
            ? [m.placement]
            : m.placement,
      own: dots.get(m.key),
    })),
    obstacles,
    { left: box.left, top: 0, right: width, bottom },
  );
  const placementOf = new Map(labelled.map((m, i) => [m.key, placements[i] ?? 'above']));

  return (
    <div ref={wrapRef} className="ds-lineplot-wrap">
      <svg
        className="ds-lineplot"
        viewBox={`0 0 ${width} ${totalHeight.toFixed(1)}`}
        role="img"
        aria-label={label}
      >
        <defs>
          <clipPath id={clipId}>
            <rect x={box.left} y={box.top} width={box.width} height={box.height} />
          </clipPath>
        </defs>

        {y.ticks.map((tick) => {
          const yPos = roundSvg(sy(tick));
          return (
            <g key={`y${tick}`}>
              <line
                className="ds-lineplot__grid"
                x1={box.left}
                x2={box.left + box.width}
                y1={yPos}
                y2={yPos}
              />
              <text
                className="ds-lineplot__tick"
                x={box.left - 8}
                y={roundSvg(yPos + 5)}
                textAnchor="end"
              >
                {formatY(tick)}
              </text>
            </g>
          );
        })}
        {x.ticks.map((tick) => {
          const xPos = roundSvg(sx(tick));
          return (
            <g key={`x${tick}`}>
              <line className="ds-lineplot__axis" x1={xPos} x2={xPos} y1={bottom} y2={bottom + 5} />
              <text className="ds-lineplot__tick" x={xPos} y={bottom + 21} textAnchor="middle">
                {formatX(tick)}
              </text>
            </g>
          );
        })}
        <line
          className="ds-lineplot__axis"
          x1={box.left}
          x2={box.left + box.width}
          y1={bottom}
          y2={bottom}
        />
        <line className="ds-lineplot__axis" x1={box.left} x2={box.left} y1={box.top} y2={bottom} />
        <text className="ds-lineplot__axis-label" x={0} y={14}>
          {y.label}
        </text>
        <text
          className="ds-lineplot__axis-label"
          x={box.left + box.width}
          y={totalHeight - 4}
          textAnchor="end"
        >
          {x.label}
        </text>

        <g clipPath={`url(#${clipId})`}>
          {underlay?.(toSvg)}
          {markers
            .filter((m) => m.guides === true)
            .map((m) => {
              const p = toSvg(m.point);
              return (
                <path
                  key={`guide-${m.key}`}
                  className="ds-lineplot__guide"
                  d={`M${box.left},${p.y.toFixed(1)}H${p.x.toFixed(1)}V${bottom}`}
                />
              );
            })}
          {series.map((s) => (
            <path
              key={s.key}
              className={`ds-lineplot__line ds-lineplot__line--${s.variant ?? 'main'}`}
              d={linePath(s.points, toSvg, box)}
            />
          ))}
          {overlay?.(toSvg)}
        </g>

        {/* 点画在裁剪区外面：落在边框上的点（例如横轴的终点）不会被切掉半个 */}
        {markers
          .filter((m) => inside(m.point))
          .map((m) => {
            const p = toSvg(m.point);
            const muted = m.emphasis === 'muted';
            return (
              <circle
                key={m.key}
                className={`ds-lineplot__marker${muted ? ' ds-lineplot__marker--muted' : ''}`}
                cx={roundSvg(p.x)}
                cy={roundSvg(p.y)}
                r={muted ? MARKER_RADIUS.muted : MARKER_RADIUS.strong}
              />
            );
          })}

        {series.map((s) =>
          s.label === undefined
            ? null
            : labelText(
                `label-${s.key}`,
                s.label.text,
                s.label.at,
                s.label.placement ?? 'right',
                s.variant === 'reference',
              ),
        )}
        {markers.map((m) =>
          m.label === undefined || !inside(m.point)
            ? null
            : labelText(
                `label-${m.key}`,
                m.label,
                m.point,
                placementOf.get(m.key) ?? 'above',
                m.emphasis === 'muted',
              ),
        )}
      </svg>
    </div>
  );
}
