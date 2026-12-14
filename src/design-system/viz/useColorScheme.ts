import { useEffect, useState } from 'react';

/**
 * 深浅色切换时加一的计数器。canvas 上的颜色是画上去的，不会像 CSS 那样自动跟着主题变，
 * 用它做 effect 的依赖，主题一变就重画。系统设置（prefers-color-scheme）和根元素的 data-theme 都会触发。
 */
export function useColorSchemeVersion(): number {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const bump = () => setVersion((v) => v + 1);
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    media.addEventListener('change', bump);
    const observer = new MutationObserver(bump);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
    return () => {
      media.removeEventListener('change', bump);
      observer.disconnect();
    };
  }, []);
  return version;
}
