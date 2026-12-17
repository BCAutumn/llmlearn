import { useState } from 'react';
import { Slider } from '../../../../design-system/controls/Slider';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import {
  LinePlot,
  type LabelPlacement,
  type PlotMarker,
  type PlotSeries,
} from '../../../../design-system/viz/LinePlot';
import {
  accuracyAt,
  accuracyPoints,
  buildPrompt,
  describeSize,
  GPT3_SIZES,
  ICL_TASKS,
  iclTask,
  isIclTaskKey,
  isShots,
  SHOT_NAMES,
  SHOTS,
  sizeX,
  type Demo,
  type IclTaskKey,
  type Shots,
} from './functions/in-context-learning';
import './InContextLearningExplorer.css';

const TASK_OPTIONS = ICL_TASKS.map((t) => ({ key: t.key, label: t.name }));
const SHOT_OPTIONS = SHOTS.map((s) => ({ key: s, label: SHOT_NAMES[s] }));
const LARGEST = GPT3_SIZES.length - 1;

// 横轴右边多留一截，三条线的名字写在线的末端，不用图例
const X_DOMAIN: [number, number] = [8, 12];
const X_TICKS = [8, 9, 10, 11];
const X_TICK_TEXT: Readonly<Record<number, string>> = {
  8: '1 亿',
  9: '10 亿',
  10: '100 亿',
  11: '1000 亿',
};

interface SeriesLabel {
  readonly sizeIndex: number;
  readonly placement: LabelPlacement;
}

interface LabelPlan {
  readonly labels: Readonly<Record<Shots, SeriesLabel>>;
  /** 三条线分不开时，只标选中的那一条。 */
  readonly onlyChosen: boolean;
}

const AT_END: SeriesLabel = { sizeIndex: LARGEST, placement: 'right' };

// 线名的位置按每个任务的数挑：末端分得开就写在末端右边；挨得太近的，挪到别处线和线分开的地方。
// 倒拼单词的三条线全贴着 0，分不开，只标选中的那一条
const LABEL_PLANS: Readonly<Record<IclTaskKey, LabelPlan>> = {
  symbols: { labels: { zero: AT_END, one: AT_END, few: AT_END }, onlyChosen: false },
  addition: {
    labels: { zero: AT_END, one: { sizeIndex: 6, placement: 'left' }, few: AT_END },
    onlyChosen: false,
  },
  reversed: {
    labels: {
      zero: { sizeIndex: LARGEST, placement: 'above-left' },
      one: { sizeIndex: LARGEST, placement: 'above-left' },
      few: { sizeIndex: LARGEST, placement: 'above-left' },
    },
    onlyChosen: true,
  },
};

function DemoLines({ demo, answered }: { demo: Demo; answered: boolean }) {
  const last = demo.lines.length - 1;
  return demo.lines.map((line, i) => (
    <span key={i} className="lab-icl__line">
      {line}
      {i === last && answered ? ` ${demo.answer}` : null}
      {i === last && !answered ? (
        <>
          {' '}
          <span className="lab-icl__answer">{demo.answer}</span>
        </>
      ) : null}
    </span>
  ));
}

/** GPT-3 的三项小任务：换提示里的例子个数，看提示变成什么样、各个大小的模型答对多少。 */
export function InContextLearningExplorer() {
  const [taskKey, setTaskKey] = useState<IclTaskKey>('symbols');
  const [shots, setShots] = useState<Shots>('few');
  const [sizeIndex, setSizeIndex] = useState(LARGEST);
  const task = iclTask(taskKey);
  const prompt = buildPrompt(task, shots);
  const size = GPT3_SIZES[sizeIndex];
  if (size === undefined) throw new Error(`没有第 ${sizeIndex} 个模型`);

  const plan = LABEL_PLANS[taskKey];
  const series: PlotSeries[] = SHOTS.map((s) => {
    const points = accuracyPoints(task, s);
    const label = plan.labels[s];
    const at = points[label.sizeIndex];
    const shown = at !== undefined && (!plan.onlyChosen || s === shots);
    return {
      key: s,
      points,
      variant: s === shots ? 'main' : 'reference',
      label: shown ? { text: SHOT_NAMES[s], at, placement: label.placement } : undefined,
    };
  });
  // 选中的提示画成实心大点，带读数用的虚线；同一个模型的另外两种提示画成浅色小点，方便上下比。
  // 点旁边不写数：两位数加法在 130 亿参数附近三条线挤在一起，写在哪边都会压住线，数都在下面的读数里
  const x = sizeX(sizeIndex);
  const chosen = accuracyAt(task, shots, sizeIndex);
  const markers: PlotMarker[] = [
    ...SHOTS.filter((s) => s !== shots).map((s): PlotMarker => ({
      key: s,
      point: { x, y: accuracyAt(task, s, sizeIndex).value },
      emphasis: 'muted',
    })),
    { key: 'chosen', point: { x, y: chosen.value }, emphasis: 'strong', guides: true },
  ];

  return (
    <div className="lab-icl">
      <div className="lab-icl__controls">
        <ToggleGroup
          aria-label="选一项任务"
          options={TASK_OPTIONS}
          value={taskKey}
          onChange={(key) => {
            if (isIclTaskKey(key)) setTaskKey(key);
          }}
        />
        <ToggleGroup
          aria-label="提示里放几个例子"
          options={SHOT_OPTIONS}
          value={shots}
          onChange={(key) => {
            if (isShots(key)) setShots(key);
          }}
        />
      </div>

      <div className="lab-icl__prompt">
        <p className="lab-icl__prompt-head">
          提示：{prompt.demoCount === 0 ? '没有例子' : `${prompt.demoCount} 个例子`}
        </p>
        <div className="lab-icl__text">
          {prompt.instruction === undefined ? null : (
            <span className="lab-icl__line">{prompt.instruction}</span>
          )}
          {prompt.listed.map((demo, i) => (
            <DemoLines key={i} demo={demo} answered />
          ))}
          {prompt.omitted > 0 ? (
            <span className="lab-icl__line lab-icl__line--omitted">
              ……另有 {prompt.omitted} 个例子
            </span>
          ) : null}
          <DemoLines demo={prompt.query} answered={false} />
        </div>
        <p className="lab-icl__note">
          {task.instructionGloss === undefined
            ? '提示里只有问句，问句本身就说明了要做什么。'
            : `第一行是任务说明，意思是“${task.instructionGloss}”。`}
          虚线框里是正确答案，要模型自己接着写出来。
        </p>
      </div>

      <Slider
        label="模型大小"
        labelWidth="4.5em"
        min={0}
        max={LARGEST}
        step={1}
        value={sizeIndex}
        valueText={`${size.label}个参数`}
        onChange={setSizeIndex}
      />

      <LinePlot
        aria-label={`${task.name}的正确率随模型大小变化的折线图，三条线分别是零样本、单样本、少样本。${describeSize(task, sizeIndex)}`}
        height={260}
        marginLeft={46}
        x={{
          domain: X_DOMAIN,
          ticks: X_TICKS,
          format: (v) => X_TICK_TEXT[v] ?? '',
          label: '参数个数（对数刻度）',
        }}
        y={{
          domain: [0, 100],
          ticks: [0, 25, 50, 75, 100],
          format: (v) => `${v}%`,
          label: '正确率',
        }}
        series={series}
        markers={markers}
      />

      <p className="lab-icl__readout" aria-live="polite">
        {describeSize(task, sizeIndex)}
      </p>
    </div>
  );
}
