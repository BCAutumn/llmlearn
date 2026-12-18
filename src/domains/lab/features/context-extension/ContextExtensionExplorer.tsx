import { useState } from 'react';
import { Slider } from '../../../../design-system/controls/Slider';
import { ToggleGroup } from '../../../../design-system/controls/ToggleGroup';
import { LinePlot } from '../../../../design-system/viz/LinePlot';
import { DialGrid } from '../../shared/rotary-dials/DialGrid';
import { DialLegend } from '../../shared/rotary-dials/DialLegend';
import {
  describeMethod,
  describePointer,
  isMethod,
  isTarget,
  METHOD_NAME,
  METHODS,
  pointerRange,
  POINTERS,
  speedRatios,
  TARGETS,
  TRAIN_LENGTH,
  type Method,
  type Target,
} from './functions/context-extension';
import './ContextExtensionExplorer.css';

const METHOD_OPTIONS = METHODS.map((m) => ({ key: m, label: METHOD_NAME[m] }));
const TARGET_OPTIONS = TARGETS.map((t) => ({
  key: String(t),
  label: `${t}（${t / TRAIN_LENGTH} 倍）`,
}));

/** 训练长度 2048 的模型要读更长的文本：切换办法和目标长度，看每根指针会不会转到没见过的角度。 */
export function ContextExtensionExplorer() {
  const [method, setMethod] = useState<Method>('extrapolate');
  const [target, setTarget] = useState<Target>(8192);
  const [pointer, setPointer] = useState(50);
  const ratios = speedRatios(method, target);
  const selectedRatio = ratios[pointer] ?? 1;

  return (
    <div className="lab-ext">
      <div className="lab-ext__controls">
        <div className="lab-ext__row">
          <span className="lab-ext__name" aria-hidden="true">
            办法
          </span>
          <ToggleGroup
            aria-label="办法"
            options={METHOD_OPTIONS}
            value={method}
            onChange={(key) => {
              if (isMethod(key)) setMethod(key);
            }}
          />
        </div>
        <div className="lab-ext__row">
          <span className="lab-ext__name" aria-hidden="true">
            要读多长
          </span>
          <ToggleGroup
            aria-label="要读多长"
            options={TARGET_OPTIONS}
            value={String(target)}
            onChange={(key) => {
              const value = Number(key);
              if (isTarget(value)) setTarget(value);
            }}
          />
        </div>
      </div>

      <div className="lab-ext__body">
        <div className="lab-ext__dials">
          <DialGrid
            columns={8}
            selected={pointer}
            onSelect={setPointer}
            aria-label={`${POINTERS} 根指针：灰色是训练时转到过的角度。${describeMethod(method, target)}`}
            dials={Array.from({ length: POINTERS }, (_, i) => {
              const range = pointerRange(method, target, i);
              return {
                sectors: [
                  { from: 0, to: range.trained, kind: 'seen' as const },
                  ...(range.unseen === undefined
                    ? []
                    : [{ from: range.unseen.from, to: range.unseen.to, kind: 'unseen' as const }]),
                ],
              };
            })}
          />
          <DialLegend
            items={[
              { kind: 'seen', text: '训练时转到过的角度' },
              { kind: 'unseen', text: '要转到、训练时没见过' },
            ]}
          />
        </div>
        <div className="lab-ext__side">
          <LinePlot
            aria-label={`${METHOD_NAME[method]}时每根指针的新转速是原来的几倍`}
            x={{ domain: [0, POINTERS - 1], ticks: [0, 16, 32, 48, 63], label: '第几根指针' }}
            y={{ domain: [0, 1.1], ticks: [0, 0.25, 0.5, 0.75, 1], label: '转速是原来的几倍' }}
            height={220}
            series={[
              {
                key: 'original',
                points: [
                  { x: 0, y: 1 },
                  { x: POINTERS - 1, y: 1 },
                ],
                variant: 'reference',
              },
              {
                key: 'ratio',
                points: ratios.map((y, x) => ({ x, y })),
                variant: 'main',
              },
            ]}
            markers={[
              {
                key: 'selected',
                point: { x: pointer, y: selectedRatio },
                emphasis: 'strong',
                guides: true,
              },
            ]}
          />
          <Slider
            label="选一根指针"
            labelWidth="5.5em"
            min={0}
            max={POINTERS - 1}
            step={1}
            value={pointer}
            valueText={`第 ${pointer} 根`}
            onChange={setPointer}
          />
          <p className="lab-ext__pointer">{describePointer(method, target, pointer)}</p>
        </div>
      </div>

      <p className="lab-ext__readout" aria-live="polite">
        {describeMethod(method, target)}
      </p>
    </div>
  );
}
