/**
 * 把 CSS 颜色（可以含 var()、light-dark()、color-mix()）换算成 RGB 字节，给 canvas 用。
 * canvas 不认识 CSS 变量，所以借一个看不见的探针元素让浏览器先算出颜色，
 * 再把算好的颜色画到 1×1 的画布上读回像素：不管浏览器把计算值写成 rgb()、oklab() 还是 color()，读回来都是同一种格式。
 */
export type Rgb = readonly [number, number, number];

/** host 决定 CSS 变量在哪个作用域里求值，通常传插图自己的根元素。 */
export function resolveColors(host: HTMLElement, colors: readonly string[]): Rgb[] {
  const probe = document.createElement('span');
  probe.style.position = 'absolute';
  probe.style.visibility = 'hidden';
  // 必须关掉过渡：减少动态效果时 base.css 给所有元素设了极短的过渡时长，
  // 换颜色后立刻读到的会是过渡起点，也就是上一个颜色
  probe.style.transition = 'none';
  host.append(probe);
  const pixel = document.createElement('canvas');
  pixel.width = 1;
  pixel.height = 1;
  const context = pixel.getContext('2d', { willReadFrequently: true });
  try {
    return colors.map((color) => {
      probe.style.backgroundColor = color;
      const computed = getComputedStyle(probe).backgroundColor;
      if (context === null) return [128, 128, 128];
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = computed;
      context.fillRect(0, 0, 1, 1);
      const [r = 128, g = 128, b = 128] = context.getImageData(0, 0, 1, 1).data;
      return [r, g, b];
    });
  } finally {
    probe.remove();
  }
}
