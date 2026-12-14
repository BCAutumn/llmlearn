/**
 * 把提示词写进剪贴板。剪贴板接口需要安全上下文（https 或 localhost）和用户手势；
 * 失败时返回 false，由界面提示读者手动从预览框里复制，而不是假装成功。
 */
export async function copyPrompt(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (error) {
    console.warn('[tutor] 写入剪贴板失败', error);
    return false;
  }
}
