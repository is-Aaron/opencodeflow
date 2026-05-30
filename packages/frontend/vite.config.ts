import { existsSync } from 'node:fs';
import path from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import checker from 'vite-plugin-checker';

// Code Server 端口：Docker/本地均由 CODE_SERVER_PORT 传入，define 确保构建时可靠内联
const codeServerPort = process.env.CODE_SERVER_PORT || '3000';

/**
 * 开发时 Vite 将 /api 代理到此地址。
 * - 显式设置 VITE_DEV_PROXY_TARGET 时优先（.env.local、devcontainer containerEnv）
 * - 在 Docker/devcontainer 内未设置时，默认宿主机后端（与 devcontainer 常见用法一致）
 * - 本机直接跑 Vite、后端在 localhost:8934 时，不设变量则走 localhost:8934
 */
const defaultDevApiProxyTarget = existsSync('/.dockerenv')
  ? 'http://host.docker.internal:28143'
  : 'http://localhost:8934';

const devApiProxyTarget =
  process.env.VITE_DEV_PROXY_TARGET || defaultDevApiProxyTarget;

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    react(),
    // TypeScript 类型检查在 worker 线程中与 Vite 构建并行执行，避免 tsc 阻塞
    checker({ typescript: true }),
  ],
  define: {
    CODE_SERVER_PORT_INJECTED: JSON.stringify(codeServerPort),
  },
  resolve: {
    alias: {
      // opencode-cli-sdk 的 main 指向 CJS 编译产物（dist/index.js），
      // Rollup 无法正确提取 CJS named exports。
      // 前端仅使用 PromptBuilder（浏览器安全），直接指向其 TS 源文件，
      // 避免引入整个 index.ts（含 child_process 等 Node.js 模块）
      '@workspace/opencode-cli-sdk': path.resolve(
        __dirname,
        '../opencode-cli-sdk/src/prompt-builder.ts'
      ),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          // Core React runtime - changes very rarely
          vendor: ['react', 'react-dom', 'react-router-dom'],
          // Large diagramming library - separate chunk for better caching
          xyflow: ['@xyflow/react'],
          // State management - changes rarely
          state: ['zustand'],
        },
      },
    },
    // Enable source maps for production debugging
    sourcemap: true,
  },
  server: {
    port: 8173,
    /** 监听 0.0.0.0，避免仅 [::1] 时部分环境（127.0.0.1 / 内置浏览器）连不上 */
    host: true,
    proxy: {
      '/api': {
        target: devApiProxyTarget,
        changeOrigin: true,
        // 配置流式响应支持
        timeout: 0, // 禁用超时
        proxyTimeout: 0, // 禁用代理超时
        ws: true, // 支持 WebSocket
        configure: (proxy, _options) => {
          proxy.on('proxyReq', (proxyReq, _req, _res) => {
            // 对于流式请求，设置特殊的超时配置
            if (_req.url?.includes('/execute') || _req.url?.includes('/execute/stream')) {
              proxyReq.setTimeout(0);
            }
          });
          proxy.on('proxyRes', (proxyRes, _req, _res) => {
            // 对于流式响应，禁用缓冲
            if (proxyRes.headers['content-type']?.includes('text/plain')) {
              proxyRes.headers['x-no-compression'] = 'true';
            }
          });
          proxy.on('error', (err, __req, __res) => {
            console.log('Proxy error:', err);
          });
        },
      },
    },
  },
});
