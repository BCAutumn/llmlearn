/**
 * 让 React 的 style 属性接受 CSS 自定义属性（--fill 之类），
 * 这样组件把数值传给 CSS 时不需要类型断言。
 */
import 'react';

declare module 'react' {
  interface CSSProperties {
    [customProperty: `--${string}`]: string | number;
  }
}
