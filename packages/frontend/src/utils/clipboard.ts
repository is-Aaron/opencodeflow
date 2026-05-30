/** 节点 ID 徽章复制反馈显示时长（毫秒） */
export const COPY_FEEDBACK_DURATION = 1500;
/** 复制失败反馈显示时长（毫秒） */
export const COPY_ERROR_FEEDBACK_DURATION = 2000;

/**
 * 使用 execCommand 同步复制（在用户手势内调用，兼容 iframe/webview）
 */
function copyViaExecCommand(text: string): boolean {
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.style.position = 'fixed';
  textarea.style.left = '-9999px';
  textarea.style.top = '0';
  textarea.setAttribute('readonly', '');
  let appended = false;
  try {
    document.body.appendChild(textarea);
    appended = true;
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    if (appended) {
      try {
        document.body.removeChild(textarea);
      } catch {
        // 忽略 removeChild 异常
      }
    }
  }
}

/**
 * 将文本复制到剪贴板
 * 优先使用 execCommand（同步、在用户手势内可靠），失败时回退到 navigator.clipboard
 * @returns Promise<boolean> 复制成功返回 true，失败返回 false
 */
export async function copyToClipboard(text: string): Promise<boolean> {
  // 优先使用 execCommand：同步执行，在 click 等用户手势内不会丢失上下文
  if (copyViaExecCommand(text)) return true;
  // 回退到 Clipboard API（iframe/webview 等环境可能不可用）
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // 忽略
  }
  return false;
}
