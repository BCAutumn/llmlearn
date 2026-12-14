/**
 * 温度滑块用对数刻度：滑块 0–100 对应 τ = 0.2 到 5，正中间是 τ = 1。
 * 线性刻度会让 τ < 1 的那一半挤在滑块最左边一小段里，而那正是最值得观察的区间。
 */
const MIN_TAU = 0.2;
const RATIO = 25; // 5 / 0.2

export function sliderToTemperature(position: number): number {
  return MIN_TAU * RATIO ** (position / 100);
}

export function temperatureToSlider(tau: number): number {
  return (Math.log(tau / MIN_TAU) / Math.log(RATIO)) * 100;
}
