/**
 * 前端环境变量统一配置
 *
 * Vite 构建时会注入 VITE_* 前缀的变量，此处集中导出供各模块使用。
 * 注意：勿在此放置敏感信息，前端变量会打包进产物。
 */

/**
 * API 基础路径
 * 开发时通常为 /api（通过 Vite 代理转发）
 * 生产部署可按需配置为完整 URL
 */
export function getApiBaseUrl(): string {
  return (import.meta?.env?.VITE_API_BASE_URL as string | undefined) || '/api';
}

/**
 * Code Server（OpenVSCode Server）基础 URL
 * 用于生成「在 Code Server 中打开工作流 workspace」的链接
 *
 * 端口由 Vite define 注入，来源：CODE_SERVER_PORT（Docker/本地 .env）
 */
declare const CODE_SERVER_PORT_INJECTED: string | undefined;

export function getCodeServerBaseUrl(): string {
  if (typeof window !== 'undefined') {
    const port = CODE_SERVER_PORT_INJECTED ?? '3000';
    return `${window.location.protocol}//${window.location.hostname}:${port}`;
  }

  return 'http://localhost:3000';
}
