/**
 * 输入清理工具
 * 提供 XSS 防护和输入验证功能
 */

/**
 * 清理字符串输入
 * 移除潜在的危险字符和脚本
 */
export function sanitizeString(input: string): string {
  if (typeof input !== 'string') {
    return '';
  }

  // 移除空字符
  let result = input.replace(/\0/g, '');

  // 移除 script 标签及其内容
  result = result.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '');

  // 移除 on* 事件处理器
  result = result.replace(/\s+on\w+\s*=\s*(['"])[^'"]*\1/gi, '');
  result = result.replace(/\s+on\w+\s*=\s*[^\s>]+/gi, '');

  // 移除 javascript: 协议
  result = result.replace(/javascript\s*:/gi, '');

  // 移除 data: 协议（可能包含恶意内容）
  result = result.replace(/data\s*:\s*[^;]*;base64/gi, '');

  return result.trim();
}

/**
 * 验证并清理文件路径
 * 防止路径遍历攻击
 */
export function sanitizePath(path: string): string {
  if (typeof path !== 'string') {
    return '';
  }

  // 移除空字符
  let result = path.replace(/\0/g, '');

  // 规范化路径分隔符
  result = result.replace(/\\/g, '/');

  // 移除路径遍历尝试
  result = result.replace(/\.\.\//g, '');
  result = result.replace(/\.\.$/g, '');

  // 移除多余的斜杠
  result = result.replace(/\/+/g, '/');

  return result.trim();
}

/**
 * 检查字符串是否可能包含注入攻击
 */
export function containsPotentialInjection(input: string): boolean {
  if (typeof input !== 'string') {
    return false;
  }

  const patterns = [
    /<script\b/i,
    /javascript\s*:/i,
    /on\w+\s*=/i,
    /\{\{.*\}\}/, // 模板注入
    /\$\{.*\}/, // 模板字符串注入
    /vbscript\s*:/i,
    /<iframe\b/i,
    /<object\b/i,
    /<embed\b/i,
    /<svg\b[^>]*\son/i,
    /expression\s*\(/i, // CSS expression
    /@import\b/i, // CSS import
  ];

  return patterns.some((pattern) => pattern.test(input));
}
