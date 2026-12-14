import { useState } from 'react';
import { ChoiceList, type ChoiceState } from '../../design-system/controls/ChoiceList';
import { Slider } from '../../design-system/controls/Slider';
import { ToggleGroup } from '../../design-system/controls/ToggleGroup';
import { formatNumber, formatPercent } from '../../design-system/viz/format';
import type { Point } from '../../design-system/viz/geometry';
import { ValueBars } from '../../design-system/viz/ValueBars';
import { VectorPlane } from '../../design-system/viz/VectorPlane';

/** 组件库页面里需要状态的演示。只用于 /kit/，不在正文中使用。 */

export function SliderDemo() {
  const [value, setValue] = useState(0.6);
  return (
    <div style={{ display: 'grid', gap: 'var(--space-4)' }}>
      <Slider
        label="强度"
        min={0}
        max={1}
        step={0.01}
        value={value}
        valueText={formatNumber(value)}
        onChange={setValue}
      />
      <ValueBars
        aria-label="示例数值条"
        bars={[
          { key: 'a', label: '甲', ratio: value, valueText: formatPercent(value) },
          { key: 'b', label: '乙', ratio: 1 - value, valueText: formatPercent(1 - value) },
        ]}
      />
    </div>
  );
}

export function ChoiceDemo() {
  const [states, setStates] = useState<Record<string, ChoiceState>>({});
  const items = ['选项一', '选项二', '选项三'].map((label, i) => ({
    key: String(i),
    label,
    state: states[String(i)] ?? 'idle',
  }));
  return (
    <ChoiceList
      aria-label="示例选项"
      items={items}
      onChoose={(key) => setStates((s) => ({ ...s, [key]: key === '1' ? 'correct' : 'incorrect' }))}
    />
  );
}

export function PlaneDemo() {
  const [p, setP] = useState<Point>({ x: 2, y: 1.5 });
  return (
    <VectorPlane
      range={3}
      step={0.5}
      aria-label="示例：可拖动的向量"
      onMove={(_, point) => setP(point)}
      vectors={[
        { id: 'q', point: p, role: 'q', label: 'q', draggable: true },
        { id: 'k', point: { x: -1, y: 2 }, role: 'k', label: 'k' },
        { id: 'v', point: { x: 1, y: -2 }, role: 'v', label: 'v' },
      ]}
    />
  );
}

export function ToggleDemo() {
  const [value, setValue] = useState('a');
  return (
    <ToggleGroup
      aria-label="示例切换按钮"
      value={value}
      onChange={setValue}
      options={[
        { key: 'a', label: '我吃了一个苹果' },
        { key: 'b', label: '苹果发布了新手机' },
        { key: 'c', label: '不看上下文' },
      ]}
    />
  );
}
