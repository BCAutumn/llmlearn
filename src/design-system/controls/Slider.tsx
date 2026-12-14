import { useId } from 'react';
import './Slider.css';

export interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  /** 右侧显示的数值文本；省略时显示原始数值。 */
  valueText?: string | undefined;
  /** 标签列宽度。一组滑块上下排列时给同一个值，滑轨才能左端对齐，例如 "3em"。 */
  labelWidth?: string | undefined;
}

/** 带标签和读数的滑块。原生 range 输入，键盘、读屏器都能用。 */
export function Slider({
  label,
  value,
  min,
  max,
  step,
  onChange,
  valueText,
  labelWidth,
}: SliderProps) {
  const id = useId();
  const fill = ((value - min) / (max - min)) * 100;
  const text = valueText ?? String(value);
  return (
    <div
      className="ds-slider"
      style={labelWidth === undefined ? undefined : { '--label-w': labelWidth }}
    >
      <label className="ds-slider__label" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={text}
        style={{ '--fill': `${fill}%` }}
        onChange={(event) => onChange(event.currentTarget.valueAsNumber)}
      />
      <output className="ds-slider__value" htmlFor={id}>
        {text}
      </output>
    </div>
  );
}
