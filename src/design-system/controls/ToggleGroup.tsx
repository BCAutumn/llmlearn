import './ToggleGroup.css';

export interface ToggleOption {
  readonly key: string;
  readonly label: string;
  /** 读屏器念的名字，省略时用 label。例如 label 只有一个字时补充说明。 */
  readonly accessibleName?: string | undefined;
}

export interface ToggleGroupProps {
  options: readonly ToggleOption[];
  value: string;
  onChange: (key: string) => void;
  'aria-label': string;
}

/**
 * 一组互斥的切换按钮，例如“选一句例句”“选一种打分方式”。
 * 用 aria-pressed 按钮而不是单选框：选项常常是一句话，做成按钮更好点，读屏器也能念出“已按下”。
 */
export function ToggleGroup({ options, value, onChange, 'aria-label': label }: ToggleGroupProps) {
  return (
    <div className="ds-toggles" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.key}
          type="button"
          className="ds-toggle"
          aria-pressed={option.key === value}
          aria-label={option.accessibleName}
          onClick={() => onChange(option.key)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
